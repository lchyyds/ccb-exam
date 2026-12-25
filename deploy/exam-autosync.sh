#!/usr/bin/env bash
# Zero-cost GitHub auto-sync for CCB Exam Prep App (runs every 4 min via cron).
# Pulls prebuilt dist/ + server/index.mjs from GitHub `deploy` branch.
# NEVER touches data/ (SQLite DB and private internal textbook JSONs).
set -euo pipefail

REPO_URL="https://github.com/lchyyds/ccb-exam.git"
BRANCH="deploy"
REPO_DIR="/opt/ccb-exam-repo"
APP_DIR="/opt/ccb-exam"
STATE_FILE="/var/lib/ccb-exam-autosync.sha"
LOG_FILE="/var/log/ccb-exam-autosync.log"
LOCK_FILE="/run/ccb-exam-autosync.lock"

mkdir -p "$APP_DIR/dist" "$APP_DIR/server" "$APP_DIR/data/books"
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  exit 0
fi

log() {
  echo "$(date -Is) $*" >> "$LOG_FILE"
}

if [ -f /etc/nginx/scmj_quota_lock ]; then
  exit 0
fi

REMOTE_SHA="$(git ls-remote "$REPO_URL" "refs/heads/${BRANCH}" 2>/dev/null | awk '{print $1}' || true)"
if [ -z "$REMOTE_SHA" ]; then
  log "warn: ls-remote failed, skipping this cycle"
  exit 0
fi

LOCAL_SHA=""
[ -f "$STATE_FILE" ] && LOCAL_SHA="$(cat "$STATE_FILE" 2>/dev/null || true)"

if [ "$REMOTE_SHA" = "$LOCAL_SHA" ] && [ -f "$APP_DIR/dist/index.html" ] && [ -f "$APP_DIR/server/index.mjs" ]; then
  exit 0
fi

if [ ! -d "$REPO_DIR/.git" ]; then
  rm -rf "$REPO_DIR"
  if ! git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$REPO_DIR" >/dev/null 2>&1; then
    log "error: initial git clone failed"
    exit 1
  fi
else
  if ! git -C "$REPO_DIR" fetch --depth 1 origin "$BRANCH" >/dev/null 2>&1; then
    log "warn: git fetch failed, skipping"
    exit 0
  fi
  git -C "$REPO_DIR" reset --hard FETCH_HEAD >/dev/null 2>&1
fi

NEW_SHA="$(git -C "$REPO_DIR" rev-parse HEAD)"

if [ ! -s "$REPO_DIR/dist/index.html" ] || [ ! -s "$REPO_DIR/server/index.mjs" ]; then
  log "error: incomplete deploy bundle at $NEW_SHA"
  exit 1
fi
if ! node --check "$REPO_DIR/server/index.mjs" >/dev/null 2>&1; then
  log "error: syntax check failed on server/index.mjs at $NEW_SHA"
  exit 1
fi

NEED_RESTART=0
if [ ! -f "$APP_DIR/server/index.mjs" ] || ! cmp -s "$REPO_DIR/server/index.mjs" "$APP_DIR/server/index.mjs"; then
  NEED_RESTART=1
fi

# Atomic swap dist/
rm -rf "$APP_DIR/dist.new" "$APP_DIR/dist.old"
cp -r "$REPO_DIR/dist" "$APP_DIR/dist.new"
chmod -R a+rX "$APP_DIR/dist.new"
[ -d "$APP_DIR/dist" ] && mv "$APP_DIR/dist" "$APP_DIR/dist.old"
mv "$APP_DIR/dist.new" "$APP_DIR/dist"
rm -rf "$APP_DIR/dist.old"

# Update server/index.mjs if changed
if [ "$NEED_RESTART" -eq 1 ]; then
  cp "$REPO_DIR/server/index.mjs" "$APP_DIR/server/index.mjs.new"
  mv "$APP_DIR/server/index.mjs.new" "$APP_DIR/server/index.mjs"
  if [ -f /etc/systemd/system/ccb-exam.service ]; then
    systemctl restart ccb-exam
    sleep 1
    if curl -fsS --max-time 5 http://127.0.0.1:8790/api/health >/dev/null 2>&1; then
      log "synced $NEW_SHA (server restarted, health ok)"
    else
      log "error: synced $NEW_SHA but health check failed"
      exit 1
    fi
  fi
else
  log "synced $NEW_SHA (static ok)"
fi

echo "$NEW_SHA" > "$STATE_FILE"
