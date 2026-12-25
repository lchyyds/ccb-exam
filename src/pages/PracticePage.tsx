import { useState } from 'react'
import { ChevronDown, ChevronRight, Play, Star, Timer, Filter } from 'lucide-react'
import type { BookData, Question, QuestionProgress, QuestionType } from '../types'
import { shortChapterTitle, shortSectionTitle, shuffle } from '../utils'
import type { QuizSessionConfig } from '../components/QuizPlayer'

type FilterMode = 'all' | 'todo' | 'wrong' | 'fav' | 'single' | 'multi' | 'judge'

export function PracticePage({
  book,
  progressMap,
  onStartQuiz,
}: {
  book: BookData
  progressMap: Record<string, QuestionProgress>
  onStartQuiz: (cfg: QuizSessionConfig) => void
}) {
  const [filter, setFilter] = useState<FilterMode>('all')
  const [expandedCh, setExpandedCh] = useState<Record<string, boolean>>({
    [book.parts[0]?.chapters[0]?.name || '']: true,
  })
  const [mockOpen, setMockOpen] = useState(false)
  const [mockSize, setMockSize] = useState(50)
  const [mockMinutes, setMockMinutes] = useState(45)

  const filterQuestion = (q: Question) => {
    const p = progressMap[`${book.id}::${q.id}`]
    if (filter === 'todo') return !p || p.attempts === 0
    if (filter === 'wrong') return Boolean(p?.inWrongbook)
    if (filter === 'fav') return Boolean(p?.favorited)
    if (filter === 'single' || filter === 'multi' || filter === 'judge') return q.type === filter
    return true
  }

  const startSection = (sectionId: string, title: string) => {
    const qs = book.questions.filter((q) => q.sectionId === sectionId && filterQuestion(q))
    if (!qs.length) return
    onStartQuiz({ mode: 'practice', title: shortSectionTitle(title), questions: qs })
  }

  const startChapter = (chName: string, sectionIds: string[]) => {
    const qs = book.questions.filter((q) => sectionIds.includes(q.sectionId) && filterQuestion(q))
    if (!qs.length) return
    onStartQuiz({ mode: 'practice', title: shortChapterTitle(chName), questions: qs })
  }

  const startGlobalFilter = () => {
    const qs = book.questions.filter(filterQuestion)
    if (!qs.length) return
    const labelMap: Record<FilterMode, string> = {
      all: '全部题目顺序刷',
      todo: '未做题目专项',
      wrong: '错题本重练',
      fav: '收藏夹重练',
      single: '单选题专项',
      multi: '多选题专项',
      judge: '判断题专项',
    }
    onStartQuiz({ mode: 'practice', title: labelMap[filter], questions: qs })
  }

  const launchMock = () => {
    // Weighted balanced mock exam mimicking real distribution (single/multi/judge)
    const objPool = book.questions.filter((q) => q.type !== 'essay')
    const pick = (t: QuestionType, target: number) => shuffle(objPool.filter((q) => q.type === t)).slice(0, target)
    let selected: Question[]
    if (mockSize >= objPool.length) {
      selected = shuffle(objPool)
    } else {
      const sCount = Math.round(mockSize * 0.34)
      const mCount = Math.round(mockSize * 0.33)
      const jCount = mockSize - sCount - mCount
      selected = [...pick('single', sCount), ...pick('multi', mCount), ...pick('judge', jCount)]
    }
    setMockOpen(false)
    onStartQuiz({
      mode: 'exam',
      title: `全真模拟 · ${selected.length}题`,
      questions: selected,
      durationSec: mockMinutes * 60,
    })
  }

  const filteredTotal = book.questions.filter(filterQuestion).length

  const filters: Array<{ key: FilterMode; label: string }> = [
    { key: 'all', label: '全部' },
    { key: 'todo', label: '未做' },
    { key: 'wrong', label: '错题' },
    { key: 'fav', label: '收藏' },
    { key: 'single', label: '单选' },
    { key: 'multi', label: '多选' },
    { key: 'judge', label: '判断' },
  ]

  return (
    <div className="space-y-5 animate-enter">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">章节刷题</h1>
          <p className="text-[13px] mt-0.5 tabular-nums" style={{ color: 'var(--muted)' }}>
            按教材 3 篇 9 章 38 节分类 · 当前筛选 {filteredTotal} 题
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMockOpen(true)}
          className="btn-primary h-9 px-3.5 flex items-center gap-1.5 text-[13px] shrink-0"
        >
          <Timer size={15} /> 模拟考
        </button>
      </div>

      {/* Filter pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        <Filter size={14} className="shrink-0" style={{ color: 'var(--muted)' }} />
        {filters.map((f) => {
          const active = filter === f.key
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className="h-8 px-3 rounded-full text-[13px] font-medium shrink-0 cursor-pointer transition"
              style={{
                background: active ? 'var(--accent)' : 'var(--surface)',
                color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                border: `1px solid ${active ? 'var(--accent)' : 'var(--line)'}`,
              }}
            >
              {f.label}
            </button>
          )
        })}
      </div>

      {/* Start filtered batch */}
      {filteredTotal > 0 && (
        <button
          type="button"
          onClick={startGlobalFilter}
          className="w-full card-surface px-4 py-3 flex items-center justify-between text-[14px] font-medium cursor-pointer hover:opacity-90"
        >
          <span>直接开始当前筛选全部题目（{filteredTotal} 题）</span>
          <Play size={16} style={{ color: 'var(--accent)' }} fill="currentColor" />
        </button>
      )}

      {/* 3 Parts -> 9 Chapters -> 38 Sections */}
      <div className="space-y-6">
        {book.parts.map((part) => (
          <div key={part.name} className="space-y-2.5">
            <h2 className="text-[13px] font-semibold px-1" style={{ color: 'var(--muted)' }}>
              {part.name}
            </h2>
            <div className="space-y-2.5">
              {part.chapters.map((ch) => {
                const open = Boolean(expandedCh[ch.name])
                const chMatched = book.questions.filter((q) => ch.sectionIds.includes(q.sectionId) && filterQuestion(q))
                const chDone = book.questions.filter((q) => ch.sectionIds.includes(q.sectionId) && (progressMap[`${book.id}::${q.id}`]?.attempts || 0) > 0).length
                const chPct = ch.questionCount > 0 ? Math.round((chDone / ch.questionCount) * 100) : 0
                return (
                  <div key={ch.name} className="card-surface overflow-hidden">
                    <div className="flex items-center gap-2 px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => setExpandedCh((prev) => ({ ...prev, [ch.name]: !prev[ch.name] }))}
                        className="flex-1 flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                      >
                        {open ? <ChevronDown size={17} style={{ color: 'var(--muted)' }} /> : <ChevronRight size={17} style={{ color: 'var(--muted)' }} />}
                        <div className="min-w-0 flex-1">
                          <div className="text-[15px] font-semibold truncate">{ch.name}</div>
                          <div className="flex items-center gap-2 mt-1">
                            <div className="w-20 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--surface-subtle)' }}>
                              <div className="h-full rounded-full" style={{ width: `${chPct}%`, background: 'var(--accent)' }} />
                            </div>
                            <span className="text-[12px] tabular-nums" style={{ color: 'var(--muted)' }}>
                              {chDone}/{ch.questionCount} · 筛出 {chMatched.length}
                            </span>
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        disabled={chMatched.length === 0}
                        onClick={() => startChapter(ch.name, ch.sectionIds)}
                        className="btn-subtle h-8 px-3 text-[12px] shrink-0 disabled:opacity-40"
                      >
                        刷本章
                      </button>
                    </div>

                    {open && (
                      <div className="hairline-t divide-y" style={{ borderColor: 'var(--line)' }}>
                        {ch.sectionIds.map((sid) => {
                          const s = book.sections.find((sec) => sec.id === sid)
                          if (!s) return null
                          const matched = book.questions.filter((q) => q.sectionId === sid && filterQuestion(q))
                          const done = book.questions.filter((q) => q.sectionId === sid && (progressMap[`${book.id}::${q.id}`]?.attempts || 0) > 0).length
                          const wr = book.questions.filter((q) => q.sectionId === sid && progressMap[`${book.id}::${q.id}`]?.inWrongbook).length
                          return (
                            <button
                              key={sid}
                              type="button"
                              disabled={matched.length === 0}
                              onClick={() => startSection(sid, s.title)}
                              className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left cursor-pointer hover:opacity-85 disabled:opacity-45 disabled:cursor-not-allowed"
                              style={{ borderColor: 'var(--line)' }}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-[14px] font-medium flex items-center gap-1.5">
                                  <span className="truncate">{s.title}</span>
                                  {s.importance === 3 && (
                                    <Star size={12} style={{ color: 'var(--warn)' }} fill="currentColor" className="shrink-0" />
                                  )}
                                </div>
                                <div className="text-[12px] mt-0.5 tabular-nums" style={{ color: 'var(--muted)' }}>
                                  已做 {done}/{s.questionCount} · p.{s.startPage}-{s.endPage}
                                  {wr > 0 && <span className="ml-2" style={{ color: 'var(--bad)' }}>错 {wr}</span>}
                                </div>
                              </div>
                              <span
                                className="text-[12px] font-medium px-2.5 py-1 rounded-full shrink-0 tabular-nums"
                                style={{ background: matched.length > 0 ? 'var(--accent-soft)' : 'var(--surface-subtle)', color: matched.length > 0 ? 'var(--accent)' : 'var(--muted)' }}
                              >
                                {matched.length} 题
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Mock exam setup modal */}
      {mockOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onClick={() => setMockOpen(false)}>
          <div
            className="w-full sm:max-w-[400px] rounded-t-3xl sm:rounded-2xl p-6 space-y-5 safe-bottom animate-enter"
            style={{ background: 'var(--surface)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-[18px] font-semibold">全真模拟考试</h3>
              <p className="text-[13px] mt-1" style={{ color: 'var(--muted)' }}>
                按单选 / 多选 / 判断均衡随机抽题，交卷后自动算分并同步记录。
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-[13px] font-medium" style={{ color: 'var(--ink-secondary)' }}>题量</div>
              <div className="grid grid-cols-4 gap-2">
                {[30, 50, 100, book.questions.filter((q) => q.type !== 'essay').length].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMockSize(n)}
                    className="h-10 rounded-xl text-[13px] font-medium tabular-nums cursor-pointer"
                    style={{
                      background: mockSize === n ? 'var(--accent)' : 'var(--surface-subtle)',
                      color: mockSize === n ? 'var(--accent-ink)' : 'var(--ink)',
                    }}
                  >
                    {n > 200 ? '全题库' : `${n}题`}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[13px] font-medium" style={{ color: 'var(--ink-secondary)' }}>考试时长</div>
              <div className="grid grid-cols-4 gap-2">
                {[20, 45, 60, 90].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMockMinutes(m)}
                    className="h-10 rounded-xl text-[13px] font-medium tabular-nums cursor-pointer"
                    style={{
                      background: mockMinutes === m ? 'var(--accent)' : 'var(--surface-subtle)',
                      color: mockMinutes === m ? 'var(--accent-ink)' : 'var(--ink)',
                    }}
                  >
                    {m}分钟
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button type="button" onClick={() => setMockOpen(false)} className="btn-subtle flex-1 h-11 text-[14px]">
                取消
              </button>
              <button type="button" onClick={launchMock} className="btn-primary flex-1 h-11 text-[14px]">
                开始考试
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
