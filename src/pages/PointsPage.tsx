import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Hash, Play, Sparkles, Star } from 'lucide-react'
import type { BookData, SectionData, SectionProgress } from '../types'
import { importanceLabel, shortSectionTitle } from '../utils'

export function PointsPage({
  book,
  sectionProgress,
  initialSectionId,
  onToggleMastered,
  onPracticeSection,
}: {
  book: BookData
  sectionProgress: Record<string, SectionProgress>
  initialSectionId?: string | null
  onToggleMastered: (sectionId: string, mastered: boolean) => void
  onPracticeSection: (sectionId: string, title: string) => void
}) {
  const [filter, setFilter] = useState<'all' | 'core' | 'todo'>('all')
  const [openSec, setOpenSec] = useState<string | null>(initialSectionId || book.sections[0]?.id || null)

  useEffect(() => {
    if (initialSectionId) {
      setOpenSec(initialSectionId)
      setFilter('all')
      window.setTimeout(() => {
        document.getElementById(`sec-point-${initialSectionId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 60)
    }
  }, [initialSectionId])

  const matchFilter = (s: SectionData) => {
    if (filter === 'core') return s.importance === 3
    if (filter === 'todo') return !sectionProgress[`${book.id}::${s.id}`]?.mastered
    return true
  }

  const coreCount = book.sections.filter((s) => s.importance === 3).length
  const masteredCount = book.sections.filter((s) => sectionProgress[`${book.id}::${s.id}`]?.mastered).length

  return (
    <div className="space-y-6 animate-enter">
      <div>
        <h1 className="text-[28px] font-semibold tracking-[-0.025em]">全书考试重点</h1>
        <p className="text-[13.5px] mt-1 tabular-nums" style={{ color: 'var(--muted)' }}>
          逐节通读 294 页 · 核心必考 {coreCount} 节 · 已掌握 {masteredCount}/{book.sections.length} 节
        </p>
      </div>

      {/* Underline tabs */}
      <div className="flex items-center gap-6 hairline-b">
        {[
          { k: 'all' as const, label: `全部 ${book.sections.length}` },
          { k: 'core' as const, label: `核心必考 ${coreCount}` },
          { k: 'todo' as const, label: `未掌握 ${book.sections.length - masteredCount}` },
        ].map((item) => (
          <button
            key={item.k}
            type="button"
            aria-selected={filter === item.k}
            onClick={() => setFilter(item.k)}
            className="u-tab"
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="space-y-8">
        {book.parts.map((part) => (
          <div key={part.name} className="space-y-6">
            <h2 className="text-[12px] font-semibold tracking-wider" style={{ color: 'var(--muted)' }}>
              {part.name}
            </h2>
            {part.chapters.map((ch) => {
              const secs = ch.sectionIds
                .map((id) => book.sections.find((s) => s.id === id))
                .filter((s): s is SectionData => Boolean(s) && matchFilter(s!))
              if (!secs.length) return null
              return (
                <div key={ch.name} className="space-y-1">
                  <div className="text-[16px] font-semibold pb-1">{ch.name}</div>
                  <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                    {secs.map((s) => {
                      const isOpen = openSec === s.id
                      const mastered = Boolean(sectionProgress[`${book.id}::${s.id}`]?.mastered)
                      return (
                        <article
                          key={s.id}
                          id={`sec-point-${s.id}`}
                          className="scroll-mt-16"
                          style={{ borderColor: 'var(--line)' }}
                        >
                          <button
                            type="button"
                            onClick={() => setOpenSec(isOpen ? null : s.id)}
                            className="w-full py-4 flex items-start justify-between gap-3 text-left cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                                <span className="text-[15px] font-semibold">{s.title}</span>
                                <span
                                  className="inline-flex items-center gap-0.5 text-[11.5px] font-medium"
                                  style={{ color: s.importance === 3 ? 'var(--warn)' : s.importance === 2 ? 'var(--accent)' : 'var(--muted)' }}
                                >
                                  {s.importance === 3 && <Star size={11} fill="currentColor" />}
                                  {importanceLabel(s.importance)}
                                </span>
                                {mastered && (
                                  <span className="text-[11.5px] font-medium" style={{ color: 'var(--ok)' }}>
                                    · 已掌握
                                  </span>
                                )}
                              </div>
                              <p className="text-[13px] mt-1 line-clamp-2" style={{ color: 'var(--muted)' }}>
                                p.{s.startPage}-{s.endPage} · {s.questionCount}题 · {s.summary}
                              </p>
                            </div>
                            {isOpen ? (
                              <ChevronDown size={18} className="mt-1 shrink-0" style={{ color: 'var(--muted)' }} />
                            ) : (
                              <ChevronRight size={18} className="mt-1 shrink-0" style={{ color: 'var(--muted)' }} />
                            )}
                          </button>

                          {isOpen && (
                            <div className="pb-6 pt-1 space-y-6 animate-enter">
                              <div className="flex items-center flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => onToggleMastered(s.id, !mastered)}
                                  className="h-9 px-4 rounded-full text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
                                  style={{
                                    background: mastered ? 'var(--ok-soft)' : 'var(--surface-subtle)',
                                    color: mastered ? 'var(--ok)' : 'var(--ink)',
                                  }}
                                >
                                  <CheckCircle2 size={15} />
                                  {mastered ? '已掌握' : '标为已掌握'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onPracticeSection(s.id, shortSectionTitle(s.title))}
                                  className="btn-primary h-9 px-4 text-[13px] flex items-center gap-1.5"
                                >
                                  <Play size={13} fill="currentColor" />
                                  刷本节 {s.questionCount} 题
                                </button>
                              </div>

                              <div className="space-y-5">
                                {s.keyPoints.map((kp, idx) => (
                                  <div key={idx} className="space-y-2">
                                    <div className="flex items-baseline gap-2">
                                      <h3 className="text-[15px] font-semibold" style={{ color: 'var(--ink)' }}>
                                        {kp.title}
                                      </h3>
                                      {kp.level === 3 && (
                                        <span className="text-[11px] font-semibold" style={{ color: 'var(--warn)' }}>
                                          必考
                                        </span>
                                      )}
                                    </div>
                                    <ul className="space-y-2 pl-4 list-disc read-body" style={{ color: 'var(--ink-secondary)' }}>
                                      {kp.points.map((pt, j) => (
                                        <li key={j} className="marker:opacity-45">{pt}</li>
                                      ))}
                                    </ul>
                                  </div>
                                ))}
                              </div>

                              {s.numbers.length > 0 && (
                                <div className="space-y-2">
                                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: 'var(--accent)' }}>
                                    <Hash size={13.5} /> 必背数字 / 期限 / 门槛
                                  </div>
                                  <div className="divide-y hairline-t hairline-b" style={{ borderColor: 'var(--line)' }}>
                                    {s.numbers.map((num, idx) => (
                                      <div key={idx} className="py-2.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 text-[13.5px]" style={{ borderColor: 'var(--line)' }}>
                                        <span style={{ color: 'var(--ink-secondary)' }}>{num.item}</span>
                                        <span className="font-semibold tabular-nums sm:text-right break-words sm:max-w-[54%]" style={{ color: 'var(--ink)' }}>
                                          {num.value}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {s.pitfalls.length > 0 && (
                                <div className="editorial-callout-bad space-y-2">
                                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: 'var(--bad)' }}>
                                    <AlertTriangle size={13.5} /> 易错混淆与避坑提示
                                  </div>
                                  <ul className="space-y-1.5 pl-4 list-disc text-[13.5px] leading-relaxed" style={{ color: 'var(--ink)' }}>
                                    {s.pitfalls.map((p, idx) => (
                                      <li key={idx}>{p}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                              {s.predictedQuestions.length > 0 && (
                                <div className="editorial-callout space-y-2">
                                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: 'var(--accent)' }}>
                                    <Sparkles size={13.5} /> 课后题外 · 可能重点考
                                  </div>
                                  <ul className="space-y-1.5 pl-4 list-disc text-[13.5px] leading-relaxed" style={{ color: 'var(--ink)' }}>
                                    {s.predictedQuestions.map((p, idx) => (
                                      <li key={idx}>{p}</li>
                                    ))}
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
  )
}
