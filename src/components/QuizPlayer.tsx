import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Grid,
  NotebookPen,
  Trophy,
  X,
} from 'lucide-react'
import type { MockExamRecord, Question, QuestionProgress, SectionData } from '../types'
import { checkCorrect, formatAnswer, formatDuration, shortSectionTitle, typeLabel } from '../utils'

export interface QuizSessionConfig {
  mode: 'practice' | 'exam'
  title: string
  questions: Question[]
  startIndex?: number
  durationSec?: number
}

export function QuizPlayer({
  config,
  sectionMap,
  progressMap,
  bookId,
  autoNext,
  showExplainAfterAnswer,
  onExit,
  onAnswer,
  onToggleFavorite,
  onSaveNote,
  onSubmitExam,
  onRetryWrongs,
  onOpenSectionPoints,
}: {
  config: QuizSessionConfig
  sectionMap: Map<string, SectionData>
  progressMap: Record<string, QuestionProgress>
  bookId: string
  autoNext: boolean
  showExplainAfterAnswer: boolean
  onExit: () => void
  onAnswer: (q: Question, ans: string, isCorrect: boolean) => void
  onToggleFavorite: (q: Question) => void
  onSaveNote: (q: Question, note: string) => void
  onSubmitExam: (record: Omit<MockExamRecord, 'id' | 'createdAt'>) => void
  onRetryWrongs?: (wrongs: Question[]) => void
  onOpenSectionPoints?: (sectionId: string) => void
}) {
  const [idx, setIdx] = useState(config.startIndex || 0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})
  const [multiDraft, setMultiDraft] = useState<string[]>([])
  const [sheetOpen, setSheetOpen] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const [noteDraft, setNoteDraft] = useState('')
  const [examSubmitted, setExamSubmitted] = useState(false)
  const [elapsed, setElapsed] = useState(0)

  const q = config.questions[idx]
  const total = config.questions.length

  useEffect(() => {
    setMultiDraft(answers[q.id] ? answers[q.id].split('') : [])
    const p = progressMap[`${bookId}::${q.id}`]
    setNoteDraft(p?.note || '')
    setNoteOpen(false)
  }, [q.id, bookId])

  useEffect(() => {
    if (config.mode !== 'exam' || examSubmitted) return
    const timer = window.setInterval(() => setElapsed((s) => s + 1), 1000)
    return () => window.clearInterval(timer)
  }, [config.mode, examSubmitted])

  const remainSec = config.durationSec ? Math.max(0, config.durationSec - elapsed) : null
  useEffect(() => {
    if (config.mode === 'exam' && !examSubmitted && remainSec === 0) {
      finalizeExam()
    }
  }, [remainSec, config.mode, examSubmitted])

  const section = sectionMap.get(q.sectionId)
  const prog = progressMap[`${bookId}::${q.id}`]
  const userAns = answers[q.id] || ''
  const isRevealed = config.mode === 'practice' ? Boolean(revealed[q.id]) : examSubmitted
  const isRightAnswer = Boolean(userAns) && checkCorrect(q, userAns)

  const examSummary = useMemo(() => {
    if (!examSubmitted) return null
    let correct = 0
    const wrongs: Question[] = []
    const detail = config.questions.map((item) => {
      const ua = answers[item.id] || ''
      const ok = Boolean(ua) && checkCorrect(item, ua)
      if (ok) correct += 1
      else wrongs.push(item)
      return { qid: item.id, ans: ua, correct: ok }
    })
    const score = total > 0 ? Math.round((correct / total) * 1000) / 10 : 0
    return { correct, wrongs, score, detail }
  }, [examSubmitted, answers, config.questions, total])

  const commitAnswer = (ans: string) => {
    const ok = checkCorrect(q, ans)
    setAnswers((prev) => ({ ...prev, [q.id]: ans }))
    if (config.mode === 'practice') {
      setRevealed((prev) => ({ ...prev, [q.id]: true }))
      onAnswer(q, ans, ok)
      // 仅在无详细逐项解析或明确开启快速连刷时自动翻页（保留时间看知识点）
      if (ok && autoNext && !showExplainAfterAnswer && idx < total - 1 && q.type !== 'essay') {
        window.setTimeout(() => {
          setIdx((cur) => (cur < total - 1 ? cur + 1 : cur))
        }, 420)
      }
    }
  }

  const handleSelectOption = (key: string) => {
    if (config.mode === 'practice' && revealed[q.id]) return
    if (examSubmitted) return
    if (q.type === 'single' || q.type === 'judge') {
      commitAnswer(key)
    } else if (q.type === 'multi') {
      setMultiDraft((prev) => {
        const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key].sort()
        if (config.mode === 'exam') {
          setAnswers((a) => ({ ...a, [q.id]: next.join('') }))
        }
        return next
      })
    }
  }

  const handleConfirmMulti = () => {
    if (!multiDraft.length) return
    commitAnswer(multiDraft.sort().join(''))
  }

  const handleRevealEssay = () => {
    setRevealed((prev) => ({ ...prev, [q.id]: true }))
    setAnswers((prev) => ({ ...prev, [q.id]: 'READ' }))
    onAnswer(q, 'READ', true)
  }

  const finalizeExam = () => {
    if (examSubmitted) return
    let correct = 0
    const detail = config.questions.map((item) => {
      const ua = answers[item.id] || ''
      const ok = Boolean(ua) && checkCorrect(item, ua)
      if (ok) correct += 1
      if (ua) onAnswer(item, ua, ok)
      return { qid: item.id, ans: ua, correct: ok }
    })
    const score = total > 0 ? Math.round((correct / total) * 1000) / 10 : 0
    onSubmitExam({
      bookId,
      title: config.title,
      total,
      correct,
      score,
      durationSec: elapsed,
      detail,
    })
    setExamSubmitted(true)
  }

  const answeredCount = config.questions.filter((item) => Boolean(answers[item.id])).length
  const pct = total > 0 ? Math.round(((idx + 1) / total) * 100) : 0

  // Fallback related key point from section if question has no explicit relatedPoint
  const matchedPoint = q.relatedPoint?.quote
    ? q.relatedPoint
    : section?.keyPoints?.[0]
      ? {
          title: section.keyPoints[0].title,
          quote: section.keyPoints[0].points.slice(0, 2).join('；'),
          page: q.page,
        }
      : null

  const analysisEntries = q.optionAnalysis
    ? (q.type === 'judge' ? ['T', 'F'] : q.options.map((o) => o.key))
        .filter((k) => Boolean(q.optionAnalysis?.[k]))
        .map((k) => ({
          key: k,
          label: q.type === 'judge' ? (k === 'T' ? '正确' : '错误') : k,
          isRight: q.answer.includes(k),
          reason: q.optionAnalysis![k],
          optText: q.options.find((o) => o.key === k)?.text || '',
        }))
    : []

  return (
    <div className="min-h-dvh flex flex-col" style={{ background: 'var(--bg)' }}>
      {/* Clean top bar */}
      <header className="sticky top-0 z-30 glass-bar hairline-b safe-top">
        <div className="max-w-[740px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="h-9 -ml-1 px-1 flex items-center gap-1.5 text-[14px] font-medium cursor-pointer hover:opacity-70"
            style={{ color: 'var(--ink)' }}
          >
            <ArrowLeft size={19} />
            <span className="truncate max-w-[155px] sm:max-w-[280px]">{config.title}</span>
          </button>

          <div className="flex items-center gap-3 shrink-0">
            {config.mode === 'exam' && !examSubmitted && (
              <span
                className="flex items-center gap-1 text-[13px] font-medium tabular-nums"
                style={{ color: remainSec !== null && remainSec < 300 ? 'var(--bad)' : 'var(--ink-secondary)' }}
              >
                <Clock size={14} />
                {remainSec !== null ? formatDuration(remainSec) : formatDuration(elapsed)}
              </span>
            )}
            <span className="text-[13px] tabular-nums" style={{ color: 'var(--muted)' }}>
              {idx + 1} / {total}
            </span>
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              aria-label="打开答题卡"
              className="h-8 w-8 rounded-full flex items-center justify-center cursor-pointer hover:opacity-75"
              style={{ background: 'var(--surface-subtle)', color: 'var(--ink)' }}
            >
              <Grid size={15} />
            </button>
          </div>
        </div>
        <div className="h-[2px] w-full" style={{ background: 'var(--line)' }}>
          <div className="h-full transition-all duration-300" style={{ width: `${pct}%`, background: 'var(--accent)' }} />
        </div>
      </header>

      {/* Open editorial question canvas */}
      <main className="flex-1 w-full max-w-[740px] mx-auto px-5 sm:px-6 pt-6 pb-32 animate-enter">
        {/* Exam summary strip */}
        {examSubmitted && examSummary && (
          <div className="pb-6 mb-6 hairline-b flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <Trophy
                size={28}
                style={{ color: examSummary.score >= 80 ? 'var(--ok)' : examSummary.score >= 60 ? 'var(--warn)' : 'var(--bad)' }}
              />
              <div>
                <div className="text-[26px] font-semibold tabular-nums leading-tight">
                  {examSummary.score} 分
                </div>
                <div className="text-[13px] mt-0.5 tabular-nums" style={{ color: 'var(--muted)' }}>
                  答对 {examSummary.correct} / {total} · 用时 {formatDuration(elapsed)} · 已同步云端
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {examSummary.wrongs.length > 0 && onRetryWrongs && (
                <button type="button" onClick={() => onRetryWrongs(examSummary.wrongs)} className="btn-primary h-9 px-4 text-[13px]">
                  重练错题 ({examSummary.wrongs.length})
                </button>
              )}
              <button type="button" onClick={onExit} className="btn-subtle h-9 px-4 text-[13px]">
                返回
              </button>
            </div>
          </div>
        )}

        {/* Quiet typographic metadata line */}
        <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 text-[12.5px] mb-3.5" style={{ color: 'var(--muted)' }}>
          <span
            className="font-semibold"
            style={{ color: q.type === 'multi' ? 'var(--warn)' : 'var(--accent)' }}
          >
            {typeLabel(q.type)}
          </span>
          {section && (
            <>
              <span>·</span>
              <span className="truncate max-w-[200px]">{shortSectionTitle(section.title)}</span>
            </>
          )}
          <span>·</span>
          <span className="tabular-nums">p.{q.page}</span>
          {prog?.inWrongbook && (
            <>
              <span>·</span>
              <span className="font-medium" style={{ color: 'var(--bad)' }}>错题本</span>
            </>
          )}
        </div>

        {/* Question stem */}
        <h2 className="text-[17.5px] sm:text-[19px] leading-[1.62] font-medium tracking-[-0.015em] mb-6" style={{ color: 'var(--ink)' }}>
          {q.stem}
        </h2>

        {/* Borderless options list */}
        {q.type === 'essay' ? (
          <div>
            {!isRevealed ? (
              <button type="button" onClick={handleRevealEssay} className="btn-primary h-11 px-6 text-[14.5px]">
                查看教材参考要点
              </button>
            ) : (
              <div className="editorial-callout space-y-2 read-body whitespace-pre-line animate-enter">
                <div className="text-[13px] font-semibold" style={{ color: 'var(--accent)' }}>教材参考要点</div>
                <div style={{ color: 'var(--ink-secondary)' }}>{q.answer}</div>
              </div>
            )}
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
            {q.options.map((opt) => {
              const selected = q.type === 'multi'
                ? (isRevealed ? userAns.includes(opt.key) : multiDraft.includes(opt.key))
                : userAns === opt.key
              const isRightKey = q.answer.includes(opt.key)

              let rowBg = 'transparent'
              let badgeBg = 'var(--surface-subtle)'
              let badgeColor = 'var(--ink-secondary)'
              let textColor = 'var(--ink)'
              if (isRevealed) {
                if (isRightKey) {
                  rowBg = 'var(--ok-soft)'
                  badgeBg = 'var(--ok)'
                  badgeColor = '#ffffff'
                } else if (selected && !isRightKey) {
                  rowBg = 'var(--bad-soft)'
                  badgeBg = 'var(--bad)'
                  badgeColor = '#ffffff'
                } else {
                  textColor = 'var(--muted)'
                }
              } else if (selected) {
                rowBg = 'var(--accent-soft)'
                badgeBg = 'var(--accent)'
                badgeColor = 'var(--accent-ink)'
              }

              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleSelectOption(opt.key)}
                  className="w-full text-left px-3 py-4 flex items-start gap-3.5 transition cursor-pointer first:rounded-t-xl last:rounded-b-xl active:opacity-80"
                  style={{ background: rowBg, borderColor: 'var(--line)' }}
                >
                  <span
                    className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[13px] font-semibold mt-0.5 tabular-nums transition"
                    style={{ background: badgeBg, color: badgeColor }}
                  >
                    {isRevealed && isRightKey ? (
                      <Check size={15} strokeWidth={2.6} />
                    ) : isRevealed && selected && !isRightKey ? (
                      <X size={15} strokeWidth={2.6} />
                    ) : (
                      q.type === 'judge' ? (opt.key === 'T' ? '对' : '错') : opt.key
                    )}
                  </span>
                  <span className="read-body flex-1 pt-[1px]" style={{ color: textColor }}>
                    {opt.text}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {q.type === 'multi' && !isRevealed && config.mode === 'practice' && (
          <button
            type="button"
            disabled={!multiDraft.length}
            onClick={handleConfirmMulti}
            className="btn-primary w-full h-12 text-[15px] mt-6"
          >
            确认答案{multiDraft.length ? `（已选 ${multiDraft.join('、')}）` : ''}
          </button>
        )}

        {/* Editorial answer breakdown & matched textbook knowledge point */}
        {isRevealed && q.type !== 'essay' && (showExplainAfterAnswer || examSubmitted || !isRightAnswer) && (
          <section className="mt-8 pt-6 hairline-t space-y-6 animate-enter">
            {/* Verdict header */}
            <div className="flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2.5">
                <span
                  className="text-[17px] font-semibold"
                  style={{ color: isRightAnswer ? 'var(--ok)' : 'var(--bad)' }}
                >
                  {isRightAnswer ? '回答正确' : userAns ? '回答有误' : '未作答'}
                </span>
                <span className="text-[13.5px] tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                  正确答案 <strong style={{ color: 'var(--ok)' }}>{formatAnswer(q, q.answer)}</strong>
                </span>
              </div>
              {prog && prog.attempts > 0 && (
                <span className="text-[12px] tabular-nums shrink-0" style={{ color: 'var(--muted)' }}>
                  已答 {prog.attempts} 次 · 对 {prog.correctCount}
                </span>
              )}
            </div>

            {/* Core explanation prose */}
            {(q.explanation || q.note) && (
              <div className="space-y-1.5">
                <div className="text-[12px] font-semibold tracking-wide" style={{ color: 'var(--muted)' }}>
                  解题解析
                </div>
                <p className="read-body" style={{ color: 'var(--ink)' }}>
                  {q.explanation}
                  {q.note ? `（${q.note}）` : ''}
                </p>
              </div>
            )}

            {/* Option-by-option breakdown (no nested rectangles!) */}
            {analysisEntries.length > 0 && (
              <div className="space-y-3">
                <div className="text-[12px] font-semibold tracking-wide" style={{ color: 'var(--muted)' }}>
                  逐项辨析 · 为什么其他选项不对
                </div>
                <div className="space-y-3 pl-0.5">
                  {analysisEntries.map((entry) => (
                    <div key={entry.key} className="flex items-start gap-3">
                      <span
                        className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[11px] font-bold mt-1"
                        style={{
                          background: entry.isRight ? 'var(--ok-soft)' : 'var(--bad-soft)',
                          color: entry.isRight ? 'var(--ok)' : 'var(--bad)',
                        }}
                      >
                        {entry.label}
                      </span>
                      <p className="text-[14px] leading-[1.68] flex-1" style={{ color: 'var(--ink-secondary)' }}>
                        <span className="font-semibold mr-1.5" style={{ color: entry.isRight ? 'var(--ok)' : 'var(--bad)' }}>
                          {entry.isRight ? '正确' : '错误'}
                        </span>
                        {entry.reason.replace(/^(正确|错误|对|错|误)[。，、；：.\s]+/, '')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Matched textbook knowledge point callout (left accent stripe only, zero 4-sided box) */}
            {matchedPoint && (
              <div className="editorial-callout space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: 'var(--accent)' }}>
                    <BookOpen size={13.5} />
                    对应教材知识点 · {matchedPoint.title}
                  </span>
                  <span className="text-[11.5px] tabular-nums shrink-0" style={{ color: 'var(--muted)' }}>
                    p.{matchedPoint.page || q.page}
                  </span>
                </div>
                <p className="text-[14px] leading-[1.7]" style={{ color: 'var(--ink-secondary)' }}>
                  {matchedPoint.quote}
                </p>
                {section && onOpenSectionPoints && (
                  <button
                    type="button"
                    onClick={() => onOpenSectionPoints(section.id)}
                    className="inline-flex items-center gap-1 text-[13px] font-medium pt-0.5 cursor-pointer hover:opacity-75"
                    style={{ color: 'var(--accent)' }}
                  >
                    查看「{shortSectionTitle(section.title)}」全部重点
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {/* Inline borderless note editor */}
        {noteOpen && (
          <div className="mt-6 pt-5 hairline-t space-y-3 animate-enter">
            <div className="text-[12.5px] font-medium" style={{ color: 'var(--muted)' }}>我的题目笔记（自动同步云端）</div>
            <textarea
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              rows={3}
              placeholder="记录口诀、易错点或页码提示…"
              className="clean-input w-full p-3.5 text-[14px] resize-none"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setNoteOpen(false)} className="btn-subtle h-8 px-4 text-[13px]">
                取消
              </button>
              <button
                type="button"
                onClick={() => { onSaveNote(q, noteDraft.trim()); setNoteOpen(false) }}
                className="btn-primary h-8 px-4 text-[13px]"
              >
                保存
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Clean frosted bottom action bar */}
      <footer className="fixed bottom-0 inset-x-0 z-30 glass-bar hairline-t safe-bottom">
        <div className="max-w-[740px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onToggleFavorite(q)}
              className="h-10 px-2.5 rounded-full flex items-center gap-1.5 text-[13px] cursor-pointer hover:opacity-80"
              style={{ color: prog?.favorited ? 'var(--warn)' : 'var(--muted)' }}
            >
              <Bookmark size={18} fill={prog?.favorited ? 'currentColor' : 'none'} />
              <span className="hidden sm:inline">{prog?.favorited ? '已收藏' : '收藏'}</span>
            </button>
            <button
              type="button"
              onClick={() => setNoteOpen((v) => !v)}
              className="h-10 px-2.5 rounded-full flex items-center gap-1.5 text-[13px] cursor-pointer hover:opacity-80"
              style={{ color: prog?.note ? 'var(--accent)' : 'var(--muted)' }}
            >
              <NotebookPen size={18} />
              <span className="hidden sm:inline">笔记</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={idx === 0}
              onClick={() => setIdx((i) => Math.max(0, i - 1))}
              className="btn-subtle h-10 px-4 flex items-center gap-1 text-[14px] disabled:opacity-40"
            >
              <ChevronLeft size={17} /> 上一题
            </button>

            {config.mode === 'exam' && !examSubmitted && idx === total - 1 ? (
              <button type="button" onClick={finalizeExam} className="btn-primary h-10 px-5 text-[14px]">
                交卷 ({answeredCount}/{total})
              </button>
            ) : (
              <button
                type="button"
                disabled={idx === total - 1}
                onClick={() => setIdx((i) => Math.min(total - 1, i + 1))}
                className="btn-primary h-10 px-5 flex items-center gap-1 text-[14px]"
              >
                下一题 <ChevronRight size={17} />
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Clean answer sheet drawer */}
      {sheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 p-0 sm:p-4" onClick={() => setSheetOpen(false)}>
          <div
            className="w-full sm:max-w-[460px] max-h-[82dvh] flex flex-col rounded-t-3xl sm:rounded-2xl p-6 safe-bottom animate-enter"
            style={{ background: 'var(--bg)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-[16px] font-semibold">答题卡</h3>
                <p className="text-[12px] mt-0.5 tabular-nums" style={{ color: 'var(--muted)' }}>
                  已作答 {answeredCount} / {total} 题
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                style={{ background: 'var(--surface-subtle)' }}
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-6 sm:grid-cols-8 gap-2 overflow-y-auto py-1">
              {config.questions.map((item, i) => {
                const ua = answers[item.id]
                const done = Boolean(ua)
                const rev = config.mode === 'practice' ? Boolean(revealed[item.id]) : examSubmitted
                const ok = done && checkCorrect(item, ua)
                let bg = 'var(--surface-subtle)'
                let col = 'var(--ink-secondary)'
                if (rev && done) {
                  bg = ok ? 'var(--ok-soft)' : 'var(--bad-soft)'
                  col = ok ? 'var(--ok)' : 'var(--bad)'
                } else if (done) {
                  bg = 'var(--accent-soft)'
                  col = 'var(--accent)'
                }
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setIdx(i); setSheetOpen(false) }}
                    className="h-10 rounded-full text-[13px] font-medium tabular-nums cursor-pointer"
                    style={{
                      background: bg,
                      color: col,
                      outline: i === idx ? '2px solid var(--accent)' : 'none',
                      outlineOffset: '-2px',
                    }}
                  >
                    {i + 1}
                  </button>
                )
              })}
            </div>

            {config.mode === 'exam' && !examSubmitted && (
              <button
                type="button"
                onClick={() => { setSheetOpen(false); finalizeExam() }}
                className="btn-primary w-full h-11 mt-5 text-[15px]"
              >
                交卷并查看成绩 ({answeredCount}/{total})
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
