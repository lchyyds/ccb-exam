import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Grid,
  NotebookPen,
  X,
  CheckCircle2,
  XCircle,
  Trophy,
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
      if (ok && autoNext && idx < total - 1 && q.type !== 'essay') {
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

  return (
    <div className="min-h-dvh flex flex-col" style={{ background: 'var(--bg)' }}>
      {/* Top sticky header */}
      <header className="sticky top-0 z-30 glass-bar hairline-b safe-top">
        <div className="max-w-[780px] mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onExit}
            className="h-9 px-2 -ml-1 rounded-lg flex items-center gap-1 text-[14px] font-medium cursor-pointer hover:opacity-75"
            style={{ color: 'var(--ink)' }}
          >
            <ArrowLeft size={19} />
            <span className="truncate max-w-[140px] sm:max-w-[240px]">{config.title}</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {config.mode === 'exam' && !examSubmitted && (
              <span
                className="flex items-center gap-1 text-[13px] font-medium tabular-nums px-2.5 py-1 rounded-full"
                style={{
                  background: remainSec !== null && remainSec < 300 ? 'var(--bad-soft)' : 'var(--surface-subtle)',
                  color: remainSec !== null && remainSec < 300 ? 'var(--bad)' : 'var(--ink-secondary)',
                }}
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
              className="h-9 w-9 rounded-lg flex items-center justify-center cursor-pointer"
              style={{ background: 'var(--surface-subtle)', color: 'var(--ink)' }}
            >
              <Grid size={17} />
            </button>
          </div>
        </div>
        <div className="h-[2px] w-full" style={{ background: 'var(--line)' }}>
          <div className="h-full transition-all duration-200" style={{ width: `${pct}%`, background: 'var(--accent)' }} />
        </div>
      </header>

      {/* Main question body */}
      <main className="flex-1 w-full max-w-[780px] mx-auto px-4 sm:px-6 pt-5 pb-28 animate-enter">
        {/* Exam result banner */}
        {examSubmitted && examSummary && (
          <div className="card-surface p-5 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                style={{
                  background: examSummary.score >= 80 ? 'var(--ok-soft)' : examSummary.score >= 60 ? 'var(--warn-soft)' : 'var(--bad-soft)',
                  color: examSummary.score >= 80 ? 'var(--ok)' : examSummary.score >= 60 ? 'var(--warn)' : 'var(--bad)',
                }}
              >
                <Trophy size={24} />
              </div>
              <div>
                <div className="text-[22px] font-semibold tabular-nums leading-tight">
                  {examSummary.score} 分
                </div>
                <div className="text-[13px] mt-0.5 tabular-nums" style={{ color: 'var(--muted)' }}>
                  答对 {examSummary.correct} / {total} 题 · 用时 {formatDuration(elapsed)} · 已同步成绩
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {examSummary.wrongs.length > 0 && onRetryWrongs && (
                <button
                  type="button"
                  onClick={() => onRetryWrongs(examSummary.wrongs)}
                  className="btn-primary h-9 px-4 text-[13px]"
                >
                  重练错题 ({examSummary.wrongs.length})
                </button>
              )}
              <button type="button" onClick={onExit} className="btn-subtle h-9 px-4 text-[13px]">
                返回
              </button>
            </div>
          </div>
        )}

        {/* Question metadata */}
        <div className="flex items-center flex-wrap gap-2 mb-3">
          <span
            className="text-[12px] font-semibold px-2 py-0.5 rounded-md"
            style={{
              background: q.type === 'multi' ? 'var(--warn-soft)' : 'var(--accent-soft)',
              color: q.type === 'multi' ? 'var(--warn)' : 'var(--accent)',
            }}
          >
            {typeLabel(q.type)}
          </span>
          {section && (
            <span className="text-[12px] truncate max-w-[200px]" style={{ color: 'var(--muted)' }}>
              {shortSectionTitle(section.title)}
            </span>
          )}
          <span className="text-[12px] tabular-nums" style={{ color: 'var(--muted)' }}>
            p.{q.page}
          </span>
          {prog?.inWrongbook && (
            <span className="text-[11px] font-medium px-1.5 py-0.5 rounded" style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}>
              错题
            </span>
          )}
        </div>

        {/* Question stem */}
        <h2 className="read-body font-medium tracking-[-0.01em] mb-6" style={{ color: 'var(--ink)' }}>
          {q.stem}
        </h2>

        {/* Options / Essay */}
        {q.type === 'essay' ? (
          <div className="space-y-4">
            {!isRevealed ? (
              <button type="button" onClick={handleRevealEssay} className="btn-primary h-11 px-6 text-[14px]">
                查看教材参考要点
              </button>
            ) : (
              <div className="card-surface p-5 space-y-2 read-body whitespace-pre-line" style={{ color: 'var(--ink-secondary)' }}>
                <div className="text-[13px] font-semibold" style={{ color: 'var(--accent)' }}>教材参考要点</div>
                <div>{q.answer}</div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {q.options.map((opt) => {
              const selected = q.type === 'multi'
                ? (isRevealed ? userAns.includes(opt.key) : multiDraft.includes(opt.key))
                : userAns === opt.key
              const isRightKey = q.answer.includes(opt.key)

              let bg = 'var(--surface)'
              let border = 'var(--line)'
              let badgeBg = 'var(--surface-subtle)'
              let badgeColor = 'var(--ink-secondary)'
              if (isRevealed) {
                if (isRightKey) {
                  bg = 'var(--ok-soft)'
                  border = 'var(--ok)'
                  badgeBg = 'var(--ok)'
                  badgeColor = '#ffffff'
                } else if (selected && !isRightKey) {
                  bg = 'var(--bad-soft)'
                  border = 'var(--bad)'
                  badgeBg = 'var(--bad)'
                  badgeColor = '#ffffff'
                }
              } else if (selected) {
                bg = 'var(--accent-soft)'
                border = 'var(--accent)'
                badgeBg = 'var(--accent)'
                badgeColor = 'var(--accent-ink)'
              }

              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleSelectOption(opt.key)}
                  className="w-full text-left px-4 py-3.5 rounded-2xl flex items-start gap-3 transition cursor-pointer active:scale-[0.995]"
                  style={{ background: bg, border: `1px solid ${border}` }}
                >
                  <span
                    className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[13px] font-semibold mt-0.5 tabular-nums"
                    style={{ background: badgeBg, color: badgeColor }}
                  >
                    {isRevealed && isRightKey ? (
                      <Check size={15} strokeWidth={2.5} />
                    ) : isRevealed && selected && !isRightKey ? (
                      <X size={15} strokeWidth={2.5} />
                    ) : (
                      q.type === 'judge' ? (opt.key === 'T' ? '对' : '错') : opt.key
                    )}
                  </span>
                  <span className="read-body flex-1 pt-[1px]" style={{ color: 'var(--ink)' }}>
                    {opt.text}
                  </span>
                </button>
              )
            })}

            {q.type === 'multi' && !isRevealed && config.mode === 'practice' && (
              <button
                type="button"
                disabled={!multiDraft.length}
                onClick={handleConfirmMulti}
                className="btn-primary w-full h-12 text-[15px] mt-3"
              >
                确认答案{multiDraft.length ? `（已选 ${multiDraft.join('、')}）` : ''}
              </button>
            )}
          </div>
        )}

        {/* Instant Explanation */}
        {isRevealed && q.type !== 'essay' && (showExplainAfterAnswer || examSubmitted || !checkCorrect(q, userAns)) && (
          <div className="mt-5 card-surface p-4 sm:p-5 space-y-2.5 animate-enter">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-[14px]">
                {userAns && checkCorrect(q, userAns) ? (
                  <>
                    <CheckCircle2 size={18} style={{ color: 'var(--ok)' }} />
                    <span style={{ color: 'var(--ok)' }}>回答正确</span>
                  </>
                ) : (
                  <>
                    <XCircle size={18} style={{ color: 'var(--bad)' }} />
                    <span style={{ color: 'var(--bad)' }}>{userAns ? '回答有误' : '未作答'}</span>
                  </>
                )}
              </div>
              <span className="text-[13px] tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                正确答案：<strong style={{ color: 'var(--ok)' }}>{formatAnswer(q, q.answer)}</strong>
              </span>
            </div>
            {(q.explanation || q.note) && (
              <p className="text-[14px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                {q.explanation}
                {q.note ? `（${q.note}）` : ''}
              </p>
            )}
            {prog && prog.attempts > 0 && (
              <div className="text-[12px] pt-1 tabular-nums" style={{ color: 'var(--muted)' }}>
                历史作答 {prog.attempts} 次 · 对 {prog.correctCount} / 错 {prog.wrongCount}
              </div>
            )}
          </div>
        )}

        {/* Inline note editor */}
        {noteOpen && (
          <div className="mt-4 card-surface p-4 space-y-2.5 animate-enter">
            <div className="text-[13px] font-medium" style={{ color: 'var(--ink-secondary)' }}>我的题目笔记（自动同步云端）</div>
            <textarea
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              rows={3}
              placeholder="记录口诀、易错点或页码提示…"
              className="w-full p-3 rounded-xl text-[14px] outline-none resize-none"
              style={{ background: 'var(--surface-subtle)', color: 'var(--ink)' }}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setNoteOpen(false)} className="btn-subtle h-8 px-3 text-[13px]">
                取消
              </button>
              <button
                type="button"
                onClick={() => { onSaveNote(q, noteDraft.trim()); setNoteOpen(false) }}
                className="btn-primary h-8 px-4 text-[13px]"
              >
                保存笔记
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Bottom sticky action bar */}
      <footer className="fixed bottom-0 inset-x-0 z-30 glass-bar hairline-t safe-bottom">
        <div className="max-w-[780px] mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onToggleFavorite(q)}
              className="h-10 px-2.5 rounded-xl flex items-center gap-1 text-[13px] cursor-pointer"
              style={{ color: prog?.favorited ? 'var(--warn)' : 'var(--muted)' }}
            >
              <Bookmark size={18} fill={prog?.favorited ? 'currentColor' : 'none'} />
              <span className="hidden sm:inline">{prog?.favorited ? '已收藏' : '收藏'}</span>
            </button>
            <button
              type="button"
              onClick={() => setNoteOpen((v) => !v)}
              className="h-10 px-2.5 rounded-xl flex items-center gap-1 text-[13px] cursor-pointer"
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
              className="btn-subtle h-10 px-3.5 flex items-center gap-1 text-[14px] disabled:opacity-40"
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
                className="btn-primary h-10 px-4 flex items-center gap-1 text-[14px]"
              >
                下一题 <ChevronRight size={17} />
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Answer sheet modal */}
      {sheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onClick={() => setSheetOpen(false)}>
          <div
            className="w-full sm:max-w-[460px] max-h-[82dvh] flex flex-col rounded-t-3xl sm:rounded-2xl p-5 safe-bottom animate-enter"
            style={{ background: 'var(--surface)' }}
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
                    className="h-10 rounded-xl text-[13px] font-medium tabular-nums cursor-pointer"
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
                className="btn-primary w-full h-11 mt-4 text-[15px]"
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
