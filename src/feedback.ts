// 零体积 Web Audio API 即时音效反馈（答对清脆木琴音 / 连对升调 / 答错柔和提示 / 卡片翻过轻响）
let audioCtx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  if (!audioCtx) audioCtx = new AC()
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.08, delay = 0) {
  const ctx = getCtx()
  if (!ctx) return
  const t = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(t)
  osc.stop(t + dur + 0.02)
}

export function playCorrect(combo = 1) {
  // 连对越多次音高越明快（最高封顶 6 连）
  const bump = Math.min(Math.max(combo - 1, 0), 5) * 35
  tone(523.25 + bump, 0.14, 'triangle', 0.09, 0)
  tone(659.25 + bump, 0.22, 'triangle', 0.08, 0.08)
}

export function playWrong() {
  tone(260, 0.14, 'sine', 0.075, 0)
  tone(215, 0.22, 'sine', 0.065, 0.09)
}

export function playFlip() {
  tone(440, 0.07, 'sine', 0.04, 0)
}

export function playFinish() {
  tone(523.25, 0.16, 'triangle', 0.08, 0)
  tone(659.25, 0.16, 'triangle', 0.08, 0.09)
  tone(783.99, 0.18, 'triangle', 0.08, 0.18)
  tone(1046.5, 0.34, 'triangle', 0.09, 0.28)
}

export function playMastered() {
  tone(587.33, 0.12, 'triangle', 0.07, 0)
  tone(880, 0.24, 'triangle', 0.08, 0.08)
}

// ───────── 刷题进度本地自动存档（切页面/看重点/刷新都不丢）─────────
export interface SavedQuizSession {
  bookId: string
  mode: 'practice' | 'exam'
  title: string
  questionIds: string[]
  idx: number
  answers: Record<string, string>
  revealed: Record<string, boolean>
  durationSec?: number
  elapsed?: number
  savedAt: number
}

const QUIZ_KEY = 'ccb_exam_saved_quiz_v1'
const SOUND_KEY = 'ccb_exam_sound_on'
const DAILY_GOAL_KEY = 'ccb_exam_daily_goal'
const CARD_XP_KEY = 'ccb_exam_card_xp_v1'

export function saveActiveQuiz(session: SavedQuizSession | null) {
  try {
    if (!session) localStorage.removeItem(QUIZ_KEY)
    else localStorage.setItem(QUIZ_KEY, JSON.stringify(session))
  } catch {}
}

export function loadActiveQuiz(bookId: string): SavedQuizSession | null {
  try {
    const raw = localStorage.getItem(QUIZ_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SavedQuizSession
    if (parsed && parsed.bookId === bookId && Array.isArray(parsed.questionIds) && parsed.questionIds.length > 0) {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

export function getSoundEnabled(): boolean {
  try {
    const v = localStorage.getItem(SOUND_KEY)
    return v === null ? true : v === '1'
  } catch {
    return true
  }
}

export function setSoundEnabled(on: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, on ? '1' : '0')
  } catch {}
}

export function getDailyGoal(): number {
  try {
    const n = Number(localStorage.getItem(DAILY_GOAL_KEY) || 20)
    return Number.isFinite(n) && n >= 5 && n <= 200 ? n : 20
  } catch {
    return 20
  }
}

export function setDailyGoal(goal: number) {
  try {
    localStorage.setItem(DAILY_GOAL_KEY, String(goal))
  } catch {}
}

export function getCardXp(day: string): number {
  try {
    const raw = localStorage.getItem(CARD_XP_KEY)
    if (!raw) return 0
    const parsed = JSON.parse(raw) as Record<string, number>
    return parsed[day] || 0
  } catch {
    return 0
  }
}

export function addCardXp(day: string, delta: number): number {
  try {
    const raw = localStorage.getItem(CARD_XP_KEY)
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {}
    parsed[day] = (parsed[day] || 0) + delta
    localStorage.setItem(CARD_XP_KEY, JSON.stringify(parsed))
    return parsed[day]
  } catch {
    return 0
  }
}

const CARD_REMEMBERED_KEY = 'ccb_exam_card_remembered_v1'

export function loadRememberedCards(bookId: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(CARD_REMEMBERED_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, Record<string, boolean>>
    return parsed[bookId] || {}
  } catch {
    return {}
  }
}

export function saveRememberedCards(bookId: string, map: Record<string, boolean>) {
  try {
    const raw = localStorage.getItem(CARD_REMEMBERED_KEY)
    const parsed = raw ? (JSON.parse(raw) as Record<string, Record<string, boolean>>) : {}
    parsed[bookId] = map
    localStorage.setItem(CARD_REMEMBERED_KEY, JSON.stringify(parsed))
  } catch {}
}
