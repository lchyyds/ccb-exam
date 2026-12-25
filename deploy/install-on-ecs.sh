#!/usr/bin/env bash
# One-time setup for CCB Exam Prep App on Aliyun Shanghai ECS alongside Mahjong (8787) & Poker (8789).
set -euo pipefail

APP_DIR=/opt/ccb-exam
mkdir -p "$APP_DIR/dist" "$APP_DIR/server" "$APP_DIR/data/books" /etc/nginx/snippets/apps

# 1. Permissions on private data directory (contains internal textbook JSON & SQLite DB)
chmod 700 "$APP_DIR/data" "$APP_DIR/data/books"
chmod 600 "$APP_DIR/data/books/"*.json 2>/dev/null || true

# 2. Systemd service (isolated on 127.0.0.1:8790)
cat >/etc/systemd/system/ccb-exam.service <<EOF
[Unit]
Description=CCB Exam Prep App (Node.js 24 + node:sqlite)
After=network.target

[Service]
Type=simple
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
Environment=PORT=8790
Environment=HOST=127.0.0.1
Environment=DATA_DIR=$APP_DIR/data
Environment=ALLOW_REGISTER=0
ExecStart=/usr/bin/node $APP_DIR/server/index.mjs
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable ccb-exam
systemctl restart ccb-exam

# 3. Install Nginx snippet (reuses existing snippets/apps/*.conf include)
install -m 644 /tmp/nginx-exam.conf /etc/nginx/snippets/apps/exam.conf
SITE=/etc/nginx/sites-available/sichuan-mahjong
if [ -f "$SITE" ] && ! grep -q "snippets/apps/\*\.conf" "$SITE"; then
  cp "$SITE" "${SITE}.bak.$(date +%s)"
  python3 - "$SITE" <<'PY'
import sys
p = sys.argv[1]
s = open(p, 'r', encoding='utf-8').read()
needle = "    location / {"
ins = "    include /etc/nginx/snippets/apps/*.conf;\n\n" + needle
if needle not in s:
    raise SystemExit("needle not found in nginx site")
open(p, 'w', encoding='utf-8').write(s.replace(needle, ins, 1))
PY
fi

nginx -t && systemctl reload nginx

sleep 1
curl -fsS http://127.0.0.1/exam/api/health
echo ""
curl -fsS -o /dev/null -w "exam http status: %{http_code}\n" http://127.0.0.1/exam/
curl -fsS -o /dev/null -w "mahjong http status: %{http_code}\n" http://127.0.0.1/
curl -fsS -o /dev/null -w "poker http status: %{http_code}\n" http://127.0.0.1/poker/
echo "CCB Exam setup complete!"
