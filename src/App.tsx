import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Home, Layers, Sparkles, User } from 'lucide-react'
import { api, ApiError } from './api'
import type {
  BookData,
  BookMeta,
  MockExamRecord,
  Question,
  QuestionProgress,
  SectionData,
  SectionProgress,
  StudyEvent,
  UserInfo,
  UserPrefs,
} from './types'
import { shuffle, todayKey } from './utils'
import { LoginView } from './components/LoginView'
import { QuizPlayer, type QuizSessionConfig } from './components/QuizPlayer'
import { HomePage } from './pages/HomePage'
import { PracticePage } from './pages/PracticePage'
import { PointsPage } from './pages/PointsPage'
import { MemoryPage } from './pages/MemoryPage'
import { ProfilePage } from './pages/ProfilePage'

type TabKey = 'home' | 'practice' | 'points' | 'memory' | 'profile'

export function App() {
  const [authReady, setAuthReady] = useState(false)
  const [user, setUser] = useState<UserInfo | null>(null)
  const [books, setBooks] = useState<BookMeta[]>([])
  const [book, setBook] = useState<BookData | null>(null)
  const [loadErr, setLoadErr] = useState('')

  const [progressMap, setProgressMap] = useState<Record<string, QuestionProgress>>({})
  const [sectionProgress, setSectionProgress] = useState<Record<string, SectionProgress>>({})
  const [events, setEvents] = useState<StudyEvent[]>([])
  const [mocks, setMocks] = useState<MockExamRecord[]>([])
  const [prefs, setPrefs] = useState<UserPrefs>({
    theme: 'light',
    fontSize: 'md',
    autoNext: true,
    autoRemoveWrongAfter: 2,
    showExplainAfterAnswer: true,
  })

  const readInitialTab = (): TabKey => {
    const h = window.location.hash.replace('#', '') as TabKey
    return (['home', 'practice', 'points', 'memory', 'profile'] as TabKey[]).includes(h) ? h : 'home'
  }
  const [tab, setTabState] = useState<TabKey>(readInitialTab)
  const setTab = (next: TabKey) => {
    setTabState(next)
    if (window.location.hash !== `#${next}`) {
      window.history.replaceState(null, '', `#${next}`)
    }
  }
  const [focusSectionId, setFocusSectionId] = useState<string | null>(null)
  const [quiz, setQuiz] = useState<QuizSessionConfig | null>(null)

  // Apply theme & font scale on document root
  useEffect(() => {
    const root = document.documentElement
    const theme = prefs.theme || 'light'
    root.classList.toggle('dark', theme === 'dark')
    root.classList.remove('font-scale-sm', 'font-scale-md', 'font-scale-lg')
    root.classList.add(`font-scale-${prefs.fontSize || 'md'}`)
  }, [prefs.theme, prefs.fontSize])

  const loadWorkspace = async (preferredBookId?: string) => {
    setLoadErr('')
    try {
      const [booksRes, sync] = await Promise.all([api.listBooks(), api.syncAll()])
      setBooks(booksRes.books)
      setProgressMap(sync.progress || {})
      setSectionProgress(sync.sections || {})
      setEvents(sync.events || [])
      setMocks(sync.mocks || [])
      const mergedPrefs: UserPrefs = {
        theme: 'light',
        fontSize: 'md',
        autoNext: true,
        autoRemoveWrongAfter: 2,
        showExplainAfterAnswer: true,
        ...(sync.prefs || {}),
      }
      setPrefs(mergedPrefs)
      const targetId =
        preferredBookId ||
        (mergedPrefs.activeBookId && booksRes.books.some((b) => b.id === mergedPrefs.activeBookId)
          ? mergedPrefs.activeBookId
          : booksRes.books[0]?.id)
      if (targetId) {
        const bData = await api.getBook(targetId)
        setBook(bData)
      }
    } catch (e) {
      setLoadErr(e instanceof ApiError ? e.message : '加载教材失败，请检查网络连接')
    }
  }

  useEffect(() => {
    api
      .me()
      .then(async (res) => {
        setUser(res.user)
        await loadWorkspace()
      })
      .catch(() => {
        setUser(null)
      })
      .finally(() => setAuthReady(true))
  }, [])

  const sectionMap = useMemo(() => {
    const m = new Map<string, SectionData>()
    if (book) book.sections.forEach((s) => m.set(s.id, s))
    return m
  }, [book])

  const handleLogin = async (u: UserInfo) => {
    setUser(u)
    await loadWorkspace()
  }

  const handleLogout = async () => {
    await api.logout().catch(() => {})
    setUser(null)
    setBook(null)
    setQuiz(null)
    setTab('home')
  }

  const handleUpdatePrefs = (patch: Partial<UserPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch }
      api.savePrefs(next).catch(() => {})
      return next
    })
  }

  const handleSelectBook = async (id: string) => {
    const bData = await api.getBook(id)
    setBook(bData)
    setFocusSectionId(null)
    handleUpdatePrefs({ activeBookId: id })
  }

  const handleAnswer = (q: Question, ans: string, isCorrect: boolean) => {
    if (!book) return
    const key = `${book.id}::${q.id}`
    const day = todayKey()
    const autoRemoveAfter = prefs.autoRemoveWrongAfter ?? 2

    // Optimistic local update
    setProgressMap((prev) => {
      const cur = prev[key]
      const attempts = (cur?.attempts || 0) + 1
      const correctCount = (cur?.correctCount || 0) + (isCorrect ? 1 : 0)
      const wrongCount = (cur?.wrongCount || 0) + (isCorrect ? 0 : 1)
      const streakCorrect = isCorrect ? (cur?.streakCorrect || 0) + 1 : 0
      let inWrongbook = Boolean(cur?.inWrongbook)
      if (!isCorrect) inWrongbook = true
      else if (inWrongbook && autoRemoveAfter > 0 && streakCorrect >= autoRemoveAfter) inWrongbook = false
      return {
        ...prev,
        [key]: {
          bookId: book.id,
          questionId: q.id,
          sectionId: q.sectionId,
          attempts,
          correctCount,
          wrongCount,
          streakCorrect,
          lastAnswer: ans,
          lastCorrect: isCorrect,
          inWrongbook,
          favorited: Boolean(cur?.favorited),
          note: cur?.note || '',
          updatedAt: Date.now(),
        },
      }
    })
    setEvents((prev) => {
      const idx = prev.findIndex((e) => e.bookId === book.id && e.day === day)
      if (idx >= 0) {
        const copy = [...prev]
        copy[idx] = { ...copy[idx], count: copy[idx].count + 1, correct: copy[idx].correct + (isCorrect ? 1 : 0) }
        return copy
      }
      return [{ bookId: book.id, day, count: 1, correct: isCorrect ? 1 : 0 }, ...prev]
    })

    api
      .recordAttempt({
        bookId: book.id,
        questionId: q.id,
        sectionId: q.sectionId,
        answer: ans,
        isCorrect,
        autoRemoveAfter,
        day,
      })
      .then((res) => {
        setProgressMap((prev) => ({ ...prev, [key]: res.item }))
      })
      .catch(() => {})
  }

  const handleToggleFavorite = (q: Question) => {
    if (!book) return
    const key = `${book.id}::${q.id}`
    const nextFav = !progressMap[key]?.favorited
    setProgressMap((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || {
          bookId: book.id,
          questionId: q.id,
          sectionId: q.sectionId,
          attempts: 0,
          correctCount: 0,
          wrongCount: 0,
          streakCorrect: 0,
          lastAnswer: '',
          lastCorrect: false,
          inWrongbook: false,
          note: '',
        }),
        favorited: nextFav,
        updatedAt: Date.now(),
      },
    }))
    api.setFavorite(book.id, q.id, q.sectionId, nextFav).catch(() => {})
  }

  const handleSaveNote = (q: Question, note: string) => {
    if (!book) return
    const key = `${book.id}::${q.id}`
    setProgressMap((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || {
          bookId: book.id,
          questionId: q.id,
          sectionId: q.sectionId,
          attempts: 0,
          correctCount: 0,
          wrongCount: 0,
          streakCorrect: 0,
          lastAnswer: '',
          lastCorrect: false,
          inWrongbook: false,
          favorited: false,
        }),
        note,
        updatedAt: Date.now(),
      },
    }))
    api.setNote(book.id, q.id, q.sectionId, note).catch(() => {})
  }

  const handleRemoveWrong = (qid: string) => {
    if (!book) return
    const key = `${book.id}::${qid}`
    setProgressMap((prev) => (prev[key] ? { ...prev, [key]: { ...prev[key], inWrongbook: false } } : prev))
    api.setWrong(book.id, qid, false).catch(() => {})
  }

  const handleToggleMastered = (sectionId: string, mastered: boolean) => {
    if (!book) return
    const key = `${book.id}::${sectionId}`
    setSectionProgress((prev) => ({
      ...prev,
      [key]: { bookId: book.id, sectionId, mastered, lastReadAt: Date.now() },
    }))
    api.setSectionStatus(book.id, sectionId, mastered).catch(() => {})
  }

  const handleSubmitExam = (rec: Omit<MockExamRecord, 'id' | 'createdAt'>) => {
    api
      .saveMock(rec)
      .then((res) => {
        setMocks((prev) => [{ ...rec, id: res.id, createdAt: res.createdAt }, ...prev])
      })
      .catch(() => {})
  }

  const handleResetBook = async () => {
    if (!book) return
    await api.resetBook(book.id)
    setProgressMap((prev) => {
      const next: typeof prev = {}
      for (const [k, v] of Object.entries(prev)) if (v.bookId !== book.id) next[k] = v
      return next
    })
    setSectionProgress((prev) => {
      const next: typeof prev = {}
      for (const [k, v] of Object.entries(prev)) if (v.bookId !== book.id) next[k] = v
      return next
    })
    setEvents((prev) => prev.filter((e) => e.bookId !== book.id))
    setMocks((prev) => prev.filter((m) => m.bookId !== book.id))
  }

  const handleExportBackup = () => {
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), progressMap, sectionProgress, events, mocks, prefs }, null, 2)
    const blob = new Blob([payload], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `ccb-exam-backup-${todayKey()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleStartQuick = (kind: 'continue' | 'wrong' | 'random' | 'mock') => {
    if (!book) return
    if (kind === 'continue') {
      const firstTodoIdx = book.questions.findIndex((q) => !progressMap[`${book.id}::${q.id}`]?.attempts)
      setQuiz({
        mode: 'practice',
        title: '顺序刷题',
        questions: book.questions,
        startIndex: firstTodoIdx >= 0 ? firstTodoIdx : 0,
      })
    } else if (kind === 'wrong') {
      const wr = book.questions.filter((q) => progressMap[`${book.id}::${q.id}`]?.inWrongbook)
      if (wr.length) setQuiz({ mode: 'practice', title: '错题本重练', questions: wr })
    } else if (kind === 'random') {
      const pool = shuffle(book.questions.filter((q) => q.type !== 'essay')).slice(0, 20)
      setQuiz({ mode: 'practice', title: '随机抽练 20 题', questions: pool })
    } else if (kind === 'mock') {
      const obj = book.questions.filter((q) => q.type !== 'essay')
      const pick = (t: 'single' | 'multi' | 'judge', n: number) => shuffle(obj.filter((q) => q.type === t)).slice(0, n)
      const qs = [...pick('single', 17), ...pick('multi', 17), ...pick('judge', 16)]
      setQuiz({ mode: 'exam', title: '全真模拟 · 50题', questions: qs, durationSec: 45 * 60 })
    }
  }

  if (!authReady) {
    return (
      <div className="min-h-dvh flex items-center justify-center text-[14px]" style={{ color: 'var(--muted)' }}>
        正在连接云端…
      </div>
    )
  }

  if (!user) {
    return <LoginView onLogin={handleLogin} />
  }

  if (loadErr) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-[15px]" style={{ color: 'var(--bad)' }}>{loadErr}</p>
        <button type="button" onClick={() => loadWorkspace()} className="btn-primary h-10 px-5 text-[14px]">重试</button>
      </div>
    )
  }

  if (!book) {
    return (
      <div className="min-h-dvh flex items-center justify-center text-[14px]" style={{ color: 'var(--muted)' }}>
        正在载入教材题库…
      </div>
    )
  }

  if (quiz) {
    return (
      <QuizPlayer
        config={quiz}
        sectionMap={sectionMap}
        progressMap={progressMap}
        bookId={book.id}
        autoNext={prefs.autoNext ?? true}
        showExplainAfterAnswer={prefs.showExplainAfterAnswer ?? true}
        onExit={() => setQuiz(null)}
        onAnswer={handleAnswer}
        onToggleFavorite={handleToggleFavorite}
        onSaveNote={handleSaveNote}
        onSubmitExam={handleSubmitExam}
        onRetryWrongs={(wrongs) => setQuiz({ mode: 'practice', title: '模拟考错题重练', questions: wrongs })}
        onOpenSectionPoints={(sid) => {
          setQuiz(null)
          setFocusSectionId(sid)
          setTab('points')
        }}
      />
    )
  }

  const navItems: Array<{ key: TabKey; label: string; icon: typeof Home }> = [
    { key: 'home', label: '总览', icon: Home },
    { key: 'practice', label: '刷题', icon: Layers },
    { key: 'points', label: '重点', icon: BookOpen },
    { key: 'memory', label: '速记', icon: Sparkles },
    { key: 'profile', label: '我的', icon: User },
  ]

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Desktop top navigation */}
      <header className="hidden min-[900px]:block sticky top-0 z-30 glass-bar hairline-b">
        <div className="max-w-[920px] mx-auto px-6 h-14 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setTab('home')}
            className="text-[16px] font-semibold tracking-tight cursor-pointer flex items-center gap-2"
          >
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: 'var(--accent)' }} />
            渠运备考
          </button>

          <nav className="flex items-center gap-1">
            {navItems.map((it) => {
              const Icon = it.icon
              const active = tab === it.key
              return (
                <button
                  key={it.key}
                  type="button"
                  onClick={() => setTab(it.key)}
                  className="h-9 px-3.5 rounded-xl text-[14px] font-medium flex items-center gap-1.5 cursor-pointer transition"
                  style={{
                    background: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                  }}
                >
                  <Icon size={16} />
                  {it.label}
                </button>
              )
            })}
          </nav>

          <span className="text-[12.5px]" style={{ color: 'var(--muted)' }}>
            {book.shortTag} · 云端已同步
          </span>
        </div>
      </header>

      {/* Main viewport */}
      <main className="flex-1 w-full max-w-[920px] mx-auto px-4 sm:px-6 pt-5 min-[900px]:pt-7 safe-top main-pad-bottom">
        {tab === 'home' && (
          <HomePage
            book={book}
            books={books}
            progressMap={progressMap}
            sectionProgress={sectionProgress}
            events={events}
            onSelectBook={handleSelectBook}
            onStartQuick={handleStartQuick}
            onGoTab={setTab}
            onOpenSectionPoints={(sid) => {
              setFocusSectionId(sid)
              setTab('points')
            }}
          />
        )}
        {tab === 'practice' && (
          <PracticePage book={book} progressMap={progressMap} onStartQuiz={setQuiz} />
        )}
        {tab === 'points' && (
          <PointsPage
            book={book}
            sectionProgress={sectionProgress}
            initialSectionId={focusSectionId}
            onToggleMastered={handleToggleMastered}
            onPracticeSection={(sid, title) => {
              const qs = book.questions.filter((q) => q.sectionId === sid)
              if (qs.length) setQuiz({ mode: 'practice', title, questions: qs })
            }}
          />
        )}
        {tab === 'memory' && (
          <MemoryPage
            book={book}
            onOpenQuestion={(q) => setQuiz({ mode: 'practice', title: '搜索题目详情', questions: [q] })}
          />
        )}
        {tab === 'profile' && (
          <ProfilePage
            user={user}
            book={book}
            progressMap={progressMap}
            mocks={mocks}
            prefs={prefs}
            onUpdatePrefs={handleUpdatePrefs}
            onPracticeList={(title, qs) => setQuiz({ mode: 'practice', title, questions: qs })}
            onRemoveWrong={handleRemoveWrong}
            onResetBook={handleResetBook}
            onLogout={handleLogout}
            onExportBackup={handleExportBackup}
            onBookUploaded={(newId) => loadWorkspace(newId)}
          />
        )}
      </main>

      {/* Mobile bottom tab bar */}
      <nav className="min-[900px]:hidden fixed bottom-0 inset-x-0 z-30 glass-bar hairline-t safe-bottom">
        <div className="grid grid-cols-5 h-[var(--nav-h)]">
          {navItems.map((it) => {
            const Icon = it.icon
            const active = tab === it.key
            return (
              <button
                key={it.key}
                type="button"
                onClick={() => setTab(it.key)}
                className="flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                style={{ color: active ? 'var(--accent)' : 'var(--muted)' }}
              >
                <Icon size={21} strokeWidth={active ? 2.2 : 1.75} />
                <span className="text-[11px] font-medium">{it.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
