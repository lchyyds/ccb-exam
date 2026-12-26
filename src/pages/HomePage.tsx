import {
  AlertCircle,
  ArrowRight,
  BookOpen,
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
import { calcStreak, isAiQuestion, shortChapterTitle, todayKey } from '../utils'

export function HomePage({
  book,
  books,
  progressMap,
  sectionProgress,
  events,
  savedQuiz,
  dailyGoal,
  cardXpToday,
  lastReadPage,
  onSelectBook,
  onResumeQuiz,
  onDiscardSavedQuiz,
  onStartQuick,
  onOpenPointsSwipe,
  onOpenMemoryNumbers,
  onOpenPredictedPractice,
  onOpenReader,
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
  lastReadPage: number
  onSelectBook: (id: string) => void
  onResumeQuiz: () => void
  onDiscardSavedQuiz: () => void
  onStartQuick: (kind: 'sprint' | 'wrong' | 'mock') => void
  onOpenPointsSwipe: (sectionId?: string) => void
  onOpenMemoryNumbers: () => void
  onOpenPredictedPractice: () => void
  onOpenReader: (page: number) => void
  onOpenChapter: (sectionIds: string[], title: string) => void
  onGoTab: (tab: 'home' | 'practice' | 'points' | 'memory' | 'profile') => void
}) {
  const officialQs = book.questions.filter((q) => !isAiQuestion(q))
  const aiQs = book.questions.filter((q) => isAiQuestion(q))
  const totalQ = book.questions.length
  const totalNumbers = book.sections.reduce((acc, s) => acc + s.numbers.length, 0)

  let answeredQ = 0
  let aiAnsweredQ = 0
  let officialAnsweredQ = 0
  let correctAttempts = 0
  let totalAttempts = 0
  let wrongCount = 0

  for (const q of book.questions) {
    const p = progressMap[`${book.id}::${q.id}`]
    if (!p) continue
    if (p.attempts > 0) {
      answeredQ += 1
      if (isAiQuestion(q)) aiAnsweredQ += 1
      else officialAnsweredQ += 1
    }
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
      const chPool = (officialQs.length > 0 ? officialQs : book.questions).filter((q) => ch.sectionIds.includes(q.sectionId))
      let done = 0
      let wr = 0
      for (const q of chPool) {
        const p = progressMap[`${book.id}::${q.id}`]
        if (p?.attempts) done += 1
        if (p?.inWrongbook) wr += 1
      }
      const isCore = ch.sectionIds.some((id) => book.sections.find((s) => s.id === id)?.importance === 3)
      return {
        ...ch,
        done,
        wr,
        displayTotal: chPool.length,
        pct: chPool.length > 0 ? Math.round((done / chPool.length) * 100) : 0,
        isCore,
      }
    }),
  )

  return (
    <div className="space-y-8 animate-enter">
      {/* 开放式顶部问候与连胜/经验（无矩形胶囊框） */}
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="type-page-title">{book.title}</h1>
            {books.length > 1 && (
              <select
                value={book.id}
                onChange={(e) => onSelectBook(e.target.value)}
                className="clean-input text-[13px] font-medium cursor-pointer"
              >
                {books.map((b) => (
                  <option key={b.id} value={b.id}>{b.shortTag}</option>
                ))}
              </select>
            )}
          </div>
          <p className="type-meta mt-1.5" style={{ color: 'var(--muted)' }}>
            {todayCount >= dailyGoal
              ? `今日目标 ${todayCount}/${dailyGoal} 已达成，状态很好`
              : `今日已完成 ${todayCount}/${dailyGoal} 题，再刷 ${dailyGoal - todayCount} 题达标`}
          </p>
        </div>

        <div className="flex items-center gap-3.5 shrink-0 pt-1 text-[14px] font-bold tabular-nums">
          <span className="inline-flex items-center gap-1" style={{ color: 'var(--flame)' }} title="连续学习天数">
            <Flame size={16} fill="currentColor" /> {streak}
          </span>
          <span className="inline-flex items-center gap-1" style={{ color: 'var(--violet)' }} title="今日经验值">
            <Zap size={15} fill="currentColor" /> {todayXp}
          </span>
        </div>
      </header>

      {/* 全站唯一主焦点横幅（干净通透） */}
      {savedQuiz ? (
        <section className="hero-banner p-6 sm:p-7 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[12.5px] font-medium opacity-80">
                上次刷题 · 自动保留进度
              </div>
              <h2 className="text-[21px] sm:text-[24px] font-bold mt-1.5 truncate tracking-[-0.015em]">
                {savedQuiz.title}
              </h2>
              <p className="text-[14px] opacity-85 mt-1 tabular-nums">
                停在第 {savedQuiz.idx + 1} / {savedQuiz.questionIds.length} 题 · 已作答 {Object.keys(savedQuiz.answers).length} 题
              </p>
            </div>
            <button
              type="button"
              onClick={onDiscardSavedQuiz}
              className="text-[13px] opacity-75 hover:opacity-100 cursor-pointer shrink-0 pt-0.5"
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

          <div className="flex items-center gap-4 pt-1">
            <button
              type="button"
              onClick={onResumeQuiz}
              className="h-11 px-6 rounded-full bg-white text-[#1e40af] font-bold text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.985] transition"
            >
              <Play size={15} fill="currentColor" /> 继续第 {savedQuiz.idx + 1} 题
            </button>
            <button
              type="button"
              onClick={() => onStartQuick('sprint')}
              className="text-[14px] font-semibold text-white/90 hover:text-white cursor-pointer transition underline-offset-4 hover:underline"
            >
              另开快刷 10 题
            </button>
          </div>
        </section>
      ) : (
        <section className="hero-banner p-6 sm:p-7 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-[12.5px] font-medium opacity-80 tabular-nums">
                今日进度 {todayCount} / {dailyGoal} 题
              </div>
              <h2 className="text-[22px] sm:text-[26px] font-bold mt-1.5 tracking-[-0.02em]">
                {goalPct >= 100 ? '加练一组，稳稳通关' : '来一组 5 分钟快刷'}
              </h2>
              <p className="text-[14px] opacity-85 mt-1">
                智能混排错题与高频必考题
              </p>
            </div>
            <div className="hidden sm:flex opacity-85 shrink-0">
              {goalPct >= 100 ? <Trophy size={38} strokeWidth={1.6} /> : <Zap size={38} strokeWidth={1.6} />}
            </div>
          </div>

          <div className="h-1.5 rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-white transition-all duration-500"
              style={{ width: `${goalPct}%` }}
            />
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={() => onStartQuick('sprint')}
              className="h-11 px-7 rounded-full bg-white text-[#1e40af] font-bold text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.985] transition"
            >
              开始快刷 10 题 <ArrowRight size={17} />
            </button>
          </div>
        </section>
      )}

      {/* 开放式 4 宫格快捷入口（圆形图标直接落在纸面上，零矩形外框） */}
      <section className="grid grid-cols-4 gap-2 sm:gap-4 pt-1">
        <button
          type="button"
          onClick={() => onOpenPointsSwipe()}
          className="flex flex-col items-center text-center gap-2 py-2 cursor-pointer active:scale-95 transition"
        >
          <span
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center"
            style={{ background: 'var(--violet-soft)', color: 'var(--violet)' }}
          >
            <Sparkles size={22} />
          </span>
          <span className="text-[13.5px] sm:text-[14.5px] font-semibold">卡片重点</span>
          <span className="hidden sm:inline text-[12px]" style={{ color: 'var(--muted)' }}>滑动快刷</span>
        </button>

        <button
          type="button"
          onClick={onOpenMemoryNumbers}
          className="flex flex-col items-center text-center gap-2 py-2 cursor-pointer active:scale-95 transition"
        >
          <span
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center"
            style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}
          >
            <Hash size={22} />
          </span>
          <span className="text-[13.5px] sm:text-[14.5px] font-semibold">数字速记</span>
          <span className="hidden sm:inline text-[12px] tabular-nums" style={{ color: 'var(--muted)' }}>{totalNumbers} 条阈值</span>
        </button>

        <button
          type="button"
          disabled={wrongCount === 0}
          onClick={() => onStartQuick('wrong')}
          className="flex flex-col items-center text-center gap-2 py-2 cursor-pointer active:scale-95 transition disabled:opacity-45"
        >
          <span
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center"
            style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}
          >
            <AlertCircle size={22} />
          </span>
          <span className="text-[13.5px] sm:text-[14.5px] font-semibold">错题消灭</span>
          <span className="hidden sm:inline text-[12px] tabular-nums" style={{ color: 'var(--muted)' }}>
            {wrongCount > 0 ? `待消 ${wrongCount} 题` : '已清空'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onStartQuick('mock')}
          className="flex flex-col items-center text-center gap-2 py-2 cursor-pointer active:scale-95 transition"
        >
          <span
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Timer size={22} />
          </span>
          <span className="text-[13.5px] sm:text-[14.5px] font-semibold">模拟考试</span>
          <span className="hidden sm:inline text-[12px]" style={{ color: 'var(--muted)' }}>50 题限时</span>
        </button>
      </section>

      {/* 纯文字三列数据条（仅上下细线，零灰底块框） */}
      <section className="grid grid-cols-3 gap-4 py-5 hairline-y text-center">
        <div>
          <div className="text-[22px] sm:text-[26px] font-bold tabular-nums leading-none">{overallPct}%</div>
          <div className="type-meta mt-1.5 tabular-nums" style={{ color: 'var(--muted)' }}>
            {officialQs.length > 0 && aiQs.length > 0
              ? `原题 ${officialAnsweredQ}/${officialQs.length}`
              : `已做 ${answeredQ}/${totalQ}`}
          </div>
        </div>
        <div>
          <div
            className="text-[22px] sm:text-[26px] font-bold tabular-nums leading-none"
            style={{ color: totalAttempts > 0 ? (accuracy >= 80 ? 'var(--ok)' : accuracy >= 60 ? 'var(--warn)' : 'var(--bad)') : 'var(--ink)' }}
          >
            {totalAttempts > 0 ? `${accuracy}%` : '—'}
          </div>
          <div className="type-meta mt-1.5" style={{ color: 'var(--muted)' }}>累计正确率</div>
        </div>
        <div>
          <div className="text-[22px] sm:text-[26px] font-bold tabular-nums leading-none">
            {masteredS}<span className="text-[14px] font-normal" style={{ color: 'var(--muted)' }}>/{book.sections.length}</span>
          </div>
          <div className="type-meta mt-1.5" style={{ color: 'var(--muted)' }}>已掌握小节</div>
        </div>
      </section>

      {/* 教材预测出题专属入口行（开放式无框设计） */}
      {aiQs.length > 0 && (
        <section>
          <button
            type="button"
            onClick={onOpenPredictedPractice}
            className="w-full py-4 hairline-b flex items-center justify-between gap-4 text-left cursor-pointer hover:opacity-80 transition"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--violet)' }} />
                <span className="text-[15.5px] font-bold" style={{ color: 'var(--violet)' }}>
                  教材预测出题
                </span>
                <span className="type-meta tabular-nums" style={{ color: 'var(--muted)' }}>
                  {aiAnsweredQ}/{aiQs.length} 题
                </span>
              </div>
              <p className="type-meta truncate" style={{ color: 'var(--muted)' }}>
                {officialQs.length === 0
                  ? '本教材无课后原题 · 已根据原文独立命题'
                  : '紧扣原文高频数字与易错陷阱独立命题（后续无题 PDF 通用）'}
              </p>
            </div>
            <span className="text-[13.5px] font-semibold inline-flex items-center gap-0.5 shrink-0" style={{ color: 'var(--violet)' }}>
              去刷题 <ChevronRight size={15} />
            </span>
          </button>
        </section>
      )}

      {/* 手机版读教材原文入口行 */}
      {(book.hasPages || book.hasText) && (
        <section>
          <button
            type="button"
            onClick={() => onOpenReader(lastReadPage)}
            className="w-full py-4 hairline-b flex items-center justify-between gap-4 text-left cursor-pointer hover:opacity-80 transition"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <BookOpen size={15} style={{ color: 'var(--accent)' }} className="shrink-0" />
                <span className="text-[15.5px] font-bold">读教材原文</span>
                <span className="type-meta tabular-nums" style={{ color: 'var(--muted)' }}>
                  {lastReadPage > 1 ? `上次 p.${lastReadPage}` : `共 ${book.totalPages} 页`}
                </span>
              </div>
              <p className="type-meta truncate" style={{ color: 'var(--muted)' }}>
                手机文字重排 + 原书截图缩放 · 目录直达 38 节
              </p>
            </div>
            <span className="text-[13.5px] font-semibold inline-flex items-center gap-0.5 shrink-0" style={{ color: 'var(--accent)' }}>
              {lastReadPage > 1 ? '续读' : '打开'} <ChevronRight size={15} />
            </span>
          </button>
        </section>
      )}

      {/* 开放式 9 章进度列表（细线分隔，零白框套文字） */}
      <section className="space-y-2">
        <div className="flex items-center justify-between pb-1">
          <h2 className="type-section-title">按章闯关</h2>
          <button
            type="button"
            onClick={() => onGoTab('practice')}
            className="text-[13.5px] font-medium inline-flex items-center gap-0.5 cursor-pointer hover:opacity-75"
            style={{ color: 'var(--accent)' }}
          >
            全部 38 节 <ChevronRight size={15} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 min-[900px]:grid-cols-3 gap-x-8">
          {chapters.map((ch) => (
            <button
              key={ch.name}
              type="button"
              onClick={() => onOpenChapter(ch.sectionIds, shortChapterTitle(ch.name))}
              className="py-4 text-left space-y-2.5 hairline-b cursor-pointer hover:opacity-75 transition"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[15px] font-semibold truncate inline-flex items-center gap-1.5">
                  {ch.isCore && <Star size={12} style={{ color: 'var(--warn)' }} fill="currentColor" className="shrink-0" />}
                  <span className="truncate">{shortChapterTitle(ch.name)}</span>
                </span>
                <span
                  className="text-[13px] font-semibold tabular-nums shrink-0"
                  style={{ color: ch.pct >= 100 ? 'var(--ok)' : ch.pct > 0 ? 'var(--accent)' : 'var(--muted)' }}
                >
                  {ch.pct}%
                </span>
              </div>
              <div className="h-[3px] rounded-full overflow-hidden" style={{ background: 'var(--surface-subtle)' }}>
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${ch.pct}%`, background: ch.pct >= 100 ? 'var(--ok-bright)' : 'var(--accent)' }}
                />
              </div>
              <div className="flex items-center justify-between text-[12px] tabular-nums" style={{ color: 'var(--muted)' }}>
                <span>{ch.done}/{ch.displayTotal} 题</span>
                {ch.wr > 0 ? <span style={{ color: 'var(--bad)' }}>错 {ch.wr} 题</span> : <span>{ch.sectionIds.length} 节</span>}
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
