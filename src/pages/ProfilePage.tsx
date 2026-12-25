import { useEffect, useState } from 'react'
import { Download, LogOut, Moon, Sun, Trash2, Upload, UserPlus } from 'lucide-react'
import { api, ApiError } from '../api'
import type { BookData, MockExamRecord, Question, QuestionProgress, UserInfo, UserPrefs } from '../types'
import { formatDateTime, formatDuration, isAiQuestion, shortSectionTitle, typeLabel } from '../utils'

export function ProfilePage({
  user,
  book,
  progressMap,
  mocks,
  prefs,
  soundOn,
  dailyGoal,
  onToggleSound,
  onChangeDailyGoal,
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
  soundOn: boolean
  dailyGoal: number
  onToggleSound: () => void
  onChangeDailyGoal: (goal: number) => void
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
    <div className="space-y-6 animate-enter">
      {/* Open profile header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center font-semibold text-[18px] shrink-0"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {user.displayName.slice(0, 1)}
          </div>
          <div className="min-w-0">
            <div className="text-[19px] font-semibold truncate">{user.displayName}</div>
            <div className="text-[12.5px]" style={{ color: 'var(--muted)' }}>
              @{user.username} · 云端实时同步
            </div>
          </div>
        </div>
        <button type="button" onClick={onLogout} className="btn-subtle h-9 px-3.5 text-[13px] flex items-center gap-1 shrink-0">
          <LogOut size={14} /> 退出
        </button>
      </div>

      {/* 5-col clean underline tabs */}
      <div className="grid grid-cols-5 hairline-b">
        {[
          { k: 'wrong' as const, label: '错题', count: wrongQs.length },
          { k: 'fav' as const, label: '收藏', count: favQs.length },
          { k: 'note' as const, label: '笔记', count: noteQs.length },
          { k: 'mock' as const, label: '成绩', count: bookMocks.length },
          { k: 'settings' as const, label: '设置', count: null },
        ].map((t) => (
          <button
            key={t.k}
            type="button"
            aria-selected={sub === t.k}
            onClick={() => setSub(t.k)}
            className="u-tab text-center tabular-nums"
          >
            {t.label}{t.count !== null && t.count > 0 ? ` ${t.count}` : ''}
          </button>
        ))}
      </div>

      {sub === 'wrong' && (
        <div className="space-y-4">
          {wrongQs.length > 0 && (
            <button
              type="button"
              onClick={() => onPracticeList('错题本重练', wrongQs)}
              className="btn-primary w-full sm:w-auto px-6 h-11 text-[14px]"
            >
              一键重练全部错题（{wrongQs.length} 题）
            </button>
          )}
          <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
            {wrongQs.map((q) => {
              const sec = book.sections.find((s) => s.id === q.sectionId)
              const p = progressMap[`${book.id}::${q.id}`]
              return (
                <div key={q.id} className="py-4 flex items-start justify-between gap-3" style={{ borderColor: 'var(--line)' }}>
                  <button
                    type="button"
                    onClick={() => onPracticeList('错题回顾', [q])}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="text-[12px] flex items-center gap-2 mb-1">
                      {isAiQuestion(q) && <span className="font-bold" style={{ color: 'var(--violet)' }}>预测</span>}
                      <span className="font-medium" style={{ color: 'var(--bad)' }}>{typeLabel(q.type)}</span>
                      <span className="truncate" style={{ color: 'var(--muted)' }}>{sec ? shortSectionTitle(sec.title) : ''}</span>
                      {p && <span className="tabular-nums" style={{ color: 'var(--muted)' }}>错{p.wrongCount}次</span>}
                    </div>
                    <p className="text-[14.5px] leading-snug line-clamp-2">{q.stem}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveWrong(q.id)}
                    className="btn-subtle text-[12px] px-3 h-8 shrink-0"
                  >
                    移出
                  </button>
                </div>
              )
            })}
            {wrongQs.length === 0 && (
              <p className="py-14 text-center text-[14px]" style={{ color: 'var(--muted)' }}>目前没有错题，保持得很好</p>
            )}
          </div>
        </div>
      )}

      {sub === 'fav' && (
        <div className="space-y-4">
          {favQs.length > 0 && (
            <button
              type="button"
              onClick={() => onPracticeList('收藏夹重练', favQs)}
              className="btn-primary w-full sm:w-auto px-6 h-11 text-[14px]"
            >
              重练全部收藏题（{favQs.length} 题）
            </button>
          )}
          <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
            {favQs.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => onPracticeList('收藏回顾', [q])}
                className="w-full py-4 text-left cursor-pointer hover:opacity-75"
                style={{ borderColor: 'var(--line)' }}
              >
                <div className="text-[12px] mb-1 font-medium flex items-center gap-2" style={{ color: 'var(--warn)' }}>
                  {isAiQuestion(q) && <span className="font-bold" style={{ color: 'var(--violet)' }}>预测</span>}
                  <span>{typeLabel(q.type)} · p.{q.page}</span>
                </div>
                <p className="text-[14.5px] leading-snug line-clamp-2">{q.stem}</p>
              </button>
            ))}
            {favQs.length === 0 && (
              <p className="py-14 text-center text-[14px]" style={{ color: 'var(--muted)' }}>刷题时点击收藏即可收入这里</p>
            )}
          </div>
        </div>
      )}

      {sub === 'note' && (
        <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
          {noteQs.map((q) => {
            const note = progressMap[`${book.id}::${q.id}`]?.note || ''
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => onPracticeList('笔记回顾', [q])}
                className="w-full py-4 text-left space-y-1.5 cursor-pointer"
                style={{ borderColor: 'var(--line)' }}
              >
                <p className="text-[12.5px] line-clamp-1" style={{ color: 'var(--muted)' }}>{q.stem}</p>
                <p className="text-[14.5px] leading-relaxed" style={{ color: 'var(--ink)' }}>{note}</p>
              </button>
            )
          })}
          {noteQs.length === 0 && (
            <p className="py-14 text-center text-[14px]" style={{ color: 'var(--muted)' }}>还没有写过题目笔记</p>
          )}
        </div>
      )}

      {sub === 'mock' && (
        <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
          {bookMocks.map((m) => (
            <div key={m.id} className="py-4 flex items-center justify-between gap-3" style={{ borderColor: 'var(--line)' }}>
              <div>
                <div className="text-[15px] font-semibold">{m.title}</div>
                <div className="text-[12.5px] mt-0.5 tabular-nums" style={{ color: 'var(--muted)' }}>
                  {formatDateTime(m.createdAt)} · 对 {m.correct}/{m.total} · 用时 {formatDuration(m.durationSec)}
                </div>
              </div>
              <div
                className="text-[22px] font-semibold tabular-nums"
                style={{ color: m.score >= 80 ? 'var(--ok)' : m.score >= 60 ? 'var(--warn)' : 'var(--bad)' }}
              >
                {m.score}分
              </div>
            </div>
          ))}
          {bookMocks.length === 0 && (
            <p className="py-14 text-center text-[14px]" style={{ color: 'var(--muted)' }}>还没有模拟考试记录</p>
          )}
        </div>
      )}

      {sub === 'settings' && (
        <div className="space-y-8">
          {/* Preferences */}
          <section className="space-y-1">
            <h3 className="text-[13px] font-semibold pb-2" style={{ color: 'var(--muted)' }}>阅读与刷题偏好</h3>
            <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
              <div className="py-3.5 flex items-center justify-between gap-3">
                <span className="text-[14.5px]">外观主题</span>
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
                        className="h-8 px-3.5 rounded-full text-[13px] flex items-center gap-1 cursor-pointer"
                        style={{
                          background: active ? 'var(--accent)' : 'var(--surface-subtle)',
                          color: active ? 'var(--accent-ink)' : 'var(--ink)',
                        }}
                      >
                        <Icon size={13.5} /> {it.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-3">
                <span className="text-[14.5px]">字号大小</span>
                <div className="flex items-center gap-1.5">
                  {(['sm', 'md', 'lg'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onUpdatePrefs({ fontSize: sz })}
                      className="h-8 px-3.5 rounded-full text-[13px] cursor-pointer"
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

              <div className="py-3.5 flex items-center justify-between gap-3">
                <span className="text-[14.5px]">每日刷题小目标</span>
                <div className="flex items-center gap-1.5">
                  {[10, 20, 30, 50].map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => onChangeDailyGoal(g)}
                      className="h-8 px-3 rounded-full text-[12.5px] font-medium tabular-nums cursor-pointer"
                      style={{
                        background: dailyGoal === g ? 'var(--accent)' : 'var(--surface-subtle)',
                        color: dailyGoal === g ? 'var(--accent-ink)' : 'var(--ink)',
                      }}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <label className="py-3.5 flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-[14.5px]">答题与翻卡提示音效</span>
                <input
                  type="checkbox"
                  checked={soundOn}
                  onChange={onToggleSound}
                  className="w-4 h-4 accent-[#2155cd]"
                />
              </label>

              <label className="py-3.5 flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-[14.5px]">答完自动展开逐项解析与知识点</span>
                <input
                  type="checkbox"
                  checked={prefs.showExplainAfterAnswer ?? true}
                  onChange={(e) => onUpdatePrefs({ showExplainAfterAnswer: e.target.checked })}
                  className="w-4 h-4 accent-[#2155cd]"
                />
              </label>

              <div className="py-3.5 flex items-center justify-between gap-3">
                <span className="text-[14.5px]">错题连续答对几遍移出</span>
                <select
                  value={prefs.autoRemoveWrongAfter ?? 2}
                  onChange={(e) => onUpdatePrefs({ autoRemoveWrongAfter: Number(e.target.value) })}
                  className="clean-input h-8 px-3 text-[13px] cursor-pointer"
                >
                  <option value={1}>1 遍</option>
                  <option value={2}>2 遍</option>
                  <option value={3}>3 遍</option>
                  <option value={0}>不自动移出</option>
                </select>
              </div>
            </div>
          </section>

          {/* Change password */}
          <section className="space-y-3">
            <h3 className="text-[13px] font-semibold" style={{ color: 'var(--muted)' }}>修改登录密码</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="password"
                value={oldPwd}
                onChange={(e) => setOldPwd(e.target.value)}
                placeholder="当前密码"
                className="clean-input h-10 px-3.5 text-[14px]"
              />
              <input
                type="password"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                placeholder="新密码（至少 6 位）"
                className="clean-input h-10 px-3.5 text-[14px]"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px]" style={{ color: pwdMsg.includes('成功') ? 'var(--ok)' : 'var(--bad)' }}>{pwdMsg}</span>
              <button type="button" onClick={handleChangePwd} className="btn-primary h-9 px-5 text-[13px]">保存新密码</button>
            </div>
          </section>

          {/* Admin user management */}
          {user.role === 'admin' && (
            <section className="space-y-3 pt-4 hairline-t">
              <h3 className="text-[13px] font-semibold flex items-center gap-1.5" style={{ color: 'var(--muted)' }}>
                <UserPlus size={14} /> 账号管理（仅管理员）
              </h3>
              <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                {users.map((u) => (
                  <div key={u.id} className="flex items-center justify-between text-[14px] py-2.5">
                    <span>{u.displayName} <span style={{ color: 'var(--muted)' }}>@{u.username}</span></span>
                    {u.id !== user.id && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteUser(u.id)
                          setUsers((prev) => prev.filter((x) => x.id !== u.id))
                        }}
                        className="text-[12.5px] cursor-pointer"
                        style={{ color: 'var(--bad)' }}
                      >
                        删除
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                <input value={newUser} onChange={(e) => setNewUser(e.target.value)} placeholder="新账号" className="clean-input h-9 px-3 text-[13px]" />
                <input value={newUserName} onChange={(e) => setNewUserName(e.target.value)} placeholder="昵称" className="clean-input h-9 px-3 text-[13px]" />
                <input type="password" value={newUserPwd} onChange={(e) => setNewUserPwd(e.target.value)} placeholder="初始密码" className="clean-input col-span-2 sm:col-span-1 h-9 px-3 text-[13px]" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[12.5px]" style={{ color: userMsg.includes('已') ? 'var(--ok)' : 'var(--bad)' }}>{userMsg}</span>
                <button type="button" onClick={handleAddUser} className="btn-subtle h-9 px-4 text-[13px]">添加账号</button>
              </div>
            </section>
          )}

          {/* Admin book uploader */}
          {user.role === 'admin' && (
            <section className="space-y-2.5 pt-4 hairline-t">
              <h3 className="text-[13px] font-semibold flex items-center gap-1.5" style={{ color: 'var(--muted)' }}>
                <Upload size={14} /> 导入新教材数据包（管理员）
              </h3>
              <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
                后续新增其他考试 PDF 教材后，直接在此上传生成的教材 JSON 文件，无需重新部署。
              </p>
              <label className="btn-subtle h-10 px-4 text-[13.5px] inline-flex items-center gap-1.5 cursor-pointer">
                <Upload size={14} /> 选择教材 JSON 文件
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
                      const parsed = JSON.parse(await file.text())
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
            </section>
          )}

          {/* Backup & reset */}
          <section className="pt-4 hairline-t flex flex-wrap gap-2.5">
            <button type="button" onClick={onExportBackup} className="btn-subtle h-9 px-4 text-[13px] flex items-center gap-1.5">
              <Download size={14} /> 导出学习记录 JSON
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('确定清空本书所有做题进度、错题和模拟成绩吗？此操作不可撤销。')) {
                  onResetBook()
                }
              }}
              className="h-9 px-4 rounded-full text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}
            >
              <Trash2 size={14} /> 重置本书进度
            </button>
          </section>
        </div>
      )}
    </div>
  )
}
