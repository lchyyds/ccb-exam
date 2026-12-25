import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Hash, Sparkles, Star, Play } from 'lucide-react'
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
    <div className="space-y-5 animate-enter">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">全书考试重点</h1>
        <p className="text-[13px] mt-0.5 tabular-nums" style={{ color: 'var(--muted)' }}>
          逐节通读 294 页梳理 · 核心必考 {coreCount} 节 · 已掌握 {masteredCount}/{book.sections.length} 节
        </p>
      </div>

      <div className="flex items-center gap-2">
        {[
          { k: 'all' as const, label: `全部 (${book.sections.length})` },
          { k: 'core' as const, label: `核心必考 (${coreCount})` },
          { k: 'todo' as const, label: `未掌握 (${book.sections.length - masteredCount})` },
        ].map((item) => (
          <button
            key={item.k}
            type="button"
            onClick={() => setFilter(item.k)}
            className="h-8 px-3.5 rounded-full text-[13px] font-medium cursor-pointer transition"
            style={{
              background: filter === item.k ? 'var(--accent)' : 'var(--surface)',
              color: filter === item.k ? 'var(--accent-ink)' : 'var(--ink-secondary)',
              border: `1px solid ${filter === item.k ? 'var(--accent)' : 'var(--line)'}`,
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="space-y-6">
        {book.parts.map((part) => (
          <div key={part.name} className="space-y-4">
            <h2 className="text-[13px] font-semibold px-1" style={{ color: 'var(--muted)' }}>
              {part.name}
            </h2>
            {part.chapters.map((ch) => {
              const secs = ch.sectionIds
                .map((id) => book.sections.find((s) => s.id === id))
                .filter((s): s is SectionData => Boolean(s) && matchFilter(s!))
              if (!secs.length) return null
              return (
                <div key={ch.name} className="space-y-2">
                  <div className="text-[15px] font-semibold px-1">{ch.name}</div>
                  <div className="space-y-2.5">
                    {secs.map((s) => {
                      const isOpen = openSec === s.id
                      const mastered = Boolean(sectionProgress[`${book.id}::${s.id}`]?.mastered)
                      return (
                        <article
                          key={s.id}
                          id={`sec-point-${s.id}`}
                          className="card-surface overflow-hidden scroll-mt-16"
                        >
                          <button
                            type="button"
                            onClick={() => setOpenSec(isOpen ? null : s.id)}
                            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center flex-wrap gap-1.5">
                                <span className="text-[14.5px] font-semibold">{s.title}</span>
                                <span
                                  className="inline-flex items-center gap-0.5 text-[11px] font-medium px-1.5 py-0.5 rounded"
                                  style={{
                                    background: s.importance === 3 ? 'var(--warn-soft)' : s.importance === 2 ? 'var(--accent-soft)' : 'var(--surface-subtle)',
                                    color: s.importance === 3 ? 'var(--warn)' : s.importance === 2 ? 'var(--accent)' : 'var(--muted)',
                                  }}
                                >
                                  {s.importance === 3 && <Star size={10} fill="currentColor" />}
                                  {importanceLabel(s.importance)}
                                </span>
                                {mastered && (
                                  <span className="text-[11px] font-medium px-1.5 py-0.5 rounded" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}>
                                    已掌握
                                  </span>
                                )}
                              </div>
                              <p className="text-[12.5px] mt-1 line-clamp-2" style={{ color: 'var(--muted)' }}>
                                p.{s.startPage}-{s.endPage} · {s.questionCount}题 · {s.summary}
                              </p>
                            </div>
                            {isOpen ? <ChevronDown size={18} style={{ color: 'var(--muted)' }} /> : <ChevronRight size={18} style={{ color: 'var(--muted)' }} />}
                          </button>

                          {isOpen && (
                            <div className="hairline-t px-4 sm:px-5 py-4 space-y-5 animate-enter">
                              {/* Quick section actions */}
                              <div className="flex items-center flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => onToggleMastered(s.id, !mastered)}
                                  className="h-9 px-3.5 rounded-xl text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
                                  style={{
                                    background: mastered ? 'var(--ok-soft)' : 'var(--surface-subtle)',
                                    color: mastered ? 'var(--ok)' : 'var(--ink)',
                                  }}
                                >
                                  <CheckCircle2 size={15} />
                                  {mastered ? '已掌握（点击取消）' : '标为已掌握'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onPracticeSection(s.id, shortSectionTitle(s.title))}
                                  className="btn-primary h-9 px-3.5 text-[13px] flex items-center gap-1.5"
                                >
                                  <Play size={14} fill="currentColor" />
                                  刷本节课后题 ({s.questionCount})
                                </button>
                              </div>

                              {/* Key points */}
                              <div className="space-y-4">
                                {s.keyPoints.map((kp, idx) => (
                                  <div key={idx} className="space-y-1.5">
                                    <div className="flex items-center gap-2">
                                      <h3 className="text-[14.5px] font-semibold" style={{ color: 'var(--ink)' }}>
                                        {kp.title}
                                      </h3>
                                      {kp.level === 3 && (
                                        <span className="text-[10.5px] px-1.5 py-0.5 rounded font-medium" style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}>
                                          必考
                                        </span>
                                      )}
                                    </div>
                                    <ul className="space-y-1.5 pl-4 list-disc read-body" style={{ color: 'var(--ink-secondary)' }}>
                                      {kp.points.map((pt, j) => (
                                        <li key={j} className="marker:opacity-50">{pt}</li>
                                      ))}
                                    </ul>
                                  </div>
                                ))}
                              </div>

                              {/* Key Numbers */}
                              {s.numbers.length > 0 && (
                                <div className="rounded-xl p-3.5 space-y-2" style={{ background: 'var(--surface-subtle)' }}>
                                  <div className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: 'var(--accent)' }}>
                                    <Hash size={14} /> 必背数字 / 期限 / 门槛
                                  </div>
                                  <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                                    {s.numbers.map((num, idx) => (
                                      <div key={idx} className="py-2 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 text-[13px]" style={{ borderColor: 'var(--line)' }}>
                                        <span style={{ color: 'var(--ink-secondary)' }}>{num.item}</span>
                                        <span className="font-semibold tabular-nums shrink-0 sm:text-right" style={{ color: 'var(--ink)' }}>{num.value}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Pitfalls */}
                              {s.pitfalls.length > 0 && (
                                <div className="rounded-xl p-3.5 space-y-1.5" style={{ background: 'var(--bad-soft)' }}>
                                  <div className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: 'var(--bad)' }}>
                                    <AlertTriangle size={14} /> 易错混淆与避坑提示
                                  </div>
                                  <ul className="space-y-1.5 pl-4 list-disc text-[13.5px] leading-relaxed" style={{ color: 'var(--ink)' }}>
                                    {s.pitfalls.map((p, idx) => (
                                      <li key={idx}>{p}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                              {/* Predicted questions */}
                              {s.predictedQuestions.length > 0 && (
                                <div className="rounded-xl p-3.5 space-y-1.5" style={{ background: 'var(--accent-soft)' }}>
                                  <div className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: 'var(--accent)' }}>
                                    <Sparkles size={14} /> 课后题外 · 可能重点考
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
