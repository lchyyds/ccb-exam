import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  List,
  Play,
  RotateCcw,
  Star,
  Zap,
} from 'lucide-react'
import type { BookData, SectionData, SectionProgress } from '../types'
import { highlightText, splitBiteBullets } from '../highlight'
import { loadRememberedCards, playFlip, playMastered, saveRememberedCards } from '../feedback'
import { importanceLabel, isAiQuestion, shortChapterTitle, shortSectionTitle } from '../utils'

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
  onOpenReader,
  onCardXp,
}: {
  book: BookData
  sectionProgress: Record<string, SectionProgress>
  initialSectionId?: string | null
  initialViewMode?: 'swipe' | 'browse'
  soundOn: boolean
  onToggleMastered: (sectionId: string, mastered: boolean) => void
  onPracticeSection: (sectionId: string, title: string, pool?: 'official' | 'ai') => void
  onOpenReader?: (page: number) => void
  onCardXp: (delta: number) => void
}) {
  const [view, setView] = useState<'swipe' | 'browse'>(initialViewMode)
  const [scope, setScope] = useState<string>(initialSectionId || 'core')
  const [browseFilter, setBrowseFilter] = useState<'all' | 'core' | 'todo'>('all')
  const [openSec, setOpenSec] = useState<string | null>(initialSectionId || book.sections[0]?.id || null)

  const [deck, setDeck] = useState<BiteCard[]>([])
  const [cardIdx, setCardIdx] = useState(0)
  const [rememberedIds, setRememberedIds] = useState<Record<string, boolean>>(() => loadRememberedCards(book.id))
  const [dir, setDir] = useState<'next' | 'prev'>('next')
  const [xpPop, setXpPop] = useState<number | null>(null)
  const [revealVal, setRevealVal] = useState(false)
  const touchStartX = useRef<number | null>(null)

  useEffect(() => {
    setRememberedIds(loadRememberedCards(book.id))
  }, [book.id])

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

      s.pitfalls.slice(0, 4).forEach((pf, fi) => {
        out.push({
          id: `${s.id}-pf-${fi}`,
          sectionId: s.id,
          sectionTitle: sTitle,
          chapterTitle: cTitle,
          pageRange: pg,
          kind: 'pitfall',
          tag: '易错避坑',
          title: `${sTitle} · 容易混淆`,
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
    <div className="space-y-6 animate-enter">
      {/* 顶部标题与简洁文字切换 */}
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="type-page-title">{view === 'swipe' ? '重点快刷' : '重点目录'}</h1>
          <p className="type-meta mt-1 tabular-nums" style={{ color: 'var(--muted)' }}>
            {view === 'swipe'
              ? '一条一条轻松过 · 手机左右滑切卡'
              : `核心必考 ${coreCount} 节 · 已掌握 ${masteredCount}/${book.sections.length} 节`}
          </p>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={() => setView('swipe')}
            aria-selected={view === 'swipe'}
            className="u-tab inline-flex items-center gap-1"
          >
            <Layers size={14} /> 快刷
          </button>
          <button
            type="button"
            onClick={() => setView('browse')}
            aria-selected={view === 'browse'}
            className="u-tab inline-flex items-center gap-1"
          >
            <List size={14} /> 目录
          </button>
        </div>
      </div>

      {view === 'swipe' ? (
        <div className="space-y-5 max-w-[680px] mx-auto">
          {/* 下划线范围选择 + 已记进度 */}
          <div className="flex items-center justify-between gap-4">
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="clean-input text-[14px] font-medium max-w-[66%] cursor-pointer"
            >
              <option value="core">核心必考 16 节（推荐）</option>
              <option value="all">全书 38 节全部要点</option>
              {book.sections.map((s) => (
                <option key={s.id} value={s.id}>{shortSectionTitle(s.title)}</option>
              ))}
            </select>

            <span className="type-meta font-semibold tabular-nums shrink-0" style={{ color: 'var(--muted)' }}>
              已记 {doneCount}/{totalCards}
            </span>
          </div>

          {/* 极细进度线 */}
          <div className="h-[3px] rounded-full overflow-hidden" style={{ background: 'var(--surface-subtle)' }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${totalCards > 0 ? Math.round(((cardIdx + 1) / totalCards) * 100) : 0}%`,
                background: 'var(--accent)',
              }}
            />
          </div>

          {/* 开放式书页阅读舞台（直接铺在纸面上，零矩形大白框套文字） */}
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
                  className="pointer-events-none absolute top-0 right-2 z-20 inline-flex items-center gap-1 text-[14px] font-bold animate-xp"
                  style={{ color: 'var(--ok)' }}
                >
                  <Zap size={14} fill="currentColor" /> +{xpPop} XP
                </span>
              )}

              <article
                key={`${card.id}-${cardIdx}`}
                className={`py-7 sm:py-10 min-h-[310px] sm:min-h-[350px] flex flex-col justify-between gap-8 hairline-y select-none ${
                  dir === 'next' ? 'animate-card-next' : 'animate-card-prev'
                }`}
              >
                {/* 极简文字标签行（无彩色胶囊框） */}
                <div className="flex items-center justify-between gap-3 type-meta">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        background:
                          card.kind === 'pitfall'
                            ? 'var(--bad)'
                            : card.kind === 'number'
                              ? 'var(--warn)'
                              : 'var(--accent)',
                      }}
                    />
                    <span
                      className="font-bold shrink-0"
                      style={{
                        color:
                          card.kind === 'pitfall'
                            ? 'var(--bad)'
                            : card.kind === 'number'
                              ? 'var(--warn)'
                              : 'var(--accent)',
                      }}
                    >
                      {card.tag}
                    </span>
                    <span style={{ color: 'var(--line-strong)' }}>·</span>
                    <span className="truncate" style={{ color: 'var(--muted)' }}>
                      {card.sectionTitle}
                    </span>
                  </div>
                  <span className="tabular-nums shrink-0" style={{ color: 'var(--muted)' }}>
                    {cardIdx + 1} / {deck.length}
                  </span>
                </div>

                {/* 大字舒展正文 */}
                <div className="space-y-5 my-auto">
                  <h2 className="type-card-title">{card.title}</h2>

                  {card.kind === 'number' && card.value ? (
                    <div className="space-y-4 pt-1">
                      <button
                        type="button"
                        onClick={() => { setRevealVal(true); if (soundOn) playFlip() }}
                        className="text-left cursor-pointer group focus:outline-none"
                      >
                        {revealVal ? (
                          <div
                            className="text-[24px] sm:text-[30px] font-bold tabular-nums leading-snug break-words"
                            style={{ color: 'var(--warn)' }}
                          >
                            {card.value}
                          </div>
                        ) : (
                          <div
                            className="inline-block text-[18px] sm:text-[20px] font-medium pb-1 border-b-2 border-dashed transition group-hover:opacity-75"
                            style={{ color: 'var(--muted)', borderColor: 'var(--warn)' }}
                          >
                            轻点这里，揭晓关键数字
                          </div>
                        )}
                      </button>
                      {revealVal && card.bullets.length > 0 && (
                        <p className="read-body" style={{ color: 'var(--ink-secondary)' }}>
                          {highlightText(card.bullets.join(' · '))}
                        </p>
                      )}
                    </div>
                  ) : (
                    <ul
                      className={`space-y-3 type-card-body ${card.kind === 'pitfall' ? 'pitfall-rule' : ''}`}
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      {card.bullets.map((b, i) => (
                        <li key={i} className="leading-[1.82]">
                          {highlightText(b)}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* 页脚来源与直达刷题 */}
                <div className="flex items-center justify-between gap-2 type-meta" style={{ color: 'var(--muted)' }}>
                  {onOpenReader && (book.hasPages || book.hasText) ? (
                    <button
                      type="button"
                      onClick={() => onOpenReader(book.sections.find((sec) => sec.id === card.sectionId)?.startPage || 1)}
                      className="truncate inline-flex items-center gap-1 cursor-pointer hover:opacity-75"
                      style={{ color: 'var(--muted)' }}
                    >
                      <BookOpen size={12} /> {card.chapterTitle} · {card.pageRange}
                    </button>
                  ) : (
                    <span className="truncate">{card.chapterTitle} · {card.pageRange}</span>
                  )}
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

              {/* 拇指友好操作栏 */}
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3 mt-6">
                <button
                  type="button"
                  disabled={cardIdx === 0}
                  onClick={goPrev}
                  className="btn-subtle h-12 text-[14px] flex items-center justify-center gap-1 disabled:opacity-35"
                >
                  <ChevronLeft size={17} /> 上一条
                </button>
                <button
                  type="button"
                  onClick={() => goNext(false)}
                  className="h-12 rounded-full font-semibold text-[14px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.97] transition"
                  style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}
                >
                  <RotateCcw size={15} /> 再看一遍
                </button>
                <button
                  type="button"
                  onClick={() => goNext(true)}
                  className="btn-ok h-12 text-[14.5px] flex items-center justify-center gap-1.5"
                >
                  <Check size={17} strokeWidth={2.5} /> 记住了
                </button>
              </div>
              <p className="text-center type-meta mt-3" style={{ color: 'var(--muted)' }}>
                “再看一遍”会放回后面稍后重现
              </p>
            </div>
          )}
        </div>
      ) : (
        /* 开放式重点目录（纸面排版 + 细线分隔） */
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

          <div className="space-y-9">
            {book.parts.map((part) => (
              <div key={part.name} className="space-y-6">
                <h2 className="type-meta font-bold tracking-wider" style={{ color: 'var(--muted)' }}>
                  {part.name}
                </h2>
                {part.chapters.map((ch) => {
                  const secs = ch.sectionIds
                    .map((id) => book.sections.find((s) => s.id === id))
                    .filter((s): s is SectionData => Boolean(s) && matchBrowse(s!))
                  if (!secs.length) return null
                  return (
                    <div key={ch.name} className="space-y-1">
                      <div className="type-section-title pb-1.5">{ch.name}</div>
                      <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                        {secs.map((s) => {
                          const isOpen = openSec === s.id
                          const mastered = Boolean(sectionProgress[`${book.id}::${s.id}`]?.mastered)
                          return (
                            <article key={s.id} id={`sec-point-${s.id}`} className="scroll-mt-16" style={{ borderColor: 'var(--line)' }}>
                              <button
                                type="button"
                                onClick={() => setOpenSec(isOpen ? null : s.id)}
                                className="w-full py-4 flex items-start justify-between gap-3 text-left cursor-pointer"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center flex-wrap gap-x-2">
                                    <span className="text-[15.5px] font-semibold">{s.title}</span>
                                    <span
                                      className="inline-flex items-center gap-0.5 type-meta font-medium"
                                      style={{ color: s.importance === 3 ? 'var(--warn)' : 'var(--muted)' }}
                                    >
                                      {s.importance === 3 && <Star size={11.5} fill="currentColor" />}
                                      {importanceLabel(s.importance)}
                                    </span>
                                    {mastered && <span className="type-meta font-medium" style={{ color: 'var(--ok)' }}>· 已掌握</span>}
                                  </div>
                                  <p className="type-meta mt-0.5 line-clamp-1" style={{ color: 'var(--muted)' }}>
                                    p.{s.startPage}-{s.endPage} · {s.questionCount}题 · {s.summary}
                                  </p>
                                </div>
                                {isOpen ? <ChevronDown size={18} className="mt-1 shrink-0" style={{ color: 'var(--muted)' }} /> : <ChevronRight size={18} className="mt-1 shrink-0" style={{ color: 'var(--muted)' }} />}
                              </button>

                              {isOpen && (
                                <div className="pb-7 pt-1 space-y-6 animate-enter max-w-[720px]">
                                  <div className="flex items-center flex-wrap gap-2.5">
                                    <button
                                      type="button"
                                      onClick={() => { setScope(s.id); setView('swipe') }}
                                      className="btn-primary h-9 px-4 text-[13.5px] inline-flex items-center gap-1.5"
                                    >
                                      <Layers size={14} /> 逐条快刷
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onToggleMastered(s.id, !mastered)}
                                      className="btn-subtle h-9 px-4 text-[13.5px] inline-flex items-center gap-1.5"
                                      style={mastered ? { background: 'var(--ok-soft)', color: 'var(--ok)' } : undefined}
                                    >
                                      <CheckCircle2 size={14} /> {mastered ? '已掌握' : '标为已掌握'}
                                    </button>
                                    {(() => {
                                      const offCnt = book.questions.filter((q) => q.sectionId === s.id && !isAiQuestion(q)).length
                                      const aiCnt = book.questions.filter((q) => q.sectionId === s.id && isAiQuestion(q)).length
                                      return (
                                        <>
                                          {offCnt > 0 && (
                                            <button
                                              type="button"
                                              onClick={() => onPracticeSection(s.id, shortSectionTitle(s.title), 'official')}
                                              className="btn-subtle h-9 px-4 text-[13.5px] inline-flex items-center gap-1.5"
                                            >
                                              <Play size={13} fill="currentColor" /> 原题 {offCnt}
                                            </button>
                                          )}
                                          {aiCnt > 0 && (
                                            <button
                                              type="button"
                                              onClick={() => onPracticeSection(s.id, shortSectionTitle(s.title), 'ai')}
                                              className="btn-subtle h-9 px-4 text-[13.5px] inline-flex items-center gap-1.5"
                                              style={{ background: 'var(--violet-soft)', color: 'var(--violet)' }}
                                            >
                                              <Play size={13} fill="currentColor" /> 预测 {aiCnt}
                                            </button>
                                          )}
                                          {onOpenReader && (book.hasPages || book.hasText) && (
                                            <button
                                              type="button"
                                              onClick={() => onOpenReader(s.startPage)}
                                              className="btn-subtle h-9 px-4 text-[13.5px] inline-flex items-center gap-1.5"
                                            >
                                              <BookOpen size={13.5} /> 读原文
                                            </button>
                                          )}
                                        </>
                                      )
                                    })()}
                                  </div>

                                  <div className="space-y-5">
                                    {s.keyPoints.map((kp, idx) => (
                                      <div key={idx} className="space-y-2">
                                        <div className="flex items-baseline gap-2">
                                          <h3 className="text-[15.5px] font-bold">{kp.title}</h3>
                                          {kp.level === 3 && <span className="text-[12px] font-semibold" style={{ color: 'var(--warn)' }}>必考</span>}
                                        </div>
                                        <ul className="space-y-2 read-body" style={{ color: 'var(--ink-secondary)' }}>
                                          {kp.points.flatMap((pt) => splitBiteBullets(pt)).map((line, j) => (
                                            <li key={j} className="pl-3.5 relative">
                                              <span
                                                className="w-1.5 h-1.5 rounded-full absolute left-0 top-[0.68em]"
                                                style={{ background: 'var(--accent)', opacity: 0.55 }}
                                              />
                                              {highlightText(line)}
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                    ))}
                                  </div>

                                  {s.numbers.length > 0 && (
                                    <div className="divide-y hairline-y" style={{ borderColor: 'var(--line)' }}>
                                      {s.numbers.map((num, idx) => (
                                        <div key={idx} className="py-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 sm:gap-6 read-body">
                                          <span className="min-w-0 break-words" style={{ color: 'var(--ink-secondary)' }}>{num.item}</span>
                                          <span
                                            className="font-bold tabular-nums sm:text-right break-words [overflow-wrap:anywhere] sm:max-w-[56%]"
                                            style={{ color: 'var(--warn)' }}
                                          >
                                            {num.value}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {s.pitfalls.length > 0 && (
                                    <div className="pitfall-rule space-y-2">
                                      <div className="type-meta font-bold" style={{ color: 'var(--bad)' }}>易错避坑</div>
                                      <ul className="space-y-1.5 read-body" style={{ color: 'var(--ink-secondary)' }}>
                                        {s.pitfalls.map((p, idx) => <li key={idx}>{highlightText(p)}</li>)}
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
