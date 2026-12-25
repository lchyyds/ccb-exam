import { useState, type FormEvent } from 'react'
import { BookOpenCheck, Eye, EyeOff, Lock } from 'lucide-react'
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
    <div className="min-h-dvh flex flex-col items-center justify-center px-6 py-12">
      <div className="w-full max-w-[340px] animate-enter">
        <div className="mb-10 text-center">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-5"
            style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <BookOpenCheck size={23} strokeWidth={1.9} />
          </div>
          <h1 className="text-[28px] font-semibold tracking-[-0.025em]">渠运备考</h1>
          <p className="mt-2 text-[14px]" style={{ color: 'var(--muted)' }}>
            建行专业技术职务等级考试 · 云端学习空间
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="login-user" className="block text-[12.5px] font-medium mb-1.5" style={{ color: 'var(--muted)' }}>
              账号
            </label>
            <input
              id="login-user"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="输入账号"
              className="clean-input w-full h-12 px-4 text-[15px]"
            />
          </div>

          <div>
            <label htmlFor="login-pass" className="block text-[12.5px] font-medium mb-1.5" style={{ color: 'var(--muted)' }}>
              密码
            </label>
            <div className="relative">
              <input
                id="login-pass"
                type={showPwd ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="输入密码"
                className="clean-input w-full h-12 pl-4 pr-11 text-[15px]"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? '隐藏密码' : '显示密码'}
                className="absolute right-0 top-0 h-12 w-11 flex items-center justify-center cursor-pointer"
                style={{ color: 'var(--muted)' }}
              >
                {showPwd ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-[13px] px-3 py-2 editorial-callout-bad" style={{ color: 'var(--bad)' }}>
              {error}
            </p>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full h-12 text-[15px] mt-2">
            {loading ? '正在登录…' : '登录并同步进度'}
          </button>
        </form>

        <div className="mt-8 flex items-center justify-center gap-1.5 text-[12px]" style={{ color: 'var(--muted)' }}>
          <Lock size={12.5} />
          <span>内部教材仅限已登录账号访问</span>
        </div>
      </div>
    </div>
  )
}
