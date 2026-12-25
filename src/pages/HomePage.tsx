import {
  AlertCircle,
  ArrowRight,
  ChevronRight,
  Flame,
  Hash,
  Play,
  Sparkles,
  Star,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react'
import type { BookData, BookMeta, QuestionProgress, SectionProgress, StudyEvent } from '../types'
import type { SavedQuizSession } from '../feedback'
import { calcStreak, shortChapterTitle, todayKey } from '../utils'

export function HomePage({
  book,
  books,
  progressMap,
  sectionProgress,
  events,
  savedQuiz,
  dailyGoal,
  cardXpToday,
  onSelectBook,
  onResumeQuiz,
  onDiscardSavedQuiz,
  onStartQuick,
  onOpenPointsSwipe,
  onOpenMemoryNumbers,
  onOpenChapter,
  onGoTab,
}: {
  book: BookData
  books: BookMeta[]
  progressMap: Record<string, QuestionProgress>
  sectionProgress: Record<string, SectionProgress>
  events: StudyEvent[]
  savedQuiz: SavedQuizSession | null
  dailyGoal: number
  cardXpToday: number
  onSelectBook: (id: string) => void
  onResumeQuiz: () => void
  onDiscardSavedQuiz: () => void
  onStartQuick: (kind: 'sprint' | 'wrong' | 'mock') => void
  onOpenPointsSwipe: (sectionId?: string) => void
  onOpenMemoryNumbers: () => void
  onOpenChapter: (sectionIds: string[], title: string) => void
  onGoTab: (tab: 'home' | 'practice' | 'points' | 'memory' | 'profile') => void
}) {
  const totalQ = book.questions.length
  const totalNumbers = book.sections.reduce((acc, s) => acc + s.numbers.length, 0)

  let answeredQ = 0
  let correctAttempts = 0
  let totalAttempts = 0
  let wrongCount = 0

  for (const q of book.questions) {
    const p = progressMap[`${book.id}::${q.id}`]
    if (!p) continue
    if (p.attempts > 0) answeredQ += 1
    totalAttempts += p.attempts
    correctAttempts += p.correctCount
    if (p.inWrongbook) wrongCount += 1
  }

  const masteredS = book.sections.filter((s) => sectionProgress[`${book.id}::${s.id}`]?.mastered).length
  const overallPct = totalQ > 0 ? Math.round((answeredQ / totalQ) * 100) : 0
  const accuracy = totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 0
  const today = todayKey()
  const todayCount = events.find((e) => e.bookId === book.id && e.day === today)?.count || 0
  const todayCorrect = events.find((e) => e.bookId === book.id && e.day === today)?.correct || 0
  const todayXp = todayCorrect * 10 + (todayCount - todayCorrect) * 2 + cardXpToday
  const goalPct = Math.min(100, Math.round((todayCount / Math.max(dailyGoal, 1)) * 100))
  const streak = calcStreak(events.filter((e) => e.bookId === book.id))

  const chapters = book.parts.flatMap((part) =>
    part.chapters.map((ch) => {
      const chQs = book.questions.filter((q) => ch.sectionIds.includes(q.sectionId))
      let done = 0
      let wr = 0
      for (const q of chQs) {
        const p = progressMap[`${book.id}::${q.id}`]
        if (p?.attempts) done += 1
        if (p?.inWrongbook) wr += 1
      }
      const isCore = ch.sectionIds.some((id) => book.sections.find((s) => s.id === id)?.importance === 3)
      return {
        ...ch,
        done,
        wr,
        pct: ch.questionCount > 0 ? Math.round((done / ch.questionCount) * 100) : 0,
        isCore,
      }
    }),
  )

  return (
    <div className="space-y-6 animate-enter">
      {/* Friendly top greeting + live Streak / XP pills */}
      <header className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[26px] sm:text-[28px] font-bold tracking-[-0.03em] leading-tight">
              {book.title}
            </h1>
            {books.length > 1 && (
              <select
                value={book.id}
                onChange={(e) => onSelectBook(e.target.value)}
                className="clean-input h-8 px-2.5 text-[12.5px] font-medium cursor-pointer"
              >
                {books.map((b) => (
                  <option key={b.id} value={b.id}>{b.shortTag}</option>
                ))}
              </select>
            )}
          </div>
          <p className="text-[13px] mt-1" style={{ color: 'var(--muted)' }}>
            {todayCount >= dailyGoal
              ? '今日目标已达成，太稳了！再刷几题拉开差距'
              : `再刷 ${dailyGoal - todayCount} 题完成今日小目标`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 pt-1">
          <span
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-full text-[13px] font-bold tabular-nums"
            style={{ background: 'var(--warn-soft)', color: 'var(--flame)' }}
          >
            <Flame size={14} fill="currentColor" /> {streak}
          </span>
          <span
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-full text-[13px] font-bold tabular-nums"
            style={{ background: 'var(--violet-soft)', color: 'var(--violet)' }}
          >
            <Zap size={13} fill="currentColor" /> {todayXp}
          </span>
        </div>
      </header>

      {/* Hero action card: resumes unfinished quiz OR starts a punchy 10-question sprint */}
      {savedQuiz ? (
        <section className="hero-card p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 text-[12px] font-semibold opacity-90 bg-white/15 px-2.5 py-0.5 rounded-full">
                上次未完成 · 自动存档
              </span>
              <h2 className="text-[20px] sm:text-[22px] font-bold mt-2.5 truncate">
                {savedQuiz.title}
              </h2>
              <p className="text-[13.5px] opacity-85 mt-1 tabular-nums">
                停在第 {savedQuiz.idx + 1} / {savedQuiz.questionIds.length} 题 · 已答 {Object.keys(savedQuiz.answers).length} 题
              </p>
            </div>
            <button
              type="button"
              onClick={onDiscardSavedQuiz}
              className="text-[12px] opacity-70 hover:opacity-100 cursor-pointer shrink-0 pt-1"
            >
              放弃
            </button>
          </div>

          <div className="h-1.5 rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-white transition-all duration-300"
              style={{ width: `${Math.round((Object.keys(savedQuiz.answers).length / savedQuiz.questionIds.length) * 100)}%` }}
            />
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onResumeQuiz}
              className="flex-1 h-12 rounded-full bg-white text-[#1a43a8] font-bold text-[15px] flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-[0.985] transition"
            >
              <Play size={16} fill="currentColor" /> 继续刷第 {savedQuiz.idx + 1} 题
            </button>
            <button
              type="button"
              onClick={() => onStartQuick('sprint')}
              className="h-12 px-4 rounded-full bg-white/15 hover:bg-white/22 text-white font-semibold text-[13.5px] cursor-pointer transition shrink-0"
            >
              快刷10题
            </button>
          </div>
        </section>
      ) : (
        <section className="hero-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1 text-[12px] font-semibold bg-white/15 px-2.5 py-0.5 rounded-full">
                今日目标 · {todayCount}/{dailyGoal} 题
              </span>
              <h2 className="text-[21px] sm:text-[23px] font-bold mt-2.5 tracking-tight">
                {goalPct >= 100 ? '加练一组，冲刺高分' : '来一组 5 分钟快刷'}
              </h2>
              <p className="text-[13.5px] opacity-85 mt-1">
                智能混排：优先抽错题与高频必考题
              </p>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              {goalPct >= 100 ? <Trophy size={28} /> : <Zap size={28} fill="currentColor" />}
            </div>
          </div>

          <div className="h-2 rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-white transition-all duration-500"
              style={{ width: `${goalPct}%` }}
            />
          </div>

          <button
            type="button"
            onClick={() => onStartQuick('sprint')}
            className="w-full h-12 rounded-full bg-white text-[#1a43a8] font-bold text-[15px] flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-[0.985] transition"
          >
            开始快刷 10 题 <ArrowRight size={17} />
          </button>
        </section>
      )}

      {/* 4 playful bite-sized mode tiles */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onOpenPointsSwipe()}
          className="tile-soft p-4 text-left cursor-pointer"
        >
          <span
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: 'var(--violet-soft)', color: 'var(--violet)' }}
          >
            <Sparkles size={19} />
          </span>
          <div className="text-[14.5px] font-bold mt-3">卡片刷重点</div>
          <div className="text-[12px] mt-0.5" style={{ color: 'var(--muted)' }}>
            像刷短视频一样记
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenMemoryNumbers}
          className="tile-soft p-4 text-left cursor-pointer"
        >
          <span
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}
          >
            <Hash size={19} />
          </span>
          <div className="text-[14.5px] font-bold mt-3">遮挡猜数字</div>
          <div className="text-[12px] mt-0.5 tabular-nums" style={{ color: 'var(--muted)' }}>
            {totalNumbers} 条高频阈值
          </div>
        </button>

        <button
          type="button"
          disabled={wrongCount === 0}
          onClick={() => onStartQuick('wrong')}
          className="tile-soft p-4 text-left cursor-pointer disabled:opacity-50"
        >
          <span
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}
          >
            <AlertCircle size={19} />
          </span>
          <div className="text-[14.5px] font-bold mt-3">错题消灭战</div>
          <div className="text-[12px] mt-0.5 tabular-nums" style={{ color: 'var(--muted)' }}>
            {wrongCount > 0 ? `还剩 ${wrongCount} 题` : '已清空，很稳'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onStartQuick('mock')}
          className="tile-soft p-4 text-left cursor-pointer"
        >
          <span
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Timer size={19} />
          </span>
          <div className="text-[14.5px] font-bold mt-3">限时模拟考</div>
          <div className="text-[12px] mt-0.5" style={{ color: 'var(--muted)' }}>
            50 题真题配比
          </div>
        </button>
      </section>

      {/* Compact global stats bar */}
      <section className="grid grid-cols-3 gap-2 text-center soft-panel py-3.5 px-2">
        <div>
          <div className="text-[19px] font-bold tabular-nums leading-none">{overallPct}%</div>
          <div className="text-[11.5px] mt-1 tabular-nums" style={{ color: 'var(--muted)' }}>已做 {answeredQ}/{totalQ}</div>
        </div>
        <div>
          <div
            className="text-[19px] font-bold tabular-nums leading-none"
            style={{ color: totalAttempts > 0 ? (accuracy >= 80 ? 'var(--ok)' : accuracy >= 60 ? 'var(--warn)' : 'var(--bad)') : 'var(--ink)' }}
          >
            {totalAttempts > 0 ? `${accuracy}%` : '—'}
          </div>
          <div className="text-[11.5px] mt-1" style={{ color: 'var(--muted)' }}>累计正确率</div>
        </div>
        <div>
          <div className="text-[19px] font-bold tabular-nums leading-none">
            {masteredS}<span className="text-[12px] font-medium" style={{ color: 'var(--muted)' }}>/{book.sections.length}</span>
          </div>
          <div className="text-[11.5px] mt-1" style={{ color: 'var(--muted)' }}>已掌握小节</div>
        </div>
      </section>

      {/* Visual chapter cards grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[16.5px] font-bold">按章闯关（9 章）</h2>
          <button
            type="button"
            onClick={() => onGoTab('practice')}
            className="text-[13px] font-medium flex items-center gap-0.5 cursor-pointer"
            style={{ color: 'var(--accent)' }}
          >
            全部小节 <ChevronRight size={15} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {chapters.map((ch) => (
            <button
              key={ch.name}
              type="button"
              onClick={() => onOpenChapter(ch.sectionIds, shortChapterTitle(ch.name))}
              className="tile-soft p-4 text-left space-y-2.5 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14.5px] font-bold truncate flex items-center gap-1">
                  {ch.isCore && <Star size={12} style={{ color: 'var(--warn)' }} fill="currentColor" className="shrink-0" />}
                  <span className="truncate">{shortChapterTitle(ch.name)}</span>
                </span>
                <span className="text-[12px] font-semibold tabular-nums shrink-0" style={{ color: ch.pct >= 100 ? 'var(--ok)' : 'var(--accent)' }}>
                  {ch.pct}%
                </span>
              </div>
              <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--surface-subtle)' }}>
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${ch.pct}%`, background: ch.pct >= 100 ? 'var(--ok-bright)' : 'var(--accent)' }}
                />
              </div>
              <div className="flex items-center justify-between text-[11.5px] tabular-nums" style={{ color: 'var(--muted)' }}>
                <span>{ch.done}/{ch.questionCount} 题</span>
                {ch.wr > 0 ? <span style={{ color: 'var(--bad)' }}>错 {ch.wr}</span> : <span>{ch.sectionIds.length} 节</span>}
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
