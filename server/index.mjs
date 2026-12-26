// 建行渠运备考独立后端服务（Node.js 24 + node:sqlite，零第三方依赖）
// 运行在 127.0.0.1:8790，通过 Nginx 反代 /exam/api/，与麻将(8787)和德扑(8789)完全隔离
// 教材与题库 JSON 存放于受权限保护的 data/books/，仅已登录用户可拉取，保护内部资料不外泄
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PORT = Number(process.env.PORT || 8790)
const HOST = process.env.HOST || '127.0.0.1'
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data')
const BOOKS_DIR = path.join(DATA_DIR, 'books')
const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'exam.sqlite')
const ALLOW_REGISTER = process.env.ALLOW_REGISTER === '1'
const COOKIE_NAME = 'ccb_exam_sid'
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000

fs.mkdirSync(BOOKS_DIR, { recursive: true })
const db = new DatabaseSync(DB_PATH)
db.exec('PRAGMA journal_mode = WAL;')
db.exec('PRAGMA foreign_keys = ON;')
db.exec('PRAGMA busy_timeout = 5000;')

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    created_at INTEGER NOT NULL,
    last_login_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS question_progress (
    user_id INTEGER NOT NULL,
    book_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    section_id TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    correct_count INTEGER NOT NULL DEFAULT 0,
    wrong_count INTEGER NOT NULL DEFAULT 0,
    streak_correct INTEGER NOT NULL DEFAULT 0,
    last_answer TEXT NOT NULL DEFAULT '',
    last_correct INTEGER NOT NULL DEFAULT 0,
    in_wrongbook INTEGER NOT NULL DEFAULT 0,
    favorited INTEGER NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, book_id, question_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_qp_user_book ON question_progress(user_id, book_id);
  CREATE TABLE IF NOT EXISTS section_progress (
    user_id INTEGER NOT NULL,
    book_id TEXT NOT NULL,
    section_id TEXT NOT NULL,
    mastered INTEGER NOT NULL DEFAULT 0,
    last_read_at INTEGER,
    PRIMARY KEY (user_id, book_id, section_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS study_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    book_id TEXT NOT NULL,
    day TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    correct INTEGER NOT NULL DEFAULT 0,
    UNIQUE(user_id, book_id, day),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS mock_exams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    book_id TEXT NOT NULL,
    title TEXT NOT NULL,
    total INTEGER NOT NULL,
    correct INTEGER NOT NULL,
    score REAL NOT NULL,
    duration_sec INTEGER NOT NULL,
    detail_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_mock_user_ts ON mock_exams(user_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS user_prefs (
    user_id INTEGER PRIMARY KEY,
    prefs_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`)

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false
  const [salt, keyHex] = stored.split(':')
  const key = Buffer.from(keyHex, 'hex')
  const derived = crypto.scryptSync(password, salt, 64)
  return key.length === derived.length && crypto.timingSafeEqual(key, derived)
}

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex')
}

function ensureInitialAdmin() {
  const row = db.prepare('SELECT COUNT(*) AS c FROM users').get()
  if (row && row.c > 0) return
  const username = (process.env.INIT_ADMIN_USER || 'admin').trim()
  const rawPass = (process.env.INIT_ADMIN_PASS || '').trim() || crypto.randomBytes(9).toString('base64url')
  db.prepare(
    'INSERT INTO users (username, display_name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(username, '管理员', hashPassword(rawPass), 'admin', Date.now())
  if (!process.env.INIT_ADMIN_PASS) {
    const outFile = path.join(DATA_DIR, '.init_admin')
    fs.writeFileSync(outFile, `username=${username}\npassword=${rawPass}\n`, { mode: 0o600 })
    console.log(`[init] Created initial admin user "${username}". Credentials saved to ${outFile}`)
  } else {
    console.log(`[init] Created initial admin user "${username}" from INIT_ADMIN_PASS`)
  }
}
ensureInitialAdmin()

// ───────── 书籍缓存（支持多本教材热加载 + gzip）─────────
const bookCache = new Map() // bookId -> { mtimeMs, raw, gz, meta }
const bookTextCache = new Map() // bookId -> { mtimeMs, raw, gz }

function hasBookPages(id) {
  return fs.existsSync(path.join(BOOKS_DIR, id, 'pages', '001.webp'))
}
function hasBookText(id) {
  return fs.existsSync(path.join(BOOKS_DIR, id, 'text.json'))
}

function loadBookMetaList() {
  if (!fs.existsSync(BOOKS_DIR)) return []
  const files = fs.readdirSync(BOOKS_DIR).filter((f) => f.endsWith('.json')).sort()
  const metas = []
  for (const f of files) {
    const full = path.join(BOOKS_DIR, f)
    const stat = fs.statSync(full)
    const id = f.replace(/\.json$/, '')
    const cached = bookCache.get(id)
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      metas.push(cached.meta)
      continue
    }
    try {
      const raw = fs.readFileSync(full)
      const data = JSON.parse(raw.toString('utf8'))
      const qs = Array.isArray(data.questions) ? data.questions : []
      const aiCount = qs.filter((q) => q && q.source === 'ai').length
      const officialCount = qs.length - aiCount
      const meta = {
        id: data.id || id,
        title: data.title || id,
        fullTitle: data.fullTitle || data.title || id,
        shortTag: data.shortTag || data.title || id,
        edition: data.edition || '',
        totalPages: data.totalPages || 0,
        partCount: (data.parts || []).length,
        chapterCount: (data.parts || []).reduce((a, p) => a + (p.chapters || []).length, 0),
        sectionCount: (data.sections || []).length,
        questionCount: qs.length,
        officialCount,
        aiCount,
        numberCount: (data.sections || []).reduce((a, s) => a + ((s.numbers || []).length), 0),
        hasPages: hasBookPages(data.id || id),
        hasText: hasBookText(data.id || id),
        updatedAt: data.updatedAt || stat.mtime.toISOString().slice(0, 10),
      }
      const gz = zlib.gzipSync(raw, { level: 6 })
      bookCache.set(meta.id, { mtimeMs: stat.mtimeMs, raw, gz, meta })
      metas.push(meta)
    } catch (err) {
      console.error(`[books] failed loading ${f}:`, err.message)
    }
  }
  return metas
}

// ───────── HTTP 工具与限流 ─────────
const loginAttempts = new Map() // ip -> { count, resetAt }
function checkLoginRate(ip) {
  const now = Date.now()
  let rec = loginAttempts.get(ip)
  if (!rec || now > rec.resetAt) {
    rec = { count: 0, resetAt: now + 5 * 60 * 1000 }
    loginAttempts.set(ip, rec)
  }
  rec.count += 1
  return rec.count <= 20
}
function resetLoginRate(ip) {
  loginAttempts.delete(ip)
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for']
  if (typeof xff === 'string' && xff.length) return xff.split(',')[0].trim()
  return req.socket?.remoteAddress || 'local'
}

function parseCookies(req) {
  const hdr = req.headers.cookie || ''
  const out = {}
  for (const part of hdr.split(';')) {
    const idx = part.indexOf('=')
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim())
    }
  }
  return out
}

function getSessionUser(req) {
  const cookies = parseCookies(req)
  let token = cookies[COOKIE_NAME] || ''
  if (!token) {
    const auth = req.headers.authorization || ''
    if (auth.startsWith('Bearer ')) token = auth.slice(7).trim()
  }
  if (!token || token.length < 16) return null
  const row = db.prepare(`
    SELECT u.id, u.username, u.display_name, u.role, s.expires_at
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
  `).get(sha256(token))
  if (!row) return null
  if (row.expires_at < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token))
    return null
  }
  return { id: row.id, username: row.username, displayName: row.display_name, role: row.role }
}

function createSession(userId, res) {
  const token = crypto.randomBytes(32).toString('base64url')
  const now = Date.now()
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .run(sha256(token), userId, now + SESSION_TTL_MS, now)
  const maxAge = Math.floor(SESSION_TTL_MS / 1000)
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/exam/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax`)
  return token
}

function clearSession(req, res) {
  const cookies = parseCookies(req)
  const token = cookies[COOKIE_NAME] || ''
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token))
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/exam/; Max-Age=0; HttpOnly; SameSite=Lax`)
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(body)
}

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => {
      if (!chunks.length) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(new Error('INVALID_JSON'))
      }
    })
    req.on('error', reject)
  })
}

function todayStr() {
  const d = new Date(Date.now() + 8 * 3600 * 1000)
  return d.toISOString().slice(0, 10)
}

function getSyncBundle(userId, bookId) {
  const qRows = bookId
    ? db.prepare('SELECT * FROM question_progress WHERE user_id = ? AND book_id = ?').all(userId, bookId)
    : db.prepare('SELECT * FROM question_progress WHERE user_id = ?').all(userId)
  const sRows = bookId
    ? db.prepare('SELECT * FROM section_progress WHERE user_id = ? AND book_id = ?').all(userId, bookId)
    : db.prepare('SELECT * FROM section_progress WHERE user_id = ?').all(userId)
  const eRows = bookId
    ? db.prepare('SELECT book_id, day, count, correct FROM study_events WHERE user_id = ? AND book_id = ? ORDER BY day DESC LIMIT 90').all(userId, bookId)
    : db.prepare('SELECT book_id, day, count, correct FROM study_events WHERE user_id = ? ORDER BY day DESC LIMIT 180').all(userId)
  const mRows = bookId
    ? db.prepare('SELECT id, book_id, title, total, correct, score, duration_sec, detail_json, created_at FROM mock_exams WHERE user_id = ? AND book_id = ? ORDER BY created_at DESC LIMIT 50').all(userId, bookId)
    : db.prepare('SELECT id, book_id, title, total, correct, score, duration_sec, detail_json, created_at FROM mock_exams WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(userId)
  const prefRow = db.prepare('SELECT prefs_json FROM user_prefs WHERE user_id = ?').get(userId)

  const progress = {}
  for (const r of qRows) {
    progress[`${r.book_id}::${r.question_id}`] = {
      bookId: r.book_id,
      questionId: r.question_id,
      sectionId: r.section_id,
      attempts: r.attempts,
      correctCount: r.correct_count,
      wrongCount: r.wrong_count,
      streakCorrect: r.streak_correct,
      lastAnswer: r.last_answer,
      lastCorrect: Boolean(r.last_correct),
      inWrongbook: Boolean(r.in_wrongbook),
      favorited: Boolean(r.favorited),
      note: r.note,
      updatedAt: r.updated_at,
    }
  }
  const sections = {}
  for (const r of sRows) {
    sections[`${r.book_id}::${r.section_id}`] = {
      bookId: r.book_id,
      sectionId: r.section_id,
      mastered: Boolean(r.mastered),
      lastReadAt: r.last_read_at,
    }
  }
  const events = eRows.map((r) => ({ bookId: r.book_id, day: r.day, count: r.count, correct: r.correct }))
  const mocks = mRows.map((r) => ({
    id: r.id,
    bookId: r.book_id,
    title: r.title,
    total: r.total,
    correct: r.correct,
    score: r.score,
    durationSec: r.duration_sec,
    detail: JSON.parse(r.detail_json || '[]'),
    createdAt: r.created_at,
  }))
  const prefs = prefRow ? JSON.parse(prefRow.prefs_json || '{}') : {}
  return { progress, sections, events, mocks, prefs }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
    let p = url.pathname
    if (p.startsWith('/exam/api')) p = p.slice('/exam'.length)

    // ─── Health check ───
    if (p === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, runtime: 'node-ccb-exam', allowRegister: ALLOW_REGISTER })
    }

    // ─── Auth endpoints ───
    if (p === '/api/auth/login' && req.method === 'POST') {
      const ip = getClientIp(req)
      if (!checkLoginRate(ip)) return sendJson(res, 429, { error: '尝试次数过多，请 5 分钟后再试' })
      const body = await readJsonBody(req)
      const username = String(body.username || '').trim()
      const password = String(body.password || '')
      if (!username || !password) return sendJson(res, 400, { error: '请输入账号和密码' })
      const row = db.prepare('SELECT id, username, display_name, password_hash, role FROM users WHERE username = ?').get(username)
      if (!row || !verifyPassword(password, row.password_hash)) {
        return sendJson(res, 401, { error: '账号或密码不正确' })
      }
      resetLoginRate(ip)
      db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(Date.now(), row.id)
      createSession(row.id, res)
      return sendJson(res, 200, {
        user: { id: row.id, username: row.username, displayName: row.display_name, role: row.role },
      })
    }

    if (p === '/api/auth/register' && req.method === 'POST') {
      if (!ALLOW_REGISTER) return sendJson(res, 403, { error: '当前为内部学习空间，暂不开放自助注册，请联系管理员添加账号' })
      const body = await readJsonBody(req)
      const username = String(body.username || '').trim()
      const displayName = String(body.displayName || username).trim().slice(0, 24)
      const password = String(body.password || '')
      if (!/^[a-zA-Z0-9_\u4e00-\u9fff]{2,24}$/.test(username)) {
        return sendJson(res, 400, { error: '账号需为 2–24 位字母、数字或汉字' })
      }
      if (password.length < 6) return sendJson(res, 400, { error: '密码至少需要 6 位' })
      const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username)
      if (exists) return sendJson(res, 409, { error: '该账号已存在' })
      const info = db.prepare('INSERT INTO users (username, display_name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(username, displayName, hashPassword(password), 'user', Date.now())
      createSession(Number(info.lastInsertRowid), res)
      return sendJson(res, 200, {
        user: { id: Number(info.lastInsertRowid), username, displayName, role: 'user' },
      })
    }

    if (p === '/api/auth/logout' && req.method === 'POST') {
      clearSession(req, res)
      return sendJson(res, 200, { ok: true })
    }

    if (p === '/api/auth/me' && req.method === 'GET') {
      const user = getSessionUser(req)
      if (!user) return sendJson(res, 401, { error: '未登录' })
      return sendJson(res, 200, { user, allowRegister: ALLOW_REGISTER })
    }

    // ─── Require authentication for everything below ───
    const user = getSessionUser(req)
    if (!user) return sendJson(res, 401, { error: '请先登录' })

    if (p === '/api/auth/change-password' && req.method === 'POST') {
      const body = await readJsonBody(req)
      const oldPassword = String(body.oldPassword || '')
      const newPassword = String(body.newPassword || '')
      if (newPassword.length < 6) return sendJson(res, 400, { error: '新密码至少 6 位' })
      const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id)
      if (!row || !verifyPassword(oldPassword, row.password_hash)) {
        return sendJson(res, 400, { error: '原密码不正确' })
      }
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), user.id)
      return sendJson(res, 200, { ok: true })
    }

    // ─── Auth-protected textbook content ───
    if (p === '/api/content/books' && req.method === 'GET') {
      return sendJson(res, 200, { books: loadBookMetaList() })
    }

    const pageMatch = p.match(/^\/api\/content\/book\/([a-zA-Z0-9_-]{1,64})\/page\/(\d{1,4})\.webp$/)
    if (pageMatch && req.method === 'GET') {
      const bookId = pageMatch[1]
      const pageNum = Number(pageMatch[2])
      if (!Number.isInteger(pageNum) || pageNum < 1 || pageNum > 2000) {
        return sendJson(res, 400, { error: '无效的页码' })
      }
      const fname = `${String(pageNum).padStart(3, '0')}.webp`
      const imgPath = path.join(BOOKS_DIR, bookId, 'pages', fname)
      const resolved = path.resolve(imgPath)
      if (!resolved.startsWith(path.resolve(BOOKS_DIR) + path.sep) || !fs.existsSync(resolved)) {
        return sendJson(res, 404, { error: '未找到该页教材截图' })
      }
      const stat = fs.statSync(resolved)
      const etag = `"p-${bookId}-${pageNum}-${Math.floor(stat.mtimeMs)}-${stat.size}"`
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, { ETag: etag, 'Cache-Control': 'private, max-age=604800' })
        return res.end()
      }
      const buf = fs.readFileSync(resolved)
      res.writeHead(200, {
        'Content-Type': 'image/webp',
        'Content-Length': buf.length,
        'Cache-Control': 'private, max-age=604800',
        ETag: etag,
        'X-Content-Type-Options': 'nosniff',
      })
      return res.end(buf)
    }

    const textMatch = p.match(/^\/api\/content\/book\/([a-zA-Z0-9_-]{1,64})\/text$/)
    if (textMatch && req.method === 'GET') {
      const bookId = textMatch[1]
      const textPath = path.join(BOOKS_DIR, bookId, 'text.json')
      const resolved = path.resolve(textPath)
      if (!resolved.startsWith(path.resolve(BOOKS_DIR) + path.sep) || !fs.existsSync(resolved)) {
        return sendJson(res, 404, { error: '暂无该教材的重排原文' })
      }
      const stat = fs.statSync(resolved)
      let cached = bookTextCache.get(bookId)
      if (!cached || cached.mtimeMs !== stat.mtimeMs) {
        const raw = fs.readFileSync(resolved)
        const gz = zlib.gzipSync(raw, { level: 6 })
        cached = { mtimeMs: stat.mtimeMs, raw, gz }
        bookTextCache.set(bookId, cached)
      }
      const acceptEnc = String(req.headers['accept-encoding'] || '')
      const headers = {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
      }
      if (acceptEnc.includes('gzip')) {
        headers['Content-Encoding'] = 'gzip'
        res.writeHead(200, headers)
        return res.end(cached.gz)
      }
      res.writeHead(200, headers)
      return res.end(cached.raw)
    }

    if (p.startsWith('/api/content/book/') && req.method === 'GET') {
      const bookId = decodeURIComponent(p.slice('/api/content/book/'.length))
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(bookId)) return sendJson(res, 400, { error: '无效的教材编号' })
      loadBookMetaList()
      const cached = bookCache.get(bookId)
      if (!cached) return sendJson(res, 404, { error: '未找到该教材' })
      const acceptEnc = String(req.headers['accept-encoding'] || '')
      const headers = {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      }
      if (acceptEnc.includes('gzip')) {
        headers['Content-Encoding'] = 'gzip'
        res.writeHead(200, headers)
        return res.end(cached.gz)
      }
      res.writeHead(200, headers)
      return res.end(cached.raw)
    }

    // ─── Cloud progress sync ───
    if (p === '/api/sync/all' && req.method === 'GET') {
      const bookId = url.searchParams.get('bookId') || ''
      return sendJson(res, 200, getSyncBundle(user.id, bookId))
    }

    if (p === '/api/sync/attempt' && req.method === 'POST') {
      const b = await readJsonBody(req)
      const bookId = String(b.bookId || '').slice(0, 64)
      const questionId = String(b.questionId || '').slice(0, 64)
      const sectionId = String(b.sectionId || '').slice(0, 32)
      const answer = String(b.answer || '').slice(0, 32)
      const isCorrect = Boolean(b.isCorrect)
      const autoRemoveAfter = Number(b.autoRemoveAfter || 2)
      if (!bookId || !questionId) return sendJson(res, 400, { error: '缺少题目参数' })
      const now = Date.now()
      const cur = db.prepare('SELECT * FROM question_progress WHERE user_id = ? AND book_id = ? AND question_id = ?')
        .get(user.id, bookId, questionId)
      const attempts = (cur?.attempts || 0) + 1
      const correctCount = (cur?.correct_count || 0) + (isCorrect ? 1 : 0)
      const wrongCount = (cur?.wrong_count || 0) + (isCorrect ? 0 : 1)
      const streakCorrect = isCorrect ? (cur?.streak_correct || 0) + 1 : 0
      let inWrongbook = cur?.in_wrongbook ? 1 : 0
      if (!isCorrect) inWrongbook = 1
      else if (inWrongbook && autoRemoveAfter > 0 && streakCorrect >= autoRemoveAfter) inWrongbook = 0
      const favorited = cur?.favorited ? 1 : 0
      const note = cur?.note || ''
      db.prepare(`
        INSERT INTO question_progress (
          user_id, book_id, question_id, section_id, attempts, correct_count, wrong_count,
          streak_correct, last_answer, last_correct, in_wrongbook, favorited, note, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, book_id, question_id) DO UPDATE SET
          attempts = excluded.attempts,
          correct_count = excluded.correct_count,
          wrong_count = excluded.wrong_count,
          streak_correct = excluded.streak_correct,
          last_answer = excluded.last_answer,
          last_correct = excluded.last_correct,
          in_wrongbook = excluded.in_wrongbook,
          updated_at = excluded.updated_at
      `).run(user.id, bookId, questionId, sectionId, attempts, correctCount, wrongCount, streakCorrect, answer, isCorrect ? 1 : 0, inWrongbook, favorited, note, now)

      const day = String(b.day || todayStr()).slice(0, 10)
      db.prepare(`
        INSERT INTO study_events (user_id, book_id, day, count, correct) VALUES (?, ?, ?, 1, ?)
        ON CONFLICT(user_id, book_id, day) DO UPDATE SET
          count = count + 1,
          correct = correct + excluded.correct
      `).run(user.id, bookId, day, isCorrect ? 1 : 0)

      return sendJson(res, 200, {
        item: {
          bookId, questionId, sectionId, attempts, correctCount, wrongCount,
          streakCorrect, lastAnswer: answer, lastCorrect: isCorrect,
          inWrongbook: Boolean(inWrongbook), favorited: Boolean(favorited), note, updatedAt: now,
        },
        day,
      })
    }

    if (p === '/api/sync/favorite' && req.method === 'PUT') {
      const b = await readJsonBody(req)
      const bookId = String(b.bookId || '').slice(0, 64)
      const questionId = String(b.questionId || '').slice(0, 64)
      const sectionId = String(b.sectionId || '').slice(0, 32)
      const favorited = b.favorited ? 1 : 0
      const now = Date.now()
      db.prepare(`
        INSERT INTO question_progress (user_id, book_id, question_id, section_id, favorited, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, book_id, question_id) DO UPDATE SET favorited = excluded.favorited, updated_at = excluded.updated_at
      `).run(user.id, bookId, questionId, sectionId, favorited, now)
      return sendJson(res, 200, { ok: true, favorited: Boolean(favorited) })
    }

    if (p === '/api/sync/note' && req.method === 'PUT') {
      const b = await readJsonBody(req)
      const bookId = String(b.bookId || '').slice(0, 64)
      const questionId = String(b.questionId || '').slice(0, 64)
      const sectionId = String(b.sectionId || '').slice(0, 32)
      const note = String(b.note || '').slice(0, 2000)
      const now = Date.now()
      db.prepare(`
        INSERT INTO question_progress (user_id, book_id, question_id, section_id, note, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, book_id, question_id) DO UPDATE SET note = excluded.note, updated_at = excluded.updated_at
      `).run(user.id, bookId, questionId, sectionId, note, now)
      return sendJson(res, 200, { ok: true })
    }

    if (p === '/api/sync/wrong' && req.method === 'PUT') {
      const b = await readJsonBody(req)
      const bookId = String(b.bookId || '').slice(0, 64)
      const questionId = String(b.questionId || '').slice(0, 64)
      const inWrong = b.inWrongbook ? 1 : 0
      db.prepare('UPDATE question_progress SET in_wrongbook = ?, updated_at = ? WHERE user_id = ? AND book_id = ? AND question_id = ?')
        .run(inWrong, Date.now(), user.id, bookId, questionId)
      return sendJson(res, 200, { ok: true })
    }

    if (p === '/api/sync/section-status' && req.method === 'PUT') {
      const b = await readJsonBody(req)
      const bookId = String(b.bookId || '').slice(0, 64)
      const sectionId = String(b.sectionId || '').slice(0, 32)
      const mastered = b.mastered ? 1 : 0
      const now = Date.now()
      db.prepare(`
        INSERT INTO section_progress (user_id, book_id, section_id, mastered, last_read_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(user_id, book_id, section_id) DO UPDATE SET mastered = excluded.mastered, last_read_at = excluded.last_read_at
      `).run(user.id, bookId, sectionId, mastered, now)
      return sendJson(res, 200, { ok: true, mastered: Boolean(mastered) })
    }

    if (p === '/api/sync/mock' && req.method === 'POST') {
      const b = await readJsonBody(req)
      const bookId = String(b.bookId || '').slice(0, 64)
      const title = String(b.title || '全真模拟考试').slice(0, 64)
      const total = Math.max(0, Math.min(500, Number(b.total || 0)))
      const correct = Math.max(0, Math.min(total, Number(b.correct || 0)))
      const score = Number(b.score || 0)
      const durationSec = Math.max(0, Number(b.durationSec || 0))
      const detail = Array.isArray(b.detail) ? b.detail.slice(0, 200) : []
      const now = Date.now()
      const info = db.prepare(`
        INSERT INTO mock_exams (user_id, book_id, title, total, correct, score, duration_sec, detail_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(user.id, bookId, title, total, correct, score, durationSec, JSON.stringify(detail), now)
      return sendJson(res, 200, { id: Number(info.lastInsertRowid), createdAt: now })
    }

    if (p === '/api/sync/prefs' && req.method === 'PUT') {
      const b = await readJsonBody(req)
      const prefs = typeof b.prefs === 'object' && b.prefs ? b.prefs : {}
      db.prepare(`
        INSERT INTO user_prefs (user_id, prefs_json, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET prefs_json = excluded.prefs_json, updated_at = excluded.updated_at
      `).run(user.id, JSON.stringify(prefs), Date.now())
      return sendJson(res, 200, { ok: true })
    }

    if (p === '/api/sync/reset-book' && req.method === 'POST') {
      const b = await readJsonBody(req)
      const bookId = String(b.bookId || '').slice(0, 64)
      if (!bookId) return sendJson(res, 400, { error: '缺少教材编号' })
      db.prepare('DELETE FROM question_progress WHERE user_id = ? AND book_id = ?').run(user.id, bookId)
      db.prepare('DELETE FROM section_progress WHERE user_id = ? AND book_id = ?').run(user.id, bookId)
      db.prepare('DELETE FROM study_events WHERE user_id = ? AND book_id = ?').run(user.id, bookId)
      db.prepare('DELETE FROM mock_exams WHERE user_id = ? AND book_id = ?').run(user.id, bookId)
      return sendJson(res, 200, { ok: true })
    }

    // ─── Admin endpoints ───
    if (p === '/api/admin/users' && req.method === 'GET') {
      if (user.role !== 'admin') return sendJson(res, 403, { error: '仅管理员可访问' })
      const users = db.prepare('SELECT id, username, display_name AS displayName, role, created_at AS createdAt, last_login_at AS lastLoginAt FROM users ORDER BY id').all()
      return sendJson(res, 200, { users })
    }

    if (p === '/api/admin/users' && req.method === 'POST') {
      if (user.role !== 'admin') return sendJson(res, 403, { error: '仅管理员可访问' })
      const b = await readJsonBody(req)
      const username = String(b.username || '').trim()
      const displayName = String(b.displayName || username).trim().slice(0, 24)
      const password = String(b.password || '')
      if (!/^[a-zA-Z0-9_\u4e00-\u9fff]{2,24}$/.test(username)) {
        return sendJson(res, 400, { error: '账号需为 2–24 位字母、数字或汉字' })
      }
      if (password.length < 6) return sendJson(res, 400, { error: '密码至少 6 位' })
      if (db.prepare('SELECT id FROM users WHERE username = ?').get(username)) {
        return sendJson(res, 409, { error: '账号已存在' })
      }
      const info = db.prepare('INSERT INTO users (username, display_name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(username, displayName, hashPassword(password), 'user', Date.now())
      return sendJson(res, 200, { id: Number(info.lastInsertRowid), username, displayName, role: 'user' })
    }

    if (p.startsWith('/api/admin/users/') && req.method === 'DELETE') {
      if (user.role !== 'admin') return sendJson(res, 403, { error: '仅管理员可访问' })
      const id = Number(p.slice('/api/admin/users/'.length))
      if (!Number.isInteger(id) || id === user.id) return sendJson(res, 400, { error: '无法删除当前登录管理员' })
      db.prepare('DELETE FROM users WHERE id = ?').run(id)
      return sendJson(res, 200, { ok: true })
    }

    if (p === '/api/admin/books' && req.method === 'POST') {
      if (user.role !== 'admin') return sendJson(res, 403, { error: '仅管理员可导入教材' })
      const b = await readJsonBody(req, 15 * 1024 * 1024)
      const bookId = String(b.id || '').trim()
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(bookId)) return sendJson(res, 400, { error: '无效的教材编号 (id)' })
      if (!Array.isArray(b.sections) || !Array.isArray(b.questions) || !Array.isArray(b.parts)) {
        return sendJson(res, 400, { error: '教材 JSON 结构不完整（需包含 parts / sections / questions）' })
      }
      const target = path.join(BOOKS_DIR, `${bookId}.json`)
      const tmp = `${target}.tmp`
      fs.writeFileSync(tmp, JSON.stringify(b), { mode: 0o600 })
      fs.renameSync(tmp, target)
      bookCache.delete(bookId)
      loadBookMetaList()
      const aiCount = b.questions.filter((q) => q && q.source === 'ai').length
      return sendJson(res, 200, {
        ok: true,
        id: bookId,
        title: String(b.title || bookId),
        questionCount: b.questions.length,
        officialCount: b.questions.length - aiCount,
        aiCount,
      })
    }

    return sendJson(res, 404, { error: 'Not Found' })
  } catch (err) {
    if (err.message === 'PAYLOAD_TOO_LARGE') return sendJson(res, 413, { error: '请求体过大' })
    if (err.message === 'INVALID_JSON') return sendJson(res, 400, { error: 'JSON 格式错误' })
    console.error('[server error]', err)
    return sendJson(res, 500, { error: '服务器内部错误' })
  }
})

server.listen(PORT, HOST, () => {
  const books = loadBookMetaList()
  console.log(`[ccb-exam] Listening on http://${HOST}:${PORT} | books loaded: ${books.length} | allowRegister=${ALLOW_REGISTER}`)
})
