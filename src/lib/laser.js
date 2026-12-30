// Gera G-code GRBL (LaserGRBL / LightBurn) a partir de pontos e linhas. Medidas em mm,
// origem (0,0) no canto inferior esquerdo do material.
const n = (v) => String(+v.toFixed(3))

/** Tons de cinza (0 = queima total, 255 = nada) -> matriz de potência 0..1 */
export function toPower(gray, w, h, mode = 'pontos', threshold = 128) {
  const out = new Float32Array(w * h)
  if (mode === 'tons') { for (let i = 0; i < out.length; i++) out[i] = 1 - gray[i] / 255; return out }
  if (mode === 'limiar') { for (let i = 0; i < out.length; i++) out[i] = gray[i] < threshold ? 1 : 0; return out }
  const e = Float32Array.from(gray) // Floyd-Steinberg
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, o = e[i], v = o < threshold ? 0 : 255, d = o - v
    out[i] = v ? 0 : 1
    if (x + 1 < w) e[i + 1] += d * 7 / 16
    if (y + 1 < h) { if (x) e[i + w - 1] += d * 3 / 16; e[i + w] += d * 5 / 16; if (x + 1 < w) e[i + w + 1] += d / 16 }
  }
  return out
}

export function rasterGcode(power, w, h, { res, speed, pct, smax = 1000, passes = 1 }) {
  const L = [], S = (v) => Math.round(Math.min(1, v) * smax * pct / 100)
  let time = 0, px = 0, py = 0
  for (let pass = 0; pass < passes; pass++) {
    let rev = false
    for (let r = h - 1; r >= 0; r--) {
      let a = 0, b = w - 1; const o = r * w
      while (a < w && !S(power[o + a])) a++
      if (a === w) continue
      while (!S(power[o + b])) b--
      const y = (h - r - 0.5) / res, x0 = rev ? (b + 1) / res : a / res
      L.push(`G0 X${n(x0)} Y${n(y)} S0`)
      time += Math.hypot(x0 - px, y - py) / 6000
      const step = rev ? -1 : 1, start = rev ? b : a, end = rev ? a : b
      let cur = S(power[o + start])
      for (let c = start; c !== end + step; c += step) {
        const nx = c + step, v = nx === end + step ? -1 : S(power[o + nx])
        if (v !== cur) { L.push(`G1 X${n((rev ? c : c + 1) / res)} S${cur} F${speed}`); cur = v }
      }
      px = rev ? a / res : (b + 1) / res; py = y
      time += (b - a + 1) / res / speed
      rev = !rev
    }
  }
  return { lines: L, time }
}

export function cutGcode(paths, { speed, pct, smax = 1000, passes = 1 }) {
  const L = [], s = Math.round(smax * pct / 100); let time = 0, p = [0, 0]
  for (const path of paths) {
    if (path.length < 2) continue
    L.push(`G0 X${n(path[0][0])} Y${n(path[0][1])} S0`)
    time += Math.hypot(path[0][0] - p[0], path[0][1] - p[1]) / 6000
    const closed = Math.hypot(path[0][0] - path.at(-1)[0], path[0][1] - path.at(-1)[1]) < 0.01
    for (let k = 0; k < passes; k++) {
      const pts = k % 2 && !closed ? [...path].reverse() : path
      for (let i = 1; i < pts.length; i++) {
        L.push(`G1 X${n(pts[i][0])} Y${n(pts[i][1])} S${s} F${speed}`)
        time += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / speed
      }
      p = pts.at(-1)
    }
  }
  return { lines: L, time }
}

export function program(parts, { name = '', dynamic = true } = {}) {
  const safe = name.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/[();]/g, ' ')
  const out = [`; TecnoArte Estudio - ${safe}`, '; origem: canto inferior esquerdo do material', 'G21', 'G90', 'M5 S0']
  for (const p of parts) if (p.lines.length) out.push(`; ${p.label}`, p.cut || !dynamic ? 'M3 S0' : 'M4 S0', p.lines.join('\n'), 'M5 S0')
  out.push('G0 X0 Y0 S0', 'M2', '')
  return out.join('\n')
}

const arc = (cx, cy, r, a0, a1, k = 24) => Array.from({ length: k + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / k; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] })
/** Contorno de corte da peça (mm, Y para cima). Furos primeiro, contorno por último. */
export function outline(shape, w, h, { radius = 5, hole = 0, holeX, holeY } = {}) {
  const paths = []
  if (hole > 0) paths.push(arc(holeX ?? w / 2, holeY ?? h - hole - 1, hole / 2, 0, Math.PI * 2, 48))
  if (shape === 'circulo') paths.push(Array.from({ length: 145 }, (_, i) => { const a = i / 144 * Math.PI * 2; return [w / 2 + w / 2 * Math.cos(a), h / 2 + h / 2 * Math.sin(a)] }))
  if (shape === 'retangulo') paths.push([[0, 0], [w, 0], [w, h], [0, h], [0, 0]])
  if (shape === 'arredondado') {
    const r = Math.min(radius, w / 2, h / 2), P = Math.PI
    const p = [...arc(w - r, r, r, -P / 2, 0), ...arc(w - r, h - r, r, 0, P / 2), ...arc(r, h - r, r, P / 2, P), ...arc(r, r, r, P, P * 1.5)]
    p.push(p[0]); paths.push(p)
  }
  return paths
}

/** Quadro de teste: colunas = potência, linhas = velocidade. */
export function testGrid({ powers, speeds, size = 8, gap = 2, res = 10, smax = 1000 }) {
  const L = []; let time = 0
  speeds.forEach((f, r) => powers.forEach((p, c) => {
    const x = c * (size + gap), y = (speeds.length - 1 - r) * (size + gap), s = Math.round(smax * p / 100)
    for (let k = 0; k < size * res; k++) {
      const a = k % 2 ? x + size : x, b = k % 2 ? x : x + size
      L.push(`G0 X${n(a)} Y${n(y + k / res)} S0`, `G1 X${n(b)} S${s} F${f}`); time += size / f
    }
  }))
  return { lines: L, time, w: powers.length * (size + gap) - gap, h: speeds.length * (size + gap) - gap }
}
