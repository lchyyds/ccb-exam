import type {
  BookData,
  BookMeta,
  BookTextData,
  MockExamRecord,
  QuestionProgress,
  SyncBundle,
  UserInfo,
  UserPrefs,
} from './types'

const BASE = '/exam/api'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function req<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: opts.method || 'GET',
    credentials: 'include',
    headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  const text = await res.text()
  let data: unknown = {}
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    data = {}
  }
  if (!res.ok) {
    const msg = (data as { error?: string })?.error || `请求失败 (${res.status})`
    throw new ApiError(res.status, msg)
  }
  return data as T
}

export const api = {
  me: () => req<{ user: UserInfo; allowRegister: boolean }>('/auth/me'),
  login: (username: string, password: string) =>
    req<{ user: UserInfo }>('/auth/login', { method: 'POST', body: { username, password } }),
  register: (username: string, displayName: string, password: string) =>
    req<{ user: UserInfo }>('/auth/register', { method: 'POST', body: { username, displayName, password } }),
  logout: () => req<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  changePassword: (oldPassword: string, newPassword: string) =>
    req<{ ok: boolean }>('/auth/change-password', { method: 'POST', body: { oldPassword, newPassword } }),

  listBooks: () => req<{ books: BookMeta[] }>('/content/books'),
  getBook: (bookId: string) => req<BookData>(`/content/book/${encodeURIComponent(bookId)}`),
  getBookText: (bookId: string) => req<BookTextData>(`/content/book/${encodeURIComponent(bookId)}/text`),
  bookPageUrl: (bookId: string, page: number) => `${BASE}/content/book/${encodeURIComponent(bookId)}/page/${page}.webp`,

  syncAll: (bookId?: string) => req<SyncBundle>(`/sync/all${bookId ? `?bookId=${encodeURIComponent(bookId)}` : ''}`),
  recordAttempt: (payload: {
    bookId: string
    questionId: string
    sectionId: string
    answer: string
    isCorrect: boolean
    autoRemoveAfter: number
    day: string
  }) => req<{ item: QuestionProgress; day: string }>('/sync/attempt', { method: 'POST', body: payload }),
  setFavorite: (bookId: string, questionId: string, sectionId: string, favorited: boolean) =>
    req<{ ok: boolean }>('/sync/favorite', { method: 'PUT', body: { bookId, questionId, sectionId, favorited } }),
  setNote: (bookId: string, questionId: string, sectionId: string, note: string) =>
    req<{ ok: boolean }>('/sync/note', { method: 'PUT', body: { bookId, questionId, sectionId, note } }),
  setWrong: (bookId: string, questionId: string, inWrongbook: boolean) =>
    req<{ ok: boolean }>('/sync/wrong', { method: 'PUT', body: { bookId, questionId, inWrongbook } }),
  setSectionStatus: (bookId: string, sectionId: string, mastered: boolean) =>
    req<{ ok: boolean }>('/sync/section-status', { method: 'PUT', body: { bookId, sectionId, mastered } }),
  saveMock: (payload: {
    bookId: string
    title: string
    total: number
    correct: number
    score: number
    durationSec: number
    detail: MockExamRecord['detail']
  }) => req<{ id: number; createdAt: number }>('/sync/mock', { method: 'POST', body: payload }),
  savePrefs: (prefs: UserPrefs) => req<{ ok: boolean }>('/sync/prefs', { method: 'PUT', body: { prefs } }),
  resetBook: (bookId: string) => req<{ ok: boolean }>('/sync/reset-book', { method: 'POST', body: { bookId } }),

  listUsers: () =>
    req<{ users: Array<{ id: number; username: string; displayName: string; role: string; createdAt: number; lastLoginAt: number | null }> }>('/admin/users'),
  createUser: (username: string, displayName: string, password: string) =>
    req<{ id: number; username: string; displayName: string; role: string }>('/admin/users', { method: 'POST', body: { username, displayName, password } }),
  deleteUser: (id: number) => req<{ ok: boolean }>(`/admin/users/${id}`, { method: 'DELETE' }),
  uploadBook: (book: unknown) =>
    req<{ ok: boolean; id: string; title: string; questionCount: number }>('/admin/books', { method: 'POST', body: book }),
}
