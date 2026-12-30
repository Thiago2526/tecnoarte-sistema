import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, Download, Images, Package, FileText, Printer, RotateCw, Flame } from 'lucide-react'
import { MockupScene, PRODUCTS, areaOf } from '../../lib/mockup3d'
import { composeArt, layerHeight, pngWithDpi, download, fileSlug } from '../../lib/arte'
import { canvasBlob, saveToGallery } from '../../lib/estudio'
import { supabase, q, uploadBlob } from '../../lib/supabase'
import { makePreview } from '../../lib/watermark'
import { useApp } from '../../lib/store'
import { DEFAULT_LOGO } from '../../config'
import ArtEditor from '../../components/ArtEditor'
import { Field, Modal, SearchBox, Empty } from '../../components/ui'

const BGS = [['Branco', '#ffffff', '#ffffff'], ['Estúdio', '#ffffff', '#cfd6e4'], ['Azul TecnoArte', '#2b5be0', '#071238'], ['Creme', '#fffaf0', '#ecd9b8'], ['Rosa', '#fff1f5', '#f7b6cb'], ['Verde', '#f1fbf4', '#a9d9ba'], ['Escuro', '#3a4256', '#0b0f1a']]
const SIZES = [['Quadrada (feed)', 1600, 1600], ['Em pé (story / status)', 1080, 1920], ['Deitada', 1920, 1280]]

export default function Mockup({ onLaser }) {
  const { settings, toast } = useApp()
  const box = useRef(null), scene = useRef(null)
  const [pid, setPid] = useState('caneca')
  const p = PRODUCTS.find((x) => x.id === pid)
  const [dims, setDims] = useState({})
  const [colors, setColors] = useState({})
  const [finish, setFinish] = useState('cor')
  const [invert, setInvert] = useState(false)
  const [layers, setLayers] = useState([])
  const [bg, setBg] = useState(1)
  const [size, setSize] = useState(0)
  const [logo, setLogo] = useState(false)
  const [spin, setSpin] = useState(false)
  const [busy, setBusy] = useState(false)
  const [pick, setPick] = useState(null)
  const [glError, setGlError] = useState(false)
  const color = colors[pid] || p.color, d = dims[pid], area = areaOf(p, d)
  const laser = finish === 'laser', engrave = p.engrave || '#4b5563'

  useEffect(() => { try { scene.current = new MockupScene(box.current) } catch { setGlError(true) } return () => { scene.current?.dispose(); scene.current = null } }, [])
  useEffect(() => { scene.current?.setProduct(p, { color, dims: d, finish }) }, [pid, color, d?.w, d?.h, finish]) // eslint-disable-line
  useEffect(() => {
    const t = setTimeout(() => scene.current?.setArt(composeArt(layers, area, Math.min(12, 2048 / Math.max(area.w, area.h)), laser ? { engrave, invert } : {}), laser ? engrave : p.twoTone || p.paper ? '#ffffff' : color), 30)
    return () => clearTimeout(t)
  }, [layers, pid, d?.w, d?.h, laser, invert, engrave, color]) // eslint-disable-line
  useEffect(() => { scene.current?.spin(spin) }, [spin])

  function choose(id) {
    const a0 = area, np = PRODUCTS.find((x) => x.id === id), a1 = areaOf(np, dims[id])
    // leva a arte junto, do tamanho que cabe na peça nova
    setLayers((ls) => {
      if (!ls.length) return ls
      const b = ls.reduce((m, l) => { const h = layerHeight(l); return [Math.min(m[0], l.x - l.w / 2), Math.min(m[1], l.y - h / 2), Math.max(m[2], l.x + l.w / 2), Math.max(m[3], l.y + h / 2)] }, [1e9, 1e9, -1e9, -1e9])
      const half = np.handle && b[2] - b[0] < a0.w * 0.55, room = half ? a1.w / 2 : a1.w
      const s = Math.min(room * 0.86 / (b[2] - b[0]), a1.h * 0.86 / (b[3] - b[1])), cx = half ? a1.w * 0.75 : a1.w / 2
      return ls.map((l) => ({ ...l, x: cx + (l.x - (b[0] + b[2]) / 2) * s, y: a1.h / 2 + (l.y - (b[1] + b[3]) / 2) * s, w: l.w * s }))
    })
    setPid(id); if (np.engrave && !p.engrave) setFinish('laser'); if (!np.engrave) setFinish('cor')
  }
  function resize(k, v) {
    const nd = { w: area.w, h: area.h, [k]: Math.min(1200, Math.max(10, v * 10 || 10)) }
    setLayers((ls) => ls.map((l) => ({ ...l, x: l.x * nd.w / area.w, y: l.y * nd.h / area.h }))); setDims({ ...dims, [pid]: nd })
  }
  async function photo(transparent) {
    const [, w, h] = SIZES[size]; let img = null
    if (logo) img = await new Promise((res) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = DEFAULT_LOGO })
    return scene.current.photo(w, h, { bg: transparent ? null : [BGS[bg][1], BGS[bg][2]], logo: img })
  }
  const act = (fn) => async () => { if (!scene.current) return; setBusy(true); try { await fn() } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) } }
  const name = `${p.name}${layers.find((l) => l.type === 'text') ? ' ' + layers.find((l) => l.type === 'text').text : ''}`
  const printFile = (mirror) => act(async () => {
    const dpi = Math.min(300, Math.floor(9000 / Math.max(area.w, area.h) * 25.4))
    const c = composeArt(layers, area, dpi / 25.4, { mirror, white: false })
    download(await pngWithDpi(c, dpi), `${fileSlug(name)}-${area.w / 10}x${area.h / 10}cm${mirror ? '-espelhado' : ''}.png`)
    toast(`Arquivo de ${area.w / 10} × ${area.h / 10} cm em ${dpi} dpi baixado`)
  })

  return (
    <div className="studio">
      <div className="col">
        <div className="card card-pad">
          <div className="prod-pick">{PRODUCTS.map((x) => <button key={x.id} className={`chip ${x.id === pid ? 'on' : ''}`} onClick={() => choose(x.id)}>{x.name}</button>)}</div>
          <div className="row wrap mt-16" style={{ alignItems: 'flex-end' }}>
            <Field label={p.twoTone ? 'Cor da alça e de dentro' : p.frame ? 'Cor da moldura' : 'Cor do produto'}><input type="color" className="color" value={color} onChange={(e) => setColors({ ...colors, [pid]: e.target.value })} /></Field>
            <Field label="Acabamento"><div className="seg"><button className={!laser ? 'on' : ''} onClick={() => setFinish('cor')}>Colorido</button><button className={laser ? 'on' : ''} onClick={() => setFinish('laser')}>Gravação a laser</button></div></Field>
            {laser && <label className="check small" style={{ height: 38 }}><input type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} /> Inverter claro/escuro</label>}
            {p.resize && ['w', 'h'].map((k) => <Field key={k} label={k === 'w' ? 'Largura (cm)' : 'Altura (cm)'}><input className="input" type="number" step="0.5" min="1" style={{ width: 96 }} value={area[k] / 10} onChange={(e) => resize(k, +e.target.value)} /></Field>)}
          </div>
          {p.tip && <p className="muted small" style={{ margin: '10px 0 0' }}>{p.tip}</p>}
        </div>
        <div className="card card-pad">
          <ArtEditor area={area} layers={layers} setLayers={setLayers} base={p.twoTone || p.paper ? '#ffffff' : color} round={pid === 'redonda'} split={p.kind === 'wrap'} side={!!p.handle} />
        </div>
      </div>

      <div className="col">
        <div className="card" style={{ overflow: 'hidden' }}>
          <div ref={box} className="stage3d" style={{ background: `radial-gradient(circle at 50% 42%, ${BGS[bg][1]}, ${BGS[bg][2]} 75%)` }}>{glError && <Empty title="O 3D não abriu neste navegador" text="Ative a aceleração de hardware do navegador ou use o Chrome." />}</div>
          <div className="card-pad col">
            <div className="row wrap gap-8">
              {(p.kind === 'wrap' ? [['frente', 'Frente'], ['esquerda', 'Lado esquerdo'], ['direita', 'Lado direito'], ['cima', 'De cima']] : [['frente', 'Frente'], ['angulo', 'De lado'], ['cima', 'De cima']]).map(([v, l]) => <button key={v} className="btn sm" onClick={() => { setSpin(false); scene.current?.view(v) }}>{l}</button>)}
              <button className={`btn sm ${spin ? 'primary' : ''}`} onClick={() => setSpin(!spin)}><RotateCw size={14} /> Girar</button>
            </div>
            <div className="row wrap gap-8">{BGS.map(([n, a, b], i) => <button key={n} title={n} aria-label={`Fundo ${n}`} className={`swatch ${bg === i ? 'on' : ''}`} style={{ background: `linear-gradient(135deg, ${a}, ${b})` }} onClick={() => setBg(i)} />)}
              <select className="input" style={{ width: 190, height: 34 }} value={size} onChange={(e) => setSize(+e.target.value)} aria-label="Formato da foto">{SIZES.map(([n], i) => <option key={n} value={i}>{n}</option>)}</select>
              <label className="check small"><input type="checkbox" checked={logo} onChange={(e) => setLogo(e.target.checked)} /> Pôr a logo</label>
            </div>
          </div>
        </div>
        <div className="card card-pad col">
          <div className="grid g2 gap-8">
            <button className="btn primary" disabled={busy} onClick={act(async () => download(await canvasBlob(await photo(), 'image/jpeg', 0.93), `mockup-${fileSlug(name)}.jpg`))}><Camera size={16} /> Baixar foto</button>
            <button className="btn accent" disabled={busy} onClick={act(async () => { await saveToGallery(await canvasBlob(await photo()), name); toast('Foto salva na galeria. Já dá para usar no catálogo.') })}><Images size={16} /> Salvar na galeria</button>
            <button className="btn" disabled={busy} onClick={() => setPick('produto')}><Package size={16} /> Usar como foto de produto</button>
            <button className="btn" disabled={busy} onClick={() => setPick('orcamento')}><FileText size={16} /> Pôr num orçamento</button>
          </div>
          <div className="divider" style={{ margin: 0 }} />
          <b className="small">Arte para produzir, no tamanho real</b>
          <div className="row wrap gap-8">
            <button className="btn sm" disabled={busy || !layers.length} onClick={printFile(true)}><Printer size={14} /> Espelhada (sublimação)</button>
            <button className="btn sm" disabled={busy || !layers.length} onClick={printFile(false)}><Download size={14} /> Normal</button>
            <button className="btn sm" disabled={busy} onClick={act(async () => download(await canvasBlob(await photo(true), 'image/png'), `mockup-${fileSlug(name)}-sem-fundo.png`))}><Camera size={14} /> Foto sem fundo</button>
            <button className="btn sm" disabled={!layers.length} onClick={() => onLaser({ area, layers })}><Flame size={14} /> Levar para o Laser</button>
          </div>
        </div>
      </div>
      {pick && <Target kind={pick} onClose={() => setPick(null)} onPick={(async (row) => {
        setPick(null); setBusy(true)
        try {
          const blob = await canvasBlob(await photo())
          if (pick === 'produto') { const url = await saveToGallery(blob, name); await q(supabase.from('ta_products').update({ image_url: url }).eq('id', row.id)); toast(`Foto trocada em “${row.name}”`) } else {
            const prev = await makePreview(blob, { storeName: settings.store_name, label: `#${row.number}`, logoUrl: DEFAULT_LOGO })
            const url = await uploadBlob(prev, 'previas', 'jpg')
            await q(supabase.from('ta_quote_arts').insert({ quote_id: row.id, name: `Mockup ${p.name}`, preview_url: url })); toast(`Prévia colocada no orçamento #${row.number}`)
          }
        } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
      })} />}
    </div>
  )
}

function Target({ kind, onClose, onPick }) {
  const [term, setTerm] = useState(''), [rows, setRows] = useState(null)
  useEffect(() => {
    (kind === 'produto' ? supabase.from('ta_products').select('id,name,price,image_url').eq('active', true).order('name') : supabase.from('ta_quotes').select('id,number,customer_name,status').in('status', ['rascunho', 'enviado', 'aprovado']).order('number', { ascending: false }).limit(200)).then(({ data }) => setRows(data || []))
  }, [kind])
  const list = useMemo(() => (rows || []).filter((r) => !term || `${r.name || ''} ${r.number || ''} ${r.customer_name || ''}`.toLowerCase().includes(term.toLowerCase())), [rows, term])
  return (
    <Modal title={kind === 'produto' ? 'Trocar a foto de qual produto?' : 'Pôr a prévia em qual orçamento?'} onClose={onClose} size="sm">
      <SearchBox value={term} onChange={setTerm} autoFocus />
      <div className="pick-list mt-8">{list.map((r) => <button key={r.id} onClick={() => onPick(r)}>{kind === 'produto' ? r.name : `#${r.number} · ${r.customer_name || 'Sem cliente'}`}{r.image_url && <span className="muted small"> (já tem foto)</span>}</button>)}</div>
      {rows && !list.length && <Empty title="Nada encontrado" text={kind === 'orcamento' ? 'Só aparecem orçamentos em aberto.' : ''} />}
    </Modal>
  )
}
