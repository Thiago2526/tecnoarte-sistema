export const money = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const num = (v, d = 0) => (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })
export const qtyFmt = (v) => { const n = Number(v) || 0; return Number.isInteger(n) ? String(n) : n.toLocaleString('pt-BR', { maximumFractionDigits: 3 }) }
export const pct = (v) => `${(Number(v) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`

/** Converte "1.234,56" / "1234.56" / 12 em número */
export function parseNum(v) {
  if (typeof v === 'number') return v
  if (!v) return 0
  let s = String(v).trim().replace(/[^\d,.-]/g, '')
  if (s.includes(',') ) s = s.replace(/\./g, '').replace(',', '.')
  const n = parseFloat(s)
  return isNaN(n) ? 0 : n
}
export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100

const TZ = 'America/Sao_Paulo'
export const dateFmt = (d) => d ? new Date(String(d).length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('pt-BR', { timeZone: TZ }) : '—'
export const dateTimeFmt = (d) => d ? new Date(d).toLocaleString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
export const timeFmt = (d) => d ? new Date(d).toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }) : ''
export function todayISO(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000)
  return d.toLocaleDateString('en-CA', { timeZone: TZ })
}
export function daysUntil(iso) {
  if (!iso) return null
  const a = new Date(todayISO() + 'T00:00:00'), b = new Date(iso + 'T00:00:00')
  return Math.round((b - a) / 86400000)
}
export function relDays(iso) {
  const d = daysUntil(iso)
  if (d === null) return ''
  if (d === 0) return 'hoje'
  if (d === 1) return 'amanhã'
  if (d === -1) return 'ontem'
  return d > 0 ? `em ${d} dias` : `${-d} dias atrás`
}

export function onlyDigits(s) { return String(s || '').replace(/\D/g, '') }
export function docFmt(v) {
  const d = onlyDigits(v)
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return v || ''
}
export function phoneFmt(v) {
  const d = onlyDigits(v)
  if (d.length === 11) return d.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3')
  if (d.length === 10) return d.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3')
  return v || ''
}
export function whatsappLink(phone, text = '') {
  let d = onlyDigits(phone)
  if (!d) return null
  if (d.length <= 11) d = '55' + d
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`
}
export function validCPF(c) {
  c = onlyDigits(c); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false
  let s = 0; for (let i = 0; i < 9; i++) s += +c[i] * (10 - i)
  let r = (s * 10) % 11 % 10; if (r !== +c[9]) return false
  s = 0; for (let i = 0; i < 10; i++) s += +c[i] * (11 - i)
  r = (s * 10) % 11 % 10; return r === +c[10]
}

/** Gera um EAN-13 interno (prefixo 2 = uso interno da loja) */
export function generateEAN13(seed) {
  const base = ('2' + String(seed ?? Date.now()).replace(/\D/g, '').slice(-11)).padEnd(12, '0').slice(0, 12)
  let sum = 0
  for (let i = 0; i < 12; i++) sum += +base[i] * (i % 2 ? 3 : 1)
  return base + ((10 - (sum % 10)) % 10)
}

export const PAYMENT_ICONS = { dinheiro: 'Banknote', pix: 'QrCode', debito: 'CreditCard', credito: 'CreditCard', mp_point: 'Smartphone', infinitepay: 'Nfc', crediario: 'NotebookPen', vale: 'Ticket' }
