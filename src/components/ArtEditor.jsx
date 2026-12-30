import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Type, Trash2, Copy, Maximize2, AlignCenter, ArrowUp } from 'lucide-react'
import { drawLayers, layerHeight, imageLayer, textLayer, cloneLayer, FONTS, loadFonts } from '../lib/arte'
import { useApp } from '../lib/store'

const isDark = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) < 110 }

/** Editor 2D da arte, na medida real do produto (mm). */
export default function ArtEditor({ area, layers, setLayers, base = '#ffffff', round = false, overlay, split = false, side = false, extra }) {
  const { toast } = useApp()
  const ref = useRef(null), wrap = useRef(null), drag = useRef(null)
  const [sel, setSel] = useState(null)
  const [width, setWidth] = useState(400)
  const [fontTick, setFontTick] = useState(0)
  const cur = layers.find((l) => l.id === sel)
  const maxH = 380, k = Math.min(width / area.w, maxH / area.h)

  useEffect(() => { loadFonts(); const f = () => setFontTick((t) => t + 1); document.fonts?.addEventListener?.('loadingdone', f); return () => document.fonts?.removeEventListener?.('loadingdone', f) }, [])
  useEffect(() => { const o = new ResizeObserver(([e]) => setWidth(Math.max(120, e.contentRect.width))); o.observe(wrap.current); return () => o.disconnect() }, [])
  useEffect(() => { if (cur?.type === 'text') document.fonts?.load(`${cur.bold ? 700 : 400} 40px "${cur.font}"`).then(() => setFontTick((t) => t + 1)).catch(() => {}) }, [cur?.font, cur?.bold]) // eslint-disable-line
  // a arte mudou por causa da fonte que terminou de carregar: avisa quem usa
  useEffect(() => { if (fontTick) setLayers((ls) => [...ls]) }, [fontTick]) // eslint-disable-line

  useEffect(() => {
    const c = ref.current, dpr = Math.min(2, window.devicePixelRatio || 1), W = area.w * k, H = area.h * k
    c.width = W * dpr; c.height = H * dpr; c.style.width = W + 'px'; c.style.height = H + 'px'
    const x = c.getContext('2d'); x.scale(dpr, dpr)
    x.fillStyle = base; x.fillRect(0, 0, W, H)
    drawLayers(x, layers, k)
    overlay?.(x, k)
    x.strokeStyle = isDark(base) ? 'rgba(255,255,255,.25)' : 'rgba(15,23,42,.16)'; x.setLineDash([4, 4]); x.lineWidth = 1
    x.beginPath(); if (split) { x.moveTo(W / 2, 0); x.lineTo(W / 2, H) } if (round) x.ellipse(W / 2, H / 2, W / 2, H / 2, 0, 0, 7); x.stroke()
    if (cur) {
      const h = layerHeight(cur)
      x.save(); x.translate(cur.x * k, cur.y * k); x.rotate(cur.rot * Math.PI / 180); x.setLineDash([]); x.strokeStyle = '#2563eb'; x.lineWidth = 1.5
      x.strokeRect(-cur.w * k / 2, -h * k / 2, cur.w * k, h * k)
      x.fillStyle = '#fff'; x.beginPath(); x.arc(cur.w * k / 2, h * k / 2, 7, 0, 7); x.fill(); x.stroke(); x.restore()
    }
  })

  const upd = (patch) => setLayers((ls) => ls.map((l) => l.id === sel ? { ...l, ...patch } : l))
  const local = (l, p) => { const a = -l.rot * Math.PI / 180, dx = p.x - l.x, dy = p.y - l.y; return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) } }
  const pt = (e) => { const r = ref.current.getBoundingClientRect(); return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k } }
  function down(e) {
    const p = pt(e); e.currentTarget.setPointerCapture(e.pointerId)
    if (cur) { const q = local(cur, p), h = layerHeight(cur); if (Math.hypot(q.x - cur.w / 2, q.y - h / 2) * k < 16) { drag.current = { mode: 'scale', id: cur.id, w: cur.w, d: Math.hypot(p.x - cur.x, p.y - cur.y) }; return } }
    const hit = [...layers].reverse().find((l) => { const q = local(l, p); return Math.abs(q.x) <= l.w / 2 && Math.abs(q.y) <= layerHeight(l) / 2 })
    setSel(hit?.id || null); drag.current = hit ? { mode: 'move', id: hit.id, dx: hit.x - p.x, dy: hit.y - p.y } : null
  }
  function move(e) {
    const d = drag.current; if (!d) return
    const p = pt(e), l = layers.find((v) => v.id === d.id); if (!l) return
    let patch
    if (d.mode === 'scale') patch = { w: Math.max(3, d.w * Math.hypot(p.x - l.x, p.y - l.y) / Math.max(1, d.d)) }
    else {
      patch = { x: p.x + d.dx, y: p.y + d.dy }; const snap = 6 / k
      for (const gx of split ? [area.w / 2, area.w / 4, area.w * 3 / 4] : [area.w / 2]) if (Math.abs(patch.x - gx) < snap) patch.x = gx
      if (Math.abs(patch.y - area.h / 2) < snap) patch.y = area.h / 2
    }
    setLayers((ls) => ls.map((v) => v.id === d.id ? { ...v, ...patch } : v))
  }
  // na caneca a arte começa do lado direito da alça, onde ela aparece na foto
  const place = (l) => side ? { ...l, x: area.w * 0.75, w: Math.min(l.w, area.w * 0.42) } : l
  async function addFiles(files) {
    for (const f of files) try { const l = place(await imageLayer(f, area)); setLayers((ls) => [...ls, l]); setSel(l.id) } catch (e) { toast(e.message, 'bad') }
  }

  return (
    <div className="col">
      <div className="row wrap gap-8">
        <label className="btn primary sm"><ImagePlus size={15} /> Imagem<input type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles([...e.target.files]); e.target.value = '' }} /></label>
        <button className="btn sm" onClick={() => { const l = place(textLayer(area)); setLayers((ls) => [...ls, l]); setSel(l.id) }}><Type size={15} /> Texto</button>
        {extra}
        <div className="grow" />
        <span className="muted small nowrap">{(area.w / 10).toLocaleString('pt-BR')} × {(area.h / 10).toLocaleString('pt-BR')} cm</span>
      </div>
      <div ref={wrap} className="art-stage" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles([...e.dataTransfer.files]) }}>
        <canvas ref={ref} style={{ cursor: 'move', touchAction: 'none', borderRadius: round ? 0 : 4 }} onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }} />
        {!layers.length && <div className="art-hint">Arraste a arte para cá ou clique em Imagem</div>}
      </div>
      {layers.length > 0 && <div className="row wrap gap-4">{layers.map((l) => <button key={l.id} className={`chip ${l.id === sel ? 'on' : ''}`} onClick={() => setSel(l.id)}>{(l.type === 'text' ? l.text : l.name).slice(0, 22)}</button>)}</div>}
      {cur && (
        <div className="art-props">
          {cur.type === 'text' && <>
            <textarea className="input" style={{ minHeight: 56 }} value={cur.text} onChange={(e) => upd({ text: e.target.value })} aria-label="Texto" />
            <div className="row gap-8">
              <select className="input" value={cur.font} onChange={(e) => upd({ font: e.target.value })} aria-label="Letra">{FONTS.map((f) => <option key={f}>{f}</option>)}</select>
              <button className={`btn icon ${cur.bold ? 'primary' : ''}`} onClick={() => upd({ bold: !cur.bold })} title="Negrito"><b>N</b></button>
              <input type="color" className="color" value={cur.color} onChange={(e) => upd({ color: e.target.value })} aria-label="Cor do texto" />
            </div>
          </>}
          <div className="grid g2 gap-8">
            <label className="range">Largura <b>{(cur.w / 10).toFixed(1).replace('.', ',')} cm</b><input type="range" min={3} max={area.w * 1.6} step={0.5} value={cur.w} onChange={(e) => upd({ w: +e.target.value })} /></label>
            <label className="range">Girar <b>{Math.round(cur.rot)}°</b><input type="range" min={-180} max={180} value={cur.rot} onChange={(e) => upd({ rot: +e.target.value })} /></label>
          </div>
          {cur.type === 'image' && <label className="check small"><input type="checkbox" checked={cur.noWhite} onChange={(e) => upd({ noWhite: e.target.checked })} /> Tirar o fundo branco</label>}
          <div className="row wrap gap-8">
            <button className="btn sm" onClick={() => upd({ x: side && Math.abs(cur.x - area.w / 2) > area.w * 0.12 ? area.w * (cur.x > area.w / 2 ? 0.75 : 0.25) : area.w / 2, y: area.h / 2 })}><AlignCenter size={14} /> Centralizar</button>
            {cur.type === 'image' && <button className="btn sm" onClick={() => upd({ x: area.w / 2, y: area.h / 2, rot: 0, w: Math.max(area.w, area.h / cur.ratio) })}><Maximize2 size={14} /> Preencher tudo</button>}
            <button className="btn sm" onClick={() => { const n = split ? cloneLayer(cur, { x: area.w - cur.x }) : cloneLayer(cur, { x: cur.x + area.w * 0.06, y: cur.y + area.h * 0.06 }); setLayers((ls) => [...ls, n]); setSel(n.id) }}><Copy size={14} /> {split ? 'Repetir do outro lado' : 'Duplicar'}</button>
            <button className="btn sm" onClick={() => setLayers((ls) => [...ls.filter((l) => l.id !== sel), cur])}><ArrowUp size={14} /> Para frente</button>
            <button className="btn sm danger" onClick={() => { setLayers((ls) => ls.filter((l) => l.id !== sel)); setSel(null) }}><Trash2 size={14} /> Tirar</button>
          </div>
        </div>
      )}
    </div>
  )
}
