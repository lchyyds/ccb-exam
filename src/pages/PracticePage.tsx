import { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, Play, Sparkles, Star, Timer } from 'lucide-react'
import type { BookData, Question, QuestionProgress, QuestionType } from '../types'
import type { SavedQuizSession } from '../feedback'
import { isAiQuestion, shortChapterTitle, shortSectionTitle, shuffle } from '../utils'
import type { QuizSessionConfig } from '../components/QuizPlayer'

type PoolMode = 'official' | 'ai'
type FilterMode = 'all' | 'todo' | 'wrong' | 'fav' | 'hard' | 'single' | 'multi' | 'judge'
type MockSource = 'official' | 'ai' | 'mixed'

export function PracticePage({
  book,
  progressMap,
  savedQuiz,
  initialPool = 'official',
  onResumeQuiz,
  onStartQuiz,
}: {
  book: BookData
  progressMap: Record<string, QuestionProgress>
  savedQuiz: SavedQuizSession | null
  initialPool?: PoolMode
  onResumeQuiz: () => void
  onStartQuiz: (cfg: QuizSessionConfig) => void
}) {
  const officialQs = book.questions.filter((q) => !isAiQuestion(q))
  const aiQs = book.questions.filter((q) => isAiQuestion(q))
  const hasOfficial = officialQs.length > 0
  const hasAi = aiQs.length > 0

  const resolvePool = (pref: PoolMode): PoolMode => {
    if (pref === 'ai' && hasAi) return 'ai'
    if (pref === 'official' && hasOfficial) return 'official'
    return hasOfficial ? 'official' : 'ai'
  }

  const [pool, setPool] = useState<PoolMode>(() => resolvePool(initialPool))
  const [filter, setFilter] = useState<FilterMode>('all')
  const [expandedCh, setExpandedCh] = useState<Record<string, boolean>>({
    [book.parts[0]?.chapters[0]?.name || '']: true,
  })
  const [mockOpen, setMockOpen] = useState(false)
  const [mockSize, setMockSize] = useState(50)
  const [mockMinutes, setMockMinutes] = useState(45)
  const [mockSource, setMockSource] = useState<MockSource>(() =>
    hasOfficial && hasAi ? 'mixed' : hasAi ? 'ai' : 'official',
  )

  useEffect(() => {
    setPool(resolvePool(initialPool))
  }, [initialPool, book.id, hasOfficial, hasAi])

  const activePoolQs = pool === 'ai' ? aiQs : officialQs

  const filterQuestion = (q: Question) => {
    const p = progressMap[`${book.id}::${q.id}`]
    if (filter === 'todo') return !p || p.attempts === 0
    if (filter === 'wrong') return Boolean(p?.inWrongbook)
    if (filter === 'fav') return Boolean(p?.favorited)
    if (filter === 'hard') return q.difficulty === 3
    if (filter === 'single' || filter === 'multi' || filter === 'judge') return q.type === filter
    return true
  }

  const startSection = (sectionId: string, title: string) => {
    const qs = activePoolQs.filter((q) => q.sectionId === sectionId && filterQuestion(q))
    if (!qs.length) return
    const prefix = pool === 'ai' ? '预测 · ' : ''
    onStartQuiz({ mode: 'practice', title: `${prefix}${shortSectionTitle(title)}`, questions: qs })
  }

  const startChapter = (chName: string, sectionIds: string[]) => {
    const qs = activePoolQs.filter((q) => sectionIds.includes(q.sectionId) && filterQuestion(q))
    if (!qs.length) return
    const prefix = pool === 'ai' ? '预测 · ' : ''
    onStartQuiz({ mode: 'practice', title: `${prefix}${shortChapterTitle(chName)}`, questions: qs })
  }

  const startGlobalFilter = () => {
    const qs = activePoolQs.filter(filterQuestion)
    if (!qs.length) return
    const poolPrefix = pool === 'ai' ? '预测出题 · ' : ''
    const labelMap: Record<FilterMode, string> = {
      all: pool === 'ai' ? '全书预测题' : '全部题目顺序刷',
      todo: `${poolPrefix}未做题目`,
      wrong: `${poolPrefix}错题重练`,
      fav: `${poolPrefix}收藏重练`,
      hard: `${poolPrefix}易错高难专项`,
      single: `${poolPrefix}单选题专项`,
      multi: `${poolPrefix}多选题专项`,
      judge: `${poolPrefix}判断题专项`,
    }
    onStartQuiz({ mode: 'practice', title: labelMap[filter], questions: qs })
  }

  const mockCandidatePool =
    mockSource === 'ai'
      ? aiQs
      : mockSource === 'official'
        ? officialQs
        : book.questions

  const launchMock = () => {
    const objPool = mockCandidatePool.filter((q) => q.type !== 'essay')
    if (!objPool.length) return
    const pick = (t: QuestionType, target: number) => shuffle(objPool.filter((q) => q.type === t)).slice(0, target)
    let selected: Question[]
    const capped = Math.min(mockSize, objPool.length)
    if (capped >= objPool.length) {
      selected = shuffle(objPool)
    } else {
      const sCount = Math.round(capped * 0.34)
      const mCount = Math.round(capped * 0.33)
      const jCount = capped - sCount - mCount
      selected = [...pick('single', sCount), ...pick('multi', mCount), ...pick('judge', jCount)]
      if (selected.length < capped) {
        const used = new Set(selected.map((q) => q.id))
        const fill = shuffle(objPool.filter((q) => !used.has(q.id))).slice(0, capped - selected.length)
        selected = [...selected, ...fill]
      }
    }
    const sourceTag = mockSource === 'ai' ? '预测模拟' : mockSource === 'mixed' ? '综合模拟' : '原题模拟'
    setMockOpen(false)
    onStartQuiz({
      mode: 'exam',
      title: `${sourceTag} · ${selected.length}题`,
      questions: selected,
      durationSec: mockMinutes * 60,
    })
  }

  const filteredTotal = activePoolQs.filter(filterQuestion).length
  const singleCount = activePoolQs.filter((q) => q.type === 'single').length
  const multiCount = activePoolQs.filter((q) => q.type === 'multi').length
  const judgeCount = activePoolQs.filter((q) => q.type === 'judge').length
  const hardCount = activePoolQs.filter((q) => q.difficulty === 3).length
  const poolDone = activePoolQs.filter((q) => (progressMap[`${book.id}::${q.id}`]?.attempts || 0) > 0).length

  const filters: Array<{ key: FilterMode; label: string }> = [
    { key: 'all', label: '全部' },
    { key: 'todo', label: '未做' },
    { key: 'wrong', label: '错题' },
    { key: 'fav', label: '收藏' },
    ...(pool === 'ai' && hardCount > 0 ? [{ key: 'hard' as const, label: '易错高难' }] : []),
    { key: 'single', label: '单选' },
    { key: 'multi', label: '多选' },
    { key: 'judge', label: '判断' },
  ]

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="type-page-title">{pool === 'ai' ? '预测出题' : '章节刷题'}</h1>
          <p className="type-meta mt-1 tabular-nums" style={{ color: 'var(--muted)' }}>
            {!hasOfficial && hasAi
              ? `本教材无课后原题 · 已由原文命题 ${aiQs.length} 题`
              : `已做 ${poolDone}/${activePoolQs.length} · 单选 ${singleCount} · 多选 ${multiCount} · 判断 ${judgeCount}`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMockOpen(true)}
          className="btn-primary h-9 px-4 inline-flex items-center gap-1.5 text-[13.5px] shrink-0"
        >
          <Timer size={14} /> 模拟考
        </button>
      </div>

      {/* 课后原题 / 预测出题 题源切换（仅在两种题源都存在时显示） */}
      {hasOfficial && hasAi && (
        <div className="flex items-center gap-6 hairline-b">
          <button
            type="button"
            aria-selected={pool === 'official'}
            onClick={() => { setPool('official'); if (filter === 'hard') setFilter('all') }}
            className="u-tab tabular-nums"
          >
            课后原题 {officialQs.length}
          </button>
          <button
            type="button"
            aria-selected={pool === 'ai'}
            onClick={() => setPool('ai')}
            className="u-tab inline-flex items-center gap-1 tabular-nums"
            style={pool === 'ai' ? { color: 'var(--violet)' } : undefined}
          >
            <Sparkles size={13.5} /> 预测出题 {aiQs.length}
          </button>
        </div>
      )}

      {/* 预测出题模式说明（透明纸面左侧细线，无填充框） */}
      {pool === 'ai' && (
        <div className="space-y-1 py-0.5 pl-3.5" style={{ borderLeft: '2.5px solid var(--violet)' }}>
          <div className="type-meta font-semibold" style={{ color: 'var(--violet)' }}>
            模拟未来“无课后题 PDF”自动命题模式
          </div>
          <p className="read-body" style={{ color: 'var(--ink-secondary)' }}>
            依据教材原文高频数字、易错陷阱与必考规则独立命制，与课后原题零重复；每题附逐项辨析、难度分级与教材页码出处。
          </p>
        </div>
      )}

      {/* 极简下划线筛选栏 */}
      <div className="flex items-center gap-5 overflow-x-auto no-scrollbar hairline-b">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-selected={filter === f.key}
            onClick={() => setFilter(f.key)}
            className="u-tab"
          >
            {f.label}
          </button>
        ))}
      </div>

      {savedQuiz && (
        <button
          type="button"
          onClick={onResumeQuiz}
          className="w-full py-4 hairline-b flex items-center justify-between gap-3 text-left cursor-pointer hover:opacity-80 transition"
        >
          <div className="min-w-0">
            <div className="type-meta font-bold" style={{ color: 'var(--accent)' }}>继续上次刷题</div>
            <div className="text-[15px] font-semibold truncate mt-0.5">
              {savedQuiz.title} · 第 {savedQuiz.idx + 1}/{savedQuiz.questionIds.length} 题
            </div>
          </div>
          <span className="text-[14px] font-semibold inline-flex items-center gap-1 shrink-0" style={{ color: 'var(--accent)' }}>
            <Play size={13} fill="currentColor" /> 继续
          </span>
        </button>
      )}

      {filteredTotal > 0 ? (
        <button
          type="button"
          onClick={startGlobalFilter}
          className="w-full py-3.5 hairline-b flex items-center justify-between text-[14.5px] font-medium cursor-pointer hover:opacity-80 transition"
        >
          <span>
            {pool === 'ai' ? '直接开始当前筛选预测题' : '直接开始当前筛选全部题目'}（{filteredTotal} 题）
          </span>
          <Play
            size={15}
            style={{ color: pool === 'ai' ? 'var(--violet)' : 'var(--accent)' }}
            fill="currentColor"
          />
        </button>
      ) : (
        <p className="py-10 text-center read-body" style={{ color: 'var(--muted)' }}>
          当前筛选下暂无题目，可切换其他筛选项
        </p>
      )}

      {/* 开放式章节列表 */}
      <div className="space-y-8">
        {book.parts.map((part) => (
          <div key={part.name} className="space-y-1">
            <h2 className="type-meta font-semibold tracking-wider pb-2" style={{ color: 'var(--muted)' }}>
              {part.name}
            </h2>
            <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
              {part.chapters.map((ch) => {
                const open = Boolean(expandedCh[ch.name])
                const chAll = activePoolQs.filter((q) => ch.sectionIds.includes(q.sectionId))
                if (chAll.length === 0) return null
                const chMatched = chAll.filter(filterQuestion)
                const chDone = chAll.filter((q) => (progressMap[`${book.id}::${q.id}`]?.attempts || 0) > 0).length
                const chPct = Math.round((chDone / chAll.length) * 100)
                return (
                  <div key={ch.name} style={{ borderColor: 'var(--line)' }}>
                    <div className="flex items-center gap-3 py-4">
                      <button
                        type="button"
                        onClick={() => setExpandedCh((prev) => ({ ...prev, [ch.name]: !prev[ch.name] }))}
                        className="flex-1 flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                      >
                        {open ? <ChevronDown size={17} style={{ color: 'var(--muted)' }} /> : <ChevronRight size={17} style={{ color: 'var(--muted)' }} />}
                        <div className="min-w-0 flex-1">
                          <div className="text-[15.5px] font-semibold truncate">{ch.name}</div>
                          <div className="flex items-center gap-2.5 mt-1.5">
                            <div className="w-20 h-[3px] rounded-full overflow-hidden" style={{ background: 'var(--surface-subtle)' }}>
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${chPct}%`, background: pool === 'ai' ? 'var(--violet)' : 'var(--accent)' }}
                              />
                            </div>
                            <span className="type-meta tabular-nums" style={{ color: 'var(--muted)' }}>
                              已做 {chDone}/{chAll.length} · 筛出 {chMatched.length}
                            </span>
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        disabled={chMatched.length === 0}
                        onClick={() => startChapter(ch.name, ch.sectionIds)}
                        className="btn-subtle h-8 px-3.5 text-[12.5px] shrink-0 disabled:opacity-40"
                      >
                        {pool === 'ai' ? '练预测' : '刷本章'}
                      </button>
                    </div>

                    {open && (
                      <div className="pl-6 pb-3 divide-y" style={{ borderColor: 'var(--line)' }}>
                        {ch.sectionIds.map((sid) => {
                          const s = book.sections.find((sec) => sec.id === sid)
                          if (!s) return null
                          const secAll = activePoolQs.filter((q) => q.sectionId === sid)
                          if (secAll.length === 0) return null
                          const matched = secAll.filter(filterQuestion)
                          const done = secAll.filter((q) => (progressMap[`${book.id}::${q.id}`]?.attempts || 0) > 0).length
                          const wr = secAll.filter((q) => progressMap[`${book.id}::${q.id}`]?.inWrongbook).length
                          const hard = secAll.filter((q) => q.difficulty === 3).length
                          return (
                            <button
                              key={sid}
                              type="button"
                              disabled={matched.length === 0}
                              onClick={() => startSection(sid, s.title)}
                              className="w-full py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:opacity-75 disabled:opacity-40 disabled:cursor-not-allowed transition"
                              style={{ borderColor: 'var(--line)' }}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-[14.5px] font-medium flex items-center gap-1.5">
                                  <span className="truncate">{s.title}</span>
                                  {s.importance === 3 && (
                                    <Star size={11.5} style={{ color: 'var(--warn)' }} fill="currentColor" className="shrink-0" />
                                  )}
                                </div>
                                <div className="type-meta mt-0.5 tabular-nums" style={{ color: 'var(--muted)' }}>
                                  {done}/{secAll.length} · p.{s.startPage}-{s.endPage}
                                  {pool === 'ai' && hard > 0 && (
                                    <span className="ml-2" style={{ color: 'var(--violet)' }}>易错 {hard}</span>
                                  )}
                                  {wr > 0 && <span className="ml-2 font-medium" style={{ color: 'var(--bad)' }}>错 {wr}</span>}
                                </div>
                              </div>
                              <span
                                className="text-[13.5px] font-medium tabular-nums shrink-0"
                                style={{
                                  color: matched.length > 0 ? (pool === 'ai' ? 'var(--violet)' : 'var(--accent)') : 'var(--muted)',
                                }}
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

      {/* 模拟考设置弹层（支持选题源：原题 / 预测 / 混合） */}
      {mockOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 p-0 sm:p-4" onClick={() => setMockOpen(false)}>
          <div
            className="w-full sm:max-w-[420px] rounded-t-3xl sm:rounded-2xl p-6 space-y-5 safe-bottom animate-enter"
            style={{ background: 'var(--bg)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-[18px] font-bold">全真模拟考试</h3>
              <p className="type-meta mt-1" style={{ color: 'var(--muted)' }}>
                按单选 / 多选 / 判断均衡随机抽题，交卷后同步成绩并附逐项解析。
              </p>
            </div>

            {hasOfficial && hasAi && (
              <div className="space-y-2">
                <div className="type-meta font-medium" style={{ color: 'var(--muted)' }}>试卷题源</div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { k: 'official' as const, label: `课后原题` },
                    { k: 'ai' as const, label: `预测出题` },
                    { k: 'mixed' as const, label: `原题+预测` },
                  ].map((it) => (
                    <button
                      key={it.k}
                      type="button"
                      onClick={() => setMockSource(it.k)}
                      className="h-10 rounded-full text-[13px] font-medium cursor-pointer"
                      style={{
                        background: mockSource === it.k ? 'var(--accent)' : 'var(--surface-subtle)',
                        color: mockSource === it.k ? 'var(--accent-ink)' : 'var(--ink)',
                      }}
                    >
                      {it.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="type-meta font-medium" style={{ color: 'var(--muted)' }}>
                题量（当前题源可用 {mockCandidatePool.filter((q) => q.type !== 'essay').length} 题）
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[30, 50, 100, 999].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMockSize(n)}
                    className="h-10 rounded-full text-[13px] font-medium tabular-nums cursor-pointer"
                    style={{
                      background: mockSize === n ? 'var(--accent)' : 'var(--surface-subtle)',
                      color: mockSize === n ? 'var(--accent-ink)' : 'var(--ink)',
                    }}
                  >
                    {n > 200 ? '全卷' : `${n}题`}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="type-meta font-medium" style={{ color: 'var(--muted)' }}>考试时长</div>
              <div className="grid grid-cols-4 gap-2">
                {[20, 45, 60, 90].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMockMinutes(m)}
                    className="h-10 rounded-full text-[13px] font-medium tabular-nums cursor-pointer"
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
              <button type="button" onClick={() => setMockOpen(false)} className="btn-subtle flex-1 h-11 text-[14.5px]">
                取消
              </button>
              <button type="button" onClick={launchMock} className="btn-primary flex-1 h-11 text-[14.5px]">
                开始考试
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
