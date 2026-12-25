import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Hash,
  Layers,
  List,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react'
import type { BookData, SectionData, SectionProgress } from '../types'
import { highlightText, splitBiteBullets } from '../highlight'
import { loadRememberedCards, playFlip, playMastered, saveRememberedCards } from '../feedback'
import { importanceLabel, shortChapterTitle, shortSectionTitle } from '../utils'

interface BiteCard {
  id: string
  sectionId: string
  sectionTitle: string
  chapterTitle: string
  pageRange: string
  kind: 'kp' | 'number' | 'pitfall'
  tag: string
  title: string
  bullets: string[]
  value?: string
  isCore: boolean
}

export function PointsPage({
  book,
  sectionProgress,
  initialSectionId,
  initialViewMode = 'swipe',
  soundOn,
  onToggleMastered,
  onPracticeSection,
  onCardXp,
}: {
  book: BookData
  sectionProgress: Record<string, SectionProgress>
  initialSectionId?: string | null
  initialViewMode?: 'swipe' | 'browse'
  soundOn: boolean
  onToggleMastered: (sectionId: string, mastered: boolean) => void
  onPracticeSection: (sectionId: string, title: string) => void
  onCardXp: (delta: number) => void
}) {
  const [view, setView] = useState<'swipe' | 'browse'>(initialViewMode)
  const [scope, setScope] = useState<string>(initialSectionId || 'core')
  const [browseFilter, setBrowseFilter] = useState<'all' | 'core' | 'todo'>('all')
  const [openSec, setOpenSec] = useState<string | null>(initialSectionId || book.sections[0]?.id || null)

  // Swipe deck state
  const [deck, setDeck] = useState<BiteCard[]>([])
  const [cardIdx, setCardIdx] = useState(0)
  const [rememberedIds, setRememberedIds] = useState<Record<string, boolean>>(() => loadRememberedCards(book.id))

  useEffect(() => {
    setRememberedIds(loadRememberedCards(book.id))
  }, [book.id])
  const [dir, setDir] = useState<'next' | 'prev'>('next')
  const [xpPop, setXpPop] = useState<number | null>(null)
  const [revealVal, setRevealVal] = useState(false)
  const touchStartX = useRef<number | null>(null)

  useEffect(() => {
    if (initialSectionId) {
      setScope(initialSectionId)
      setOpenSec(initialSectionId)
      setView(initialViewMode)
      if (initialViewMode === 'browse') {
        window.setTimeout(() => {
          document.getElementById(`sec-point-${initialSectionId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 60)
      }
    }
  }, [initialSectionId, initialViewMode])

  const builtCards = useMemo<BiteCard[]>(() => {
    const secs =
      scope === 'core'
        ? book.sections.filter((s) => s.importance === 3)
        : scope === 'all'
          ? book.sections
          : book.sections.filter((s) => s.id === scope)

    const out: BiteCard[] = []
    for (const s of secs) {
      const sTitle = shortSectionTitle(s.title)
      const cTitle = shortChapterTitle(s.chapter)
      const pg = `p.${s.startPage}-${s.endPage}`
      const isCore = s.importance === 3

      // Key points -> short bite-sized cards (max 2 concise bullets per card!)
      s.keyPoints.forEach((kp, gi) => {
        kp.points.forEach((pt, pi) => {
          out.push({
            id: `${s.id}-kp-${gi}-${pi}`,
            sectionId: s.id,
            sectionTitle: sTitle,
            chapterTitle: cTitle,
            pageRange: pg,
            kind: 'kp',
            tag: kp.level === 3 ? '必考要点' : '常考要点',
            title: kp.title,
            bullets: splitBiteBullets(pt),
            isCore,
          })
        })
      })

      // Top key numbers as punchy guess-value cards
      s.numbers.slice(0, 6).forEach((num, ni) => {
        out.push({
          id: `${s.id}-num-${ni}`,
          sectionId: s.id,
          sectionTitle: sTitle,
          chapterTitle: cTitle,
          pageRange: pg,
          kind: 'number',
          tag: '必背数字',
          title: num.item,
          value: num.value,
          bullets: num.note ? [num.note] : [],
          isCore,
        })
      })

      // Pitfalls
      s.pitfalls.slice(0, 4).forEach((pf, fi) => {
        out.push({
          id: `${s.id}-pf-${fi}`,
          sectionId: s.id,
          sectionTitle: sTitle,
          chapterTitle: cTitle,
          pageRange: pg,
          kind: 'pitfall',
          tag: '易错避坑',
          title: `${sTitle} · 容易踩坑`,
          bullets: splitBiteBullets(pf),
          isCore,
        })
      })
    }
    return out
  }, [book, scope])

  useEffect(() => {
    setDeck(builtCards)
    setCardIdx(0)
    setRevealVal(false)
    setDir('next')
  }, [builtCards])

  const card = deck[cardIdx]
  const doneCount = Object.keys(rememberedIds).filter((id) => builtCards.some((c) => c.id === id)).length
  const totalCards = builtCards.length

  const triggerXp = (n: number) => {
    setXpPop(n)
    onCardXp(n)
    window.setTimeout(() => setXpPop(null), 850)
  }

  const goNext = (markRemembered: boolean) => {
    if (!card) return
    setRevealVal(false)
    setDir('next')
    if (markRemembered) {
      if (soundOn) playMastered()
      setRememberedIds((prev) => {
        const next = { ...prev, [card.id]: true }
        saveRememberedCards(book.id, next)
        return next
      })
      triggerXp(5)
      setCardIdx((i) => (i < deck.length - 1 ? i + 1 : i))
    } else {
      // 没记住：轻轻放回后面第 4 张再出现一遍！
      if (soundOn) playFlip()
      setDeck((prev) => {
        if (cardIdx >= prev.length - 1) return prev
        const next = [...prev]
        const [item] = next.splice(cardIdx, 1)
        const insertAt = Math.min(cardIdx + 3, next.length)
        next.splice(insertAt, 0, item)
        return next
      })
    }
  }

  const goPrev = () => {
    if (cardIdx <= 0) return
    if (soundOn) playFlip()
    setRevealVal(false)
    setDir('prev')
    setCardIdx((i) => i - 1)
  }

  const matchBrowse = (s: SectionData) => {
    if (browseFilter === 'core') return s.importance === 3
    if (browseFilter === 'todo') return !sectionProgress[`${book.id}::${s.id}`]?.mastered
    return true
  }

  const coreCount = book.sections.filter((s) => s.importance === 3).length
  const masteredCount = book.sections.filter((s) => sectionProgress[`${book.id}::${s.id}`]?.mastered).length

  return (
    <div className="space-y-5 animate-enter">
      {/* Top header + view switcher */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.025em]">
            {view === 'swipe' ? '卡片快刷' : '重点目录'}
          </h1>
          <p className="text-[12.5px] mt-0.5 tabular-nums" style={{ color: 'var(--muted)' }}>
            {view === 'swipe'
              ? `一次只看一条重点 · 滑动或点按钮快速过`
              : `核心必考 ${coreCount} 节 · 已掌握 ${masteredCount}/${book.sections.length} 节`}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-full shrink-0" style={{ background: 'var(--surface-subtle)' }}>
          <button
            type="button"
            onClick={() => setView('swipe')}
            className="h-8 px-3 rounded-full text-[12.5px] font-semibold flex items-center gap-1 cursor-pointer transition"
            style={{
              background: view === 'swipe' ? 'var(--surface)' : 'transparent',
              color: view === 'swipe' ? 'var(--accent)' : 'var(--muted)',
              boxShadow: view === 'swipe' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
            }}
          >
            <Layers size={13.5} /> 快刷
          </button>
          <button
            type="button"
            onClick={() => setView('browse')}
            className="h-8 px-3 rounded-full text-[12.5px] font-semibold flex items-center gap-1 cursor-pointer transition"
            style={{
              background: view === 'browse' ? 'var(--surface)' : 'transparent',
              color: view === 'browse' ? 'var(--accent)' : 'var(--muted)',
              boxShadow: view === 'browse' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
            }}
          >
            <List size={13.5} /> 目录
          </button>
        </div>
      </div>

      {view === 'swipe' ? (
        <div className="space-y-4">
          {/* Scope selector + progress */}
          <div className="flex items-center justify-between gap-3">
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="clean-input h-9 px-3 text-[13px] font-medium max-w-[66%] cursor-pointer"
            >
              <option value="core">核心必考 16 节（推荐）</option>
              <option value="all">全书 38 节全部卡片</option>
              {book.sections.map((s) => (
                <option key={s.id} value={s.id}>{shortSectionTitle(s.title)}</option>
              ))}
            </select>

            <span className="text-[12.5px] font-semibold tabular-nums shrink-0" style={{ color: 'var(--muted)' }}>
              已记 {doneCount}/{totalCards}
            </span>
          </div>

          {/* Slim glowing progress track */}
          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--surface-subtle)' }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${totalCards > 0 ? Math.round(((cardIdx + 1) / totalCards) * 100) : 0}%`,
                background: 'linear-gradient(90deg, var(--accent), #4f86f7)',
              }}
            />
          </div>

          {/* Swipeable short-video-style study card */}
          {card && (
            <div
              className="relative"
              onTouchStart={(e) => { touchStartX.current = e.touches[0].clientX }}
              onTouchEnd={(e) => {
                if (touchStartX.current === null) return
                const dx = e.changedTouches[0].clientX - touchStartX.current
                touchStartX.current = null
                if (dx < -55) goNext(true)
                else if (dx > 55) goPrev()
              }}
            >
              {xpPop !== null && (
                <span
                  className="pointer-events-none absolute -top-2 right-6 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[13px] font-bold animate-xp"
                  style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}
                >
                  <Zap size={13} fill="currentColor" /> +{xpPop} XP
                </span>
              )}

              <article
                key={`${card.id}-${cardIdx}`}
                className={`tile-soft p-6 sm:p-8 min-h-[340px] sm:min-h-[380px] flex flex-col justify-between gap-6 select-none ${
                  dir === 'next' ? 'animate-card-next' : 'animate-card-prev'
                }`}
              >
                {/* Card top tag & counter */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-bold shrink-0"
                      style={{
                        background:
                          card.kind === 'pitfall'
                            ? 'var(--bad-soft)'
                            : card.kind === 'number'
                              ? 'var(--warn-soft)'
                              : 'var(--accent-soft)',
                        color:
                          card.kind === 'pitfall'
                            ? 'var(--bad)'
                            : card.kind === 'number'
                              ? 'var(--warn)'
                              : 'var(--accent)',
                      }}
                    >
                      {card.kind === 'pitfall' ? (
                        <AlertTriangle size={12} />
                      ) : card.kind === 'number' ? (
                        <Hash size={12} />
                      ) : (
                        <Sparkles size={12} />
                      )}
                      {card.tag}
                    </span>
                    <span className="text-[12.5px] truncate" style={{ color: 'var(--muted)' }}>
                      {card.sectionTitle}
                    </span>
                  </div>
                  <span className="text-[12px] tabular-nums shrink-0" style={{ color: 'var(--muted)' }}>
                    {cardIdx + 1} / {deck.length}
                  </span>
                </div>

                {/* Punchy centered bite-sized content */}
                <div className="space-y-4 my-auto">
                  <h2 className="text-[20px] sm:text-[23px] font-bold tracking-[-0.02em] leading-[1.35]">
                    {card.title}
                  </h2>

                  {card.kind === 'number' && card.value ? (
                    <div className="space-y-3 pt-1">
                      <button
                        type="button"
                        onClick={() => { setRevealVal(true); if (soundOn) playFlip() }}
                        className="w-full py-5 px-4 rounded-2xl text-center transition cursor-pointer"
                        style={{
                          background: revealVal ? 'var(--warn-soft)' : 'var(--surface-subtle)',
                          color: revealVal ? 'var(--warn)' : 'var(--muted)',
                        }}
                      >
                        <div className={revealVal ? 'text-[22px] sm:text-[25px] font-bold tabular-nums' : 'text-[15px] font-medium'}>
                          {revealVal ? card.value : '点一下揭晓关键数字'}
                        </div>
                      </button>
                      {revealVal && card.bullets.length > 0 && (
                        <p className="text-[14px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                          {highlightText(card.bullets.join(' · '))}
                        </p>
                      )}
                    </div>
                  ) : (
                    <ul className="space-y-2.5 text-[16px] sm:text-[17px] leading-[1.68]" style={{ color: 'var(--ink-secondary)' }}>
                      {card.bullets.map((b, i) => (
                        <li key={i} className="flex items-start gap-2.5">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0 mt-[11px]"
                            style={{ background: card.kind === 'pitfall' ? 'var(--bad)' : 'var(--accent)' }}
                          />
                          <span>{highlightText(b)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Card footer: subtle source + test yourself */}
                <div className="flex items-center justify-between gap-2 pt-3 hairline-t text-[12px]" style={{ color: 'var(--muted)' }}>
                  <span className="truncate">{card.chapterTitle} · {card.pageRange}</span>
                  <button
                    type="button"
                    onClick={() => onPracticeSection(card.sectionId, card.sectionTitle)}
                    className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:opacity-75 shrink-0"
                    style={{ color: 'var(--accent)' }}
                  >
                    <Play size={12} fill="currentColor" /> 考我这节题
                  </button>
                </div>
              </article>

              {/* Big joyful thumb controls */}
              <div className="grid grid-cols-3 gap-2.5 mt-4">
                <button
                  type="button"
                  disabled={cardIdx === 0}
                  onClick={goPrev}
                  className="btn-subtle h-12 text-[13.5px] flex items-center justify-center gap-1 disabled:opacity-35"
                >
                  <ChevronLeft size={17} /> 上一张
                </button>
                <button
                  type="button"
                  onClick={() => goNext(false)}
                  className="h-12 rounded-full font-semibold text-[13.5px] flex items-center justify-center gap-1 cursor-pointer active:scale-[0.97] transition"
                  style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}
                >
                  <RotateCcw size={15} /> 再看一遍
                </button>
                <button
                  type="button"
                  onClick={() => goNext(true)}
                  className="btn-ok h-12 text-[14px] flex items-center justify-center gap-1"
                >
                  <Check size={17} strokeWidth={2.5} /> 记住了
                </button>
              </div>
              <p className="text-center text-[11.5px] mt-2.5" style={{ color: 'var(--muted)' }}>
                手机支持左右滑动切卡 · “再看一遍”会稍后重现
              </p>
            </div>
          )}
        </div>
      ) : (
        /* Classic browse directory with auto-highlighted bite bullets */
        <div className="space-y-6">
          <div className="flex items-center gap-6 hairline-b">
            {[
              { k: 'all' as const, label: `全部 ${book.sections.length}` },
              { k: 'core' as const, label: `核心必考 ${coreCount}` },
              { k: 'todo' as const, label: `未掌握 ${book.sections.length - masteredCount}` },
            ].map((item) => (
              <button
                key={item.k}
                type="button"
                aria-selected={browseFilter === item.k}
                onClick={() => setBrowseFilter(item.k)}
                className="u-tab"
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="space-y-8">
            {book.parts.map((part) => (
              <div key={part.name} className="space-y-5">
                <h2 className="text-[12px] font-semibold tracking-wider" style={{ color: 'var(--muted)' }}>
                  {part.name}
                </h2>
                {part.chapters.map((ch) => {
                  const secs = ch.sectionIds
                    .map((id) => book.sections.find((s) => s.id === id))
                    .filter((s): s is SectionData => Boolean(s) && matchBrowse(s!))
                  if (!secs.length) return null
                  return (
                    <div key={ch.name} className="space-y-1">
                      <div className="text-[15.5px] font-bold pb-1">{ch.name}</div>
                      <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                        {secs.map((s) => {
                          const isOpen = openSec === s.id
                          const mastered = Boolean(sectionProgress[`${book.id}::${s.id}`]?.mastered)
                          return (
                            <article key={s.id} id={`sec-point-${s.id}`} className="scroll-mt-16" style={{ borderColor: 'var(--line)' }}>
                              <button
                                type="button"
                                onClick={() => setOpenSec(isOpen ? null : s.id)}
                                className="w-full py-3.5 flex items-start justify-between gap-3 text-left cursor-pointer"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center flex-wrap gap-x-2">
                                    <span className="text-[14.5px] font-semibold">{s.title}</span>
                                    <span
                                      className="inline-flex items-center gap-0.5 text-[11.5px] font-medium"
                                      style={{ color: s.importance === 3 ? 'var(--warn)' : 'var(--muted)' }}
                                    >
                                      {s.importance === 3 && <Star size={11} fill="currentColor" />}
                                      {importanceLabel(s.importance)}
                                    </span>
                                    {mastered && <span className="text-[11.5px] font-medium" style={{ color: 'var(--ok)' }}>· 已掌握</span>}
                                  </div>
                                  <p className="text-[12.5px] mt-0.5 line-clamp-1" style={{ color: 'var(--muted)' }}>
                                    p.{s.startPage}-{s.endPage} · {s.questionCount}题 · {s.summary}
                                  </p>
                                </div>
                                {isOpen ? <ChevronDown size={18} className="mt-1 shrink-0" style={{ color: 'var(--muted)' }} /> : <ChevronRight size={18} className="mt-1 shrink-0" style={{ color: 'var(--muted)' }} />}
                              </button>

                              {isOpen && (
                                <div className="pb-6 pt-1 space-y-5 animate-enter">
                                  <div className="flex items-center flex-wrap gap-2">
                                    <button
                                      type="button"
                                      onClick={() => { setScope(s.id); setView('swipe') }}
                                      className="btn-primary h-9 px-4 text-[13px] flex items-center gap-1.5"
                                    >
                                      <Sparkles size={14} /> 卡片快刷本节
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onToggleMastered(s.id, !mastered)}
                                      className="btn-subtle h-9 px-4 text-[13px] flex items-center gap-1.5"
                                      style={mastered ? { background: 'var(--ok-soft)', color: 'var(--ok)' } : undefined}
                                    >
                                      <CheckCircle2 size={14} /> {mastered ? '已掌握' : '标为已掌握'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onPracticeSection(s.id, shortSectionTitle(s.title))}
                                      className="btn-subtle h-9 px-4 text-[13px] flex items-center gap-1.5"
                                    >
                                      <Play size={13} fill="currentColor" /> 刷 {s.questionCount} 题
                                    </button>
                                  </div>

                                  <div className="space-y-4">
                                    {s.keyPoints.map((kp, idx) => (
                                      <div key={idx} className="space-y-2">
                                        <div className="flex items-baseline gap-2">
                                          <h3 className="text-[14.5px] font-bold">{kp.title}</h3>
                                          {kp.level === 3 && <span className="text-[11px] font-semibold" style={{ color: 'var(--warn)' }}>必考</span>}
                                        </div>
                                        <ul className="space-y-1.5 text-[14px] leading-[1.7]" style={{ color: 'var(--ink-secondary)' }}>
                                          {kp.points.flatMap((pt) => splitBiteBullets(pt)).map((line, j) => (
                                            <li key={j} className="flex items-start gap-2">
                                              <span className="w-1.5 h-1.5 rounded-full shrink-0 mt-[10px]" style={{ background: 'var(--accent)', opacity: 0.6 }} />
                                              <span>{highlightText(line)}</span>
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                    ))}
                                  </div>

                                  {s.numbers.length > 0 && (
                                    <div className="divide-y hairline-t hairline-b" style={{ borderColor: 'var(--line)' }}>
                                      {s.numbers.map((num, idx) => (
                                        <div key={idx} className="py-2.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 text-[13.5px]">
                                          <span style={{ color: 'var(--ink-secondary)' }}>{num.item}</span>
                                          <span className="font-bold tabular-nums sm:text-right break-words sm:max-w-[54%]" style={{ color: 'var(--warn)' }}>{num.value}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {s.pitfalls.length > 0 && (
                                    <div className="editorial-callout-bad space-y-1.5">
                                      <div className="text-[12px] font-bold" style={{ color: 'var(--bad)' }}>易错避坑</div>
                                      <ul className="space-y-1 text-[13.5px] leading-relaxed" style={{ color: 'var(--ink)' }}>
                                        {s.pitfalls.map((p, idx) => <li key={idx}>• {highlightText(p)}</li>)}
                                      </ul>
                                    </div>
                                  )}
                                </div>
                              )}
                            </article>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
