import { useState, type FormEvent } from 'react'
import { BookOpenCheck, Lock, Eye, EyeOff } from 'lucide-react'
import { api, ApiError } from '../api'
import type { UserInfo } from '../types'

export function LoginView({
  onLogin,
}: {
  onLogin: (user: UserInfo) => void
}) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!username.trim() || !password) {
      setError('请输入账号和密码')
      return
    }
    setError('')
    setLoading(true)
    try {
      const res = await api.login(username.trim(), password)
      onLogin(res.user)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '网络异常，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-[380px] animate-enter">
        <div className="flex flex-col items-center text-center mb-8">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4 shadow-sm"
            style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <BookOpenCheck size={28} strokeWidth={1.8} />
          </div>
          <h1 className="text-[24px] font-semibold tracking-tight">渠运备考</h1>
          <p className="mt-1.5 text-[14px]" style={{ color: 'var(--muted)' }}>
            建行专业技术职务等级考试 · 个人云端学习空间
          </p>
        </div>

        <form onSubmit={handleSubmit} className="card-surface p-6 space-y-4">
          <div>
            <label htmlFor="login-user" className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
              账号
            </label>
            <input
              id="login-user"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入账号"
              className="w-full h-11 px-3.5 rounded-xl text-[15px] outline-none transition"
              style={{
                background: 'var(--surface-subtle)',
                color: 'var(--ink)',
              }}
            />
          </div>

          <div>
            <label htmlFor="login-pass" className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
              密码
            </label>
            <div className="relative">
              <input
                id="login-pass"
                type={showPwd ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
                className="w-full h-11 pl-3.5 pr-11 rounded-xl text-[15px] outline-none transition"
                style={{
                  background: 'var(--surface-subtle)',
                  color: 'var(--ink)',
                }}
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? '隐藏密码' : '显示密码'}
                className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center cursor-pointer"
                style={{ color: 'var(--muted)' }}
              >
                {showPwd ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-[13px] px-3 py-2 rounded-lg" style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}>
              {error}
            </p>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full h-11 text-[15px] mt-1">
            {loading ? '正在登录…' : '登录并同步进度'}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-center gap-1.5 text-[12px]" style={{ color: 'var(--muted)' }}>
          <Lock size={13} />
          <span>教材属于内部资料，题库仅对已登录账号开放</span>
        </div>
      </div>
    </div>
  )
}
