import { useMemo, useState } from 'react'
import { Users, Plus, Pencil, MessageCircle, Cake } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp, useLoad } from '../lib/store'
import { money, phoneFmt, docFmt, dateFmt, whatsappLink, onlyDigits } from '../lib/format'
import { Empty, Loading, Modal, SearchBox, Input, Textarea, Badge, Tabs } from '../components/ui'
import { statusInfo } from '../lib/constants'

export default function Clientes() {
  const [term, setTerm] = useState('')
  const [edit, setEdit] = useState(null)
  const { data, loading, reload } = useLoad(async () => q(supabase.from('ta_customers').select('*').order('name').limit(5000)), [])
  const list = useMemo(() => (data || []).filter((c) => !term || [c.name, c.phone, c.doc, c.email].some((v) => v?.toLowerCase().includes(term.toLowerCase()))), [data, term])
  const month = new Date().getMonth() + 1
  const bdays = (data || []).filter((c) => c.birthday && +c.birthday.slice(5, 7) === month)
  return (
    <>
      <div className="page-head">
        <div><h1>Clientes</h1><p>{data?.length || 0} clientes cadastrados{bdays.length ? ` · 🎂 ${bdays.length} aniversariante(s) este mês` : ''}</p></div>
        <button className="btn primary" onClick={() => setEdit({})}><Plus size={16} /> Novo cliente</button>
      </div>
      <div className="card">
        <div className="card-head"><SearchBox value={term} onChange={setTerm} placeholder="Nome, telefone, CPF ou e-mail" style={{ flex: 1 }} autoFocus /></div>
        {loading ? <Loading /> : !list.length ? <Empty icon={Users} title="Nenhum cliente" action={<button className="btn primary" onClick={() => setEdit({})}>Cadastrar</button>} /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Nome</th><th>Telefone</th><th>CPF/CNPJ</th><th>Cidade</th><th></th></tr></thead>
            <tbody>{list.map((c) => (
              <tr key={c.id} className="click" onClick={() => setEdit(c)}>
                <td><b>{c.name}</b>{c.birthday && +c.birthday.slice(5, 7) === month && <Cake size={14} style={{ marginLeft: 6, color: 'var(--accent)' }} />}<div className="muted small">{c.email}</div></td>
                <td>{phoneFmt(c.phone)}</td><td className="small">{docFmt(c.doc)}</td><td className="muted">{c.city}</td>
                <td className="nowrap" onClick={(e) => e.stopPropagation()}>
                  {c.phone && <a className="btn ghost sm icon" href={whatsappLink(c.phone, `Olá ${c.name.split(' ')[0]}! Aqui é da Tecnoarte.`)} target="_blank" rel="noreferrer"><MessageCircle size={15} color="#16a34a" /></a>}
                  <button className="btn ghost sm icon" onClick={() => setEdit(c)}><Pencil size={15} /></button>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
      {edit && <CustomerForm customer={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload() }} />}
    </>
  )
}

export function CustomerForm({ customer, onClose, onSaved }) {
  const { toast } = useApp()
  const [f, setF] = useState(customer)
  const [tab, setTab] = useState('dados')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const { data: hist } = useLoad(async () => {
    if (!customer.id) return null
    const [sales, orders, open] = await Promise.all([
      q(supabase.from('ta_sales').select('id,number,total,created_at,status').eq('customer_id', customer.id).order('created_at', { ascending: false }).limit(30)),
      q(supabase.from('ta_orders').select('id,number,title,total,status,due_date').eq('customer_id', customer.id).order('created_at', { ascending: false }).limit(30)),
      q(supabase.from('ta_financial_entries').select('id,description,amount,due_date').eq('customer_id', customer.id).eq('kind', 'receber').eq('status', 'aberto')),
    ])
    return { sales, orders, open }
  }, [customer.id])

  async function cep(v) {
    const d = onlyDigits(v); if (d.length !== 8) return
    try { const r = await fetch(`https://viacep.com.br/ws/${d}/json/`).then((r) => r.json()); if (!r.erro) setF((x) => ({ ...x, street: r.logradouro, district: r.bairro, city: r.localidade, uf: r.uf })) } catch {}
  }
  async function save() {
    if (!f.name?.trim()) return toast('Informe o nome', 'warn')
    const row = { ...f, birthday: f.birthday || null }; delete row.created_at; delete row.updated_at
    try {
      const saved = f.id ? await q(supabase.from('ta_customers').update(row).eq('id', f.id).select().single()) : await q(supabase.from('ta_customers').insert(row).select().single())
      toast('Cliente salvo'); onSaved(saved)
    } catch (e) { toast(e.message, 'bad') }
  }
  const spent = (hist?.sales || []).filter((s) => s.status === 'concluida').reduce((a, s) => a + Number(s.total), 0) + (hist?.orders || []).reduce((a, o) => a + Number(o.total), 0)
  return (
    <Modal title={f.id ? f.name : 'Novo cliente'} size="lg" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Fechar</button><button className="btn primary" onClick={save}>Salvar</button></>}>
      {f.id && <Tabs value={tab} onChange={setTab} tabs={[{ value: 'dados', label: 'Dados' }, { value: 'hist', label: 'Histórico', count: (hist?.sales.length || 0) + (hist?.orders.length || 0) }, { value: 'fiado', label: 'Em aberto', count: hist?.open.length }]} />}
      {tab === 'dados' && (
        <div className="grid g3">
          <Input className="span2" label="Nome *" value={f.name} onChange={set('name')} autoFocus />
          <Input label="CPF / CNPJ" value={f.doc} onChange={set('doc')} />
          <Input label="WhatsApp / telefone" value={f.phone} onChange={set('phone')} />
          <Input label="E-mail" type="email" value={f.email} onChange={set('email')} />
          <Input label="Aniversário" type="date" value={f.birthday} onChange={set('birthday')} />
          <Input label="CEP" value={f.cep} onChange={(e) => { set('cep')(e); cep(e.target.value) }} />
          <Input className="span2" label="Rua" value={f.street} onChange={set('street')} />
          <Input label="Número" value={f.number} onChange={set('number')} />
          <Input label="Bairro" value={f.district} onChange={set('district')} />
          <Input label="Cidade / UF" value={[f.city, f.uf].filter(Boolean).join(' / ')} onChange={(e) => { const [c, u] = e.target.value.split('/').map((s) => s.trim()); setF({ ...f, city: c, uf: u }) }} />
          <Textarea className="spanall" label="Observações" value={f.notes} onChange={set('notes')} placeholder="Preferências, medidas, tamanhos de camiseta…" />
        </div>
      )}
      {tab === 'hist' && hist && (
        <div className="col">
          <div className="alert info">Total comprado: <b>{money(spent)}</b></div>
          <h3>Encomendas</h3>
          {hist.orders.map((o) => <div className="kv" key={o.id}><span>#{o.number} {o.title} <Badge tone={statusInfo(o.status).tone}>{statusInfo(o.status).short}</Badge></span><b>{money(o.total)}</b></div>)}
          <h3 className="mt-8">Compras no balcão</h3>
          {hist.sales.map((s) => <div className="kv" key={s.id}><span>Venda #{s.number} · {dateFmt(s.created_at)} {s.status === 'cancelada' && <Badge tone="bad">cancelada</Badge>}</span><b>{money(s.total)}</b></div>)}
        </div>
      )}
      {tab === 'fiado' && hist && (hist.open.length ? hist.open.map((e) => <div className="kv" key={e.id}><span>{e.description} · vence {dateFmt(e.due_date)}</span><b className="money-neg">{money(e.amount)}</b></div>) : <Empty title="Nada em aberto" />)}
    </Modal>
  )
}
