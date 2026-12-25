import { useMemo, useState } from 'react'
import { Eye, EyeOff, Search } from 'lucide-react'
import type { BookData, Question } from '../types'
import { highlightText } from '../highlight'
import { formatAnswer, isAiQuestion, shortSectionTitle, typeLabel } from '../utils'

export type MemTab = 'numbers' | 'pitfalls' | 'predicted' | 'search'

export function MemoryPage({
  book,
  initialTab = 'numbers',
  onOpenQuestion,
}: {
  book: BookData
  initialTab?: MemTab
  onOpenQuestion: (q: Question) => void
}) {
  const [tab, setTab] = useState<MemTab>(initialTab)
  const [hideValues, setHideValues] = useState(false)
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({})
  const [query, setQuery] = useState('')
  const [chapterFilter, setChapterFilter] = useState('all')

  const allChapters = useMemo(
    () => book.parts.flatMap((p) => p.chapters.map((c) => c.name)),
    [book],
  )

  const allNumbers = useMemo(() => {
    const out: Array<{ key: string; sectionTitle: string; chapter: string; item: string; value: string; note?: string }> = []
    for (const s of book.sections) {
      if (chapterFilter !== 'all' && s.chapter !== chapterFilter) continue
      s.numbers.forEach((n, i) => {
        out.push({
          key: `${s.id}-n-${i}`,
          sectionTitle: shortSectionTitle(s.title),
          chapter: s.chapter,
          item: n.item,
          value: n.value,
          note: n.note,
        })
      })
    }
    return out
  }, [book, chapterFilter])

  const allPitfalls = useMemo(() => {
    const out: Array<{ key: string; sectionTitle: string; chapter: string; text: string }> = []
    for (const s of book.sections) {
      if (chapterFilter !== 'all' && s.chapter !== chapterFilter) continue
      s.pitfalls.forEach((t, i) => out.push({ key: `${s.id}-p-${i}`, sectionTitle: shortSectionTitle(s.title), chapter: s.chapter, text: t }))
    }
    return out
  }, [book, chapterFilter])

  const allPredicted = useMemo(() => {
    const out: Array<{ key: string; sectionTitle: string; chapter: string; text: string }> = []
    for (const s of book.sections) {
      if (chapterFilter !== 'all' && s.chapter !== chapterFilter) continue
      s.predictedQuestions.forEach((t, i) => out.push({ key: `${s.id}-pr-${i}`, sectionTitle: shortSectionTitle(s.title), chapter: s.chapter, text: t }))
    }
    return out
  }, [book, chapterFilter])

  const searchResults = useMemo(() => {
    const kw = query.trim().toLowerCase()
    if (!kw) return { qs: [] as Question[], nums: [] as typeof allNumbers, kps: [] as Array<{ section: string; title: string; point: string }> }
    const qs = book.questions.filter(
      (q) =>
        q.stem.toLowerCase().includes(kw) ||
        q.options.some((o) => o.text.toLowerCase().includes(kw)) ||
        (q.explanation || '').toLowerCase().includes(kw),
    ).slice(0, 40)
    const nums = book.sections.flatMap((s) =>
      s.numbers
        .filter((n) => n.item.toLowerCase().includes(kw) || n.value.toLowerCase().includes(kw) || (n.note || '').toLowerCase().includes(kw))
        .map((n, i) => ({ key: `${s.id}-${i}`, sectionTitle: shortSectionTitle(s.title), chapter: s.chapter, ...n })),
    ).slice(0, 30)
    const kps: Array<{ section: string; title: string; point: string }> = []
    for (const s of book.sections) {
      for (const g of s.keyPoints) {
        for (const pt of g.points) {
          if (pt.toLowerCase().includes(kw) || g.title.toLowerCase().includes(kw)) {
            kps.push({ section: shortSectionTitle(s.title), title: g.title, point: pt })
            if (kps.length >= 30) break
          }
        }
        if (kps.length >= 30) break
      }
    }
    return { qs, nums, kps }
  }, [book, query])

  return (
    <div className="space-y-6 animate-enter">
      <div>
        <h1 className="type-page-title">速记中心</h1>
        <p className="type-meta mt-1" style={{ color: 'var(--muted)' }}>
          考前冲刺：遮挡背数字、易错避坑、高频预测与全书搜索
        </p>
      </div>

      {/* 极简四列下划线页签 */}
      <div className="grid grid-cols-4 hairline-b">
        {[
          { k: 'numbers' as const, label: '数字' },
          { k: 'pitfalls' as const, label: '避坑' },
          { k: 'predicted' as const, label: '预测' },
          { k: 'search' as const, label: '搜索' },
        ].map((t) => (
          <button
            key={t.k}
            type="button"
            aria-selected={tab === t.k}
            onClick={() => setTab(t.k)}
            className="u-tab text-center"
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab !== 'search' && (
        <div className="flex items-center justify-between gap-4">
          <select
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
            className="clean-input text-[14px] font-medium max-w-[65%] cursor-pointer"
          >
            <option value="all">全部章节</option>
            {allChapters.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          {tab === 'numbers' && (
            <button
              type="button"
              onClick={() => { setHideValues((v) => !v); setRevealedKeys({}) }}
              className="btn-subtle h-9 px-3.5 text-[13px] inline-flex items-center gap-1.5 shrink-0"
            >
              {hideValues ? <Eye size={14} /> : <EyeOff size={14} />}
              {hideValues ? '显示全部' : '遮挡背诵'}
            </button>
          )}
        </div>
      )}

      {tab === 'numbers' && (
        <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
          {allNumbers.map((n) => {
            const masked = hideValues && !revealedKeys[n.key]
            return (
              <div
                key={n.key}
                onClick={() => {
                  if (hideValues) setRevealedKeys((prev) => ({ ...prev, [n.key]: !prev[n.key] }))
                }}
                className={`py-4 space-y-1 ${hideValues ? 'cursor-pointer select-none' : ''}`}
                style={{ borderColor: 'var(--line)' }}
              >
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 sm:gap-6">
                  <span className="read-body font-medium flex-1 min-w-0 break-words">{n.item}</span>
                  {masked ? (
                    <span
                      className="text-[14px] font-medium self-start sm:self-auto pb-0.5 border-b border-dashed shrink-0"
                      style={{ color: 'var(--muted)', borderColor: 'var(--warn)' }}
                    >
                      轻点查看
                    </span>
                  ) : (
                    <span
                      className="read-body font-bold tabular-nums self-start sm:self-auto sm:max-w-[52%] sm:text-right break-words [overflow-wrap:anywhere]"
                      style={{ color: 'var(--warn)' }}
                    >
                      {n.value}
                    </span>
                  )}
                </div>
                <div className="type-meta" style={{ color: 'var(--muted)' }}>
                  {n.sectionTitle}{n.note ? ` · ${n.note}` : ''}
                </div>
              </div>
            )
          })}
          {allNumbers.length === 0 && (
            <p className="py-12 text-center read-body" style={{ color: 'var(--muted)' }}>本章节暂无数字速记条目</p>
          )}
        </div>
      )}

      {tab === 'pitfalls' && (
        <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
          {allPitfalls.map((p) => (
            <div key={p.key} className="py-4" style={{ borderColor: 'var(--line)' }}>
              <div className="pitfall-rule space-y-1">
                <div className="type-meta font-semibold" style={{ color: 'var(--bad)' }}>{p.sectionTitle}</div>
                <p className="read-body" style={{ color: 'var(--ink)' }}>{highlightText(p.text)}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'predicted' && (
        <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
          {allPredicted.map((p) => (
            <div key={p.key} className="py-4" style={{ borderColor: 'var(--line)' }}>
              <div className="quote-rule space-y-1">
                <div className="type-meta font-semibold" style={{ color: 'var(--accent)' }}>{p.sectionTitle}</div>
                <p className="read-body" style={{ color: 'var(--ink)' }}>{highlightText(p.text)}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'search' && (
        <div className="space-y-7">
          <div className="relative">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜关键词，如：20万、956196、支票、反洗钱…"
              className="clean-input w-full h-11 pl-10 pr-4 text-[15px]"
            />
          </div>

          {query.trim() && (
            <div className="space-y-8">
              {searchResults.nums.length > 0 && (
                <section className="space-y-2">
                  <h3 className="type-meta font-semibold" style={{ color: 'var(--muted)' }}>
                    匹配数字 / 阈值（{searchResults.nums.length}）
                  </h3>
                  <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                    {searchResults.nums.map((n) => (
                      <div key={n.key} className="py-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 sm:gap-4 read-body" style={{ borderColor: 'var(--line)' }}>
                        <span className="min-w-0 break-words">
                          {n.item} <span className="type-meta" style={{ color: 'var(--muted)' }}>· {n.sectionTitle}</span>
                        </span>
                        <span className="font-bold tabular-nums break-words [overflow-wrap:anywhere] sm:text-right sm:max-w-[52%]" style={{ color: 'var(--warn)' }}>
                          {n.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {searchResults.qs.length > 0 && (
                <section className="space-y-2">
                  <h3 className="type-meta font-semibold" style={{ color: 'var(--muted)' }}>
                    匹配题目（{searchResults.qs.length}）
                  </h3>
                  <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                    {searchResults.qs.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => onOpenQuestion(q)}
                        className="w-full py-3.5 text-left space-y-1 cursor-pointer hover:opacity-75"
                        style={{ borderColor: 'var(--line)' }}
                      >
                        <div className="flex items-center gap-2 type-meta">
                          {isAiQuestion(q) && (
                            <span className="font-bold" style={{ color: 'var(--violet)' }}>预测</span>
                          )}
                          <span className="font-semibold" style={{ color: 'var(--accent)' }}>{typeLabel(q.type)}</span>
                          <span style={{ color: 'var(--muted)' }}>p.{q.page}</span>
                          <span className="ml-auto font-semibold" style={{ color: 'var(--ok)' }}>答案：{formatAnswer(q, q.answer)}</span>
                        </div>
                        <p className="read-body line-clamp-2">{q.stem}</p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {searchResults.kps.length > 0 && (
                <section className="space-y-2">
                  <h3 className="type-meta font-semibold" style={{ color: 'var(--muted)' }}>
                    匹配重点（{searchResults.kps.length}）
                  </h3>
                  <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                    {searchResults.kps.map((k, idx) => (
                      <div key={idx} className="py-3.5" style={{ borderColor: 'var(--line)' }}>
                        <div className="quote-rule space-y-1">
                          <div className="type-meta font-semibold" style={{ color: 'var(--accent)' }}>
                            {k.section} · {k.title}
                          </div>
                          <p className="read-body" style={{ color: 'var(--ink)' }}>{highlightText(k.point)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {!searchResults.nums.length && !searchResults.qs.length && !searchResults.kps.length && (
                <p className="py-10 text-center read-body" style={{ color: 'var(--muted)' }}>没有找到与“{query}”相关的内容</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
