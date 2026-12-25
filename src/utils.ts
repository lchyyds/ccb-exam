import type { Question, QuestionType, StudyEvent } from './types'

export function todayKey(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function calcStreak(events: StudyEvent[]): number {
  const days = new Set(events.filter((e) => e.count > 0).map((e) => e.day))
  let streak = 0
  const d = new Date()
  // Allow streak starting today or yesterday
  const tk = todayKey()
  if (!days.has(tk)) d.setDate(d.getDate() - 1)
  while (true) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (!days.has(k)) break
    streak += 1
    d.setDate(d.getDate() - 1)
  }
  return streak
}

export function typeLabel(t: QuestionType): string {
  if (t === 'single') return '单选题'
  if (t === 'multi') return '多选题'
  if (t === 'judge') return '判断题'
  return '思考题'
}

export function formatAnswer(q: Question, ans: string): string {
  if (!ans) return '未作答'
  if (q.type === 'judge') return ans === 'T' ? '正确' : '错误'
  if (q.type === 'essay') return '参考要点'
  return ans.split('').sort().join('、')
}

export function checkCorrect(q: Question, userAns: string): boolean {
  if (q.type === 'essay') return true
  if (q.type === 'judge') return userAns === q.answer
  const a = userAns.split('').sort().join('')
  const b = q.answer.split('').sort().join('')
  return a === b
}

export function importanceLabel(lvl: 1 | 2 | 3): string {
  if (lvl === 3) return '核心必考'
  if (lvl === 2) return '重点掌握'
  return '一般了解'
}

export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function formatDateTime(ts: number): string {
  const d = new Date(ts)
  const m = d.getMonth() + 1
  const day = d.getDate()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${m}月${day}日 ${hh}:${mm}`
}

export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function shortSectionTitle(title: string): string {
  return title.replace(/^第[一二三四五六七八九十]+节\s*/, '').trim()
}

export function shortChapterTitle(title: string): string {
  return title.replace(/^第[一二三四五六七八九十]+章\s*/, '').trim()
}

export function isAiQuestion(q: Question): boolean {
  return q.source === 'ai'
}

export function difficultyLabel(d?: 1 | 2 | 3): string {
  if (d === 3) return '易错高难'
  if (d === 2) return '重点常考'
  if (d === 1) return '基础概念'
  return ''
}
