import {
  AlertCircle,
  ArrowRight,
  ChevronRight,
  Flame,
  Hash,
  RotateCcw,
  Star,
  Timer,
} from 'lucide-react'
import type { BookData, BookMeta, QuestionProgress, SectionProgress, StudyEvent } from '../types'
import { calcStreak, shortChapterTitle, shortSectionTitle, todayKey } from '../utils'

export function HomePage({
  book,
  books,
  progressMap,
  sectionProgress,
  events,
  onSelectBook,
  onStartQuick,
  onGoTab,
  onOpenSectionPoints,
}: {
  book: BookData
  books: BookMeta[]
  progressMap: Record<string, QuestionProgress>
  sectionProgress: Record<string, SectionProgress>
  events: StudyEvent[]
  onSelectBook: (id: string) => void
  onStartQuick: (kind: 'continue' | 'wrong' | 'random' | 'mock') => void
  onGoTab: (tab: 'home' | 'practice' | 'points' | 'memory' | 'profile') => void
  onOpenSectionPoints: (sectionId: string) => void
}) {
  const totalQ = book.questions.length
  const totalS = book.sections.length
  const totalNumbers = book.sections.reduce((acc, s) => acc + s.numbers.length, 0)

  let answeredQ = 0
  let correctQ = 0
  let totalAttempts = 0
  let wrongCount = 0
  let favCount = 0

  for (const q of book.questions) {
    const p = progressMap[`${book.id}::${q.id}`]
    if (!p) continue
    if (p.attempts > 0) answeredQ += 1
    totalAttempts += p.attempts
    correctQ += p.correctCount
    if (p.inWrongbook) wrongCount += 1
    if (p.favorited) favCount += 1
  }

  let masteredS = 0
  for (const s of book.sections) {
    if (sectionProgress[`${book.id}::${s.id}`]?.mastered) masteredS += 1
  }

  const pct = totalQ > 0 ? Math.round((answeredQ / totalQ) * 100) : 0
  const accuracy = totalAttempts > 0 ? Math.round((correctQ / totalAttempts) * 100) : 0
  const today = todayKey()
  const todayCount = events.find((e) => e.bookId === book.id && e.day === today)?.count || 0
  const streak = calcStreak(events.filter((e) => e.bookId === book.id))

  const chapterStats = book.parts.flatMap((part) =>
    part.chapters.map((ch) => {
      const chQs = book.questions.filter((q) => ch.sectionIds.includes(q.sectionId))
      let att = 0
      let cor = 0
      let done = 0
      for (const q of chQs) {
        const p = progressMap[`${book.id}::${q.id}`]
        if (!p) continue
        if (p.attempts > 0) done += 1
        att += p.attempts
        cor += p.correctCount
      }
      return {
        ...ch,
        done,
        acc: att > 0 ? Math.round((cor / att) * 100) : null,
        share: totalQ > 0 ? Math.round((ch.questionCount / totalQ) * 100) : 0,
      }
    }),
  )

  const coreSections = book.sections
    .filter((s) => s.importance === 3)
    .sort((a, b) => b.questionCount - a.questionCount)
    .slice(0, 6)

  const nextUnattempted = book.questions.find((q) => !progressMap[`${book.id}::${q.id}`]?.attempts)
  const nextSecTitle = nextUnattempted
    ? shortSectionTitle(book.sections.find((s) => s.id === nextUnattempted.sectionId)?.title || '')
    : '已刷完一轮，可重练错题'

  const radius = 38
  const circ = 2 * Math.PI * radius
  const dashOffset = circ * (1 - pct / 100)

  return (
    <div className="space-y-9 animate-enter">
      {/* Editorial title */}
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight">
            {book.title}
          </h1>
          <p className="text-[13.5px] mt-1.5 tabular-nums" style={{ color: 'var(--muted)' }}>
            {book.parts.length} 篇 · {chapterStats.length} 章 · {totalS} 节 · {totalQ} 道题 · 含逐项解析与原书知识点
          </p>
        </div>

        {books.length > 1 && (
          <select
            value={book.id}
            onChange={(e) => onSelectBook(e.target.value)}
            className="clean-input h-9 px-3 text-[13px] font-medium cursor-pointer shrink-0"
          >
            {books.map((b) => (
              <option key={b.id} value={b.id}>{b.shortTag}</option>
            ))}
          </select>
        )}
      </header>

      {/* Open progress overview (no boxed border!) */}
      <section className="pb-8 hairline-b space-y-6">
        <div className="flex items-center gap-6">
          <div className="relative w-24 h-24 shrink-0">
            <svg viewBox="0 0 96 96" className="w-full h-full -rotate-90">
              <circle cx="48" cy="48" r={radius} fill="none" stroke="var(--surface-subtle)" strokeWidth="7" />
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={dashOffset}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[22px] font-semibold tabular-nums leading-none">{pct}%</span>
              <span className="text-[11px] mt-1" style={{ color: 'var(--muted)' }}>进度</span>
            </div>
          </div>

          <div className="flex-1 grid grid-cols-2 gap-y-4 gap-x-4">
            <div>
              <div className="text-[12px]" style={{ color: 'var(--muted)' }}>已做题目</div>
              <div className="text-[20px] font-semibold tabular-nums mt-0.5 leading-none">
                {answeredQ}<span className="text-[12.5px] font-normal ml-0.5" style={{ color: 'var(--muted)' }}>/{totalQ}</span>
              </div>
            </div>
            <div>
              <div className="text-[12px]" style={{ color: 'var(--muted)' }}>正确率</div>
              <div
                className="text-[20px] font-semibold tabular-nums mt-0.5 leading-none"
                style={{ color: totalAttempts > 0 ? (accuracy >= 80 ? 'var(--ok)' : accuracy >= 60 ? 'var(--warn)' : 'var(--bad)') : 'var(--ink)' }}
              >
                {totalAttempts > 0 ? `${accuracy}%` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[12px]" style={{ color: 'var(--muted)' }}>已掌握章节</div>
              <div className="text-[20px] font-semibold tabular-nums mt-0.5 leading-none">
                {masteredS}<span className="text-[12.5px] font-normal ml-0.5" style={{ color: 'var(--muted)' }}>/{totalS}</span>
              </div>
            </div>
            <div>
              <div className="text-[12px]" style={{ color: 'var(--muted)' }}>今日刷题</div>
              <div className="text-[20px] font-semibold tabular-nums mt-0.5 leading-none flex items-center gap-1.5">
                {todayCount}
                {streak > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-medium" style={{ color: 'var(--warn)' }}>
                    <Flame size={12} />{streak}天
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onStartQuick('continue')}
          className="btn-primary w-full sm:w-auto sm:min-w-[260px] h-12 px-6 flex items-center justify-between gap-4 text-[14.5px]"
        >
          <span className="truncate">继续刷题 · {nextSecTitle}</span>
          <ArrowRight size={17} className="shrink-0" />
        </button>
      </section>

      {/* 4 Quick shortcuts - clean borderless tonal tiles */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: '错题重练', sub: `待攻克 ${wrongCount} 题`, icon: AlertCircle, color: 'var(--bad)', onClick: () => onStartQuick('wrong'), disabled: wrongCount === 0 },
          { label: '全真模拟', sub: '限时自测 50 题', icon: Timer, color: 'var(--accent)', onClick: () => onStartQuick('mock'), disabled: false },
          { label: '数字速记', sub: `${totalNumbers} 条阈值`, icon: Hash, color: 'var(--warn)', onClick: () => onGoTab('memory'), disabled: false },
          { label: '随机抽练', sub: `20 题 · 收藏 ${favCount}`, icon: RotateCcw, color: 'var(--ok)', onClick: () => onStartQuick('random'), disabled: false },
        ].map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.label}
              type="button"
              disabled={item.disabled}
              onClick={item.onClick}
              className="soft-panel px-4 py-3.5 text-left transition cursor-pointer hover:opacity-85 disabled:opacity-45"
            >
              <Icon size={18} style={{ color: item.color }} />
              <div className="text-[14.5px] font-semibold mt-2.5">{item.label}</div>
              <div className="text-[12px] tabular-nums mt-0.5" style={{ color: 'var(--muted)' }}>
                {item.sub}
              </div>
            </button>
          )
        })}
      </section>

      {/* 9-chapter weight list (open hairline rows) */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[17px] font-semibold tracking-tight">全书题量权重与进度</h2>
          <button
            type="button"
            onClick={() => onGoTab('practice')}
            className="text-[13px] font-medium flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
            style={{ color: 'var(--accent)' }}
          >
            章节刷题 <ChevronRight size={15} />
          </button>
        </div>

        <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
          {chapterStats.map((ch) => {
            const donePct = ch.questionCount > 0 ? Math.round((ch.done / ch.questionCount) * 100) : 0
            return (
              <div key={ch.name} className="py-3 space-y-2" style={{ borderColor: 'var(--line)' }}>
                <div className="flex items-baseline justify-between gap-2 text-[14px]">
                  <span className="font-medium truncate">{shortChapterTitle(ch.name)}</span>
                  <span className="shrink-0 tabular-nums text-[12px]" style={{ color: 'var(--muted)' }}>
                    {ch.questionCount}题（{ch.share}%）· 已做 {donePct}%
                    {ch.acc !== null && (
                      <span className="ml-1.5 font-medium" style={{ color: ch.acc >= 80 ? 'var(--ok)' : ch.acc >= 60 ? 'var(--warn)' : 'var(--bad)' }}>
                        对{ch.acc}%
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-[3px] rounded-full overflow-hidden" style={{ background: 'var(--surface-subtle)' }}>
                  <div className="h-full rounded-full transition-all duration-300" style={{ width: `${donePct}%`, background: 'var(--accent)' }} />
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Top 6 core sections */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Star size={15} style={{ color: 'var(--warn)' }} fill="currentColor" className="shrink-0" />
            <h2 className="text-[17px] font-semibold tracking-tight truncate">核心高频小节（Top 6）</h2>
          </div>
          <button
            type="button"
            onClick={() => onGoTab('points')}
            className="text-[13px] font-medium flex items-center gap-0.5 cursor-pointer shrink-0 whitespace-nowrap"
            style={{ color: 'var(--accent)' }}
          >
            全部重点 <ChevronRight size={15} />
          </button>
        </div>

        <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
          {coreSections.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onOpenSectionPoints(s.id)}
              className="w-full py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:opacity-75 transition"
              style={{ borderColor: 'var(--line)' }}
            >
              <div className="min-w-0">
                <div className="text-[14.5px] font-medium flex items-center gap-2">
                  <span className="truncate">{shortSectionTitle(s.title)}</span>
                  {sectionProgress[`${book.id}::${s.id}`]?.mastered && (
                    <span className="text-[11.5px] font-medium shrink-0" style={{ color: 'var(--ok)' }}>
                      已掌握
                    </span>
                  )}
                </div>
                <div className="text-[12.5px] mt-0.5 truncate tabular-nums" style={{ color: 'var(--muted)' }}>
                  {shortChapterTitle(s.chapter)} · p.{s.startPage}-{s.endPage} · {s.questionCount}题 · {s.numbers.length}条数字
                </div>
              </div>
              <ChevronRight size={16} className="shrink-0" style={{ color: 'var(--muted)' }} />
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
