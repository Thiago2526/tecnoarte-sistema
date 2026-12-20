import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Boxes, Hammer, Plus, Clock, Printer, MessageCircle, Upload, CheckSquare, Square, Wallet, Trash2, LayoutGrid, List, PackageCheck, User, Paperclip, ChevronRight } from 'lucide-react'
import { supabase, q, uploadFile, privateUrl } from '../lib/supabase'
import { useApp, useLoad } from '../lib/store'
import { money, dateFmt, dateTimeFmt, relDays, daysUntil, parseNum, round2, todayISO, whatsappLink, phoneFmt, qtyFmt } from '../lib/format'
import { Badge, Empty, Loading, Modal, Drawer, SearchBox, Input, Textarea, MoneyInput, CustomerPicker, ProductSearch, Field, Select, Tabs, MaterialSearch } from '../components/ui'
import { ORDER_STATUS, FLOW, statusInfo, SERVICE_TYPES, serviceLabel, serviceColor, CHECKLIST_TEMPLATES } from '../lib/constants'
import { printOrder } from '../lib/print'
import { usageUnits, toStock, fromStock, bestUnit, unitLabel, fmtQtyUnit } from '../lib/units'

export default function Encomendas() {
  const [sp, setSp] = useSearchParams()
  const [view, setView] = useState('kanban')
  const [term, setTerm] = useState('')
  const [service, setService] = useState('')
  const [openId, setOpenId] = useState(sp.get('id') ? +sp.get('id') : null)
  const [creating, setCreating] = useState(!!sp.get('nova'))
  const [showDone, setShowDone] = useState(false)
  const [dragOver, setDragOver] = useState(null)
  const { toast } = useApp()
  const { data, setData, loading, reload } = useLoad(async () => q(
    supabase.from('ta_orders').select('*').order('due_date', { ascending: true, nullsFirst: false }).limit(1500)
  ), [])
  useEffect(() => { if (sp.get('id') || sp.get('nova')) setSp({}, { replace: true }) }, []) // eslint-disable-line

  const list = useMemo(() => (data || []).filter((o) =>
    (!service || o.service_type === service) &&
    (showDone || !['entregue', 'cancelado'].includes(o.status) || (o.delivered_at && Date.now() - new Date(o.delivered_at) < 3 * 86400000)) &&
    (!term || String(o.number).includes(term) || o.title?.toLowerCase().includes(term.toLowerCase()) || o.customer_name?.toLowerCase().includes(term.toLowerCase()))
  ), [data, term, service, showDone])

  const cols = FLOW.filter((s) => showDone || s.value !== 'entregue' || list.some((o) => o.status === 'entregue'))
  const late = list.filter((o) => !['entregue', 'cancelado', 'pronto'].includes(o.status) && o.due_date && daysUntil(o.due_date) < 0).length

  async function move(id, status) {
    const o = data.find((x) => x.id === id); if (!o || o.status === status) return
    setData(data.map((x) => x.id === id ? { ...x, status } : x))
    try { await q(supabase.from('ta_orders').update({ status }).eq('id', id)); toast(`#${o.number} → ${statusInfo(status).label}`) } catch (e) { toast(e.message, 'bad'); reload() }
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Encomendas</h1><p>Controle da produção: arte → aprovação → fila → produção → acabamento → pronto → entregue.{late ? <b className="money-neg"> {late} atrasada(s)!</b> : ''}</p></div>
        <div className="row wrap">
          <div className="seg"><button className={view === 'kanban' ? 'on' : ''} onClick={() => setView('kanban')}><LayoutGrid size={14} /> Quadro</button><button className={view === 'lista' ? 'on' : ''} onClick={() => setView('lista')}><List size={14} /> Lista</button></div>
          <button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} /> Nova encomenda</button>
        </div>
      </div>
      <div className="row wrap mb-16">
        <SearchBox value={term} onChange={setTerm} placeholder="Nº, título ou cliente" style={{ flex: 1 }} />
        <select className="input" style={{ width: 260 }} value={service} onChange={(e) => setService(e.target.value)}>
          <option value="">Todos os serviços</option>{SERVICE_TYPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <label className="check"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Mostrar entregues/canceladas</label>
      </div>

      {loading ? <Loading /> : view === 'kanban' ? (
        <div className="kanban">
          {cols.map((col) => {
            const items = list.filter((o) => o.status === col.value)
            return (
              <div key={col.value} className={`kcol ${dragOver === col.value ? 'drop' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(col.value) }} onDragLeave={() => setDragOver(null)}
                onDrop={(e) => { e.preventDefault(); setDragOver(null); move(+e.dataTransfer.getData('id'), col.value) }}>
                <div className="kcol-head"><span className="dot" style={{ background: col.color }} />{col.label}<span className="count">{items.length}</span></div>
                {items.map((o) => <OrderCard key={o.id} o={o} onOpen={() => setOpenId(o.id)} />)}
                {col.value === 'aguardando_arte' && <button className="btn ghost sm" onClick={() => setCreating(true)}><Plus size={14} /> Adicionar</button>}
              </div>
            )
          })}
        </div>
      ) : (
        <div className="card">{!list.length ? <Empty icon={Hammer} title="Nenhuma encomenda" /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Nº</th><th>Encomenda</th><th>Cliente</th><th>Serviço</th><th>Etapa</th><th>Entrega</th><th className="right">Total</th><th className="right">Falta</th></tr></thead>
            <tbody>{list.map((o) => {
              const st = statusInfo(o.status), d = daysUntil(o.due_date), rest = Math.max(o.total - o.paid, 0)
              return <tr key={o.id} className="click" onClick={() => setOpenId(o.id)}>
                <td className="b">#{o.number}</td><td>{o.title}</td><td>{o.customer_name || '—'}</td>
                <td><Badge dot={serviceColor(o.service_type)}>{serviceLabel(o.service_type)}</Badge></td>
                <td><Badge tone={st.tone}>{st.label}</Badge></td>
                <td className={d !== null && d < 0 && !['pronto', 'entregue', 'cancelado'].includes(o.status) ? 'money-neg' : ''}>{dateFmt(o.due_date)}</td>
                <td className="right">{money(o.total)}</td><td className={`right ${rest > 0 ? 'money-neg' : 'money-pos'}`}>{rest > 0 ? money(rest) : 'Pago'}</td></tr>
            })}</tbody>
          </table></div>
        )}</div>
      )}

      {creating && <NewOrderModal onClose={() => setCreating(false)} onCreated={(o) => { setCreating(false); reload(); setOpenId(o.id) }} />}
      {openId && <OrderDrawer id={openId} onClose={() => setOpenId(null)} onChanged={reload} />}
    </>
  )
}

function OrderCard({ o, onOpen }) {
  const d = daysUntil(o.due_date)
  const isLate = d !== null && d < 0 && !['pronto', 'entregue', 'cancelado'].includes(o.status)
  const rest = Math.max(Number(o.total) - Number(o.paid), 0)
  const cl = o.checklist || []
  const done = cl.filter((c) => c.done).length
  return (
    <div className={`kcard ${isLate ? 'late' : ''} ${o.priority === 'urgente' ? 'urgente' : ''}`} draggable onDragStart={(e) => e.dataTransfer.setData('id', o.id)} onClick={onOpen}>
      <div className="row between"><span className="muted small b">#{o.number}</span>
        {o.priority !== 'normal' && <Badge tone={o.priority === 'urgente' ? 'accent' : o.priority === 'alta' ? 'warn' : ''}>{o.priority}</Badge>}</div>
      <div className="title">{o.title}</div>
      <div className="row gap-8 small muted"><User size={12} />{o.customer_name || 'Sem cliente'}</div>
      <div><Badge dot={serviceColor(o.service_type)}>{serviceLabel(o.service_type).split(' (')[0]}</Badge></div>
      {cl.length > 0 && <div className="row gap-8"><div className="progress grow"><div style={{ width: `${done / cl.length * 100}%` }} /></div><span className="small muted">{done}/{cl.length}</span></div>}
      <div className="row between small">
        <span className={isLate ? 'money-neg' : 'muted'}><Clock size={12} style={{ verticalAlign: -2 }} /> {o.due_date ? `${dateFmt(o.due_date).slice(0, 5)} · ${relDays(o.due_date)}` : 'sem prazo'}</span>
        <span className={rest > 0 ? 'money-neg' : 'money-pos'}>{rest > 0 ? `falta ${money(rest)}` : 'pago ✓'}</span>
      </div>
    </div>
  )
}

function NewOrderModal({ onClose, onCreated }) {
  const { methods, toast } = useApp()
  const [customer, setCustomer] = useState(null)
  const [f, setF] = useState({ title: '', service_type: 'laser_gravacao', due_date: todayISO(7), priority: 'normal', delivery_type: 'retirada', notes: '' })
  const [items, setItems] = useState([])
  const [deposit, setDeposit] = useState(0)
  const [method, setMethod] = useState('pix')
  const [busy, setBusy] = useState(false)
  const total = round2(items.reduce((s, i) => s + i.qty * i.unit_price, 0))
  async function save() {
    if (!f.title && !items.length) return toast('Dê um título ou adicione itens', 'warn')
    setBusy(true)
    try {
      const o = await q(supabase.from('ta_orders').insert({
        ...f, title: f.title || items[0]?.description, customer_id: customer?.id || null, customer_name: customer?.name || null, customer_phone: customer?.phone || null,
        subtotal: total, total, checklist: (CHECKLIST_TEMPLATES[f.service_type] || []).map((t) => ({ text: t, done: false })),
      }).select().single())
      if (items.length) await q(supabase.from('ta_order_items').insert(items.map((i) => ({ order_id: o.id, product_id: i.product_id, description: i.description, details: i.details || null, qty: i.qty, unit_price: i.unit_price, total: round2(i.qty * i.unit_price) }))))
      await q(supabase.from('ta_order_events').insert({ order_id: o.id, status: o.status, note: 'Encomenda criada' }))
      if (Number(deposit) > 0) await q(supabase.rpc('ta_add_order_payment', { p_order_id: o.id, p_method: method, p_amount: Number(deposit), p_note: 'Sinal' }))
      toast(`Encomenda #${o.number} criada`); onCreated(o)
    } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }
  return (
    <Modal title="Nova encomenda" size="lg" onClose={onClose} footer={<><span className="grow b">Total: {money(total)}</span><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy} onClick={save}>Criar encomenda</button></>}>
      <div className="grid g3">
        <div className="span2"><CustomerPicker value={customer} onChange={setCustomer} /></div>
        <Select label="Serviço" value={f.service_type} onChange={(e) => setF({ ...f, service_type: e.target.value })} options={SERVICE_TYPES} />
        <Input className="span2" label="Título da encomenda" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ex.: 30 chaveiros MDF com nome – formatura" />
        <Input label="Entrega" type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} />
        <Select label="Prioridade" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })} options={['baixa', 'normal', 'alta', 'urgente']} />
        <Select label="Retirada ou entrega" value={f.delivery_type} onChange={(e) => setF({ ...f, delivery_type: e.target.value })} options={[{ value: 'retirada', label: 'Cliente retira na loja' }, { value: 'entrega', label: 'Entregar no endereço' }]} />
      </div>
      <div className="mt-16"><ProductSearch onPick={(p) => setItems([...items, { product_id: p.id, description: p.name, qty: 1, unit_price: Number(p.price) || 0, details: '' }])} /></div>
      {items.length > 0 && <table className="table mt-8"><tbody>{items.map((i, k) => (
        <tr key={k}><td><input className="input" value={i.description} onChange={(e) => setItems(items.map((x, j) => j === k ? { ...x, description: e.target.value } : x))} />
          <input className="input mt-8" style={{ height: 32, fontSize: 13 }} placeholder="Detalhes" value={i.details} onChange={(e) => setItems(items.map((x, j) => j === k ? { ...x, details: e.target.value } : x))} /></td>
          <td style={{ width: 90 }}><input className="input" value={i.qty} onChange={(e) => setItems(items.map((x, j) => j === k ? { ...x, qty: parseNum(e.target.value) } : x))} /></td>
          <td style={{ width: 140 }}><MoneyInput value={i.unit_price} onChange={(v) => setItems(items.map((x, j) => j === k ? { ...x, unit_price: Number(v) || 0 } : x))} /></td>
          <td><button className="btn ghost sm icon" onClick={() => setItems(items.filter((_, j) => j !== k))}><Trash2 size={14} /></button></td></tr>))}</tbody></table>}
      <Textarea className="mt-16" label="Observações de produção" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      <div className="grid g2 mt-16">
        <MoneyInput label="Sinal recebido" value={deposit} onChange={setDeposit} />
        <Select label="Forma" value={method} onChange={(e) => setMethod(e.target.value)} options={methods.filter((m) => m.active && m.key !== 'mp_point').map((m) => ({ value: m.key, label: m.name }))} />
      </div>
    </Modal>
  )
}

function OrderDrawer({ id, onClose, onChanged }) {
  const { settings, methods, toast, confirm, methodName } = useApp()
  const [tab, setTab] = useState('producao')
  const [pay, setPay] = useState(false)
  const { data, setData, loading, reload } = useLoad(async () => {
    const [order, items, events, payments, materials] = await Promise.all([
      q(supabase.from('ta_orders').select('*').eq('id', id).single()),
      q(supabase.from('ta_order_items').select('*').eq('order_id', id).order('id')),
      q(supabase.from('ta_order_events').select('*').eq('order_id', id).order('created_at', { ascending: false })),
      q(supabase.from('ta_order_payments').select('*').eq('order_id', id).order('created_at')),
      q(supabase.from('ta_order_materials').select('*, material:ta_products(name,unit,stock,alt_unit,alt_factor)').eq('order_id', id).order('created_at')),
    ])
    return { order, items, events, payments, materials }
  }, [id])

  if (loading || !data) return <Drawer title="Encomenda" onClose={onClose}><Loading /></Drawer>
  const o = data.order
  const rest = Math.max(round2(o.total - o.paid), 0)
  const st = statusInfo(o.status)
  const curIdx = FLOW.findIndex((s) => s.value === o.status)
  const cl = o.checklist || []

  async function patch(p, note) {
    const upd = await q(supabase.from('ta_orders').update(p).eq('id', id).select().single())
    if (note) await q(supabase.from('ta_order_events').insert({ order_id: id, status: upd.status, note }))
    setData({ ...data, order: upd }); onChanged?.()
    if (p.status || note) reload()
  }
  async function setStatus(s) {
    if (s === 'entregue' && rest > 0) {
      if (!(await confirm({ title: 'Ainda falta receber', message: `Falta ${money(rest)}. Registrar o pagamento antes de entregar?`, ok: 'Registrar pagamento' }))) return
      setPay(true); return
    }
    await patch({ status: s }); toast(`Etapa: ${statusInfo(s).label}`)
    if (s === 'pronto' && o.customer_phone && (await confirm({ title: 'Avisar cliente?', message: 'Abrir o WhatsApp com a mensagem de que a encomenda está pronta?', ok: 'Abrir WhatsApp' }))) notifyReady()
  }
  function notifyReady() {
    const msg = `Olá ${o.customer_name?.split(' ')[0] || ''}! 😊 Sua encomenda *#${o.number} – ${o.title}* está *pronta* na ${settings.store_name}!${rest > 0 ? `\nValor restante: *${money(rest)}*${settings.pix_key ? ` (PIX: ${settings.pix_key})` : ''}` : ''}\nPode vir buscar quando quiser.`
    window.open(whatsappLink(o.customer_phone, msg), '_blank')
  }
  function toggleCheck(i) {
    const next = cl.map((c, j) => j === i ? { ...c, done: !c.done } : c)
    patch({ checklist: next })
  }

  return (
    <Drawer title={`#${o.number} · ${o.title}`} onClose={onClose}
      subtitle={<span className="row wrap gap-8"><Badge tone={st.tone}>{st.label}</Badge><Badge dot={serviceColor(o.service_type)}>{serviceLabel(o.service_type)}</Badge>{o.due_date && <Badge tone={daysUntil(o.due_date) < 0 && !['pronto', 'entregue'].includes(o.status) ? 'bad' : ''}>Entrega {dateFmt(o.due_date)} · {relDays(o.due_date)}</Badge>}</span>}
      actions={<button className="btn sm" onClick={() => printOrder({ order: o, items: data.items, settings, statusLabel: st.label, serviceLabel: serviceLabel(o.service_type) })}><Printer size={14} /> OS</button>}>

      <div className="steps mb-16">
        {FLOW.map((s, i) => <div key={s.value} className={`step ${i < curIdx ? 'done' : ''} ${i === curIdx ? 'cur' : ''}`} onClick={() => setStatus(s.value)}>{s.short}</div>)}
      </div>
      <div className="row wrap mb-16">
        {curIdx >= 0 && curIdx < FLOW.length - 1 && <button className="btn primary" onClick={() => setStatus(FLOW[curIdx + 1].value)}>Avançar para “{FLOW[curIdx + 1].label}” <ChevronRight size={16} /></button>}
        {o.status === 'pronto' && o.customer_phone && <button className="btn" onClick={notifyReady}><MessageCircle size={16} color="#16a34a" /> Avisar que está pronto</button>}
        {!['entregue', 'cancelado'].includes(o.status) && <button className="btn danger sm" onClick={async () => { if (await confirm({ message: 'Cancelar esta encomenda?', danger: true })) patch({ status: 'cancelado' }) }}>Cancelar</button>}
      </div>

      <div className="grid g3 mb-16">
        <div className="card card-pad"><div className="muted small">Total</div><div className="b" style={{ fontSize: 18 }}>{money(o.total)}</div></div>
        <div className="card card-pad"><div className="muted small">Pago</div><div className="b money-pos" style={{ fontSize: 18 }}>{money(o.paid)}</div></div>
        <div className="card card-pad" style={{ cursor: 'pointer' }} onClick={() => setPay(true)}><div className="muted small">Falta</div><div className={`b ${rest > 0 ? 'money-neg' : 'money-pos'}`} style={{ fontSize: 18 }}>{rest > 0 ? money(rest) : 'Quitado'}</div></div>
      </div>

      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'producao', label: 'Produção' }, { value: 'itens', label: 'Itens', count: data.items.length }, { value: 'materiais', label: 'Materiais usados', count: data.materials.length }, { value: 'pagamentos', label: 'Pagamentos', count: data.payments.length }, { value: 'historico', label: 'Histórico' }]} />

      {tab === 'producao' && (
        <div className="col gap-16">
          <div>
            <div className="row between mb-8"><h3>Checklist</h3>
              {!cl.length && <button className="btn sm" onClick={() => patch({ checklist: (CHECKLIST_TEMPLATES[o.service_type] || CHECKLIST_TEMPLATES.outro).map((t) => ({ text: t, done: false })) })}>Usar modelo</button>}</div>
            {cl.map((c, i) => (
              <div key={i} className="row" style={{ padding: '7px 0', borderBottom: '1px solid var(--border)', cursor: 'pointer' }} onClick={() => toggleCheck(i)}>
                {c.done ? <CheckSquare size={18} color="var(--ok)" /> : <Square size={18} className="muted" />}
                <span className="grow" style={c.done ? { textDecoration: 'line-through', color: 'var(--muted)' } : undefined}>{c.text}</span>
                <button className="btn ghost sm icon" onClick={(e) => { e.stopPropagation(); patch({ checklist: cl.filter((_, j) => j !== i) }) }}><Trash2 size={13} /></button>
              </div>
            ))}
            <input className="input mt-8" placeholder="+ Adicionar etapa e Enter" onKeyDown={(e) => { if (e.key === 'Enter' && e.target.value.trim()) { patch({ checklist: [...cl, { text: e.target.value.trim(), done: false }] }); e.target.value = '' } }} />
          </div>
          <div className="grid g2">
            <Select label="Serviço" value={o.service_type} onChange={(e) => patch({ service_type: e.target.value })} options={SERVICE_TYPES} />
            <Select label="Prioridade" value={o.priority} onChange={(e) => patch({ priority: e.target.value })} options={['baixa', 'normal', 'alta', 'urgente']} />
            <Input label="Data de entrega" type="date" value={o.due_date} onChange={(e) => patch({ due_date: e.target.value || null }, `Entrega alterada para ${dateFmt(e.target.value)}`)} />
            <Select label="Retirada / entrega" value={o.delivery_type} onChange={(e) => patch({ delivery_type: e.target.value })} options={[{ value: 'retirada', label: 'Retira na loja' }, { value: 'entrega', label: 'Entregar' }]} />
            {o.delivery_type === 'entrega' && <Input className="spanall" label="Endereço de entrega" defaultValue={o.delivery_address} onBlur={(e) => e.target.value !== (o.delivery_address || '') && patch({ delivery_address: e.target.value })} />}
            <Input className="spanall" label="Material" defaultValue={o.materials} placeholder="MDF 3mm, acrílico 3mm cristal, PLA preto, caneca branca AAA…" onBlur={(e) => e.target.value !== (o.materials || '') && patch({ materials: e.target.value })} />
            <Input label="Tempo de máquina (min)" type="number" defaultValue={o.machine_time_min} onBlur={(e) => patch({ machine_time_min: e.target.value ? +e.target.value : null })} />
            <Input label="Filamento usado (g)" type="number" defaultValue={o.filament_g} onBlur={(e) => patch({ filament_g: e.target.value ? +e.target.value : null })} />
          </div>
          <Field label="Arte / arquivo">
            <div className="row wrap">
              {o.art_url && (/\.(png|jpe?g|webp|gif|svg)$/i.test(o.art_url)
                ? <a href={o.art_url} target="_blank" rel="noreferrer"><img src={o.art_url} style={{ maxHeight: 120, borderRadius: 10, border: '1px solid var(--border)' }} /></a>
                : <a className="btn sm" href={o.art_url} target="_blank" rel="noreferrer"><Paperclip size={14} /> Abrir arquivo</a>)}
              {o.art_original_path && <button className="btn sm" onClick={async () => { try { window.open(await privateUrl(o.art_original_path, true), '_blank') } catch (e) { toast(e.message, 'bad') } }}><Paperclip size={14} /> Baixar arte original (para produzir)</button>}
              <label className="btn sm"><Upload size={14} /> {o.art_url ? 'Trocar arte' : 'Enviar arte'}<input type="file" hidden onChange={async (e) => {
                const file = e.target.files[0]; if (!file) return
                try { const url = await uploadFile(file, 'artes'); await patch({ art_url: url }, 'Arte anexada'); toast('Arte enviada') } catch (er) { toast(er.message, 'bad') }
              }} /></label>
            </div>
          </Field>
          <Textarea label="Observações" defaultValue={o.notes} onBlur={(e) => e.target.value !== (o.notes || '') && patch({ notes: e.target.value })} />
          {o.customer_name && <div className="card card-pad row"><User size={18} className="muted" /><div className="grow"><b>{o.customer_name}</b><div className="muted small">{phoneFmt(o.customer_phone)}</div></div>
            {o.customer_phone && <a className="btn sm" href={whatsappLink(o.customer_phone, `Olá ${o.customer_name.split(' ')[0]}! Sobre sua encomenda #${o.number} (${o.title}):`)} target="_blank" rel="noreferrer"><MessageCircle size={14} color="#16a34a" /> WhatsApp</a>}</div>}
        </div>
      )}

      {tab === 'materiais' && <OrderMaterials order={o} items={data.items} materials={data.materials} onChanged={() => { reload(); onChanged?.() }} />}

      {tab === 'itens' && <OrderItems order={o} items={data.items} onSaved={() => { reload(); onChanged?.() }} />}

      {tab === 'pagamentos' && (
        <div className="col">
          {data.payments.map((p) => <div className="kv" key={p.id}><span>{dateTimeFmt(p.created_at)} · {methodName(p.method)} {p.note && <span className="muted">({p.note})</span>}</span><b>{money(p.amount)}</b></div>)}
          {!data.payments.length && <Empty icon={Wallet} title="Nenhum pagamento ainda" />}
          <button className="btn primary" onClick={() => setPay(true)}><Wallet size={16} /> Registrar pagamento</button>
        </div>
      )}

      {tab === 'historico' && (
        <div className="timeline">
          {data.events.map((e) => <div className="tl-item" key={e.id}><span className="tl-dot" /><div><b>{e.note || statusInfo(e.status).label}</b><div className="muted small">{dateTimeFmt(e.created_at)} · {statusInfo(e.status).label}</div></div></div>)}
        </div>
      )}

      {pay && <PayModal order={o} rest={rest} methods={methods} onClose={() => setPay(false)} onDone={async (deliver) => {
        setPay(false); await reload(); onChanged?.()
        if (deliver) { await q(supabase.from('ta_orders').update({ status: 'entregue' }).eq('id', id)); toast('Encomenda entregue! 🎉'); reload(); onChanged?.() }
      }} />}
    </Drawer>
  )
}

function OrderItems({ order, items: initial, onSaved }) {
  const { toast } = useApp()
  const [items, setItems] = useState(initial)
  const [discount, setDiscount] = useState(order.discount)
  const subtotal = round2(items.reduce((s, i) => s + Number(i.qty) * Number(i.unit_price), 0))
  const total = Math.max(round2(subtotal - (Number(discount) || 0)), 0)
  async function save() {
    try {
      await q(supabase.from('ta_order_items').delete().eq('order_id', order.id))
      if (items.length) await q(supabase.from('ta_order_items').insert(items.map((i) => ({ order_id: order.id, product_id: i.product_id || null, description: i.description, details: i.details || null, qty: Number(i.qty), unit_price: Number(i.unit_price), total: round2(i.qty * i.unit_price) }))))
      await q(supabase.from('ta_orders').update({ subtotal, discount: Number(discount) || 0, total }).eq('id', order.id))
      toast('Itens atualizados'); onSaved()
    } catch (e) { toast(e.message, 'bad') }
  }
  return (
    <div className="col">
      <ProductSearch onPick={(p) => setItems([...items, { product_id: p.id, description: p.name, qty: 1, unit_price: Number(p.price) || 0 }])} />
      <table className="table"><tbody>{items.map((i, k) => (
        <tr key={k}><td><input className="input" value={i.description} onChange={(e) => setItems(items.map((x, j) => j === k ? { ...x, description: e.target.value } : x))} />
          <input className="input mt-8" style={{ height: 32, fontSize: 13 }} placeholder="Detalhes" value={i.details || ''} onChange={(e) => setItems(items.map((x, j) => j === k ? { ...x, details: e.target.value } : x))} /></td>
          <td style={{ width: 80 }}><input className="input" value={i.qty} onChange={(e) => setItems(items.map((x, j) => j === k ? { ...x, qty: parseNum(e.target.value) } : x))} /></td>
          <td style={{ width: 130 }}><MoneyInput value={i.unit_price} onChange={(v) => setItems(items.map((x, j) => j === k ? { ...x, unit_price: Number(v) || 0 } : x))} /></td>
          <td><button className="btn ghost sm icon" onClick={() => setItems(items.filter((_, j) => j !== k))}><Trash2 size={14} /></button></td></tr>))}</tbody></table>
      <div className="row end gap-16"><span>Subtotal <b>{money(subtotal)}</b></span><div style={{ width: 150 }}><MoneyInput value={discount} onChange={setDiscount} /></div><span>Total <b style={{ fontSize: 18 }}>{money(total)}</b></span></div>
      <button className="btn primary" onClick={save}>Salvar itens</button>
    </div>
  )
}

function PayModal({ order, rest, methods, onClose, onDone }) {
  const { toast } = useApp()
  const [amount, setAmount] = useState(rest)
  const [method, setMethod] = useState('pix')
  const [note, setNote] = useState(order.paid > 0 ? 'Restante' : 'Sinal')
  const [deliver, setDeliver] = useState(order.status === 'pronto')
  const [busy, setBusy] = useState(false)
  async function go() {
    setBusy(true)
    try {
      if (Number(amount) > 0) await q(supabase.rpc('ta_add_order_payment', { p_order_id: order.id, p_method: method, p_amount: Number(amount), p_note: note || null }))
      toast('Pagamento registrado'); onDone(deliver)
    } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }
  return (
    <Modal title={`Pagamento · encomenda #${order.number}`} size="sm" onClose={onClose} footer={<button className="btn primary" disabled={busy} onClick={go}>Confirmar</button>}>
      <div className="col">
        <div className="alert info">Falta receber: <b>{money(rest)}</b></div>
        <MoneyInput label="Valor" value={amount} onChange={setAmount} big autoFocus />
        <Select label="Forma de pagamento" value={method} onChange={(e) => setMethod(e.target.value)} options={methods.filter((m) => m.active && m.key !== 'mp_point').map((m) => ({ value: m.key, label: m.name }))} />
        <Input label="Observação" value={note} onChange={(e) => setNote(e.target.value)} />
        <label className="check"><input type="checkbox" checked={deliver} onChange={(e) => setDeliver(e.target.checked)} /> <PackageCheck size={16} /> Marcar como entregue</label>
      </div>
    </Modal>
  )
}

function showQty(m) { const mat = m.material || { unit: '' }; const u = m.use_unit || bestUnit(mat, m.qty); return fmtQtyUnit(+fromStock(m.qty, mat, u).toFixed(3), u) }

function OrderMaterials({ order, items, materials, onChanged }) {
  const { toast, confirm } = useApp()
  const [pick, setPick] = useState(null)
  const [useUnit, setUseUnit] = useState('')
  const [qty, setQty] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const cost = round2(materials.reduce((s, m) => s + Number(m.qty) * Number(m.unit_cost), 0))
  async function add() {
    const typed = parseNum(qty); if (!pick || !typed) return
    const n = +toStock(typed, pick, useUnit || pick.unit).toFixed(6)
    setBusy(true)
    try {
      await q(supabase.from('ta_order_materials').insert({ order_id: order.id, material_id: pick.id, qty: n, use_unit: useUnit || pick.unit, note: note || null }))
      if (Number(pick.stock) - n < 0) toast(`Atenção: o estoque de ${pick.name} ficou negativo. Dê entrada da compra no Estoque.`, 'warn')
      else toast('Material baixado do estoque')
      setPick(null); setQty(''); setNote(''); onChanged()
    } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }
  async function fromBom() {
    const ids = items.filter((i) => i.product_id).map((i) => i.product_id)
    if (!ids.length) return toast('Os itens desta encomenda não estão ligados a produtos com ficha técnica.', 'warn')
    const { data } = await supabase.from('ta_product_materials').select('product_id, material_id, qty, use_unit, material:ta_products!ta_product_materials_material_id_fkey(name,unit,alt_unit,alt_factor)').in('product_id', ids)
    if (!data?.length) return toast('Nenhum desses produtos tem ficha técnica. Cadastre em Produtos › Ficha técnica.', 'warn')
    const tot = {}
    data.forEach((b) => { const it = items.filter((i) => i.product_id === b.product_id).reduce((s, i) => s + Number(i.qty), 0); tot[b.material_id] = tot[b.material_id] || { qty: 0, name: b.material.name, unit: b.material.unit, m: b.material, use: b.use_unit }; tot[b.material_id].qty += Number(b.qty) * it })
    const lines = Object.entries(tot)
    if (!(await confirm({ title: 'Baixar materiais da ficha técnica?', message: lines.map(([, v]) => { const u = v.use || bestUnit(v.m, v.qty); return `• ${fmtQtyUnit(+fromStock(v.qty, v.m, u).toFixed(3), u)} de ${v.name}` }).join('\n'), ok: 'Baixar do estoque' }))) return
    try { await q(supabase.from('ta_order_materials').insert(lines.map(([mid, v]) => ({ order_id: order.id, material_id: +mid, qty: +v.qty.toFixed(6), use_unit: v.use || bestUnit(v.m, v.qty), note: 'Ficha técnica' })))); toast('Materiais baixados do estoque'); onChanged() } catch (e) { toast(e.message, 'bad') }
  }
  async function remove(m) {
    if (!(await confirm({ message: `Estornar ${showQty(m)} de ${m.material?.name}? Volta para o estoque.` }))) return
    try { await q(supabase.from('ta_order_materials').delete().eq('id', m.id)); toast('Estornado'); onChanged() } catch (e) { toast(e.message, 'bad') }
  }
  return (
    <div className="col">
      <div className="alert info small"><Boxes size={16} /> Registre aqui o que foi gasto nesta encomenda (filamento em gramas, MDF/acrílico em cm² ou chapa, vinil em cm, copo, garrafa, papel…). Ao registrar, o estoque da matéria-prima diminui na hora.</div>
      <button className="btn" onClick={fromBom}>Puxar materiais da ficha técnica dos itens</button>
      <div className="card card-pad col">
        {pick ? <div className="row"><b className="grow">{pick.name}</b><span className="muted small">estoque {fmtQtyUnit(pick.stock, pick.unit)}</span><button className="btn sm" onClick={() => setPick(null)}>Trocar</button></div>
          : <MaterialSearch onPick={(m) => { setPick(m); const us = usageUnits(m); setUseUnit(us.length > 1 && ['KG', 'M', 'M2', 'L', 'CHAPA', 'RL'].includes(m.unit) ? us[1].unit : m.unit) }} />}
        <div className="grid g2">
          <Field label="Quantidade usada"><div className="row gap-8">
            <input className="input" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder={useUnit === 'G' ? 'Ex.: 85' : 'Ex.: 1'} />
            {pick && <select className="input" style={{ width: 100 }} value={useUnit} onChange={(e) => setUseUnit(e.target.value)}>{usageUnits(pick).map((u) => <option key={u.unit} value={u.unit}>{unitLabel(u.unit)}</option>)}</select>}
          </div>{pick && useUnit !== pick.unit && parseNum(qty) > 0 && <span className="hint">= {fmtQtyUnit(+toStock(parseNum(qty), pick, useUnit).toFixed(4), pick.unit)} do estoque</span>}</Field>
          <Input label="Observação" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: reimpressão, peça teste" />
        </div>
        <button className="btn primary" disabled={!pick || !qty || busy} onClick={add}>Baixar do estoque</button>
      </div>
      {materials.length > 0 && <table className="table"><tbody>
        {materials.map((m) => <tr key={m.id}><td><b>{m.material?.name}</b><div className="muted small">{dateTimeFmt(m.created_at)}{m.note ? ' · ' + m.note : ''}</div></td>
          <td className="right">{showQty(m)}</td><td className="right">{money(m.qty * m.unit_cost)}</td>
          <td><button className="btn ghost sm icon" title="Estornar" onClick={() => remove(m)}><Trash2 size={14} /></button></td></tr>)}
      </tbody></table>}
      <div className="card card-pad" style={{ background: 'var(--surface-2)' }}>
        <div className="kv"><span>Custo de materiais</span><b className="money-neg">{money(cost)}</b></div>
        <div className="kv"><span>Valor da encomenda</span><b>{money(order.total)}</b></div>
        <div className="kv"><span><b>Lucro bruto estimado</b></span><b className={order.total - cost >= 0 ? 'money-pos' : 'money-neg'}>{money(order.total - cost)}</b></div>
      </div>
    </div>
  )
}
