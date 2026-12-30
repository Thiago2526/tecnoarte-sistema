import { useEffect, useMemo, useRef, useState } from 'react'
import { ExternalLink, FolderOpen, Scale } from 'lucide-react'
import Viewport, { useSlicer } from 'three-slicer-viewer'
import SettingsPanelCore from 'three-slicer-viewer/components'
import { makeSlicerWorker } from 'three-slicer/client'
import { bundledCatalog, applyPreset, printerSettings, printerKeys, processPresets, filamentPresets } from 'three-slicer/settings'
import { schema, uiTree } from 'three-slicer/data'
import { makeCfg, disabledKeys } from 'three-slicer/toggle'
import { uploadPrivate, privateUrl } from '../../lib/supabase'
import { recall, remember } from '../../lib/estudio'
import { download } from '../../lib/arte'
import { useApp } from '../../lib/store'
import { money, round2, num } from '../../lib/format'
import { Input, Loading, Select } from '../../components/ui'

const PRINTER = 'Flashforge AD5X 0.4 nozzle'
const MATERIALS = [
  { value: 'Flashforge HS PETG @FF AD5X', label: 'PETG' },
  { value: 'Flashforge PLA Basic @FF AD5X', label: 'PLA' },
  { value: 'Flashforge PLA Silk @FF AD5X', label: 'PLA Silk' },
  { value: 'Flashforge TPU 95A @FF AD5X', label: 'TPU (flexível)' },
]
const QUALITY = [
  { value: '0.24mm Draft @FF AD5X', label: 'Rápida · 0,24 mm' },
  { value: '0.20mm Standard @FF AD5X', label: 'Normal · 0,20 mm' },
  { value: '0.16mm Standard @FF AD5X', label: 'Caprichada · 0,16 mm' },
]
const slicer = (deps) => useSlicer({ ...deps, makeWorker: makeSlicerWorker })
const toggle = { makeCfg, disabledKeys }
const hm = (s) => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }

async function preset(material, quality) {
  const [pr, fi] = await Promise.all([processPresets(), filamentPresets()])
  let s = applyPreset({}, printerSettings(PRINTER), printerKeys)
  s = applyPreset(s, pr.settingsFor(quality), pr.keys)
  s = applyPreset(s, fi.settingsFor(material), fi.keys)
  // sem o tipo de mesa o G-code sai com a mesa fria (M190 S0)
  return { ...s, printer_settings_id: PRINTER, print_settings_id: quality, filament_settings_id: [material], curr_bed_type: 'Textured PEI Plate' }
}
/** O que impede de mandar este G-code para a impressora (null = liberado) */
export function gcodeProblem(text) {
  const bed = [...text.matchAll(/^M(?:190|140) S(\d+)/gm)].map((m) => +m[1])
  if (!bed.length || bed[0] < 30) return 'O G-code saiu com a mesa fria. Escolha o material aqui em cima de novo e fatie outra vez.'
  if (/^T[1-9]/m.test(text)) return 'Esta peça troca de cor. A troca automática da AD5X (IFS) só sai certa pelo OrcaSlicer do computador: use o botão “Abrir no OrcaSlicer”.'
  return null
}

// O fatiador vem em inglês: troca só os rótulos fixos que aparecem na tela
const PT = {
  File: 'Arquivo', Edit: 'Editar', Object: 'Objeto', View: 'Ver', Slice: 'Fatiar', Help: 'Ajuda', Prepare: 'Preparar', Preview: 'Prévia', Printer: 'Impressora', Filament: 'Filamento', Filaments: 'Filamentos', Objects: 'Peças', Process: 'Ajustes',
  Load: 'Abrir', Save: 'Salvar', Technology: 'Tipo', Vendor: 'Marca', Model: 'Modelo', Nozzle: 'Bico', 'Nozzle Ø': 'Bico Ø', Quality: 'Qualidade', Bed: 'Mesa', Motion: 'Movimento', Material: 'Material', Preset: 'Perfil', 'Save as template': 'Salvar perfil', Delete: 'Apagar', Default: 'Padrão', default: 'padrão',
  'Generate support': 'Gerar suporte', 'View type': 'Ver por', 'Feature type': 'Tipo de linha', 'Auto slice': 'Fatiar sozinho', 'Export G-code': 'Exportar G-code', Move: 'Mover', Rotate: 'Girar', Scale: 'Tamanho', Arrange: 'Arrumar', Orient: 'Orientar', Measure: 'Medir', Text: 'Texto', Cut: 'Cortar', Boolean: 'Unir / furar', Support: 'Suporte', Seam: 'Costura', Color: 'Cor', Paint: 'Pintar', Import: 'Importar', Add: 'Adicionar', Undo: 'Desfazer', Redo: 'Refazer',
  Strength: 'Resistência', Speed: 'Velocidade', Multimaterial: 'Várias cores', Others: 'Outros', all: 'tudo', simple: 'simples', advanced: 'avançado', expert: 'especialista', develop: 'técnico', 'Layer height': 'Altura da camada', 'First layer height': 'Altura da primeira camada', 'Line width': 'Largura da linha', Walls: 'Paredes', Infill: 'Preenchimento', 'Show travel': 'Mostrar deslocamentos', 'Travel moves': 'Deslocamentos', Cancel: 'Cancelar', 'Cancel slicing': 'Cancelar', 'All plates': 'Todas as mesas', 'Current plate': 'Mesa atual', Close: 'Fechar', Play: 'Tocar', Pause: 'Pausar', Reset: 'Voltar ao padrão', 'Select all': 'Selecionar tudo', Duplicate: 'Duplicar', Copy: 'Copiar', Paste: 'Colar',
  'Layer': 'Camada', 'Initial layer': 'Primeira camada', 'Outer wall': 'Parede externa', 'Inner wall': 'Parede interna', 'Top surface': 'Topo', 'Bottom surface': 'Base', 'Sparse infill': 'Preenchimento', 'Internal solid infill': 'Preenchimento sólido', Bridge: 'Ponte', 'Gap infill': 'Preencher frestas', Brim: 'Brim (aba)', Skirt: 'Skirt (contorno)', Travel: 'Deslocamento', Precision: 'Precisão', Ironing: 'Alisar topo',
}
function translate(root) {
  const fix = (t) => { const v = t.nodeValue, k = v.trim(); if (Object.hasOwn(PT, k) && PT[k] !== k && !t.parentNode?.closest?.('style')) t.nodeValue = v.replace(k, PT[k]) }
  const walk = (n) => { if (n.nodeType === 3) { fix(n); return } const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); while (w.nextNode()) fix(w.currentNode) }
  const seen = new WeakSet()
  const mo = new MutationObserver((ms) => { for (const m of ms) { if (m.type === 'characterData') fix(m.target); else m.addedNodes.forEach((n) => { walk(n); hosts(n) }) } })
  const watch = (r) => { if (seen.has(r)) return; seen.add(r); walk(r); mo.observe(r, { childList: true, subtree: true, characterData: true }); hosts(r) }
  const hosts = (n) => { if (n.shadowRoot) watch(n.shadowRoot); n.querySelectorAll?.('*').forEach((e) => e.shadowRoot && watch(e.shadowRoot)) }
  watch(root)
  const t = setInterval(() => hosts(root), 700) // o shadow root nasce depois do elemento
  return () => { clearInterval(t); mo.disconnect() }
}

export default function Fatiador({ active = true }) {
  const { toast, confirm } = useApp()
  const [pick, setPick] = useState(() => recall('fatiar', { material: MATERIALS[0].value, quality: QUALITY[1].value }))
  const [settings, setSettings] = useState(null)
  const [file, setFile] = useState(null)
  const [stats, setStats] = useState(null)
  const [busy, setBusy] = useState(false)
  const [cost, setCostRaw] = useState(() => recall('custo3d', { kg: 90, hour: 3, extra: 0, margin: 100 }))
  const setCost = (p) => { const n = { ...cost, ...p }; setCostRaw(n); remember('custo3d', n) }
  const orcaInput = useRef(null), box = useRef(null), gcodes = useRef({})
  useEffect(() => translate(box.current), [])
  const files = useMemo(() => file ? [file] : undefined, [file])

  useEffect(() => { let on = true; setStats(null); preset(pick.material, pick.quality).then((s) => on && setSettings(s)).catch((e) => toast(e.message, 'bad')); remember('fatiar', pick); return () => { on = false } }, [pick]) // eslint-disable-line

  const grams = stats ? (stats.time_filament_mm || stats.filament_mm) * Math.PI * (1.75 / 2) ** 2 * (Number([settings?.filament_density].flat()[0]) || 1.27) / 1000 : 0
  const hours = stats ? stats.time_estimate / 3600 : 0
  const base = grams / 1000 * (+cost.kg || 0) + hours * (+cost.hour || 0) + (+cost.extra || 0)

  async function openOrca(f) {
    if (!f) { toast('Escolha o arquivo da peça', 'warn'); orcaInput.current.click(); return }
    if (!/\.(stl|3mf|obj|step|stp)$/i.test(f.name)) { toast('Escolha um arquivo STL, 3MF, OBJ ou STEP', 'warn'); return }
    setBusy(true)
    try { const url = await privateUrl(await uploadPrivate(f, 'estudio3d')); window.location.href = `orcaslicer://open?file=${encodeURIComponent(url)}`; toast('Se o navegador perguntar, deixe abrir o OrcaSlicer') } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }
  function onExport(blob, name) {
    if (!/\.(gcode|g|gx)(\.3mf)?$|gcode/i.test(name)) return false // projeto 3MF e STL seguem direto
    ;(async () => {
      const list = Object.values(gcodes.current), bad = list.length ? list.map(gcodeProblem).find(Boolean) : 'Fatie a peça antes de exportar.'
      if (bad) { toast(bad, 'bad'); return }
      if (await confirm({ title: 'Baixar o G-code?', message: 'O fatiador de dentro do site é uma versão reduzida do OrcaSlicer e ainda não foi testado na sua AD5X.\n\nNa primeira vez, imprima uma peça pequena e fique perto da máquina. Para peça de cliente, prefira “Abrir no OrcaSlicer”.', ok: 'Baixar' })) download(blob, name)
    })()
    return true
  }

  return (
    <div className="col">
      <div className="card card-pad row wrap" style={{ alignItems: 'flex-end' }}>
        <label className="btn primary"><FolderOpen size={16} /> Abrir peça<input type="file" accept=".stl,.3mf,.obj,.amf,.ply" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { gcodes.current = {}; setStats(null); setFile(f) } }} /></label>
        <Select label="Material" value={pick.material} onChange={(e) => setPick({ ...pick, material: e.target.value })} options={MATERIALS} />
        <Select label="Qualidade" value={pick.quality} onChange={(e) => setPick({ ...pick, quality: e.target.value })} options={QUALITY} />
        <div className="grow muted small" style={{ minWidth: 200 }}>{file ? <><b style={{ color: 'var(--text)' }}>{file.name}</b><br /></> : null}Flashforge AD5X, bico 0,4 mm, mesa PEI texturizada</div>
        <button className="btn accent" disabled={busy} onClick={() => openOrca(file)}><ExternalLink size={16} /> Abrir no OrcaSlicer</button>
        <input ref={orcaInput} type="file" accept=".stl,.3mf,.obj,.step,.stp" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; openOrca(f) }} />
      </div>
      <div ref={box} className="card slicer-box" translate="no">
        {!settings ? <Loading text="Abrindo o fatiador…" /> : (
          <Viewport key={file ? `${file.name}-${file.lastModified}-${file.size}` : 'vazio'} files={files} slicer={slicer} catalog={bundledCatalog} settings={settings} setSettings={setSettings}
            onSliced={(r) => { gcodes.current[r.plate] = r.gcode; setStats(r.stats) }} onExport={onExport} features={{ logs: false, shortcuts: active }} defaultExtruderColors={['#f5b700']}
            processPanel={(s, set) => <SettingsPanelCore embedded schema={schema} uiTree={uiTree} toggle={toggle} settings={s} setSettings={set} />} />
        )}
      </div>
      <div className="card card-pad col">
        <h3><Scale size={16} style={{ verticalAlign: -3 }} /> Quanto cobrar</h3>
        <div className="grid g4">
          <Input label="Filamento (R$ por kg)" type="number" value={cost.kg} onChange={(e) => setCost({ kg: e.target.value })} />
          <Input label="Hora de máquina (R$)" type="number" value={cost.hour} onChange={(e) => setCost({ hour: e.target.value })} />
          <Input label="Extras: argola, tinta… (R$)" type="number" value={cost.extra} onChange={(e) => setCost({ extra: e.target.value })} />
          <Input label="Lucro em cima do custo (%)" type="number" value={cost.margin} onChange={(e) => setCost({ margin: e.target.value })} />
        </div>
        {stats ? <div className="grid g4">
          <div><div className="muted small">Filamento</div><b>{num(grams, 1)} g</b></div><div><div className="muted small">Tempo</div><b>{hm(stats.time_estimate)}</b></div>
          <div><div className="muted small">Custo</div><b>{money(base)}</b></div><div><div className="muted small">Preço sugerido</div><b style={{ color: 'var(--brand)', fontSize: 20 }}>{money(round2(base * (1 + (+cost.margin || 0) / 100)))}</b></div>
        </div> : <p className="muted" style={{ margin: 0 }}>Abra uma peça e clique em Fatiar para ver peso, tempo e preço da mesa.</p>}
        <p className="muted small" style={{ margin: 0 }}>Fatiador: <a href="https://github.com/kimgh06/Three_Slicer" target="_blank" rel="noreferrer">Three Slicer</a>, derivado do OrcaSlicer, licença AGPL-3.0. <a href="https://github.com/Thiago2526/tecnoarte-sistema" target="_blank" rel="noreferrer">Código deste sistema</a>.</p>
      </div>
    </div>
  )
}
