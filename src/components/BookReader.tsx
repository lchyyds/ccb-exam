import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  List,
  Minus,
  Plus,
  Type,
  X,
} from 'lucide-react'
import { api } from '../api'
import type { BookData, BookTextData } from '../types'
import { highlightText } from '../highlight'
import { shortChapterTitle, shortSectionTitle } from '../utils'

export interface ReaderLaunchConfig {
  page: number
  mode?: 'text' | 'image'
  highlightPage?: number
  highlightRects?: Array<[number, number, number, number]>
  returnLabel?: string
  saveProgress?: boolean
}

const textMemCache = new Map<string, BookTextData>()
const READER_POS_KEY = 'ccb_exam_reader_pos_v1'

export function loadLastReadPage(bookId: string): number {
  try {
    const raw = localStorage.getItem(READER_POS_KEY)
    if (!raw) return 1
    const parsed = JSON.parse(raw) as Record<string, number>
    const n = Number(parsed[bookId] || 1)
    return Number.isInteger(n) && n >= 1 ? n : 1
  } catch {
    return 1
  }
}

function saveLastReadPage(bookId: string, page: number) {
  try {
    const raw = localStorage.getItem(READER_POS_KEY)
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {}
    parsed[bookId] = page
    localStorage.setItem(READER_POS_KEY, JSON.stringify(parsed))
  } catch {}
}

const HEADING_RE = /^(第[一二三四五六七八九十]+[篇章节]|[一二三四五六七八九十]+、|（[一二三四五六七八九十]+）|\d+\.\d+\s)/

export function BookReader({
  book,
  config,
  onClose,
}: {
  book: BookData
  config: ReaderLaunchConfig
  onClose: () => void
}) {
  const canText = book.hasText !== false
  const canImage = book.hasPages !== false

  const [mode, setMode] = useState<'text' | 'image'>(() => {
    if (config.mode === 'image' && canImage) return 'image'
    if (config.mode === 'text' && canText) return 'text'
    return canText ? 'text' : 'image'
  })
  const [page, setPage] = useState(() => Math.min(Math.max(1, config.page || 1), book.totalPages))
  const [zoom, setZoom] = useState<number>(1)
  const [tocOpen, setTocOpen] = useState(false)
  const [jumpInput, setJumpInput] = useState(String(page))
  const [imgLoading, setImgLoading] = useState(false)
  const [imgErr, setImgErr] = useState(false)

  const [textData, setTextData] = useState<BookTextData | null>(() => textMemCache.get(book.id) || null)
  const [textErr, setTextErr] = useState('')
  const [textLoading, setTextLoading] = useState(false)

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const touchStartX = useRef<number | null>(null)
  const lastTapRef = useRef<number>(0)

  useEffect(() => {
    setJumpInput(String(page))
    if (config.saveProgress !== false) {
      saveLastReadPage(book.id, page)
    }
    scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' })
  }, [page, book.id, config.saveProgress])

  useEffect(() => {
    if (mode !== 'text' || textData) return
    setTextLoading(true)
    setTextErr('')
    api
      .getBookText(book.id)
      .then((d) => {
        textMemCache.set(book.id, d)
        setTextData(d)
      })
      .catch(() => setTextErr('加载文字重排内容失败，可切换至“原图”阅读'))
      .finally(() => setTextLoading(false))
  }, [mode, book.id, textData])

  useEffect(() => {
    if (mode === 'image') {
      setImgLoading(true)
      setImgErr(false)
      // 静默预加载相邻页，翻页顺滑零卡顿
      if (page < book.totalPages) {
        const nextImg = new Image()
        nextImg.src = api.bookPageUrl(book.id, page + 1)
      }
    }
  }, [mode, page, book.id, book.totalPages])

  const currentSection = useMemo(() => {
    return book.sections.find((s) => page >= s.startPage && page <= s.endPage) || null
  }, [book.sections, page])

  const currentPageParas = useMemo(() => {
    if (!textData) return []
    return textData.pages[page - 1]?.paragraphs || []
  }, [textData, page])

  const activeRects =
    config.highlightPage === page && config.highlightRects?.length
      ? config.highlightRects
      : null

  const goPage = (n: number) => {
    const clamped = Math.min(Math.max(1, Math.round(n)), book.totalPages)
    setZoom(1)
    setPage(clamped)
  }

  const handleTouchStart = (x: number) => {
    if (mode === 'image' && zoom > 1.05) {
      touchStartX.current = null
      return
    }
    touchStartX.current = x
  }

  const handleTouchEnd = (x: number) => {
    if (touchStartX.current === null) return
    const dx = x - touchStartX.current
    touchStartX.current = null
    if (dx < -65 && page < book.totalPages) goPage(page + 1)
    else if (dx > 65 && page > 1) goPage(page - 1)
  }

  const handleImgTap = () => {
    const now = Date.now()
    if (now - lastTapRef.current < 280) {
      setZoom((z) => (z > 1.2 ? 1 : 1.75))
    }
    lastTapRef.current = now
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col animate-enter" style={{ background: 'var(--bg)' }}>
      {/* 极简顶部导航 */}
      <header className="shrink-0 glass-bar hairline-b safe-top">
        <div className="max-w-[820px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 -ml-1 px-1 flex items-center gap-1 text-[14px] font-semibold cursor-pointer hover:opacity-75 shrink-0"
          >
            <ArrowLeft size={18} />
            <span className="max-w-[110px] sm:max-w-[180px] truncate">{config.returnLabel || '返回'}</span>
          </button>

          {/* 重排 / 原图 纯文字下划线切换 */}
          <div className="flex items-center gap-4">
            {canText && (
              <button
                type="button"
                aria-selected={mode === 'text'}
                onClick={() => { setMode('text'); setZoom(1) }}
                className="u-tab inline-flex items-center gap-1 text-[13.5px]"
              >
                <Type size={13.5} /> 重排
              </button>
            )}
            {canImage && (
              <button
                type="button"
                aria-selected={mode === 'image'}
                onClick={() => setMode('image')}
                className="u-tab inline-flex items-center gap-1 text-[13.5px]"
              >
                <ImageIcon size={13.5} /> 原图
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setTocOpen(true)}
            aria-label="打开教材目录"
            className="h-9 px-2 inline-flex items-center gap-1 text-[13.5px] font-medium cursor-pointer hover:opacity-75 shrink-0"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <List size={17} />
            <span className="hidden sm:inline">目录</span>
          </button>
        </div>
      </header>

      {/* 阅读主区 */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto overflow-x-auto"
        onTouchStart={(e) => handleTouchStart(e.touches[0].clientX)}
        onTouchEnd={(e) => handleTouchEnd(e.changedTouches[0].clientX)}
      >
        {mode === 'text' ? (
          <article className="max-w-[680px] mx-auto px-5 sm:px-7 py-6 sm:py-8 space-y-4">
            <div className="flex items-baseline justify-between gap-2 pb-3 hairline-b type-meta" style={{ color: 'var(--muted)' }}>
              <span className="truncate">
                {currentSection ? `${shortChapterTitle(currentSection.chapter)} · ${shortSectionTitle(currentSection.title)}` : book.title}
              </span>
              <span className="tabular-nums shrink-0">第 {page} 页</span>
            </div>

            {textLoading && (
              <p className="py-16 text-center read-body" style={{ color: 'var(--muted)' }}>正在加载教材原文…</p>
            )}
            {textErr && (
              <div className="py-14 text-center space-y-3">
                <p className="read-body" style={{ color: 'var(--bad)' }}>{textErr}</p>
                {canImage && (
                  <button type="button" onClick={() => setMode('image')} className="btn-primary h-9 px-5 text-[13.5px]">
                    切换原图阅读
                  </button>
                )}
              </div>
            )}
            {!textLoading && !textErr && currentPageParas.length === 0 && (
              <div className="py-14 text-center space-y-3">
                <p className="read-body" style={{ color: 'var(--muted)' }}>本页主要为图片或封面，建议切换到原图查看。</p>
                {canImage && (
                  <button type="button" onClick={() => setMode('image')} className="btn-subtle h-9 px-5 text-[13.5px]">
                    查看本页原图
                  </button>
                )}
              </div>
            )}
            {!textLoading && !textErr && currentPageParas.length > 0 && (
              <div className="space-y-3.5 pt-1">
                {currentPageParas.map((para, i) => {
                  const isHeading = para.length <= 42 && HEADING_RE.test(para)
                  if (isHeading) {
                    return (
                      <h3 key={i} className="text-[16.5px] sm:text-[18px] font-bold pt-2 leading-snug" style={{ color: 'var(--ink)' }}>
                        {para}
                      </h3>
                    )
                  }
                  return (
                    <p key={i} className="read-body leading-[1.86]" style={{ color: 'var(--ink-secondary)' }}>
                      {highlightText(para)}
                    </p>
                  )
                })}
              </div>
            )}
            <div className="pt-8 flex items-center justify-between type-meta" style={{ color: 'var(--muted)' }}>
              <span>左右滑动可翻页</span>
              {canImage && (
                <button
                  type="button"
                  onClick={() => setMode('image')}
                  className="font-semibold cursor-pointer hover:opacity-75"
                  style={{ color: 'var(--accent)' }}
                >
                  对照本页原图 →
                </button>
              )}
            </div>
          </article>
        ) : (
          <div className="max-w-[920px] mx-auto px-2 sm:px-6 py-4 flex flex-col items-center gap-3">
            {/* 缩放工具条 */}
            <div className="flex items-center gap-3 type-meta" style={{ color: 'var(--muted)' }}>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.35).toFixed(2))))}
                disabled={zoom <= 1}
                className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer disabled:opacity-35"
                style={{ background: 'var(--surface-subtle)', color: 'var(--ink)' }}
                aria-label="缩小"
              >
                <Minus size={14} />
              </button>
              <span className="tabular-nums font-medium min-w-[44px] text-center">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.35).toFixed(2))))}
                disabled={zoom >= 2.4}
                className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer disabled:opacity-35"
                style={{ background: 'var(--surface-subtle)', color: 'var(--ink)' }}
                aria-label="放大"
              >
                <Plus size={14} />
              </button>
              <span className="hidden sm:inline">双击图片快速放大/还原</span>
              {activeRects && (
                <span className="font-semibold" style={{ color: 'var(--warn)' }}>· 已荧光标注本题依据</span>
              )}
            </div>

            <div
              className="w-full overflow-x-auto pb-4"
              onClick={handleImgTap}
            >
              <div
                className="relative mx-auto transition-all duration-150"
                style={{ width: zoom <= 1 ? '100%' : `${Math.round(zoom * 100)}%`, maxWidth: zoom <= 1 ? '760px' : 'none' }}
              >
                {imgLoading && !imgErr && (
                  <div className="py-24 text-center read-body" style={{ color: 'var(--muted)' }}>
                    正在加载教材第 {page} 页…
                  </div>
                )}
                {imgErr && (
                  <div className="py-24 text-center space-y-2">
                    <p className="read-body" style={{ color: 'var(--bad)' }}>本页原图加载失败</p>
                    <button type="button" onClick={() => { setImgErr(false); setImgLoading(true) }} className="btn-subtle h-8 px-4 text-[13px]">
                      重试
                    </button>
                  </div>
                )}
                <img
                  key={`${book.id}-${page}`}
                  src={api.bookPageUrl(book.id, page)}
                  alt={`${book.title} 第 ${page} 页`}
                  onLoad={() => setImgLoading(false)}
                  onError={() => { setImgLoading(false); setImgErr(true) }}
                  className={`w-full h-auto block select-none rounded-lg ${imgLoading ? 'opacity-0 h-0' : 'opacity-100'}`}
                  style={{ boxShadow: '0 6px 26px -14px rgba(0,0,0,0.2)' }}
                  draggable={false}
                />
                {/* 荧光笔标注本题出处原句 */}
                {!imgLoading && !imgErr && activeRects && activeRects.map((r, i) => (
                  <div
                    key={i}
                    className="pointer-events-none absolute rounded-sm"
                    style={{
                      left: `${r[0] * 100}%`,
                      top: `${r[1] * 100}%`,
                      width: `${(r[2] - r[0]) * 100}%`,
                      height: `${(r[3] - r[1]) * 100}%`,
                      background: 'rgba(250, 204, 21, 0.34)',
                      boxShadow: 'inset 0 -1.5px 0 rgba(217, 119, 6, 0.65)',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 极简底部翻页与进度条 */}
      <footer className="shrink-0 glass-bar hairline-t safe-bottom">
        <div className="max-w-[820px] mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => goPage(page - 1)}
            className="btn-subtle h-9 px-3 inline-flex items-center gap-0.5 text-[13.5px] disabled:opacity-35 shrink-0"
          >
            <ChevronLeft size={16} /> 上页
          </button>

          <input
            type="range"
            min={1}
            max={book.totalPages}
            value={page}
            onChange={(e) => goPage(Number(e.target.value))}
            className="flex-1 min-w-0 accent-[#1d4ed8] cursor-pointer"
            aria-label="教材页码进度"
          />

          <form
            onSubmit={(e) => {
              e.preventDefault()
              const n = Number(jumpInput)
              if (Number.isFinite(n)) goPage(n)
            }}
            className="flex items-center gap-1 shrink-0"
          >
            <input
              type="number"
              min={1}
              max={book.totalPages}
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              onBlur={() => {
                const n = Number(jumpInput)
                if (Number.isFinite(n) && n >= 1) goPage(n)
                else setJumpInput(String(page))
              }}
              aria-label="跳转页码"
              className="clean-input w-12 h-8 text-center text-[13px] tabular-nums"
            />
            <span className="text-[12px] tabular-nums" style={{ color: 'var(--muted)' }}>/{book.totalPages}</span>
          </form>

          <button
            type="button"
            disabled={page >= book.totalPages}
            onClick={() => goPage(page + 1)}
            className="btn-subtle h-9 px-3 inline-flex items-center gap-0.5 text-[13.5px] disabled:opacity-35 shrink-0"
          >
            下页 <ChevronRight size={16} />
          </button>
        </div>
      </footer>

      {/* 章节目录抽屉 */}
      {tocOpen && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onClick={() => setTocOpen(false)}>
          <div
            className="w-full sm:max-w-[460px] max-h-[82dvh] flex flex-col rounded-t-3xl sm:rounded-3xl animate-sheet overflow-hidden"
            style={{ background: 'var(--bg)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 hairline-b flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-[16px] font-bold">教材目录</h3>
                <p className="type-meta tabular-nums" style={{ color: 'var(--muted)' }}>共 {book.totalPages} 页 · {book.sections.length} 节</p>
              </div>
              <button
                type="button"
                onClick={() => setTocOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
                style={{ background: 'var(--surface-subtle)' }}
              >
                <X size={16} />
              </button>
            </div>
            <div className="overflow-y-auto px-5 py-3 space-y-5 flex-1 safe-bottom">
              {book.parts.map((part) => (
                <div key={part.name} className="space-y-3">
                  <div className="type-meta font-bold tracking-wider" style={{ color: 'var(--muted)' }}>{part.name}</div>
                  {part.chapters.map((ch) => (
                    <div key={ch.name} className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => { goPage(ch.startPage); setTocOpen(false) }}
                        className="w-full py-1.5 flex items-baseline justify-between gap-2 text-left text-[14.5px] font-bold cursor-pointer hover:opacity-75"
                      >
                        <span className="truncate">{ch.name}</span>
                        <span className="type-meta tabular-nums font-normal shrink-0" style={{ color: 'var(--muted)' }}>p.{ch.startPage}</span>
                      </button>
                      <div className="pl-3 divide-y" style={{ borderColor: 'var(--line)' }}>
                        {ch.sectionIds.map((sid) => {
                          const s = book.sections.find((sec) => sec.id === sid)
                          if (!s) return null
                          const active = currentSection?.id === s.id
                          return (
                            <button
                              key={sid}
                              type="button"
                              onClick={() => { goPage(s.startPage); setTocOpen(false) }}
                              className="w-full py-2.5 flex items-baseline justify-between gap-2 text-left text-[13.5px] cursor-pointer hover:opacity-75"
                              style={{ color: active ? 'var(--accent)' : 'var(--ink-secondary)', fontWeight: active ? 600 : 400 }}
                            >
                              <span className="truncate">{s.title}</span>
                              <span className="type-meta tabular-nums shrink-0" style={{ color: active ? 'var(--accent)' : 'var(--muted)' }}>
                                p.{s.startPage}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
