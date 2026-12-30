// Arte em camadas (imagens e textos), sempre em milímetros. É a mesma arte que aparece
// no editor, no mockup 3D, no arquivo de impressão e no laser.
export const FONTS = [
  'Plus Jakarta Sans', 'Montserrat', 'Bebas Neue', 'Oswald', 'Playfair Display', 'Pacifico', 'Lobster',
  'Dancing Script', 'Great Vibes', 'Caveat', 'Fredoka', 'Arial', 'Georgia',
]
export function loadFonts() {
  if (document.getElementById('estudio-fonts')) return
  const l = document.createElement('link')
  l.id = 'estudio-fonts'; l.rel = 'stylesheet'
  l.href = 'https://fonts.googleapis.com/css2?' + ['Montserrat:wght@400;700', 'Bebas+Neue', 'Oswald:wght@400;700', 'Playfair+Display:wght@400;700', 'Pacifico', 'Lobster', 'Dancing+Script:wght@400;700', 'Great+Vibes', 'Caveat:wght@400;700', 'Fredoka:wght@400;700'].map((f) => 'family=' + f).join('&') + '&display=swap'
  document.head.appendChild(l)
}
const uid = () => Math.random().toString(36).slice(2, 9)

export function readImage(file) {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onerror = () => rej(new Error('Não consegui ler esse arquivo.'))
    r.onload = () => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = () => rej(new Error('Esse arquivo não é uma imagem que o navegador abra. Use PNG, JPG, WEBP ou SVG.'))
      i.src = r.result
    }
    r.readAsDataURL(file)
  })
}
export async function imageLayer(file, area) {
  const img = await readImage(file)
  const iw = img.naturalWidth || 300, ih = img.naturalHeight || 300
  const w = Math.min(area.w * 0.9, area.h * 0.9 * iw / ih)
  return { id: uid(), type: 'image', name: file.name, img, ratio: ih / iw, x: area.w / 2, y: area.h / 2, w, rot: 0, noWhite: false }
}
export const textLayer = (area, text = 'Seu texto') => ({
  id: uid(), type: 'text', name: 'Texto', text, font: 'Pacifico', color: '#111827', bold: false,
  x: area.w / 2, y: area.h / 2, w: area.w * 0.5, rot: 0,
})
export const cloneLayer = (l, patch = {}) => ({ ...l, id: uid(), ...patch })

const meas = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null
function textBox(l) {
  const lines = String(l.text || ' ').split('\n')
  meas.font = `${l.bold ? 700 : 400} 100px "${l.font}", sans-serif`
  const w = Math.max(...lines.map((t) => meas.measureText(t || ' ').width), 1)
  return { lines, fs: 100 / w, lh: 1.25 } // tamanho da letra para largura = 1
}
export function layerHeight(l) {
  if (l.type === 'image') return l.w * l.ratio
  const b = textBox(l); return l.w * b.fs * b.lh * b.lines.length
}

const cleanCache = new WeakMap()
function withoutWhite(img) {
  if (cleanCache.has(img)) return cleanCache.get(img)
  const s = Math.min(1, 2400 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round((img.naturalWidth || 300) * s)); c.height = Math.max(1, Math.round((img.naturalHeight || 300) * s))
  const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height)
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data
  for (let i = 0; i < p.length; i += 4) {
    const m = Math.min(p[i], p[i + 1], p[i + 2])
    if (m > 215) p[i + 3] = Math.round(p[i + 3] * Math.max(0, (245 - m) / 30))
  }
  x.putImageData(d, 0, 0); cleanCache.set(img, c); return c
}

export function drawLayers(ctx, layers, k) {
  for (const l of layers) {
    const h = layerHeight(l)
    ctx.save(); ctx.translate(l.x * k, l.y * k); ctx.rotate(l.rot * Math.PI / 180)
    if (l.type === 'image') {
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(l.noWhite ? withoutWhite(l.img) : l.img, -l.w * k / 2, -h * k / 2, l.w * k, h * k)
    } else {
      const b = textBox(l), fs = l.w * b.fs * k
      ctx.font = `${l.bold ? 700 : 400} ${fs}px "${l.font}", sans-serif`
      ctx.fillStyle = l.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      b.lines.forEach((t, i) => ctx.fillText(t, 0, (i - (b.lines.length - 1) / 2) * fs * b.lh))
    }
    ctx.restore()
  }
}

/** Monta a arte num canvas. engrave = cor da marca do laser (quanto mais escuro, mais marca). */
export function composeArt(layers, area, k, { engrave = null, invert = false, mirror = false, white = false } = {}) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(area.w * k)); c.height = Math.max(1, Math.round(area.h * k))
  const ctx = c.getContext('2d', { willReadFrequently: !!engrave })
  if (white) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height) }
  if (mirror) { ctx.translate(c.width, 0); ctx.scale(-1, 1) }
  drawLayers(ctx, layers, k)
  if (engrave) {
    const n = parseInt(engrave.slice(1), 16), d = ctx.getImageData(0, 0, c.width, c.height), p = d.data
    for (let i = 0; i < p.length; i += 4) {
      const lum = (p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114) / 255
      p[i + 3] = p[i + 3] * (invert ? lum : 1 - lum)
      p[i] = n >> 16; p[i + 1] = (n >> 8) & 255; p[i + 2] = n & 255
    }
    ctx.putImageData(d, 0, 0)
  }
  return c
}

/** PNG com o tamanho real gravado dentro (DPI), para abrir na medida certa no Corel, LightBurn etc. */
export async function pngWithDpi(canvas, dpi) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'))
  if (!blob) throw new Error('A imagem ficou grande demais para este navegador. Diminua a resolução.')
  const src = new Uint8Array(await blob.arrayBuffer())
  const chunk = new Uint8Array(21), v = new DataView(chunk.buffer), ppm = Math.round(dpi / 0.0254)
  v.setUint32(0, 9); chunk.set([112, 72, 89, 115], 4); v.setUint32(8, ppm); v.setUint32(12, ppm); chunk[16] = 1
  let crc = ~0
  for (let i = 4; i < 17; i++) { crc ^= chunk[i]; for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0) }
  v.setUint32(17, ~crc >>> 0)
  return new Blob([src.slice(0, 33), chunk, src.slice(33)], { type: 'image/png' })
}
export function download(data, name, type = 'text/plain') {
  const blob = data instanceof Blob ? data : new Blob([data], { type })
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export const fileSlug = (s) => String(s || 'arte').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'arte'
