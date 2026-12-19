import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Boxes, PackagePlus, ClipboardCheck, History, Trash2, AlertTriangle, ArrowDown, ArrowUp } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp, useLoad } from '../lib/store'
import { money, qtyFmt, dateTimeFmt, parseNum, round2, todayISO } from '../lib/format'
import { unitLabel } from '../lib/units'
import { Badge, Empty, Loading, Modal, SearchBox, Tabs, Stat, Select, Field, MoneyInput, ProductSearch, Input } from '../components/ui'

const MOV = { entrada: ['Entrada', 'ok'], saida: ['Saída', 'warn'], ajuste: ['Ajuste', 'info'], venda: ['Venda', 'brand'], cancelamento: ['Cancelamento', ''], producao: ['Uso na produção', 'accent'], perda: ['Perda', 'bad'] }

export default function Estoque() {
  const [sp] = useSearchParams()
  const [tab, setTab] = useState('posicao')
  const [term, setTerm] = useState('')
  const [onlyLow, setOnlyLow] = useState(sp.get('baixo') === '1')
  const [kind, setKind] = useState('')
  const [modal, setModal] = useState(null)
  const { data, loading, reload } = useLoad(async () => q(supabase.from('ta_products').select('*').eq('active', true).eq('track_stock', true).neq('type', 'servico').order('name')), [])
  const list = useMemo(() => (data || []).filter((p) => (!kind || (kind === 'mp' ? p.is_material : p.type !== 'materia_prima')) && (!onlyLow || Number(p.stock) <= Number(p.min_stock)) && (!term || p.name.toLowerCase().includes(term.toLowerCase()) || p.barcode?.includes(term))), [data, term, onlyLow, kind])
  const value = (data || []).reduce((s, p) => s + Math.max(Number(p.stock), 0) * Number(p.cost), 0)
  const sale = (data || []).reduce((s, p) => s + Math.max(Number(p.stock), 0) * Number(p.price), 0)
  const low = (data || []).filter((p) => Number(p.stock) <= Number(p.min_stock)).length

  return (
    <>
      <div className="page-head">
        <div><h1>Estoque</h1><p>Entradas de mercadoria, ajustes, perdas e inventário.</p></div>
        <div className="row wrap">
          <button className="btn" onClick={() => setModal('ajuste')}><ArrowDown size={16} /> Saída / ajuste / perda</button>
          <button className="btn" onClick={() => setModal('inventario')}><ClipboardCheck size={16} /> Inventário</button>
          <button className="btn primary" onClick={() => setModal('entrada')}><PackagePlus size={16} /> Entrada de mercadoria</button>
        </div>
      </div>
      <div className="grid g3 mb-16">
        <Stat icon={Boxes} label="Valor em estoque (custo)" value={money(value)} hint={`${data?.length || 0} itens controlados`} />
        <Stat icon={Boxes} tone="ok" label="Valor de venda do estoque" value={money(sale)} hint={`lucro potencial ${money(sale - value)}`} />
        <Stat icon={AlertTriangle} tone={low ? 'bad' : 'ok'} label="Abaixo do mínimo" value={low} onClick={() => { setOnlyLow(true); setTab('posicao') }} />
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'posicao', label: 'Posição do estoque', icon: Boxes }, { value: 'mov', label: 'Movimentações', icon: History }]} />
      {tab === 'posicao' ? (
        <div className="card">
          <div className="card-head" style={{ flexWrap: 'wrap' }}><SearchBox value={term} onChange={setTerm} style={{ flex: 1 }} /><div className="seg">{[['', 'Tudo'], ['venda', 'Para venda'], ['mp', 'Matéria-prima']].map(([v, l]) => <button key={v} className={kind === v ? 'on' : ''} onClick={() => setKind(v)}>{l}</button>)}</div><label className="check"><input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} /> Só estoque baixo</label></div>
          {loading ? <Loading /> : !list.length ? <Empty icon={Boxes} title="Nada para mostrar" /> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Produto</th><th>Local</th><th className="right">Mínimo</th><th className="right">Estoque</th><th className="right">Custo médio</th><th className="right">Total</th></tr></thead>
              <tbody>{list.map((p) => {
                const lw = Number(p.stock) <= Number(p.min_stock)
                return <tr key={p.id}><td><b>{p.name}</b> {p.is_material && <Badge tone="accent">matéria-prima</Badge>}<div className="muted small mono">{p.barcode}</div></td><td className="muted">{p.location || '—'}</td>
                  <td className="right muted">{qtyFmt(p.min_stock)}</td><td className="right"><Badge tone={lw ? 'bad' : 'ok'}>{qtyFmt(p.stock)} {unitLabel(p.unit)}</Badge></td>
                  <td className="right">{money(p.cost)}</td><td className="right b">{money(Math.max(p.stock, 0) * p.cost)}</td></tr>
              })}</tbody>
            </table></div>
          )}
        </div>
      ) : <Movements />}
      {modal === 'entrada' && <EntradaModal onClose={() => setModal(null)} onDone={() => { setModal(null); reload() }} />}
      {modal === 'ajuste' && <AjusteModal onClose={() => setModal(null)} onDone={() => { setModal(null); reload() }} />}
      {modal === 'inventario' && <InventarioModal products={data || []} onClose={() => setModal(null)} onDone={() => { setModal(null); reload() }} />}
    </>
  )
}

function Movements() {
  const { data, loading } = useLoad(async () => q(supabase.from('ta_stock_movements').select('*, product:ta_products(name,unit)').order('created_at', { ascending: false }).limit(300)), [])
  if (loading) return <Loading />
  return (
    <div className="card"><div className="table-wrap"><table className="table">
      <thead><tr><th>Data</th><th>Produto</th><th>Tipo</th><th>Motivo</th><th className="right">Qtd</th></tr></thead>
      <tbody>{(data || []).map((m) => <tr key={m.id}><td className="nowrap">{dateTimeFmt(m.created_at)}</td><td>{m.product?.name}</td><td><Badge tone={MOV[m.type]?.[1]}>{MOV[m.type]?.[0]}</Badge></td><td className="muted">{m.reason}</td>
        <td className={`right ${m.qty > 0 ? 'money-pos' : 'money-neg'}`}>{m.qty > 0 ? '+' : ''}{qtyFmt(m.qty)} {unitLabel(m.product?.unit)}</td></tr>)}</tbody>
    </table></div></div>
  )
}

function EntradaModal({ onClose, onDone }) {
  const { toast } = useApp()
  const { data: suppliers } = useLoad(async () => q(supabase.from('ta_suppliers').select('id,name').order('name')), [])
  const [items, setItems] = useState([])
  const [supplier, setSupplier] = useState('')
  const [doc, setDoc] = useState('')
  const [bill, setBill] = useState(true)
  const [due, setDue] = useState(todayISO(30))
  const [inst, setInst] = useState(1)
  const [busy, setBusy] = useState(false)
  const total = round2(items.reduce((s, i) => s + i.qty * i.cost, 0))

  async function pick(p) {
    if (!p.id) return toast('Cadastre o produto antes em Produtos.', 'warn')
    const { data: full } = await supabase.from('ta_products').select('id,name,cost,unit').eq('id', p.id).single()
    setItems((it) => [...it, { product_id: full.id, name: full.name, unit: full.unit, qty: 1, cost: Number(full.cost) }])
  }
  async function save() {
    if (!items.length) return
    setBusy(true)
    try {
      const reason = `Entrada${doc ? ' NF ' + doc : ''}${supplier ? ' - ' + (suppliers.find((s) => String(s.id) === supplier)?.name || '') : ''}`
      await q(supabase.from('ta_stock_movements').insert(items.map((i) => ({ product_id: i.product_id, type: 'entrada', qty: i.qty, unit_cost: i.cost, reason }))))
      if (bill && total > 0) {
        const { data: cat } = await supabase.from('ta_fin_categories').select('id').eq('name', 'Compra de mercadorias').maybeSingle()
        const n = Math.max(+inst, 1)
        const rows = Array.from({ length: n }, (_, k) => {
          const d = new Date(due + 'T12:00'); d.setMonth(d.getMonth() + k)
          return { kind: 'pagar', description: reason + (n > 1 ? ` (${k + 1}/${n})` : ''), category_id: cat?.id, supplier_id: supplier || null, amount: round2(total / n), due_date: d.toISOString().slice(0, 10), installment: k + 1, installments: n }
        })
        await q(supabase.from('ta_financial_entries').insert(rows))
      }
      toast('Entrada registrada!'); onDone()
    } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }
  return (
    <Modal title="Entrada de mercadoria" size="lg" onClose={onClose}
      footer={<><span className="grow b" style={{ fontSize: 16 }}>Total: {money(total)}</span><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy || !items.length} onClick={save}>Registrar entrada</button></>}>
      <div className="grid g3 mb-16">
        <Select label="Fornecedor" value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="—" options={(suppliers || []).map((s) => ({ value: s.id, label: s.name }))} />
        <Input label="Nº da nota / pedido" value={doc} onChange={(e) => setDoc(e.target.value)} />
      </div>
      <ProductSearch onPick={pick} placeholder="Passe o código de barras ou busque o produto…" />
      <table className="table mt-16">
        <thead><tr><th>Produto</th><th style={{ width: 130 }}>Qtd (unid. de compra)</th><th style={{ width: 150 }}>Custo por unidade</th><th className="right">Total</th><th></th></tr></thead>
        <tbody>{items.map((i, k) => (
          <tr key={k}><td>{i.name}<div className="muted small">em {unitLabel(i.unit)}</div></td>
            <td><input className="input" inputMode="decimal" value={i.qty} onChange={(e) => setItems(items.map((x, j) => j === k ? { ...x, qty: parseNum(e.target.value) } : x))} /></td>
            <td><MoneyInput value={i.cost} onChange={(v) => setItems(items.map((x, j) => j === k ? { ...x, cost: Number(v) || 0 } : x))} /></td>
            <td className="right b">{money(i.qty * i.cost)}</td>
            <td><button className="btn ghost sm icon" onClick={() => setItems(items.filter((_, j) => j !== k))}><Trash2 size={14} /></button></td></tr>
        ))}</tbody>
      </table>
      {!items.length && <div className="muted center" style={{ padding: 20 }}>Adicione os produtos que chegaram.</div>}
      <div className="divider" />
      <label className="check"><input type="checkbox" checked={bill} onChange={(e) => setBill(e.target.checked)} /> Lançar em Contas a pagar</label>
      {bill && <div className="grid g3 mt-8"><Input label="1º vencimento" type="date" value={due} onChange={(e) => setDue(e.target.value)} /><Select label="Parcelas" value={inst} onChange={(e) => setInst(e.target.value)} options={Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `${i + 1}x` }))} /></div>}
    </Modal>
  )
}

function AjusteModal({ onClose, onDone }) {
  const { toast } = useApp()
  const [p, setP] = useState(null)
  const [type, setType] = useState('perda')
  const [qty, setQty] = useState('')
  const [reason, setReason] = useState('')
  async function save() {
    const n = parseNum(qty); if (!p || !n) return
    const signed = type === 'ajuste_mais' ? Math.abs(n) : -Math.abs(n)
    try {
      await q(supabase.from('ta_stock_movements').insert({ product_id: p.id, type: type === 'ajuste_mais' || type === 'ajuste_menos' ? 'ajuste' : type, qty: signed, reason: reason || null }))
      toast('Estoque atualizado'); onDone()
    } catch (e) { toast(e.message, 'bad') }
  }
  return (
    <Modal title="Saída, ajuste ou perda" onClose={onClose} footer={<button className="btn primary" disabled={!p || !qty} onClick={save}>Salvar</button>}>
      <div className="col">
        {p ? <div className="alert info flex"><b className="grow">{p.name}</b><button className="btn sm" onClick={() => setP(null)}>Trocar</button></div> : <ProductSearch onPick={(x) => x.id && setP(x)} />}
        <div className="seg">{[['perda', 'Perda / quebra'], ['producao', 'Uso na produção'], ['saida', 'Saída (uso/brinde)'], ['ajuste_menos', 'Ajuste −'], ['ajuste_mais', 'Ajuste +']].map(([v, l]) => <button key={v} className={type === v ? 'on' : ''} onClick={() => setType(v)}>{l}</button>)}</div>
        <div className="grid g2"><Input label="Quantidade" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} /><Input label="Motivo" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: MDF lascou no corte" /></div>
      </div>
    </Modal>
  )
}

function InventarioModal({ products, onClose, onDone }) {
  const { toast } = useApp()
  const [term, setTerm] = useState('')
  const [counts, setCounts] = useState({})
  const [busy, setBusy] = useState(false)
  const list = products.filter((p) => !term || p.name.toLowerCase().includes(term.toLowerCase()) || p.barcode === term)
  const diffs = products.filter((p) => counts[p.id] !== undefined && counts[p.id] !== '' && parseNum(counts[p.id]) !== Number(p.stock))
  async function save() {
    setBusy(true)
    try {
      await q(supabase.from('ta_stock_movements').insert(diffs.map((p) => ({ product_id: p.id, type: 'ajuste', qty: round2(parseNum(counts[p.id]) - Number(p.stock)), reason: `Inventário ${new Date().toLocaleDateString('pt-BR')}` }))))
      toast(`${diffs.length} produto(s) ajustado(s)`); onDone()
    } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }
  return (
    <Modal title="Inventário (contagem do estoque)" size="lg" onClose={onClose}
      footer={<><span className="grow muted">{diffs.length} diferença(s)</span><button className="btn primary" disabled={busy || !diffs.length} onClick={save}>Aplicar ajustes</button></>}>
      <SearchBox value={term} onChange={setTerm} placeholder="Busque ou passe o código de barras" autoFocus />
      <div style={{ maxHeight: '55vh', overflowY: 'auto' }} className="mt-16">
        <table className="table"><thead><tr><th>Produto</th><th className="right">Sistema</th><th style={{ width: 130 }}>Contado</th><th className="right">Diferença</th></tr></thead>
          <tbody>{list.map((p) => {
            const c = counts[p.id]; const d = c === undefined || c === '' ? null : round2(parseNum(c) - Number(p.stock))
            return <tr key={p.id}><td>{p.name}</td><td className="right">{qtyFmt(p.stock)}</td>
              <td><input className="input" inputMode="decimal" value={c ?? ''} onChange={(e) => setCounts({ ...counts, [p.id]: e.target.value })} /></td>
              <td className={`right ${d > 0 ? 'money-pos' : d < 0 ? 'money-neg' : ''}`}>{d === null ? '—' : (d > 0 ? '+' : '') + qtyFmt(d)}</td></tr>
          })}</tbody></table>
      </div>
    </Modal>
  )
}
