import { useEffect, useState } from 'react'
import {
  AlertCircle,
  Bookmark,
  Download,
  KeyRound,
  LogOut,
  Moon,
  NotebookPen,
  Sun,
  Trash2,
  Trophy,
  Upload,
  UserPlus,
} from 'lucide-react'
import { api, ApiError } from '../api'
import type { BookData, MockExamRecord, Question, QuestionProgress, UserInfo, UserPrefs } from '../types'
import { formatDateTime, formatDuration, shortSectionTitle, typeLabel } from '../utils'

export function ProfilePage({
  user,
  book,
  progressMap,
  mocks,
  prefs,
  onUpdatePrefs,
  onPracticeList,
  onRemoveWrong,
  onResetBook,
  onLogout,
  onExportBackup,
  onBookUploaded,
}: {
  user: UserInfo
  book: BookData
  progressMap: Record<string, QuestionProgress>
  mocks: MockExamRecord[]
  prefs: UserPrefs
  onUpdatePrefs: (patch: Partial<UserPrefs>) => void
  onPracticeList: (title: string, qs: Question[]) => void
  onRemoveWrong: (qid: string) => void
  onResetBook: () => void
  onLogout: () => void
  onExportBackup: () => void
  onBookUploaded: (bookId: string) => void
}) {
  const [sub, setSub] = useState<'wrong' | 'fav' | 'note' | 'mock' | 'settings'>('wrong')
  const [oldPwd, setOldPwd] = useState('')
  const [newPwd, setNewPwd] = useState('')
  const [pwdMsg, setPwdMsg] = useState('')

  const [users, setUsers] = useState<Array<{ id: number; username: string; displayName: string; role: string }>>([])
  const [newUser, setNewUser] = useState('')
  const [newUserName, setNewUserName] = useState('')
  const [newUserPwd, setNewUserPwd] = useState('')
  const [userMsg, setUserMsg] = useState('')
  const [uploadMsg, setUploadMsg] = useState('')

  useEffect(() => {
    if (sub === 'settings' && user.role === 'admin') {
      api.listUsers().then((r) => setUsers(r.users)).catch(() => {})
    }
  }, [sub, user.role])

  const wrongQs = book.questions.filter((q) => progressMap[`${book.id}::${q.id}`]?.inWrongbook)
  const favQs = book.questions.filter((q) => progressMap[`${book.id}::${q.id}`]?.favorited)
  const noteQs = book.questions.filter((q) => Boolean(progressMap[`${book.id}::${q.id}`]?.note?.trim()))
  const bookMocks = mocks.filter((m) => m.bookId === book.id)

  const handleChangePwd = async () => {
    setPwdMsg('')
    try {
      await api.changePassword(oldPwd, newPwd)
      setOldPwd('')
      setNewPwd('')
      setPwdMsg('密码修改成功')
    } catch (e) {
      setPwdMsg(e instanceof ApiError ? e.message : '修改失败')
    }
  }

  const handleAddUser = async () => {
    setUserMsg('')
    try {
      await api.createUser(newUser.trim(), newUserName.trim() || newUser.trim(), newUserPwd)
      setNewUser('')
      setNewUserName('')
      setNewUserPwd('')
      setUserMsg('账号已创建')
      const r = await api.listUsers()
      setUsers(r.users)
    } catch (e) {
      setUserMsg(e instanceof ApiError ? e.message : '创建失败')
    }
  }

  return (
    <div className="space-y-5 animate-enter">
      {/* User header */}
      <div className="card-surface p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-11 h-11 rounded-full flex items-center justify-center font-semibold text-[16px] shrink-0"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {user.displayName.slice(0, 1)}
          </div>
          <div className="min-w-0">
            <div className="text-[16px] font-semibold truncate">{user.displayName}</div>
            <div className="text-[12px]" style={{ color: 'var(--muted)' }}>
              @{user.username} · 进度已实时云端同步
            </div>
          </div>
        </div>
        <button type="button" onClick={onLogout} className="btn-subtle h-9 px-3 text-[13px] flex items-center gap-1 shrink-0">
          <LogOut size={15} /> 退出
        </button>
      </div>

      {/* Tabs - sleek 5-col segmented bar, all visible on 390px */}
      <div className="grid grid-cols-5 gap-1 p-1 rounded-2xl" style={{ background: 'var(--surface-subtle)' }}>
        {[
          { k: 'wrong' as const, label: '错题', count: wrongQs.length, icon: AlertCircle },
          { k: 'fav' as const, label: '收藏', count: favQs.length, icon: Bookmark },
          { k: 'note' as const, label: '笔记', count: noteQs.length, icon: NotebookPen },
          { k: 'mock' as const, label: '成绩', count: bookMocks.length, icon: Trophy },
          { k: 'settings' as const, label: '设置', count: null, icon: KeyRound },
        ].map((t) => {
          const active = sub === t.k
          return (
            <button
              key={t.k}
              type="button"
              onClick={() => setSub(t.k)}
              className="h-10 rounded-xl text-[12.5px] font-medium flex flex-col items-center justify-center leading-tight cursor-pointer transition"
              style={{
                background: active ? 'var(--surface)' : 'transparent',
                color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
              }}
            >
              <span>{t.label}</span>
              {t.count !== null && <span className="text-[10.5px] tabular-nums opacity-75">{t.count}</span>}
            </button>
          )
        })}
      </div>

      {sub === 'wrong' && (
        <div className="space-y-3">
          {wrongQs.length > 0 && (
            <button
              type="button"
              onClick={() => onPracticeList('错题本重练', wrongQs)}
              className="btn-primary w-full h-11 text-[14px]"
            >
              一键重练全部错题（{wrongQs.length} 题）
            </button>
          )}
          <div className="space-y-2">
            {wrongQs.map((q) => {
              const sec = book.sections.find((s) => s.id === q.sectionId)
              const p = progressMap[`${book.id}::${q.id}`]
              return (
                <div key={q.id} className="card-surface p-4 flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onPracticeList('错题回顾', [q])}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="text-[11.5px] flex items-center gap-2 mb-1">
                      <span style={{ color: 'var(--bad)' }}>{typeLabel(q.type)}</span>
                      <span className="truncate" style={{ color: 'var(--muted)' }}>{sec ? shortSectionTitle(sec.title) : ''}</span>
                      {p && <span className="tabular-nums" style={{ color: 'var(--muted)' }}>错{p.wrongCount}次</span>}
                    </div>
                    <p className="text-[14px] leading-snug line-clamp-2">{q.stem}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveWrong(q.id)}
                    className="text-[12px] px-2 py-1 rounded-lg shrink-0 cursor-pointer"
                    style={{ background: 'var(--surface-subtle)', color: 'var(--muted)' }}
                  >
                    移出
                  </button>
                </div>
              )
            })}
            {wrongQs.length === 0 && (
              <p className="py-12 text-center text-[14px]" style={{ color: 'var(--muted)' }}>目前没有错题，保持得很好！</p>
            )}
          </div>
        </div>
      )}

      {sub === 'fav' && (
        <div className="space-y-3">
          {favQs.length > 0 && (
            <button
              type="button"
              onClick={() => onPracticeList('收藏夹重练', favQs)}
              className="btn-primary w-full h-11 text-[14px]"
            >
              重练全部收藏题（{favQs.length} 题）
            </button>
          )}
          <div className="space-y-2">
            {favQs.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => onPracticeList('收藏回顾', [q])}
                className="w-full card-surface p-4 text-left cursor-pointer hover:opacity-85"
              >
                <div className="text-[11.5px] mb-1" style={{ color: 'var(--warn)' }}>{typeLabel(q.type)} · p.{q.page}</div>
                <p className="text-[14px] leading-snug line-clamp-2">{q.stem}</p>
              </button>
            ))}
            {favQs.length === 0 && (
              <p className="py-12 text-center text-[14px]" style={{ color: 'var(--muted)' }}>刷题时点击收藏按钮即可收入这里</p>
            )}
          </div>
        </div>
      )}

      {sub === 'note' && (
        <div className="space-y-2.5">
          {noteQs.map((q) => {
            const note = progressMap[`${book.id}::${q.id}`]?.note || ''
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => onPracticeList('笔记回顾', [q])}
                className="w-full card-surface p-4 text-left space-y-2 cursor-pointer"
              >
                <p className="text-[13px] line-clamp-1" style={{ color: 'var(--muted)' }}>{q.stem}</p>
                <p className="text-[14px] leading-relaxed" style={{ color: 'var(--ink)' }}>{note}</p>
              </button>
            )
          })}
          {noteQs.length === 0 && (
            <p className="py-12 text-center text-[14px]" style={{ color: 'var(--muted)' }}>还没有写过题目笔记</p>
          )}
        </div>
      )}

      {sub === 'mock' && (
        <div className="space-y-2.5">
          {bookMocks.map((m) => (
            <div key={m.id} className="card-surface p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-[14.5px] font-semibold">{m.title}</div>
                <div className="text-[12px] mt-0.5 tabular-nums" style={{ color: 'var(--muted)' }}>
                  {formatDateTime(m.createdAt)} · 对 {m.correct}/{m.total} · 用时 {formatDuration(m.durationSec)}
                </div>
              </div>
              <div
                className="text-[20px] font-semibold tabular-nums"
                style={{ color: m.score >= 80 ? 'var(--ok)' : m.score >= 60 ? 'var(--warn)' : 'var(--bad)' }}
              >
                {m.score}分
              </div>
            </div>
          ))}
          {bookMocks.length === 0 && (
            <p className="py-12 text-center text-[14px]" style={{ color: 'var(--muted)' }}>还没有模拟考试记录</p>
          )}
        </div>
      )}

      {sub === 'settings' && (
        <div className="space-y-4">
          {/* Preferences */}
          <div className="card-surface p-5 space-y-4">
            <h3 className="text-[15px] font-semibold">阅读与刷题偏好</h3>

            <div className="flex items-center justify-between gap-3">
              <span className="text-[14px]">外观主题</span>
              <div className="flex items-center gap-1.5">
                {[
                  { k: 'light' as const, label: '浅色', icon: Sun },
                  { k: 'dark' as const, label: '深色', icon: Moon },
                ].map((it) => {
                  const Icon = it.icon
                  const active = (prefs.theme || 'light') === it.k
                  return (
                    <button
                      key={it.k}
                      type="button"
                      onClick={() => onUpdatePrefs({ theme: it.k })}
                      className="h-8 px-3 rounded-lg text-[13px] flex items-center gap-1 cursor-pointer"
                      style={{
                        background: active ? 'var(--accent)' : 'var(--surface-subtle)',
                        color: active ? 'var(--accent-ink)' : 'var(--ink)',
                      }}
                    >
                      <Icon size={14} /> {it.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-[14px]">字号大小</span>
              <div className="flex items-center gap-1.5">
                {(['sm', 'md', 'lg'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onUpdatePrefs({ fontSize: sz })}
                    className="h-8 px-3 rounded-lg text-[13px] cursor-pointer"
                    style={{
                      background: (prefs.fontSize || 'md') === sz ? 'var(--accent)' : 'var(--surface-subtle)',
                      color: (prefs.fontSize || 'md') === sz ? 'var(--accent-ink)' : 'var(--ink)',
                    }}
                  >
                    {sz === 'sm' ? '小' : sz === 'md' ? '中' : '大'}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-[14px]">答对后自动跳下一题</span>
              <input
                type="checkbox"
                checked={prefs.autoNext ?? true}
                onChange={(e) => onUpdatePrefs({ autoNext: e.target.checked })}
                className="w-4 h-4 accent-[#164a8a]"
              />
            </label>

            <div className="flex items-center justify-between gap-3">
              <span className="text-[14px]">错题连续答对几遍移出</span>
              <select
                value={prefs.autoRemoveWrongAfter ?? 2}
                onChange={(e) => onUpdatePrefs({ autoRemoveWrongAfter: Number(e.target.value) })}
                className="h-8 px-2.5 rounded-lg text-[13px] outline-none"
                style={{ background: 'var(--surface-subtle)', color: 'var(--ink)' }}
              >
                <option value={1}>1 遍</option>
                <option value={2}>2 遍</option>
                <option value={3}>3 遍</option>
                <option value={0}>不自动移出</option>
              </select>
            </div>
          </div>

          {/* Change password */}
          <div className="card-surface p-5 space-y-3">
            <h3 className="text-[15px] font-semibold">修改登录密码</h3>
            <input
              type="password"
              value={oldPwd}
              onChange={(e) => setOldPwd(e.target.value)}
              placeholder="当前密码"
              className="w-full h-10 px-3 rounded-xl text-[14px] outline-none"
              style={{ background: 'var(--surface-subtle)', color: 'var(--ink)' }}
            />
            <input
              type="password"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              placeholder="新密码（至少 6 位）"
              className="w-full h-10 px-3 rounded-xl text-[14px] outline-none"
              style={{ background: 'var(--surface-subtle)', color: 'var(--ink)' }}
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px]" style={{ color: pwdMsg.includes('成功') ? 'var(--ok)' : 'var(--bad)' }}>{pwdMsg}</span>
              <button type="button" onClick={handleChangePwd} className="btn-primary h-9 px-4 text-[13px]">保存新密码</button>
            </div>
          </div>

          {/* Admin user management */}
          {user.role === 'admin' && (
            <div className="card-surface p-5 space-y-3">
              <h3 className="text-[15px] font-semibold flex items-center gap-1.5">
                <UserPlus size={16} /> 账号管理（仅管理员可见）
              </h3>
              <div className="space-y-2">
                {users.map((u) => (
                  <div key={u.id} className="flex items-center justify-between text-[13.5px] py-1.5 hairline-b">
                    <span>{u.displayName} <span style={{ color: 'var(--muted)' }}>@{u.username}</span></span>
                    {u.id !== user.id && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteUser(u.id)
                          setUsers((prev) => prev.filter((x) => x.id !== u.id))
                        }}
                        className="text-[12px] cursor-pointer"
                        style={{ color: 'var(--bad)' }}
                      >
                        删除
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <input
                  value={newUser}
                  onChange={(e) => setNewUser(e.target.value)}
                  placeholder="新账号"
                  className="h-9 px-3 rounded-xl text-[13px] outline-none"
                  style={{ background: 'var(--surface-subtle)', color: 'var(--ink)' }}
                />
                <input
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="昵称"
                  className="h-9 px-3 rounded-xl text-[13px] outline-none"
                  style={{ background: 'var(--surface-subtle)', color: 'var(--ink)' }}
                />
              </div>
              <input
                type="password"
                value={newUserPwd}
                onChange={(e) => setNewUserPwd(e.target.value)}
                placeholder="初始密码（至少 6 位）"
                className="w-full h-9 px-3 rounded-xl text-[13px] outline-none"
                style={{ background: 'var(--surface-subtle)', color: 'var(--ink)' }}
              />
              <div className="flex items-center justify-between">
                <span className="text-[12px]" style={{ color: userMsg.includes('已') ? 'var(--ok)' : 'var(--bad)' }}>{userMsg}</span>
                <button type="button" onClick={handleAddUser} className="btn-subtle h-9 px-3.5 text-[13px]">添加账号</button>
              </div>
            </div>
          )}

          {/* Admin book uploader (future PDFs) */}
          {user.role === 'admin' && (
            <div className="card-surface p-5 space-y-2.5">
              <h3 className="text-[15px] font-semibold flex items-center gap-1.5">
                <Upload size={16} /> 导入新教材数据包（管理员）
              </h3>
              <p className="text-[12.5px]" style={{ color: 'var(--muted)' }}>
                后续新增其他考试 PDF 教材后，直接在此上传生成的教材 JSON 文件，无需重新部署服务器。
              </p>
              <label className="btn-subtle h-10 px-4 text-[13.5px] inline-flex items-center gap-1.5 cursor-pointer">
                <Upload size={15} /> 选择教材 JSON 文件
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (!file) return
                    setUploadMsg('正在上传…')
                    try {
                      const text = await file.text()
                      const parsed = JSON.parse(text)
                      const res = await api.uploadBook(parsed)
                      setUploadMsg(`已导入「${res.title}」（${res.questionCount} 题）`)
                      onBookUploaded(res.id)
                    } catch (err) {
                      setUploadMsg(err instanceof ApiError ? err.message : '导入失败，请检查文件格式')
                    }
                  }}
                />
              </label>
              {uploadMsg && (
                <p className="text-[12.5px]" style={{ color: uploadMsg.includes('已导入') ? 'var(--ok)' : 'var(--muted)' }}>
                  {uploadMsg}
                </p>
              )}
            </div>
          )}

          {/* Backup & reset */}
          <div className="card-surface p-5 flex flex-wrap gap-2.5">
            <button type="button" onClick={onExportBackup} className="btn-subtle h-9 px-3.5 text-[13px] flex items-center gap-1.5">
              <Download size={15} /> 导出学习记录 JSON
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('确定清空本书所有做题进度、错题和模拟成绩吗？此操作不可撤销。')) {
                  onResetBook()
                }
              }}
              className="h-9 px-3.5 rounded-xl text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}
            >
              <Trash2 size={15} /> 重置本书进度
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
