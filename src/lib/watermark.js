import { DEFAULT_LOGO } from '../config'

const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = src })

/**
 * Gera a PRÉVIA da arte para o cliente aprovar:
 * - reduz a resolução (não serve para impressão)
 * - marca d'água repetida na diagonal + logo no centro + faixa com o nº do orçamento
 */
export async function makePreview(file, { storeName = 'TECNOARTE', label = '', logoUrl } = {}) {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImg(url)
    const MAX = 1200
    const scale = Math.min(1, MAX / Math.max(img.width, img.height))
    const w = Math.round(img.width * scale), h = Math.round(img.height * scale)
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h)
    ctx.drawImage(img, 0, 0, w, h)

    // texto repetido na diagonal
    const txt = `${storeName.toUpperCase()} • PRÉVIA • NÃO IMPRIMIR`
    const fs = Math.max(14, Math.round(Math.min(w, h) / 22))
    ctx.save()
    ctx.translate(w / 2, h / 2); ctx.rotate(-Math.PI / 6)
    ctx.font = `800 ${fs}px Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    const tw = ctx.measureText(txt).width + fs * 2, th = fs * 3.2
    const diag = Math.sqrt(w * w + h * h)
    for (let y = -diag; y < diag; y += th) {
      const off = (Math.round(y / th) % 2) * tw / 2
      for (let x = -diag; x < diag; x += tw) {
        ctx.lineWidth = Math.max(2, fs / 8); ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.strokeText(txt, x + off, y)
        ctx.fillStyle = 'rgba(255,255,255,.38)'; ctx.fillText(txt, x + off, y)
      }
    }
    ctx.restore()

    // logo grande e transparente no centro
    try {
      const logo = await loadImg(logoUrl || DEFAULT_LOGO)
      const lw = Math.min(w, h) * 0.55, lh = lw * logo.height / logo.width
      ctx.globalAlpha = 0.28; ctx.drawImage(logo, (w - lw) / 2, (h - lh) / 2, lw, lh); ctx.globalAlpha = 1
    } catch { /* sem logo, segue */ }

    // faixa inferior
    const bh = Math.max(24, Math.round(fs * 1.6))
    ctx.fillStyle = 'rgba(5,7,13,.78)'; ctx.fillRect(0, h - bh, w, bh)
    const band = `Prévia para aprovação ${label} · ${storeName} · proibida a reprodução`
    let bfs = Math.round(bh * 0.45)
    ctx.font = `700 ${bfs}px Arial, sans-serif`
    while (bfs > 8 && ctx.measureText(band).width > w * 0.94) { bfs -= 1; ctx.font = `700 ${bfs}px Arial, sans-serif` }
    ctx.fillStyle = '#f5b700'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(band, w / 2, h - bh / 2)

    return await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.72))
  } finally { URL.revokeObjectURL(url) }
}
