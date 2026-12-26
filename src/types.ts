export type QuestionType = 'single' | 'multi' | 'judge' | 'essay'

export interface QuestionOption {
  key: string
  text: string
}

export interface RelatedPoint {
  title: string
  quote: string
  page?: number
  shotPage?: number
  rects?: Array<[number, number, number, number]> // [x0, y0, x1, y1] normalized 0..1
}

export interface BookTextPage {
  page: number
  paragraphs: string[]
}

export interface BookTextData {
  id: string
  totalPages: number
  pages: BookTextPage[]
}

export interface Question {
  id: string
  sectionId: string
  source?: 'official' | 'ai' // official=教材课后原题；ai=基于PDF原文智能预测命题
  difficulty?: 1 | 2 | 3 // 1=基础 2=常考 3=易错高难
  examPointTag?: string // 考点短标（如“大额现金复核起点”）
  type: QuestionType
  number: number
  page: number
  stem: string
  options: QuestionOption[]
  answer: string
  explanation?: string
  optionAnalysis?: Record<string, string>
  relatedPoint?: RelatedPoint
  note?: string
}

export interface KeyPointGroup {
  title: string
  level: 1 | 2 | 3 // 3=必考 2=常考 1=了解
  points: string[]
}

export interface NumberCard {
  item: string
  value: string
  note?: string
}

export interface SectionData {
  id: string
  part: string
  chapter: string
  title: string
  startPage: number
  endPage: number
  questionCount: number
  importance: 1 | 2 | 3 // 3=核心必考 2=重点掌握 1=一般了解
  summary: string
  keyPoints: KeyPointGroup[]
  numbers: NumberCard[]
  pitfalls: string[]
  predictedQuestions: string[]
}

export interface ChapterMeta {
  name: string
  part: string
  sectionIds: string[]
  questionCount: number
  startPage: number
  endPage: number
}

export interface PartMeta {
  name: string
  chapters: ChapterMeta[]
}

export interface BookData {
  id: string
  title: string
  fullTitle: string
  shortTag: string
  edition: string
  totalPages: number
  updatedAt: string
  hasPages?: boolean
  hasText?: boolean
  parts: PartMeta[]
  sections: SectionData[]
  questions: Question[]
}

export interface BookMeta {
  id: string
  title: string
  fullTitle: string
  shortTag: string
  edition: string
  totalPages: number
  partCount: number
  chapterCount: number
  sectionCount: number
  questionCount: number
  officialCount?: number
  aiCount?: number
  numberCount: number
  hasPages?: boolean
  hasText?: boolean
  updatedAt: string
}

export interface UserInfo {
  id: number
  username: string
  displayName: string
  role: 'admin' | 'user'
}

export interface QuestionProgress {
  bookId: string
  questionId: string
  sectionId: string
  attempts: number
  correctCount: number
  wrongCount: number
  streakCorrect: number
  lastAnswer: string
  lastCorrect: boolean
  inWrongbook: boolean
  favorited: boolean
  note: string
  updatedAt: number
}

export interface SectionProgress {
  bookId: string
  sectionId: string
  mastered: boolean
  lastReadAt: number | null
}

export interface StudyEvent {
  bookId: string
  day: string
  count: number
  correct: number
}

export interface MockExamRecord {
  id: number
  bookId: string
  title: string
  total: number
  correct: number
  score: number
  durationSec: number
  detail: Array<{ qid: string; ans: string; correct: boolean }>
  createdAt: number
}

export interface UserPrefs {
  theme?: 'light' | 'dark' | 'system'
  fontSize?: 'sm' | 'md' | 'lg'
  autoNext?: boolean
  autoRemoveWrongAfter?: number
  activeBookId?: string
  showExplainAfterAnswer?: boolean
}

export interface SyncBundle {
  progress: Record<string, QuestionProgress>
  sections: Record<string, SectionProgress>
  events: StudyEvent[]
  mocks: MockExamRecord[]
  prefs: UserPrefs
}
