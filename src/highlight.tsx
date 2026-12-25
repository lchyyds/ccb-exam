import type { ReactNode } from 'react'

// 自动高亮教材中的关键数字、期限、金额、热词与绝对限制词，告别密密麻麻一整段灰字
const TOKEN_RE = /(\d+(?:\.\d+)?(?:\s*[—–\-~～至]\s*\d+(?:\.\d+)?)?\s*(?:万元|亿元|万美元|美元|欧元|日元|元|%|个?法定工作日|个?工作日|个?自然日|个月|小时|分钟|秒|天|日|年|枚|张|笔|件|户|家|人|倍|次|种|类|级|项|期|位|cm|mm|米|°|度)|(?:不得|严禁|禁止|必须|仅限|至少|不超过|不低于|含本数|不含|除外|只收不付|不收不付|先收款后记账|先记账后付款|一笔一清|日清日结|双人|三亲见|首问负责制|956196|95533|4006695533))/g

const WARN_RE = /^(?:不得|严禁|禁止|仅限|除外|只收不付|不收不付)$/
const OK_RE = /^(?:必须|至少|先收款后记账|先记账后付款|一笔一清|日清日结|双人|三亲见|首问负责制)$/

export function highlightText(text: string): ReactNode {
  if (!text) return null
  const parts = text.split(TOKEN_RE)
  if (parts.length === 1) return text
  return parts.map((part, idx) => {
    if (!part) return null
    if (idx % 2 === 1) {
      if (WARN_RE.test(part)) {
        return (
          <mark
            key={idx}
            className="whitespace-nowrap rounded px-1 py-0.5 mx-[1px] font-semibold"
            style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}
          >
            {part}
          </mark>
        )
      }
      if (OK_RE.test(part)) {
        return (
          <mark
            key={idx}
            className="whitespace-nowrap rounded px-1 py-0.5 mx-[1px] font-semibold"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {part}
          </mark>
        )
      }
      return (
        <mark
          key={idx}
          className="whitespace-nowrap rounded px-1 py-0.5 mx-[1px] font-semibold tabular-nums"
          style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}
        >
          {part}
        </mark>
      )
    }
    return part
  })
}

// 把较长的教材要点拆成 2–3 行容易一眼扫完的短句（按分号拆分，不做语义改写）
export function splitBiteBullets(text: string): string[] {
  const cleaned = text.trim()
  if (cleaned.length <= 58) return [cleaned]
  const bySemi = cleaned
    .split(/[；;]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
  if (bySemi.length >= 2) return bySemi
  const byPeriod = cleaned
    .split(/。/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
  return byPeriod.length >= 2 ? byPeriod : [cleaned]
}
