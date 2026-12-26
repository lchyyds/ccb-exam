import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Grid,
  Hash,
  NotebookPen,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react'
import type { MockExamRecord, Question, QuestionProgress, SectionData } from '../types'
import { api } from '../api'
import { highlightText, splitBiteBullets } from '../highlight'
import { playCorrect, playFinish, playWrong, type SavedQuizSession } from '../feedback'
import { checkCorrect, difficultyLabel, formatAnswer, formatDuration, isAiQuestion, shortSectionTitle, typeLabel } from '../utils'
import type { ReaderLaunchConfig } from './BookReader'

function PageShotPreview({
  bookId,
  page,
  rects,
  onOpenFull,
}: {
  bookId: string
  page: number
  rects?: Array<[number, number, number, number]>
  onOpenFull: () => void
}) {
  const [failed, setFailed] = useState(false)
  const [natH, setNatH] = useState(0)
  const [boxW, setBoxW] = useState(0)
  const containerRef = (el: HTMLDivElement | null) => {
    if (el && el.clientWidth && el.clientWidth !== boxW) setBoxW(el.clientWidth)
  }

  if (failed) return null

  const hasRects = Boolean(rects && rects.length > 0)
  // Compute vertical crop centering around the highlighted proof line(s)
  const viewH = 210
  let shiftPct = 0
  if (hasRects && rects) {
    const minY = Math.min(...rects.map((r) => r[1]))
    const maxY = Math.max(...rects.map((r) => r[3]))
    const midY = (minY + maxY) / 2
    // Image rendered height relative to width (~1.414 A4 ratio if not loaded yet)
    const renderedH = boxW > 0 && natH > 0 ? natH : Math.max(boxW * 1.414, 500)
    const targetTop = Math.max(0, Math.min(renderedH - viewH, midY * renderedH - viewH * 0.48))
    shiftPct = -targetTop
  }

  return (
    <div className="space-y-1.5 pt-1">
      <button
        type="button"
        onClick={onOpenFull}
        className="w-full text-left group cursor-pointer block focus:outline-none"
      >
        <div
          ref={containerRef}
          className="relative w-full overflow-hidden rounded-xl"
          style={{
            maxHeight: hasRects ? `${viewH}px` : '240px',
            background: '#ffffff',
            boxShadow: '0 2px 14px -6px rgba(24,24,27,0.16)',
          }}
        >
          <div
            className="relative w-full"
            style={{ transform: hasRects ? `translateY(${shiftPct}px)` : undefined }}
          >
            <img
              src={api.bookPageUrl(bookId, page)}
              alt={`教材第 ${page} 页原文截图`}
              loading="lazy"
              onLoad={(e) => setNatH(e.currentTarget.clientHeight)}
              onError={() => setFailed(true)}
              className="w-full h-auto block select-none"
            />
            {hasRects && rects!.map((r, i) => (
              <div
                key={i}
                className="pointer-events-none absolute rounded-sm"
                style={{
                  left: `${r[0] * 100}%`,
                  top: `${r[1] * 100}%`,
                  width: `${(r[2] - r[0]) * 100}%`,
                  height: `${(r[3] - r[1]) * 100}%`,
                  background: 'rgba(250, 204, 21, 0.36)',
                  boxShadow: 'inset 0 -1.5px 0 rgba(217, 119, 6, 0.7)',
                }}
              />
            ))}
          </div>
          {/* Soft fade hint at bottom to invite tapping fullscreen */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-10"
            style={{ background: 'linear-gradient(transparent, rgba(250,249,246,0.88))' }}
          />
          <span
            className="pointer-events-none absolute right-2.5 bottom-2 text-[11.5px] font-semibold px-2 py-0.5 rounded-full"
            style={{ background: 'rgba(26,25,23,0.72)', color: '#ffffff' }}
          >
            点图放大 · p.{page}
          </span>
        </div>
      </button>
    </div>
  )
}

export interface QuizSessionConfig {
  mode: 'practice' | 'exam'
  title: string
  questions: Question[]
  startIndex?: number
  durationSec?: number
  initialAnswers?: Record<string, string>
  initialRevealed?: Record<string, boolean>
  initialElapsed?: number
}

export function QuizPlayer({
  config,
  sectionMap,
  progressMap,
  bookId,
  bookHasPages,
  soundOn,
  showExplainAfterAnswer,
  onToggleSound,
  onPersistSession,
  onFinishClearSession,
  onOpenReader,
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
  bookHasPages?: boolean
  soundOn: boolean
  showExplainAfterAnswer: boolean
  onToggleSound: () => void
  onPersistSession: (s: SavedQuizSession) => void
  onFinishClearSession: () => void
  onOpenReader?: (cfg: ReaderLaunchConfig) => void
  onExit: () => void
  onAnswer: (q: Question, ans: string, isCorrect: boolean) => void
  onToggleFavorite: (q: Question) => void
  onSaveNote: (q: Question, note: string) => void
  onSubmitExam: (record: Omit<MockExamRecord, 'id' | 'createdAt'>) => void
  onRetryWrongs?: (wrongs: Question[]) => void
}) {
  const [idx, setIdx] = useState(config.startIndex || 0)
  const [answers, setAnswers] = useState<Record<string, string>>(config.initialAnswers || {})
  const [revealed, setRevealed] = useState<Record<string, boolean>>(config.initialRevealed || {})
  const [multiDraft, setMultiDraft] = useState<string[]>([])
  const [sheetOpen, setSheetOpen] = useState(false)
  const [pointsDrawerSec, setPointsDrawerSec] = useState<SectionData | null>(null)
  const [noteOpen, setNoteOpen] = useState(false)
  const [noteDraft, setNoteDraft] = useState('')
  const [examSubmitted, setExamSubmitted] = useState(false)
  const [elapsed, setElapsed] = useState(config.initialElapsed || 0)

  // 即时反馈状态（连对火焰 / +XP 飘字 / 答错轻抖 / 完成结算）
  const [combo, setCombo] = useState(0)
  const [maxCombo, setMaxCombo] = useState(0)
  const [sessionXp, setSessionXp] = useState(0)
  const [xpPop, setXpPop] = useState<number | null>(null)
  const [shake, setShake] = useState(false)
  const [showComplete, setShowComplete] = useState(false)

  const q = config.questions[idx]
  const total = config.questions.length

  // 每一次切题或作答自动存档（仅对多题组或模拟考存档，避免点开单题搜索覆盖原进度）
  useEffect(() => {
    if (examSubmitted || showComplete) return
    if (total <= 1 && config.mode === 'practice') return
    onPersistSession({
      bookId,
      mode: config.mode,
      title: config.title,
      questionIds: config.questions.map((x) => x.id),
      idx,
      answers,
      revealed,
      durationSec: config.durationSec,
      elapsed,
      savedAt: Date.now(),
    })
  }, [idx, answers, revealed, examSubmitted, showComplete])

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

  const practiceStats = useMemo(() => {
    let done = 0
    let right = 0
    const wrongs: Question[] = []
    for (const item of config.questions) {
      const ua = answers[item.id]
      if (!ua) continue
      done += 1
      if (checkCorrect(item, ua)) right += 1
      else wrongs.push(item)
    }
    return { done, right, wrongs }
  }, [config.questions, answers])

  const commitAnswer = (ans: string) => {
    const ok = checkCorrect(q, ans)
    setAnswers((prev) => ({ ...prev, [q.id]: ans }))
    if (config.mode === 'practice') {
      setRevealed((prev) => ({ ...prev, [q.id]: true }))
      onAnswer(q, ans, ok)
      if (ok) {
        const nextCombo = combo + 1
        setCombo(nextCombo)
        setMaxCombo((m) => Math.max(m, nextCombo))
        const gain = nextCombo >= 3 ? 15 : 10
        setSessionXp((x) => x + gain)
        setXpPop(gain)
        window.setTimeout(() => setXpPop(null), 850)
        if (soundOn) playCorrect(nextCombo)
      } else {
        setCombo(0)
        setSessionXp((x) => x + 2)
        setShake(true)
        window.setTimeout(() => setShake(false), 320)
        if (soundOn) playWrong()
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
    if (soundOn) playCorrect(1)
  }

  const handleNextOrFinish = () => {
    if (idx < total - 1) {
      setIdx((i) => i + 1)
    } else if (config.mode === 'practice') {
      if (soundOn) playFinish()
      onFinishClearSession()
      setShowComplete(true)
    }
  }

  const finalizeExam = () => {
    if (examSubmitted) return
    if (soundOn) playFinish()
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
    onFinishClearSession()
    setExamSubmitted(true)
  }

  const answeredCount = config.questions.filter((item) => Boolean(answers[item.id])).length
  const pct = total > 0 ? Math.round(((idx + 1) / total) * 100) : 0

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
          label: q.type === 'judge' ? (k === 'T' ? '对' : '错') : k,
          isRight: q.answer.includes(k),
          reason: q.optionAnalysis![k].replace(/^(正确|错误|对|错|误)[。，、；：.\s]+/, ''),
        }))
    : []

  if (showComplete) {
    const acc = practiceStats.done > 0 ? Math.round((practiceStats.right / practiceStats.done) * 100) : 100
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-6 py-12 animate-enter" style={{ background: 'var(--bg)' }}>
        <div className="w-full max-w-[380px] text-center space-y-6">
          <div
            className="w-20 h-20 rounded-3xl flex items-center justify-center mx-auto"
            style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}
          >
            <Trophy size={40} />
          </div>
          <div>
            <h1 className="text-[26px] font-bold tracking-tight">本组刷完啦！</h1>
            <p className="text-[14px] mt-1.5" style={{ color: 'var(--muted)' }}>
              {config.title} · 已同步至云端
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 py-5 hairline-y">
            <div>
              <div className="text-[26px] font-bold tabular-nums" style={{ color: 'var(--ok)' }}>{acc}%</div>
              <div className="type-meta mt-0.5" style={{ color: 'var(--muted)' }}>正确率</div>
            </div>
            <div>
              <div className="text-[26px] font-bold tabular-nums" style={{ color: 'var(--flame)' }}>{maxCombo}</div>
              <div className="type-meta mt-0.5" style={{ color: 'var(--muted)' }}>最高连对</div>
            </div>
            <div>
              <div className="text-[26px] font-bold tabular-nums" style={{ color: 'var(--violet)' }}>+{sessionXp}</div>
              <div className="type-meta mt-0.5" style={{ color: 'var(--muted)' }}>获得经验</div>
            </div>
          </div>
          <div className="space-y-2.5">
            {practiceStats.wrongs.length > 0 && onRetryWrongs && (
              <button
                type="button"
                onClick={() => onRetryWrongs(practiceStats.wrongs)}
                className="btn-primary w-full h-12 text-[15px]"
              >
                顺手消灭本组错题（{practiceStats.wrongs.length} 题）
              </button>
            )}
            <button type="button" onClick={onExit} className="btn-subtle w-full h-12 text-[15px]">
              返回首页
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-dvh flex flex-col" style={{ background: 'var(--bg)' }}>
      {/* Clean sticky header with Combo Flame & Sound toggle */}
      <header className="sticky top-0 z-30 glass-bar hairline-b safe-top">
        <div className="max-w-[740px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onExit}
            className="h-9 -ml-1 px-1 flex items-center gap-1 text-[14px] font-semibold cursor-pointer hover:opacity-70"
            style={{ color: 'var(--ink)' }}
          >
            <ArrowLeft size={19} />
            <span className="truncate max-w-[130px] sm:max-w-[240px]">{config.title}</span>
          </button>

          <div className="flex items-center gap-2.5 shrink-0">
            {combo >= 2 && config.mode === 'practice' && (
              <span
                key={combo}
                className="inline-flex items-center gap-0.5 text-[13px] font-bold tabular-nums animate-combo"
                style={{ color: 'var(--flame)' }}
              >
                <Flame size={13.5} fill="currentColor" /> {combo}连对
              </span>
            )}
            {config.mode === 'exam' && !examSubmitted && (
              <span
                className="flex items-center gap-1 text-[13px] font-semibold tabular-nums"
                style={{ color: remainSec !== null && remainSec < 300 ? 'var(--bad)' : 'var(--ink-secondary)' }}
              >
                <Clock size={14} />
                {remainSec !== null ? formatDuration(remainSec) : formatDuration(elapsed)}
              </span>
            )}
            <span className="text-[12.5px] font-semibold tabular-nums" style={{ color: 'var(--muted)' }}>
              {idx + 1}/{total}
            </span>
            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundOn ? '关闭音效' : '开启音效'}
              className="h-8 w-8 rounded-full flex items-center justify-center cursor-pointer hover:opacity-75"
              style={{ background: 'var(--surface-subtle)', color: soundOn ? 'var(--accent)' : 'var(--muted)' }}
            >
              {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
            </button>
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
        <div className="h-[3px] w-full" style={{ background: 'var(--surface-subtle)' }}>
          <div
            className="h-full rounded-r-full transition-all duration-300"
            style={{ width: `${pct}%`, background: 'linear-gradient(90deg, var(--accent), #4f86f7)' }}
          />
        </div>
      </header>

      {/* Main question canvas */}
      <main className="relative flex-1 w-full max-w-[740px] mx-auto px-5 sm:px-6 pt-5 pb-32">
        {xpPop !== null && (
          <span
            className="pointer-events-none fixed top-16 right-6 z-40 inline-flex items-center gap-1 px-3 py-1 rounded-full text-[13.5px] font-bold animate-xp"
            style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}
          >
            <Zap size={13} fill="currentColor" /> +{xpPop} XP
          </span>
        )}

        {/* Exam result banner */}
        {examSubmitted && examSummary && (
          <div className="pb-6 mb-6 hairline-b flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <Trophy
                size={30}
                style={{ color: examSummary.score >= 80 ? 'var(--ok)' : examSummary.score >= 60 ? 'var(--warn)' : 'var(--bad)' }}
              />
              <div>
                <div className="text-[26px] font-bold tabular-nums leading-tight">{examSummary.score} 分</div>
                <div className="text-[13px] mt-0.5 tabular-nums" style={{ color: 'var(--muted)' }}>
                  答对 {examSummary.correct}/{total} · 用时 {formatDuration(elapsed)} · 已同步云端
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {examSummary.wrongs.length > 0 && onRetryWrongs && (
                <button type="button" onClick={() => onRetryWrongs(examSummary.wrongs)} className="btn-primary h-9 px-4 text-[13px]">
                  消灭错题 ({examSummary.wrongs.length})
                </button>
              )}
              <button type="button" onClick={onExit} className="btn-subtle h-9 px-4 text-[13px]">返回</button>
            </div>
          </div>
        )}

        <div key={q.id} className={`animate-enter ${shake ? 'animate-shake' : ''}`}>
          {/* 极简题型文字行（无矩形胶囊贴纸） */}
          <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 type-meta mb-3.5">
            {isAiQuestion(q) && (
              <>
                <span className="font-bold" style={{ color: 'var(--violet)' }}>
                  预测出题
                </span>
                <span style={{ color: 'var(--line-strong)' }}>·</span>
              </>
            )}
            <span
              className="font-bold"
              style={{ color: q.type === 'multi' ? 'var(--warn)' : 'var(--accent)' }}
            >
              {typeLabel(q.type)}
            </span>
            {q.difficulty && isAiQuestion(q) && (
              <>
                <span style={{ color: 'var(--line-strong)' }}>·</span>
                <span style={{ color: q.difficulty === 3 ? 'var(--bad)' : 'var(--muted)' }}>
                  {difficultyLabel(q.difficulty)}
                </span>
              </>
            )}
            {section && (
              <>
                <span style={{ color: 'var(--line-strong)' }}>·</span>
                <span className="truncate max-w-[200px]" style={{ color: 'var(--muted)' }}>
                  {q.examPointTag || shortSectionTitle(section.title)}
                </span>
              </>
            )}
            <span style={{ color: 'var(--line-strong)' }}>·</span>
            <span className="tabular-nums" style={{ color: 'var(--muted)' }}>p.{q.page}</span>
            {prog?.inWrongbook && (
              <>
                <span style={{ color: 'var(--line-strong)' }}>·</span>
                <span className="font-semibold" style={{ color: 'var(--bad)' }}>错题</span>
              </>
            )}
          </div>

          {/* 舒适大字题干 */}
          <h2 className="type-stem mb-6">
            {highlightText(q.stem)}
          </h2>

          {/* 开放式选项行（细线分隔，零叠层矩形卡片） */}
          {q.type === 'essay' ? (
            <div>
              {!isRevealed ? (
                <button type="button" onClick={handleRevealEssay} className="btn-primary h-11 px-6 text-[14.5px]">
                  查看教材参考要点
                </button>
              ) : (
                <div className="quote-rule space-y-2 read-body whitespace-pre-line animate-enter">
                  <div className="type-meta font-bold" style={{ color: 'var(--accent)' }}>教材参考要点</div>
                  <div style={{ color: 'var(--ink-secondary)' }}>{highlightText(q.answer)}</div>
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y hairline-y" style={{ borderColor: 'var(--line)' }}>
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
                    badgeBg = '#16a34a'
                    badgeColor = '#ffffff'
                  } else if (selected && !isRightKey) {
                    rowBg = 'var(--bad-soft)'
                    badgeBg = '#dc2626'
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
                    className="w-full text-left -mx-3 px-3 py-4 flex items-start gap-3.5 transition cursor-pointer active:opacity-80"
                    style={{
                      width: 'calc(100% + 24px)',
                      background: rowBg,
                      borderRadius: rowBg === 'transparent' ? 0 : '12px',
                      borderColor: 'var(--line)',
                    }}
                  >
                    <span
                      className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[13px] font-bold mt-[1px] tabular-nums transition"
                      style={{ background: badgeBg, color: badgeColor }}
                    >
                      {isRevealed && isRightKey ? (
                        <Check size={15} strokeWidth={2.8} />
                      ) : isRevealed && selected && !isRightKey ? (
                        <X size={15} strokeWidth={2.8} />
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
              className="btn-primary w-full h-12 text-[15px] mt-5"
            >
              确认答案{multiDraft.length ? `（已选 ${multiDraft.join('、')}）` : ''}
            </button>
          )}

          {/* 开放式即时解析（无填充矩形框套文字） */}
          {isRevealed && q.type !== 'essay' && (showExplainAfterAnswer || examSubmitted || !isRightAnswer) && (
            <section className="mt-7 pt-2 space-y-5 animate-enter">
              <div className="flex items-baseline flex-wrap gap-x-3 gap-y-1">
                <span
                  className="text-[18px] sm:text-[19px] font-bold"
                  style={{ color: isRightAnswer ? 'var(--ok)' : 'var(--bad)' }}
                >
                  {isRightAnswer ? (combo >= 3 ? `太稳了！${combo} 连对` : '回答正确') : userAns ? '这题答错了' : '未作答'}
                </span>
                <span className="text-[14.5px] font-bold tabular-nums" style={{ color: 'var(--ok)' }}>
                  正确答案：{formatAnswer(q, q.answer)}
                </span>
              </div>

              {(q.explanation || q.note) && (
                <p className="read-body" style={{ color: 'var(--ink)' }}>
                  {highlightText(q.explanation || '')}
                  {q.note ? `（${q.note}）` : ''}
                </p>
              )}

              {analysisEntries.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <div className="type-meta font-bold" style={{ color: 'var(--muted)' }}>
                    逐项辨析
                  </div>
                  <div className="space-y-2.5">
                    {analysisEntries.map((entry) => (
                      <div key={entry.key} className="flex items-start gap-2.5 read-body">
                        <span
                          className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[11px] font-bold mt-[0.28em]"
                          style={{
                            background: entry.isRight ? 'var(--ok-soft)' : 'var(--bad-soft)',
                            color: entry.isRight ? 'var(--ok)' : 'var(--bad)',
                          }}
                        >
                          {entry.label}
                        </span>
                        <span className="flex-1" style={{ color: 'var(--ink-secondary)' }}>
                          {highlightText(entry.reason)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {matchedPoint && (
                <div className="quote-rule space-y-2 mt-2">
                  <div className="flex items-center justify-between gap-2 type-meta">
                    <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: 'var(--accent)' }}>
                      <BookOpen size={13.5} />
                      {matchedPoint.title}
                    </span>
                    <span className="tabular-nums shrink-0" style={{ color: 'var(--muted)' }}>
                      教材 p.{matchedPoint.page || q.page}
                    </span>
                  </div>
                  <p className="read-body" style={{ color: 'var(--ink-secondary)' }}>
                    {highlightText(matchedPoint.quote)}
                  </p>
                  {bookHasPages && onOpenReader && (() => {
                    const shotPage = matchedPoint.shotPage || matchedPoint.page || q.page
                    return (
                      <PageShotPreview
                        bookId={bookId}
                        page={shotPage}
                        rects={matchedPoint.rects}
                        onOpenFull={() =>
                          onOpenReader({
                            page: shotPage,
                            mode: 'image',
                            highlightPage: shotPage,
                            highlightRects: matchedPoint.rects,
                            returnLabel: `第 ${idx + 1}/${total} 题`,
                            saveProgress: false,
                          })
                        }
                      />
                    )
                  })()}
                  <div className="flex items-center flex-wrap gap-x-5 gap-y-1.5 pt-1">
                    {section && (
                      <button
                        type="button"
                        onClick={() => setPointsDrawerSec(section)}
                        className="inline-flex items-center gap-1 text-[13.5px] font-semibold cursor-pointer hover:opacity-75"
                        style={{ color: 'var(--accent)' }}
                      >
                        速览「{shortSectionTitle(section.title)}」全部重点（不离题）
                        <ArrowRight size={14} />
                      </button>
                    )}
                    {bookHasPages && onOpenReader && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenReader({
                            page: matchedPoint.shotPage || matchedPoint.page || q.page,
                            mode: 'text',
                            returnLabel: `第 ${idx + 1}/${total} 题`,
                            saveProgress: false,
                          })
                        }
                        className="inline-flex items-center gap-1 text-[13px] font-medium cursor-pointer hover:opacity-75"
                        style={{ color: 'var(--muted)' }}
                      >
                        <BookOpen size={13} /> 手机版重排读原文
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Note editor */}
          {noteOpen && (
            <div className="mt-6 pt-5 hairline-t space-y-3 animate-enter">
              <div className="text-[12.5px] font-medium" style={{ color: 'var(--muted)' }}>我的题目笔记（自动同步云端）</div>
              <textarea
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                rows={3}
                placeholder="记录口诀或易错点…"
                className="clean-input w-full p-3.5 text-[14px] resize-none"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setNoteOpen(false)} className="btn-subtle h-8 px-4 text-[13px]">取消</button>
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
        </div>
      </main>

      {/* Bottom sticky bar */}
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
              className="btn-subtle h-10 px-3.5 flex items-center gap-1 text-[14px] disabled:opacity-35"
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
                onClick={handleNextOrFinish}
                className={`${isRevealed && isRightAnswer ? 'btn-ok' : 'btn-primary'} h-10 px-5 flex items-center gap-1 text-[14px]`}
              >
                {idx === total - 1 && config.mode === 'practice' ? '完成本组' : '下一题'} <ChevronRight size={17} />
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* IN-PLACE Section Key-Points Bottom Sheet Drawer (preserves exact quiz progress!) */}
      {pointsDrawerSec && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
          onClick={() => setPointsDrawerSec(null)}
        >
          <div
            className="w-full sm:max-w-[560px] max-h-[86dvh] flex flex-col rounded-t-3xl sm:rounded-3xl animate-sheet overflow-hidden"
            style={{ background: 'var(--bg)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer handle & header */}
            <div className="px-5 pt-3 pb-3 hairline-b shrink-0" style={{ background: 'var(--bg)' }}>
              <div className="w-10 h-1 rounded-full mx-auto mb-3 sm:hidden" style={{ background: 'var(--line-strong)' }} />
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11.5px] font-semibold" style={{ color: 'var(--accent)' }}>
                    本节重点速览 · p.{pointsDrawerSec.startPage}-{pointsDrawerSec.endPage}
                  </div>
                  <h3 className="text-[17px] font-bold truncate mt-0.5">
                    {shortSectionTitle(pointsDrawerSec.title)}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPointsDrawerSec(null)}
                  aria-label="关闭重点速览"
                  className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                  style={{ background: 'var(--surface-subtle)' }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* 开放式重点抽屉内容（零嵌套灰盒子，细线清单 + 荧光笔高亮） */}
            <div className="overflow-y-auto overflow-x-hidden px-5 sm:px-6 py-5 space-y-6 flex-1">
              {pointsDrawerSec.numbers.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 type-meta font-bold pb-1.5" style={{ color: 'var(--warn)' }}>
                    <Hash size={13.5} /> 关键数字与期限
                  </div>
                  <div className="divide-y hairline-y" style={{ borderColor: 'var(--line)' }}>
                    {pointsDrawerSec.numbers.map((num, i) => (
                      <div key={i} className="py-2.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-0.5 sm:gap-5 read-body">
                        <span className="min-w-0 break-words" style={{ color: 'var(--ink-secondary)' }}>{num.item}</span>
                        <span
                          className="font-bold tabular-nums sm:text-right break-words [overflow-wrap:anywhere] sm:max-w-[54%]"
                          style={{ color: 'var(--warn)' }}
                        >
                          {num.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {pointsDrawerSec.keyPoints.map((kp, i) => (
                <div key={i} className="space-y-2">
                  <h4 className="text-[15px] font-bold">{kp.title}</h4>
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

              {pointsDrawerSec.pitfalls.length > 0 && (
                <div className="pitfall-rule space-y-2">
                  <div className="flex items-center gap-1.5 type-meta font-bold" style={{ color: 'var(--bad)' }}>
                    <AlertTriangle size={13.5} /> 易错避坑
                  </div>
                  <ul className="space-y-1.5 read-body" style={{ color: 'var(--ink-secondary)' }}>
                    {pointsDrawerSec.pitfalls.map((p, i) => (
                      <li key={i}>{highlightText(p)}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Big sticky return button */}
            <div className="px-5 py-3 hairline-t safe-bottom shrink-0" style={{ background: 'var(--bg)' }}>
              <button
                type="button"
                onClick={() => setPointsDrawerSec(null)}
                className="btn-primary w-full h-11 text-[14.5px]"
              >
                收起 · 继续刷第 {idx + 1} / {total} 题
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Answer sheet modal */}
      {sheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 p-0 sm:p-4" onClick={() => setSheetOpen(false)}>
          <div
            className="w-full sm:max-w-[460px] max-h-[82dvh] flex flex-col rounded-t-3xl sm:rounded-3xl p-6 safe-bottom animate-sheet"
            style={{ background: 'var(--bg)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-[16px] font-bold">答题卡</h3>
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
                    className="h-10 rounded-full text-[13px] font-semibold tabular-nums cursor-pointer"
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
