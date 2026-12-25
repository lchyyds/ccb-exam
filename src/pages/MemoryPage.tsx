import { useMemo, useState } from 'react'
import { AlertTriangle, Eye, EyeOff, Hash, Search, Sparkles } from 'lucide-react'
import type { BookData, Question } from '../types'
import { formatAnswer, shortSectionTitle, typeLabel } from '../utils'

type MemTab = 'numbers' | 'pitfalls' | 'predicted' | 'search'

export function MemoryPage({
  book,
  onOpenQuestion,
}: {
  book: BookData
  onOpenQuestion: (q: Question) => void
}) {
  const [tab, setTab] = useState<MemTab>('numbers')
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
    <div className="space-y-5 animate-enter">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">速记中心</h1>
        <p className="text-[13px] mt-0.5" style={{ color: 'var(--muted)' }}>
          考前冲刺必备：数字期限遮挡背诵、易错混淆与全书搜索
        </p>
      </div>

      {/* Tabs - crisp 4-col grid fits 390px cleanly with zero clipping */}
      <div className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl" style={{ background: 'var(--surface-subtle)' }}>
        {[
          { k: 'numbers' as const, label: '数字', icon: Hash },
          { k: 'pitfalls' as const, label: '避坑', icon: AlertTriangle },
          { k: 'predicted' as const, label: '预测', icon: Sparkles },
          { k: 'search' as const, label: '搜索', icon: Search },
        ].map((t) => {
          const Icon = t.icon
          const active = tab === t.k
          return (
            <button
              key={t.k}
              type="button"
              onClick={() => setTab(t.k)}
              className="h-9 rounded-xl text-[13px] font-medium flex items-center justify-center gap-1 cursor-pointer transition"
              style={{
                background: active ? 'var(--surface)' : 'transparent',
                color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
              }}
            >
              <Icon size={14} /> {t.label}
            </button>
          )
        })}
      </div>

      {tab !== 'search' && (
        <div className="flex items-center justify-between gap-2">
          <select
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
            className="h-9 px-3 rounded-xl text-[13px] outline-none max-w-[66%] cursor-pointer"
            style={{ background: 'var(--surface)', border: '1px solid var(--line)', color: 'var(--ink)' }}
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
              className="btn-subtle h-9 px-3 text-[13px] flex items-center gap-1.5 shrink-0"
            >
              {hideValues ? <Eye size={15} /> : <EyeOff size={15} />}
              {hideValues ? '显示全部' : '遮挡背诵'}
            </button>
          )}
        </div>
      )}

      {tab === 'numbers' && (
        <div className="card-surface divide-y" style={{ borderColor: 'var(--line)' }}>
          {allNumbers.map((n) => {
            const masked = hideValues && !revealedKeys[n.key]
            return (
              <div
                key={n.key}
                onClick={() => {
                  if (hideValues) setRevealedKeys((prev) => ({ ...prev, [n.key]: !prev[n.key] }))
                }}
                className={`px-4 py-3.5 space-y-1 ${hideValues ? 'cursor-pointer select-none' : ''}`}
                style={{ borderColor: 'var(--line)' }}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-3">
                  <span className="text-[14px] font-medium flex-1 min-w-0 break-words">{n.item}</span>
                  <span
                    className="text-[13.5px] font-semibold tabular-nums px-2.5 py-0.5 rounded-lg self-start sm:self-auto sm:max-w-[52%] sm:text-right break-words transition"
                    style={{
                      background: masked ? 'var(--surface-subtle)' : 'var(--accent-soft)',
                      color: masked ? 'var(--muted)' : 'var(--accent)',
                    }}
                  >
                    {masked ? '点击查看' : n.value}
                  </span>
                </div>
                <div className="text-[12px]" style={{ color: 'var(--muted)' }}>
                  {n.sectionTitle}{n.note ? ` · ${n.note}` : ''}
                </div>
              </div>
            )
          })}
          {allNumbers.length === 0 && (
            <p className="p-6 text-center text-[13px]" style={{ color: 'var(--muted)' }}>本章节暂无数字速记条目</p>
          )}
        </div>
      )}

      {tab === 'pitfalls' && (
        <div className="space-y-2.5">
          {allPitfalls.map((p) => (
            <div key={p.key} className="card-surface p-4 space-y-1.5">
              <div className="text-[11.5px] font-medium" style={{ color: 'var(--bad)' }}>{p.sectionTitle}</div>
              <p className="text-[14px] leading-relaxed" style={{ color: 'var(--ink)' }}>{p.text}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'predicted' && (
        <div className="space-y-2.5">
          {allPredicted.map((p) => (
            <div key={p.key} className="card-surface p-4 space-y-1.5">
              <div className="text-[11.5px] font-medium" style={{ color: 'var(--accent)' }}>{p.sectionTitle}</div>
              <p className="text-[14px] leading-relaxed" style={{ color: 'var(--ink)' }}>{p.text}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'search' && (
        <div className="space-y-4">
          <div className="relative">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜关键词，如：20万、956196、支票、反洗钱、协定存款…"
              className="w-full h-11 pl-10 pr-4 rounded-xl text-[15px] outline-none"
              style={{ background: 'var(--surface)', border: '1px solid var(--line)', color: 'var(--ink)' }}
            />
          </div>

          {query.trim() && (
            <div className="space-y-4">
              {searchResults.nums.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-[13px] font-semibold" style={{ color: 'var(--muted)' }}>
                    匹配数字/阈值（{searchResults.nums.length}）
                  </h3>
                  <div className="card-surface divide-y" style={{ borderColor: 'var(--line)' }}>
                    {searchResults.nums.map((n) => (
                      <div key={n.key} className="px-4 py-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 sm:gap-3 text-[13.5px]" style={{ borderColor: 'var(--line)' }}>
                        <span className="min-w-0 break-words">{n.item} <span className="text-[12px]" style={{ color: 'var(--muted)' }}>({n.sectionTitle})</span></span>
                        <span className="font-semibold tabular-nums break-words sm:text-right sm:max-w-[52%]" style={{ color: 'var(--accent)' }}>{n.value}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {searchResults.qs.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-[13px] font-semibold" style={{ color: 'var(--muted)' }}>
                    匹配题目（{searchResults.qs.length}）
                  </h3>
                  <div className="space-y-2">
                    {searchResults.qs.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => onOpenQuestion(q)}
                        className="w-full card-surface p-3.5 text-left space-y-1 cursor-pointer hover:opacity-85"
                      >
                        <div className="flex items-center gap-2 text-[11.5px]">
                          <span className="px-1.5 py-0.5 rounded font-medium" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                            {typeLabel(q.type)}
                          </span>
                          <span style={{ color: 'var(--muted)' }}>p.{q.page}</span>
                          <span className="ml-auto font-medium" style={{ color: 'var(--ok)' }}>答案：{formatAnswer(q, q.answer)}</span>
                        </div>
                        <p className="text-[13.5px] leading-snug line-clamp-2">{q.stem}</p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {searchResults.kps.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-[13px] font-semibold" style={{ color: 'var(--muted)' }}>
                    匹配重点（{searchResults.kps.length}）
                  </h3>
                  <div className="space-y-2">
                    {searchResults.kps.map((k, idx) => (
                      <div key={idx} className="card-surface p-3.5 text-[13.5px] space-y-1">
                        <div className="text-[11.5px] font-medium" style={{ color: 'var(--muted)' }}>
                          {k.section} · {k.title}
                        </div>
                        <p className="leading-relaxed">{k.point}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {!searchResults.nums.length && !searchResults.qs.length && !searchResults.kps.length && (
                <p className="py-10 text-center text-[14px]" style={{ color: 'var(--muted)' }}>没有找到与“{query}”相关的内容</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
