import { useEffect, useMemo, useState } from 'react'
import { Download, FileCode2, Grid3x3, Scissors, Trash2, TriangleAlert } from 'lucide-react'
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'
import ArtEditor from '../../components/ArtEditor'
import { composeArt, pngWithDpi, download } from '../../lib/arte'
import { toPower, rasterGcode, cutGcode, program, outline, testGrid } from '../../lib/laser'
import { recall, remember } from '../../lib/estudio'
import { useApp } from '../../lib/store'
import { Input, Select, Field, Modal } from '../../components/ui'

const N = (v, d = 0) => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? d : n }
const mins = (m) => m < 1 ? 'menos de 1 min' : m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`

/** SVG (Corel, Inkscape, Silhouette…) -> linhas em mm, começando em 0,0, Y para baixo */
function readSvg(text) {
  const { paths } = new SVGLoader().parse(text), lines = []
  for (const p of paths) for (const s of p.subPaths) { const pts = s.getPoints(16).map((v) => [v.x, v.y]); if (s.autoClose && pts.length) pts.push([...pts[0]]); if (pts.length > 1) lines.push(pts) }
  if (!lines.length) throw new Error('Esse SVG não tem linhas de corte. No Corel, converta os textos em curvas antes de exportar.')
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity
  for (const l of lines) for (const [x, y] of l) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y) }
  const root = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement
  const m = /^([\d.]+)\s*(mm|cm|in)?/.exec(root.getAttribute('width') || ''), vb = (root.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number)
  let k = 25.4 / 96
  if (m && m[2]) { const mm = +m[1] * { mm: 1, cm: 10, in: 25.4 }[m[2]]; k = vb.length === 4 && vb[2] ? mm / vb[2] : k }
  return { lines: lines.map((l) => l.map(([x, y]) => [x - a, y - b])), w0: c - a || 1, h0: d - b, w: (c - a || 1) * k }
}

export default function Laser({ incoming }) {
  const { toast, confirm } = useApp()
  const [area, setArea] = useState(incoming?.area || { w: 100, h: 60 })
  const [layers, setLayers] = useState(incoming?.layers || [])
  const [base, setBase] = useState('#d9b382')
  const [svg, setSvg] = useState(null) // {lines,w0,h0,w,x,y}
  const [shape, setShape] = useState('nenhum')
  const [radius, setRadius] = useState(5)
  const [hole, setHole] = useState(0)
  const [cfg, setCfgRaw] = useState(() => recall('laser', { mode: 'pontos', threshold: 128, res: 10, eSpeed: 3000, ePower: 30, cSpeed: 300, cPower: 80, cPasses: 1, smax: 1000 }))
  const setCfg = (p) => { const n = { ...cfg, ...p }; setCfgRaw(n); remember('laser', n) }
  const [grid, setGrid] = useState(false)
  const [real, setReal] = useState(false)

  // linhas de corte em mm (Y para cima)
  const cuts = useMemo(() => {
    const out = []
    if (svg) { const k = svg.w / svg.w0; for (const l of svg.lines) out.push(l.map(([x, y]) => [svg.x + x * k, area.h - svg.y - y * k])) }
    return [...out, ...outline(shape, area.w, area.h, { radius: N(radius), hole: N(hole) })]
  }, [svg, shape, radius, hole, area])

  const raster = useMemo(() => {
    if (!layers.length) return null
    const res = Math.min(20, Math.max(2, N(cfg.res, 10))), c = composeArt(layers, area, res, { white: true }), w = c.width, h = c.height
    const px = c.getContext('2d').getImageData(0, 0, w, h).data, gray = new Uint8ClampedArray(w * h)
    for (let i = 0; i < gray.length; i++) gray[i] = px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114
    const power = toPower(gray, w, h, cfg.mode, N(cfg.threshold, 128))
    return { power, w, h, res }
  }, [layers, area, cfg.res, cfg.mode, cfg.threshold])

  const burn = useMemo(() => { // como deve ficar queimado
    if (!raster || !real) return null
    const c = document.createElement('canvas'); c.width = raster.w; c.height = raster.h
    const x = c.getContext('2d'), d = x.createImageData(c.width, c.height)
    for (let i = 0; i < raster.power.length; i++) { d.data[i * 4] = 60; d.data[i * 4 + 1] = 33; d.data[i * 4 + 2] = 14; d.data[i * 4 + 3] = raster.power[i] * 235 }
    x.putImageData(d, 0, 0); return c
  }, [raster, real])

  const overlay = (x, k) => {
    if (burn) { x.fillStyle = base; x.fillRect(0, 0, area.w * k, area.h * k); x.drawImage(burn, 0, 0, area.w * k, area.h * k) }
    x.strokeStyle = '#dc2626'; x.lineWidth = 1.4; x.setLineDash([])
    for (const l of cuts) { x.beginPath(); l.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a * k, (area.h - b) * k)); x.stroke() }
  }

  const eng = { res: raster?.res, speed: Math.max(1, N(cfg.eSpeed, 3000)), pct: Math.min(100, Math.max(0, N(cfg.ePower))), smax: Math.max(1, N(cfg.smax, 1000)) }
  const cut = { speed: Math.max(1, N(cfg.cSpeed, 300)), pct: Math.min(100, Math.max(0, N(cfg.cPower))), smax: eng.smax, passes: Math.max(1, Math.round(N(cfg.cPasses, 1))) }
  const est = useMemo(() => (raster ? rasterGcode(raster.power, raster.w, raster.h, eng).time : 0) + cutGcode(cuts, cut).time, [raster, cuts, cfg]) // eslint-disable-line
  const outside = cuts.some((l) => l.some(([x, y]) => x < -0.05 || y < -0.05 || x > area.w + 0.05 || y > area.h + 0.05))

  async function gcode() {
    if (!raster && !cuts.length) return toast('Coloque uma arte ou uma linha de corte primeiro', 'warn')
    if (outside && !await confirm({ title: 'O corte passa da peça', message: 'Tem linha vermelha fora da medida do material. O laser vai andar até lá. Baixar mesmo assim?' })) return
    const parts = []
    if (raster) parts.push({ label: 'gravacao', ...rasterGcode(raster.power, raster.w, raster.h, eng) })
    if (cuts.length) parts.push({ label: 'corte', cut: true, ...cutGcode(cuts, cut) })
    download(program(parts, { name: `${area.w}x${area.h}mm` }), `laser-${area.w}x${area.h}mm.gcode`)
    toast('G-code baixado. Abra no LaserGRBL ou no LightBurn.')
  }
  async function png() {
    const dpi = Math.min(600, Math.floor(9000 / Math.max(area.w, area.h) * 25.4))
    download(await pngWithDpi(composeArt(layers, area, dpi / 25.4, { white: true }), dpi), `laser-arte-${area.w}x${area.h}mm.png`)
  }
  function exportSvg() {
    const img = layers.length ? `<image x="0" y="0" width="${area.w}" height="${area.h}" href="${composeArt(layers, area, Math.min(12, 6000 / Math.max(area.w, area.h))).toDataURL('image/png')}"/>` : ''
    const ln = cuts.map((l) => `<path d="M${l.map(([x, y]) => `${x.toFixed(3)} ${(area.h - y).toFixed(3)}`).join('L')}" fill="none" stroke="#ff0000" stroke-width="0.1"/>`).join('')
    download(`<svg xmlns="http://www.w3.org/2000/svg" width="${area.w}mm" height="${area.h}mm" viewBox="0 0 ${area.w} ${area.h}">${img}${ln}</svg>`, `laser-${area.w}x${area.h}mm.svg`, 'image/svg+xml')
  }

  return (
    <div className="studio">
      <div className="card card-pad col">
        <div className="row wrap" style={{ alignItems: 'flex-end' }}>
          <Input label="Largura da peça (mm)" type="number" style={{ width: 120 }} value={area.w} onChange={(e) => setArea({ ...area, w: Math.min(1500, Math.max(5, +e.target.value || 5)) })} />
          <Input label="Altura (mm)" type="number" style={{ width: 120 }} value={area.h} onChange={(e) => setArea({ ...area, h: Math.min(1500, Math.max(5, +e.target.value || 5)) })} />
          <Field label="Cor do material"><input type="color" className="color" value={base} onChange={(e) => setBase(e.target.value)} /></Field>
          <label className="check small" style={{ height: 40 }}><input type="checkbox" checked={real} onChange={(e) => setReal(e.target.checked)} /> Ver como fica queimado</label>
        </div>
        <ArtEditor area={area} layers={layers} setLayers={setLayers} base={base} overlay={overlay}
          extra={<label className="btn sm"><Scissors size={15} /> SVG para corte<input type="file" accept=".svg,image/svg+xml" hidden onChange={async (e) => {
            const f = e.target.files[0]; e.target.value = ''; if (!f) return
            try { const s = readSvg(await f.text()), h = s.h0 * s.w / s.w0; setSvg({ ...s, x: Math.max(0, (area.w - s.w) / 2), y: Math.max(0, (area.h - h) / 2), name: f.name }) } catch (er) { toast(er.message, 'bad') }
          }} /></label>} />
        <div className="row small gap-16 wrap"><span><span className="dot" style={{ background: '#111827' }} /> gravação</span><span><span className="dot" style={{ background: '#dc2626' }} /> corte</span></div>
        {svg && <div className="art-props">
          <div className="row between"><b className="small">{svg.name}</b><button className="btn sm danger" onClick={() => setSvg(null)}><Trash2 size={14} /> Tirar</button></div>
          <div className="grid g3 gap-8">
            <Input label="Largura do corte (mm)" type="number" value={+svg.w.toFixed(2)} onChange={(e) => setSvg({ ...svg, w: Math.max(1, +e.target.value || 1) })} />
            <Input label="Da esquerda (mm)" type="number" value={+svg.x.toFixed(2)} onChange={(e) => setSvg({ ...svg, x: +e.target.value || 0 })} />
            <Input label="De cima (mm)" type="number" value={+svg.y.toFixed(2)} onChange={(e) => setSvg({ ...svg, y: +e.target.value || 0 })} />
          </div>
        </div>}
      </div>

      <div className="col">
        <div className="card card-pad col">
          <h3>Gravação</h3>
          <div className="grid g2 gap-8">
            <Select label="Tipo" value={cfg.mode} onChange={(e) => setCfg({ mode: e.target.value })} options={[{ value: 'pontos', label: 'Pontilhado (fotos)' }, { value: 'limiar', label: 'Preto e branco (logos, textos)' }, { value: 'tons', label: 'Tons de cinza' }]} />
            <Input label="Linhas por mm" type="number" value={cfg.res} onChange={(e) => setCfg({ res: e.target.value })} hint="10 = 254 dpi" />
            <Input label="Velocidade (mm/min)" type="number" value={cfg.eSpeed} onChange={(e) => setCfg({ eSpeed: e.target.value })} />
            <Input label="Potência (%)" type="number" value={cfg.ePower} onChange={(e) => setCfg({ ePower: e.target.value })} />
          </div>
          {cfg.mode !== 'tons' && <label className="range">Escuro / claro <input type="range" min={30} max={225} value={cfg.threshold} onChange={(e) => setCfg({ threshold: +e.target.value })} /></label>}
          <h3>Corte</h3>
          <div className="grid g3 gap-8">
            <Select label="Contorno" value={shape} onChange={(e) => setShape(e.target.value)} options={[{ value: 'nenhum', label: 'Nenhum' }, { value: 'retangulo', label: 'Reto' }, { value: 'arredondado', label: 'Cantos redondos' }, { value: 'circulo', label: 'Redondo / oval' }]} />
            <Input label="Raio do canto (mm)" type="number" value={radius} disabled={shape !== 'arredondado'} onChange={(e) => setRadius(e.target.value)} />
            <Input label="Furo de argola (mm)" type="number" value={hole} onChange={(e) => setHole(e.target.value)} />
            <Input label="Velocidade (mm/min)" type="number" value={cfg.cSpeed} onChange={(e) => setCfg({ cSpeed: e.target.value })} />
            <Input label="Potência (%)" type="number" value={cfg.cPower} onChange={(e) => setCfg({ cPower: e.target.value })} />
            <Input label="Passadas" type="number" value={cfg.cPasses} onChange={(e) => setCfg({ cPasses: e.target.value })} />
          </div>
          <Input label="Potência máxima da máquina (S, valor $30 do GRBL)" type="number" value={cfg.smax} onChange={(e) => setCfg({ smax: e.target.value })} hint="Quase sempre 1000. No LaserGRBL aparece em Grbl > Configuração." />
        </div>
        <div className="card card-pad col">
          <div className="row between"><span className="muted">Tempo estimado</span><b>{raster || cuts.length ? mins(est) : '—'}</b></div>
          <button className="btn primary lg" onClick={gcode}><FileCode2 size={18} /> Baixar G-code</button>
          <div className="row wrap gap-8">
            <button className="btn sm" disabled={!layers.length && !cuts.length} onClick={exportSvg}><Download size={14} /> SVG (LightBurn, Corel)</button>
            <button className="btn sm" disabled={!layers.length} onClick={png}><Download size={14} /> PNG na medida</button>
            <button className="btn sm" onClick={() => setGrid(true)}><Grid3x3 size={14} /> Quadro de teste</button>
          </div>
          <div className="alert warn small"><TriangleAlert size={15} /> Os números de velocidade e potência são só um ponto de partida. Teste num retalho do mesmo material e nunca corte PVC: solta gás tóxico.</div>
        </div>
      </div>
      {grid && <TestGrid smax={eng.smax} onClose={() => setGrid(false)} />}
    </div>
  )
}

function TestGrid({ smax, onClose }) {
  const [p, setP] = useState('10, 20, 30, 40, 50'), [s, setS] = useState('1000, 2000, 3000, 4000')
  const list = (v, max) => v.split(/[,;\s]+/).map(Number).filter((n) => n > 0 && n <= max).slice(0, 10)
  const powers = list(p, 100), speeds = list(s, 30000), g = powers.length && speeds.length ? testGrid({ powers, speeds, smax }) : null
  return (
    <Modal title="Quadro de teste do material" onClose={onClose} footer={<button className="btn primary" disabled={!g} onClick={() => download(program([{ label: 'teste', ...g }], { name: 'quadro de teste' }), 'laser-quadro-de-teste.gcode')}><Download size={16} /> Baixar G-code</button>}>
      <p className="muted" style={{ marginTop: 0 }}>Grava vários quadradinhos num retalho, cada um com uma potência e uma velocidade. Escolha o mais bonito e use os números dele.</p>
      <div className="grid g2"><Input label="Potências (%)" value={p} onChange={(e) => setP(e.target.value)} /><Input label="Velocidades (mm/min)" value={s} onChange={(e) => setS(e.target.value)} /></div>
      {g && <><div className="table-wrap mt-16"><table className="table"><thead><tr><th>mm/min</th>{powers.map((v, i) => <th key={i} className="center">{v}%</th>)}</tr></thead><tbody>{speeds.map((f, r) => <tr key={r}><td className="b">{f}</td>{powers.map((v, i) => <td key={i} className="center"><span style={{ display: 'inline-block', width: 26, height: 26, borderRadius: 3, background: `rgba(60,33,14,${Math.min(1, 0.12 + v / f * 32)})` }} /></td>)}</tr>)}</tbody></table></div>
        <p className="muted small">A tabela está na mesma posição da peça gravada. Tamanho: {g.w} × {g.h} mm, uns {mins(g.time)}. As cores daqui são só ilustração.</p></>}
    </Modal>
  )
}
