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
import { isAiQuestion, shuffle, todayKey } from './utils'
import {
  addCardXp,
  getCardXp,
  getDailyGoal,
  getSoundEnabled,
  loadActiveQuiz,
  saveActiveQuiz,
  setDailyGoal,
  setSoundEnabled,
  type SavedQuizSession,
} from './feedback'
import { LoginView } from './components/LoginView'
import { QuizPlayer, type QuizSessionConfig } from './components/QuizPlayer'
import { BookReader, loadLastReadPage, type ReaderLaunchConfig } from './components/BookReader'
import { HomePage } from './pages/HomePage'
import { PracticePage } from './pages/PracticePage'
import { PointsPage } from './pages/PointsPage'
import { MemoryPage, type MemTab } from './pages/MemoryPage'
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
  const [pointsViewMode, setPointsViewMode] = useState<'swipe' | 'browse'>('swipe')
  const [practicePool, setPracticePool] = useState<'official' | 'ai'>('official')
  const [memoryInitialTab, setMemoryInitialTab] = useState<MemTab>('numbers')
  const [quiz, setQuiz] = useState<QuizSessionConfig | null>(null)
  const [reader, setReader] = useState<ReaderLaunchConfig | null>(null)
  const [lastReadPage, setLastReadPage] = useState(1)
  const [savedQuiz, setSavedQuiz] = useState<SavedQuizSession | null>(null)
  const [soundOn, setSoundOn] = useState<boolean>(getSoundEnabled)
  const [dailyGoal, setDailyGoalState] = useState<number>(getDailyGoal)
  const [cardXpToday, setCardXpToday] = useState<number>(() => getCardXp(todayKey()))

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
        setSavedQuiz(loadActiveQuiz(bData.id))
        setLastReadPage(loadLastReadPage(bData.id))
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
    saveActiveQuiz(null)
    setSavedQuiz(null)
    setUser(null)
    setBook(null)
    setQuiz(null)
    setTab('home')
  }

  const handleToggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev
      setSoundEnabled(next)
      return next
    })
  }

  const handleChangeDailyGoal = (goal: number) => {
    setDailyGoalState(goal)
    setDailyGoal(goal)
  }

  const handleCardXp = (delta: number) => {
    const next = addCardXp(todayKey(), delta)
    setCardXpToday(next)
  }

  const handlePersistSession = (s: SavedQuizSession) => {
    saveActiveQuiz(s)
    setSavedQuiz(s)
  }

  const handleFinishClearSession = () => {
    saveActiveQuiz(null)
    setSavedQuiz(null)
  }

  const handleDiscardSavedQuiz = () => {
    saveActiveQuiz(null)
    setSavedQuiz(null)
  }

  const handleResumeQuiz = () => {
    if (!book || !savedQuiz) return
    const qMap = new Map(book.questions.map((q) => [q.id, q]))
    const qs = savedQuiz.questionIds.map((id) => qMap.get(id)).filter((q): q is Question => Boolean(q))
    if (!qs.length) {
      handleDiscardSavedQuiz()
      return
    }
    setQuiz({
      mode: savedQuiz.mode,
      title: savedQuiz.title,
      questions: qs,
      startIndex: Math.min(Math.max(0, savedQuiz.idx), qs.length - 1),
      durationSec: savedQuiz.durationSec,
      initialAnswers: savedQuiz.answers,
      initialRevealed: savedQuiz.revealed,
      initialElapsed: savedQuiz.elapsed,
    })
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
    setSavedQuiz(loadActiveQuiz(bData.id))
    setLastReadPage(loadLastReadPage(bData.id))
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
    handleFinishClearSession()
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

  const handleStartQuick = (kind: 'sprint' | 'wrong' | 'mock') => {
    if (!book) return
    if (kind === 'sprint') {
      const wrongs = shuffle(book.questions.filter((q) => q.type !== 'essay' && progressMap[`${book.id}::${q.id}`]?.inWrongbook)).slice(0, 4)
      const picked = new Set(wrongs.map((q) => q.id))
      const coreIds = new Set(book.sections.filter((s) => s.importance === 3).map((s) => s.id))
      const coreTodo = shuffle(
        book.questions.filter(
          (q) => q.type !== 'essay' && coreIds.has(q.sectionId) && !picked.has(q.id) && !progressMap[`${book.id}::${q.id}`]?.attempts,
        ),
      ).slice(0, 10 - wrongs.length)
      coreTodo.forEach((q) => picked.add(q.id))
      const rest = shuffle(book.questions.filter((q) => q.type !== 'essay' && !picked.has(q.id))).slice(0, Math.max(0, 10 - picked.size))
      const pool = shuffle([...wrongs, ...coreTodo, ...rest]).slice(0, 10)
      setQuiz({ mode: 'practice', title: '智能快刷 10 题', questions: pool })
    } else if (kind === 'wrong') {
      const wr = book.questions.filter((q) => progressMap[`${book.id}::${q.id}`]?.inWrongbook)
      if (wr.length) setQuiz({ mode: 'practice', title: '错题消灭战', questions: wr })
    } else if (kind === 'mock') {
      const obj = book.questions.filter((q) => q.type !== 'essay')
      const pick = (t: 'single' | 'multi' | 'judge', n: number) => shuffle(obj.filter((q) => q.type === t)).slice(0, n)
      const qs = [...pick('single', 17), ...pick('multi', 17), ...pick('judge', 16)]
      setQuiz({ mode: 'exam', title: '限时模拟考 · 50题', questions: qs, durationSec: 45 * 60 })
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
      <>
        <QuizPlayer
          config={quiz}
          sectionMap={sectionMap}
          progressMap={progressMap}
          bookId={book.id}
          bookHasPages={Boolean(book.hasPages || book.hasText)}
          soundOn={soundOn}
          showExplainAfterAnswer={prefs.showExplainAfterAnswer ?? true}
          onToggleSound={handleToggleSound}
          onPersistSession={handlePersistSession}
          onFinishClearSession={handleFinishClearSession}
          onOpenReader={(cfg) => setReader(cfg)}
          onExit={() => setQuiz(null)}
          onAnswer={handleAnswer}
          onToggleFavorite={handleToggleFavorite}
          onSaveNote={handleSaveNote}
          onSubmitExam={handleSubmitExam}
          onRetryWrongs={(wrongs) => setQuiz({ mode: 'practice', title: '错题消灭战', questions: wrongs })}
        />
        {reader && (
          <BookReader
            book={book}
            config={reader}
            onClose={() => {
              setReader(null)
              setLastReadPage(loadLastReadPage(book.id))
            }}
          />
        )}
      </>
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
                  onClick={() => {
                  if (it.key === 'points') setFocusSectionId(null)
                  setTab(it.key)
                }}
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
            savedQuiz={savedQuiz}
            dailyGoal={dailyGoal}
            cardXpToday={cardXpToday}
            lastReadPage={lastReadPage}
            onSelectBook={handleSelectBook}
            onResumeQuiz={handleResumeQuiz}
            onDiscardSavedQuiz={handleDiscardSavedQuiz}
            onStartQuick={handleStartQuick}
            onOpenPointsSwipe={(sid) => {
              setFocusSectionId(sid || null)
              setPointsViewMode('swipe')
              setTab('points')
            }}
            onOpenMemoryNumbers={() => {
              setMemoryInitialTab('numbers')
              setTab('memory')
            }}
            onOpenPredictedPractice={() => {
              setPracticePool('ai')
              setTab('practice')
            }}
            onOpenReader={(pg) => setReader({ page: pg, mode: 'text', saveProgress: true })}
            onOpenChapter={(sectionIds, title) => {
              const officialPool = book.questions.filter((q) => !isAiQuestion(q))
              const basePool = officialPool.length > 0 ? officialPool : book.questions
              const qs = basePool.filter((q) => sectionIds.includes(q.sectionId))
              if (qs.length) setQuiz({ mode: 'practice', title, questions: qs })
            }}
            onGoTab={(t) => {
              if (t === 'points') setFocusSectionId(null)
              setTab(t)
            }}
          />
        )}
        {tab === 'practice' && (
          <PracticePage
            book={book}
            progressMap={progressMap}
            savedQuiz={savedQuiz}
            initialPool={practicePool}
            onResumeQuiz={handleResumeQuiz}
            onStartQuiz={setQuiz}
          />
        )}
        {tab === 'points' && (
          <PointsPage
            book={book}
            sectionProgress={sectionProgress}
            initialSectionId={focusSectionId}
            initialViewMode={pointsViewMode}
            soundOn={soundOn}
            onToggleMastered={handleToggleMastered}
            onPracticeSection={(sid, title, poolMode) => {
              const allSec = book.questions.filter((q) => q.sectionId === sid)
              const qs = poolMode === 'ai'
                ? allSec.filter((q) => isAiQuestion(q))
                : poolMode === 'official'
                  ? allSec.filter((q) => !isAiQuestion(q))
                  : (() => {
                      const off = allSec.filter((q) => !isAiQuestion(q))
                      return off.length > 0 ? off : allSec
                    })()
              if (qs.length) {
                const label = poolMode === 'ai' ? `预测 · ${title}` : title
                setQuiz({ mode: 'practice', title: label, questions: qs })
              }
            }}
            onCardXp={handleCardXp}
            onOpenReader={(pg) => setReader({ page: pg, mode: 'text', saveProgress: true })}
          />
        )}
        {tab === 'memory' && (
          <MemoryPage
            book={book}
            initialTab={memoryInitialTab}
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
            soundOn={soundOn}
            dailyGoal={dailyGoal}
            onToggleSound={handleToggleSound}
            onChangeDailyGoal={handleChangeDailyGoal}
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
                onClick={() => {
                  if (it.key === 'points') setFocusSectionId(null)
                  setTab(it.key)
                }}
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

      {reader && (
        <BookReader
          book={book}
          config={reader}
          onClose={() => {
            setReader(null)
            setLastReadPage(loadLastReadPage(book.id))
          }}
        />
      )}
    </div>
  )
}
