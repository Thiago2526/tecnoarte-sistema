import { useEffect, useMemo, useState } from 'react'
import { Package, Plus, Tag, Barcode, Upload, Pencil, Wand2, Copy } from 'lucide-react'
import { supabase, q, uploadFile } from '../lib/supabase'
import { useApp, useLoad } from '../lib/store'
import { money, qtyFmt, pct, generateEAN13, round2, parseNum } from '../lib/format'
import { Badge, Empty, Loading, Modal, SearchBox, Input, Select, MoneyInput, Field, Textarea, Tabs, MaterialSearch } from '../components/ui'
import { printLabels } from '../lib/print'
import { AREAS } from '../lib/constants'
import { UNITS, usageUnits, toStock, fromStock, bestUnit, unitLabel, fmtQtyUnit } from '../lib/units'

export default function Produtos() {
  const { categories } = useApp()
  const [term, setTerm] = useState('')
  const [cat, setCat] = useState('')
  const [type, setType] = useState('')
  const [edit, setEdit] = useState(null)
  const [selected, setSelected] = useState({})
  const [labels, setLabels] = useState(false)
  const [cats, setCats] = useState(false)
  const { data, loading, reload } = useLoad(async () => q(supabase.from('ta_products').select('*').order('name').limit(5000)), [])

  const list = useMemo(() => (data || []).filter((p) =>
    (!cat || String(p.category_id) === cat) && (!type || (type === 'materia_prima' ? p.is_material : p.type === type)) &&
    (!term || p.name.toLowerCase().includes(term.toLowerCase()) || p.barcode?.includes(term) || p.sku?.toLowerCase().includes(term.toLowerCase()))
  ), [data, term, cat, type])
  const catName = (id) => categories.find((c) => c.id === id)
  const selList = (data || []).filter((p) => selected[p.id])

  return (
    <>
      <div className="page-head">
        <div><h1>Produtos e serviços</h1><p>{data?.length || 0} cadastrados · papelaria, armarinho, personalizados e serviços.</p></div>
        <div className="row wrap">
          <button className="btn" onClick={() => setCats(true)}><Tag size={16} /> Categorias</button>
          <button className="btn" disabled={!selList.length} onClick={() => setLabels(true)}><Barcode size={16} /> Etiquetas {selList.length ? `(${selList.length})` : ''}</button>
          <button className="btn primary" onClick={() => setEdit({})}><Plus size={16} /> Novo produto</button>
        </div>
      </div>
      <div className="card">
        <div className="card-head" style={{ flexWrap: 'wrap' }}>
          <SearchBox value={term} onChange={setTerm} placeholder="Nome, código de barras ou SKU" style={{ flex: 1 }} autoFocus />
          <select className="input" style={{ width: 240 }} value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Todas as categorias</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <div className="seg">
            {[['', 'Todos'], ['produto', 'Produtos'], ['servico', 'Serviços'], ['materia_prima', 'Matéria-prima']].map(([v, l]) =>
              <button key={v} className={type === v ? 'on' : ''} onClick={() => setType(v)}>{l}</button>)}
          </div>
        </div>
        {loading ? <Loading /> : !list.length ? <Empty icon={Package} title="Nenhum produto" text="Cadastre seus produtos para vender com o leitor de código de barras." action={<button className="btn primary" onClick={() => setEdit({})}><Plus size={16} /> Cadastrar produto</button>} /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr>
              <th style={{ width: 36 }}><input type="checkbox" onChange={(e) => setSelected(e.target.checked ? Object.fromEntries(list.map((p) => [p.id, true])) : {})} /></th>
              <th>Produto</th><th>Categoria</th><th>Código</th><th className="right">Custo</th><th className="right">Preço</th><th className="right">Margem</th><th className="right">Estoque</th><th></th></tr></thead>
            <tbody>
              {list.map((p) => {
                const c = catName(p.category_id)
                const margin = p.price > 0 ? (p.price - p.cost) / p.price * 100 : 0
                const low = p.track_stock && p.type !== 'servico' && Number(p.stock) <= Number(p.min_stock)
                return (
                  <tr key={p.id} style={!p.active ? { opacity: .5 } : undefined}>
                    <td><input type="checkbox" checked={!!selected[p.id]} onChange={(e) => setSelected({ ...selected, [p.id]: e.target.checked })} /></td>
                    <td><div className="row gap-8">
                      {p.image_url ? <img src={p.image_url} className="thumb" /> : <div className="thumb"><Package size={16} /></div>}
                      <div><b>{p.name}</b><div className="muted small">{p.type === 'servico' ? 'Serviço' : p.type === 'materia_prima' ? 'Matéria-prima' : 'Produto'} · {unitLabel(p.unit)}{p.alt_unit ? ` (1 = ${Number(p.alt_factor).toLocaleString('pt-BR')} ${unitLabel(p.alt_unit)})` : ''} {p.is_material && p.type !== 'materia_prima' && <Badge tone="accent">também matéria-prima</Badge>}</div></div></div></td>
                    <td>{c ? <Badge dot={c.color}>{c.name}</Badge> : <span className="muted">—</span>}</td>
                    <td className="mono small">{p.barcode || p.sku || '—'}</td>
                    <td className="right muted">{money(p.cost)}</td>
                    <td className="right b">{money(p.price)}</td>
                    <td className="right"><span className={margin < 20 ? 'money-neg' : 'money-pos'}>{pct(margin)}</span></td>
                    <td className="right">{p.type === 'servico' || !p.track_stock ? <span className="muted">—</span> : <Badge tone={low ? 'bad' : 'ok'}>{qtyFmt(p.stock)} {unitLabel(p.unit)}</Badge>}</td>
                    <td className="nowrap">
                      <button className="btn ghost sm icon" title="Duplicar" onClick={() => setEdit({ ...p, id: undefined, _copyFrom: p.id, barcode: '', name: p.name + ' (cópia)', stock: 0 })}><Copy size={15} /></button>
                      <button className="btn ghost sm icon" title="Editar" onClick={() => setEdit(p)}><Pencil size={15} /></button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
        )}
      </div>
      {edit && <ProductForm product={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload() }} />}
      {labels && <LabelsModal products={selList} onClose={() => setLabels(false)} />}
      {cats && <CategoriesModal onClose={() => setCats(false)} />}
    </>
  )
}

export function ProductForm({ product, onClose, onSaved }) {
  const { categories, toast, confirm } = useApp()
  const { data: suppliers } = useLoad(async () => q(supabase.from('ta_suppliers').select('id,name').order('name')), [])
  const [f, setF] = useState({ type: 'produto', unit: 'UN', track_stock: true, active: true, is_material: false, cost: 0, price: 0, stock: 0, min_stock: 0, ncm: '49111090', cfop: '5102', csosn: '102', origem: 0, ...product })
  const [bom, setBom] = useState([])
  useEffect(() => {
    const src = product.id || product._copyFrom
    if (!src) return
    supabase.from('ta_product_materials').select('qty, use_unit, material:ta_products!ta_product_materials_material_id_fkey(id,name,unit,cost,alt_unit,alt_factor)').eq('product_id', src)
      .then(({ data }) => setBom((data || []).map((r) => { const m = r.material; const uu = r.use_unit || bestUnit(m, r.qty); return { material_id: m.id, m, name: m.name, unit: m.unit, cost: Number(m.cost), qtyStock: Number(r.qty), useUnit: uu, useQty: +fromStock(r.qty, m, uu).toFixed(4) } })))
  }, [product.id, product._copyFrom])
  const bomCost = round2(bom.reduce((s, b) => s + b.qtyStock * b.cost, 0))
  const [tab, setTab] = useState('geral')
  const [stockNow, setStockNow] = useState(null) // estoque digitado na edição (null = não mexeu)
  const [busy, setBusy] = useState(false)
  const [markup, setMarkup] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e })
  const margin = f.price > 0 ? (f.price - f.cost) / f.price * 100 : 0

  async function save() {
    if (!f.name?.trim()) return toast('Informe o nome', 'warn')
    setBusy(true)
    try {
      const row = { ...f, name: f.name.trim(), barcode: f.barcode?.trim() || null, category_id: f.category_id || null, supplier_id: f.supplier_id || null,
        cost: Number(f.cost) || 0, price: Number(f.price) || 0, min_stock: parseNum(f.min_stock), origem: Number(f.origem) || 0 }
      const initialStock = parseNum(row.stock)
      delete row.stock; delete row.created_at; delete row.updated_at; delete row._copyFrom
      if (row.type === 'servico') row.track_stock = false
      if (row.type === 'materia_prima') row.is_material = true
      let saved
      if (f.id) {
        saved = await q(supabase.from('ta_products').update(row).eq('id', f.id).select().single())
        // só mexe no estoque se a quantidade foi alterada; a diferença usa o estoque atual do banco (pode ter havido venda enquanto a tela estava aberta)
        if (saved.track_stock && stockNow !== null && stockNow.trim() !== '' && parseNum(stockNow) !== Number(f.stock)) {
          const diff = +(parseNum(stockNow) - Number(saved.stock)).toFixed(3)
          if (diff) await q(supabase.from('ta_stock_movements').insert({ product_id: saved.id, type: 'ajuste', qty: diff, reason: 'Ajuste no cadastro do produto' }))
        }
      } else {
        saved = await q(supabase.from('ta_products').insert(row).select().single())
        if (initialStock && saved.track_stock) await q(supabase.from('ta_stock_movements').insert({ product_id: saved.id, type: 'entrada', qty: initialStock, unit_cost: row.cost, reason: 'Estoque inicial' }))
      }
      await q(supabase.from('ta_product_materials').delete().eq('product_id', saved.id))
      if (bom.length && row.type !== 'materia_prima') await q(supabase.from('ta_product_materials').insert(bom.filter((b) => b.qtyStock > 0).map((b) => ({ product_id: saved.id, material_id: b.material_id, qty: +b.qtyStock.toFixed(6), use_unit: b.useUnit }))))
      toast('Produto salvo'); onSaved(saved)
    } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }
  async function remove() {
    if (!(await confirm({ title: 'Desativar produto?', message: 'Ele some do caixa, mas o histórico de vendas continua.', danger: true, ok: 'Desativar' }))) return
    await q(supabase.from('ta_products').update({ active: false }).eq('id', f.id)); toast('Produto desativado'); onSaved()
  }

  return (
    <Modal title={f.id ? 'Editar produto' : 'Novo produto'} size="lg" onClose={onClose}
      footer={<>{f.id && f.active && <button className="btn danger" onClick={remove}>Desativar</button>}<div className="grow" />
        <button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : 'Salvar'}</button></>}>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'geral', label: 'Dados gerais' }, { value: 'estoque', label: 'Estoque' }, ...(f.type !== 'materia_prima' ? [{ value: 'ficha', label: 'Ficha técnica (materiais)', count: bom.length || undefined }] : []), { value: 'fiscal', label: 'Fiscal (NFC-e)' }]} />
      {tab === 'geral' && (
        <div className="grid g3">
          <div className="seg spanall">
            {[['produto', 'Produto de revenda'], ['servico', 'Serviço / personalizado'], ['materia_prima', 'Só matéria-prima (uso interno)']].map(([v, l]) =>
              <button key={v} className={f.type === v ? 'on' : ''} onClick={() => setF({ ...f, type: v, track_stock: v !== 'servico', is_material: v === 'materia_prima' ? true : v === 'servico' ? false : f.is_material })}>{l}</button>)}
          </div>
          {f.type === 'produto' && <label className="check spanall"><input type="checkbox" checked={f.is_material} onChange={set('is_material')} /> Também é matéria-prima: vendo, mas também uso para fazer outras coisas (ex.: copo Stanley, garrafa, MDF)</label>}
          {f.type === 'materia_prima' && <div className="alert info spanall small">Matéria-prima é baixada do estoque quando você vende um produto que a usa na ficha técnica ou quando registra o uso numa encomenda. Cadastre na unidade em que você <b>compra</b> (ex.: filamento em <b>KG</b>, vinil em <b>M</b>, lona em <b>M²</b>, MDF em <b>CHAPA</b>). Na hora de usar, você digita em gramas, centímetros, cm²… e o sistema converte sozinho.</div>}
          <Input className="span2" label="Nome *" value={f.name} onChange={set('name')} autoFocus placeholder="Ex.: Caderno universitário 10 matérias" />
          <Select label="Categoria" value={f.category_id} onChange={set('category_id')} placeholder="Sem categoria" options={categories.map((c) => ({ value: c.id, label: c.name }))} />
          <Field label="Código de barras (EAN)" className="span2">
            <div className="row gap-8">
              <input className="input mono" value={f.barcode || ''} onChange={set('barcode')} placeholder="Passe o leitor aqui" />
              <button className="btn" type="button" title="Gerar código interno" onClick={() => setF({ ...f, barcode: generateEAN13(Date.now()) })}><Wand2 size={16} /> Gerar</button>
            </div>
          </Field>
          <Input label="SKU / código interno" value={f.sku} onChange={set('sku')} />
          <MoneyInput label={`Custo por ${unitLabel(f.unit)}`} value={f.cost} onChange={set('cost')} hint={usageUnits(f).length > 1 ? usageUnits(f).slice(1).map((u) => `${money(f.cost / u.factor)}/${unitLabel(u.unit)}`).join(' · ') : undefined} />
          <Field label="Markup (%)" hint="calcula o preço">
            <input className="input" inputMode="decimal" value={markup} placeholder="Ex.: 100" onChange={(e) => { setMarkup(e.target.value); const m = parseFloat(e.target.value.replace(',', '.')); if (!isNaN(m)) setF({ ...f, price: round2(Number(f.cost) * (1 + m / 100)) }) }} />
          </Field>
          <MoneyInput label={`Preço de venda por ${unitLabel(f.unit)} *`} value={f.price} onChange={set('price')} hint={`Margem: ${pct(margin)} · lucro ${money(f.price - f.cost)}`} />
          <Select label="Unidade de estoque / venda" value={f.unit} onChange={set('unit')} options={UNITS} hint={usageUnits(f).length > 1 ? `Na ficha técnica você também pode usar: ${usageUnits(f).slice(1).map((u) => unitLabel(u.unit)).join(', ')}` : 'Como você compra e conta este item'} />
          <Select label="Fornecedor" value={f.supplier_id} onChange={set('supplier_id')} placeholder="—" options={(suppliers || []).map((s) => ({ value: s.id, label: s.name }))} />
          <Input label="Localização na loja" value={f.location} onChange={set('location')} placeholder="Prateleira A3" />
          <Textarea className="span2" label="Descrição / detalhes" value={f.description} onChange={set('description')} />
          <Field label="Foto">
            <div className="row">
              {f.image_url ? <img src={f.image_url} className="thumb" style={{ width: 64, height: 64 }} /> : <div className="thumb" style={{ width: 64, height: 64 }}><Package /></div>}
              <label className="btn sm"><Upload size={14} /> Enviar<input type="file" accept="image/*" hidden onChange={async (e) => {
                const file = e.target.files[0]; if (!file) return
                try { setF({ ...f, image_url: await uploadFile(file, 'produtos') }) } catch (er) { toast(er.message, 'bad') }
              }} /></label>
            </div>
          </Field>
        </div>
      )}
      {tab === 'estoque' && (
        <div className="grid g3">
          <label className="check spanall"><input type="checkbox" checked={f.track_stock} disabled={f.type === 'servico'} onChange={set('track_stock')} /> Controlar estoque deste item</label>
          {f.type === 'servico' && <div className="alert info spanall small">Serviço não tem estoque. Para controlar a quantidade deste item, mude para produto.
            <button className="btn sm" type="button" style={{ marginLeft: 8 }} onClick={() => setF({ ...f, type: 'produto', track_stock: true })}>Mudar para produto com estoque</button></div>}
          {!f.id && <Input label="Estoque inicial" inputMode="decimal" value={f.stock} onChange={set('stock')} disabled={!f.track_stock} />}
          {f.id && <Input label={`Estoque atual (${unitLabel(f.unit)})`} inputMode="decimal" value={stockNow ?? qtyFmt(f.stock)} onChange={(e) => setStockNow(e.target.value)} disabled={!f.track_stock}
            hint={f.track_stock ? 'Digite a quantidade que você tem agora. A mudança fica registrada em Estoque › Movimentações.' : 'Marque “Controlar estoque deste item” para informar a quantidade.'} />}
          <Input label="Estoque mínimo (alerta)" inputMode="decimal" value={f.min_stock} onChange={set('min_stock')} disabled={!f.track_stock} />
          <Field label="Medida alternativa (opcional)" className="spanall" hint="Para itens que você compra inteiros e usa em pedaços. Ex.: 1 CHAPA de MDF 60×40 = 2400 cm² · 1 RL de vinil = 5 m · 1 PCT = 100 UN">
            <div className="row gap-8">
              <span className="b nowrap">1 {unitLabel(f.unit)} =</span>
              <input className="input" style={{ width: 140 }} inputMode="decimal" placeholder="quantidade" value={f.alt_factor ?? ''} onChange={(e) => setF({ ...f, alt_factor: e.target.value === '' ? null : parseFloat(e.target.value.replace(',', '.')) || null })} />
              <select className="input" style={{ width: 220 }} value={f.alt_unit || ''} onChange={(e) => setF({ ...f, alt_unit: e.target.value || null })}><option value="">— unidade —</option>{UNITS.filter((u) => u.value !== f.unit).map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}</select>
            </div>
          </Field>
          <label className="check spanall"><input type="checkbox" checked={f.active} onChange={set('active')} /> Produto ativo (aparece no caixa)</label>
        </div>
      )}
      {tab === 'ficha' && (
        <div className="col">
          <div className="alert info small">Liste o que este {f.type === 'servico' ? 'serviço' : 'produto'} consome para cada <b>1 {unitLabel(f.unit)}</b> vendido, na medida que for mais fácil (g, cm, cm², ml, unidade…). Quando ele for vendido no caixa, essas matérias-primas saem do estoque sozinhas. Ex.: “Stanley gravado” usa 1 Copo Stanley; “Chaveiro 3D” usa 12 g de filamento PLA (o filamento fica em estoque em kg).</div>
          <MaterialSearch onPick={(m) => { if (bom.some((b) => b.material_id === m.id)) return; const uu = usageUnits(m).length > 1 ? usageUnits(m)[1].unit : m.unit; setBom([...bom, { material_id: m.id, m, name: m.name, unit: m.unit, cost: Number(m.cost), useUnit: uu, useQty: 0, qtyStock: 0 }]) }} />
          {bom.length > 0 && <table className="table"><thead><tr><th>Matéria-prima</th><th style={{ width: 230 }}>Qtd usada por {unitLabel(f.unit)} vendido</th><th className="right">Custo</th><th></th></tr></thead><tbody>
            {bom.map((b, k) => <tr key={b.material_id}><td>{b.name}<div className="muted small">estoque em {unitLabel(b.unit)} · {money(b.cost)}/{unitLabel(b.unit)}</div></td>
              <td><div className="row gap-8">
                <input className="input" style={{ width: 90 }} inputMode="decimal" value={String(b.useQty).replace('.', ',')} onChange={(e) => { const v = parseFloat(e.target.value.replace(',', '.')) || 0; setBom(bom.map((x, j) => j === k ? { ...x, useQty: e.target.value, qtyStock: toStock(v, x.m, x.useUnit) } : x)) }} />
                <select className="input" style={{ width: 90 }} value={b.useUnit} onChange={(e) => setBom(bom.map((x, j) => j === k ? { ...x, useUnit: e.target.value, qtyStock: toStock(parseFloat(String(x.useQty).replace(',', '.')) || 0, x.m, e.target.value) } : x))}>
                  {usageUnits(b.m).map((u) => <option key={u.unit} value={u.unit}>{unitLabel(u.unit)}</option>)}</select>
              </div>{b.useUnit !== b.unit && b.qtyStock > 0 && <div className="muted small">= {fmtQtyUnit(+b.qtyStock.toFixed(4), b.unit)} do estoque</div>}</td>
              <td className="right">{money(b.qtyStock * b.cost)}</td>
              <td><button className="btn ghost sm icon" onClick={() => setBom(bom.filter((_, j) => j !== k))}>✕</button></td></tr>)}
          </tbody></table>}
          <div className="row between card card-pad" style={{ background: 'var(--surface-2)' }}>
            <span>Custo dos materiais por unidade: <b>{money(bomCost)}</b>{Number(f.price) > 0 && <> · margem sobre materiais <b>{pct((f.price - bomCost - Number(f.cost)) / f.price * 100)}</b></>}</span>
            <span className="muted small">O custo do produto + materiais vira o custo da venda nos relatórios.</span>
          </div>
        </div>
      )}
      {tab === 'fiscal' && (
        <div className="grid g3">
          <div className="alert info spanall">Confira estes dados com seu contador. Valores padrão para Simples Nacional (CSOSN 102). Serviços não entram na NFC-e.</div>
          <Input label="NCM" value={f.ncm} onChange={set('ncm')} hint="8 dígitos (ex.: 48202000 caderno)" />
          <Input label="CFOP" value={f.cfop} onChange={set('cfop')} hint="5102 revenda · 5101 produção própria" />
          <Input label="CEST" value={f.cest} onChange={set('cest')} />
          <Input label="CSOSN" value={f.csosn} onChange={set('csosn')} />
          <Select label="Origem" value={f.origem} onChange={set('origem')} options={[{ value: 0, label: '0 - Nacional' }, { value: 1, label: '1 - Importação direta' }, { value: 2, label: '2 - Estrangeira (mercado interno)' }]} />
        </div>
      )}
    </Modal>
  )
}

function LabelsModal({ products, onClose }) {
  const [size, setSize] = useState('50x30')
  const [copies, setCopies] = useState(Object.fromEntries(products.map((p) => [p.id, 1])))
  const noCode = products.filter((p) => !p.barcode)
  return (
    <Modal title="Imprimir etiquetas com código de barras" onClose={onClose}
      footer={<button className="btn primary" onClick={() => printLabels(products.map((p) => ({ ...p, copies: copies[p.id] || 1 })), { size })}><Barcode size={16} /> Imprimir</button>}>
      <Select label="Tamanho da etiqueta" value={size} onChange={(e) => setSize(e.target.value)} options={[{ value: '50x30', label: '50 x 30 mm' }, { value: '40x25', label: '40 x 25 mm' }, { value: '60x40', label: '60 x 40 mm' }, { value: '100x50', label: '100 x 50 mm' }]} />
      {noCode.length > 0 && <div className="alert warn mt-16">{noCode.length} produto(s) sem código de barras: vou usar o SKU/ID. Gere um código no cadastro para usar o leitor.</div>}
      <table className="table mt-16"><tbody>
        {products.map((p) => <tr key={p.id}><td>{p.name}</td><td className="mono small">{p.barcode || p.sku || p.id}</td>
          <td style={{ width: 90 }}><input className="input" type="number" min="1" value={copies[p.id]} onChange={(e) => setCopies({ ...copies, [p.id]: +e.target.value })} /></td></tr>)}
      </tbody></table>
    </Modal>
  )
}

function CategoriesModal({ onClose }) {
  const { categories, setCategories, toast } = useApp()
  const [f, setF] = useState({ name: '', area: 'papelaria', color: '#1d4ed8' })
  async function add() {
    if (!f.name) return
    const c = await q(supabase.from('ta_categories').insert(f).select().single())
    setCategories([...categories, c].sort((a, b) => a.name.localeCompare(b.name))); setF({ ...f, name: '' }); toast('Categoria criada')
  }
  async function upd(c, patch) {
    await q(supabase.from('ta_categories').update(patch).eq('id', c.id))
    setCategories(categories.map((x) => x.id === c.id ? { ...x, ...patch } : x))
  }
  return (
    <Modal title="Categorias" onClose={onClose} size="lg">
      <div className="row gap-8 mb-16">
        <input className="input grow" placeholder="Nova categoria" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <select className="input" style={{ width: 160 }} value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })}>{AREAS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</select>
        <input type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} style={{ width: 44, height: 40, border: 0, background: 'none' }} />
        <button className="btn primary" onClick={add}><Plus size={16} /></button>
      </div>
      <table className="table"><tbody>
        {categories.map((c) => (
          <tr key={c.id}>
            <td><input type="color" value={c.color || '#1d4ed8'} onChange={(e) => upd(c, { color: e.target.value })} style={{ width: 30, height: 26, border: 0, background: 'none' }} /></td>
            <td><input className="input" defaultValue={c.name} onBlur={(e) => e.target.value !== c.name && upd(c, { name: e.target.value })} /></td>
            <td style={{ width: 170 }}><select className="input" value={c.area} onChange={(e) => upd(c, { area: e.target.value })}>{AREAS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</select></td>
          </tr>
        ))}
      </tbody></table>
    </Modal>
  )
}
