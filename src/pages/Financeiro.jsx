import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts'
import { Wallet, Plus, Check, Undo2, Trash2, ArrowDownCircle, ArrowUpCircle, TrendingUp, AlertTriangle } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp, useLoad } from '../lib/store'
import { money, dateFmt, todayISO, daysUntil, round2 } from '../lib/format'
import { Badge, Empty, Loading, Modal, SearchBox, Input, Select, MoneyInput, Tabs, Stat, Textarea } from '../components/ui'

export default function Financeiro() {
  const [sp] = useSearchParams()
  const [tab, setTab] = useState(sp.get('tab') || 'receber')
  const [status, setStatus] = useState('aberto')
  const [term, setTerm] = useState('')
  const [edit, setEdit] = useState(null)
  const { toast, confirm, methodName } = useApp()
  const { data: cats } = useLoad(async () => q(supabase.from('ta_fin_categories').select('*').order('name')), [])
  const { data, loading, reload } = useLoad(async () => q(
    supabase.from('ta_financial_entries').select('*, customer:ta_customers(name), supplier:ta_suppliers(name)')
      .gte('due_date', todayISO(-400)).order('due_date').limit(5000)
  ), [])
  const all = data || []
  const catName = (id) => cats?.find((c) => c.id === id)?.name

  const list = useMemo(() => all.filter((e) => e.kind === tab &&
    (status === 'todos' || (status === 'vencido' ? e.status === 'aberto' && daysUntil(e.due_date) < 0 : e.status === status)) &&
    (!term || e.description.toLowerCase().includes(term.toLowerCase()) || e.customer?.name?.toLowerCase().includes(term.toLowerCase()) || e.supplier?.name?.toLowerCase().includes(term.toLowerCase()))
  ), [all, tab, status, term])

  const open = (k) => all.filter((e) => e.kind === k && e.status === 'aberto')
  const sum = (arr) => round2(arr.reduce((s, e) => s + Number(e.amount), 0))
  const month = todayISO().slice(0, 7)
  const paidMonth = (k) => sum(all.filter((e) => e.kind === k && e.status === 'pago' && (e.paid_at || '').startsWith(month)))
  const fees = round2(all.filter((e) => e.kind === 'receber' && e.status !== 'cancelado' && (e.paid_at || e.due_date).startsWith(month)).reduce((s, e) => s + Number(e.fee), 0))

  async function pay(e) {
    await q(supabase.from('ta_financial_entries').update({ status: 'pago', paid_at: todayISO() }).eq('id', e.id)); toast(e.kind === 'pagar' ? 'Conta paga' : 'Recebimento confirmado'); reload()
  }
  async function undo(e) { await q(supabase.from('ta_financial_entries').update({ status: 'aberto', paid_at: null }).eq('id', e.id)); reload() }
  async function del(e) {
    if (!(await confirm({ message: `Excluir "${e.description}"?`, danger: true, ok: 'Excluir' }))) return
    await q(supabase.from('ta_financial_entries').update({ status: 'cancelado' }).eq('id', e.id)); reload()
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Financeiro</h1><p>Contas a pagar e a receber, fluxo de caixa e resultado do mês.</p></div>
        <div className="row">
          <button className="btn" onClick={() => setEdit({ kind: 'receber' })}><ArrowDownCircle size={16} color="var(--ok)" /> Nova receita</button>
          <button className="btn primary" onClick={() => setEdit({ kind: 'pagar' })}><Plus size={16} /> Nova despesa / conta</button>
        </div>
      </div>
      <div className="grid g4 mb-16">
        <Stat icon={ArrowDownCircle} tone="ok" label="A receber (aberto)" value={money(sum(open('receber')))} hint={`${open('receber').length} lançamento(s)`} onClick={() => { setTab('receber'); setStatus('aberto') }} />
        <Stat icon={ArrowUpCircle} tone="warn" label="A pagar (aberto)" value={money(sum(open('pagar')))} hint={`${open('pagar').filter((e) => daysUntil(e.due_date) < 0).length} vencida(s)`} onClick={() => { setTab('pagar'); setStatus('aberto') }} />
        <Stat icon={TrendingUp} tone="info" label="Recebido no mês" value={money(paidMonth('receber'))} hint={`taxas de cartão ~${money(fees)}`} />
        <Stat icon={Wallet} tone={paidMonth('receber') - paidMonth('pagar') >= 0 ? 'ok' : 'bad'} label="Saldo do mês (pago)" value={money(paidMonth('receber') - paidMonth('pagar'))} hint={`pago no mês ${money(paidMonth('pagar'))}`} />
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'receber', label: 'Contas a receber', icon: ArrowDownCircle }, { value: 'pagar', label: 'Contas a pagar', icon: ArrowUpCircle }, { value: 'fluxo', label: 'Fluxo de caixa / resultado', icon: TrendingUp }]} />
      {tab === 'fluxo' ? <Fluxo all={all} cats={cats || []} /> : (
        <div className="card">
          <div className="card-head" style={{ flexWrap: 'wrap' }}>
            <SearchBox value={term} onChange={setTerm} style={{ flex: 1 }} />
            <div className="seg">{[['aberto', 'Em aberto'], ['vencido', 'Vencidas'], ['pago', tab === 'pagar' ? 'Pagas' : 'Recebidas'], ['todos', 'Todas']].map(([v, l]) => <button key={v} className={status === v ? 'on' : ''} onClick={() => setStatus(v)}>{l}</button>)}</div>
          </div>
          {loading ? <Loading /> : !list.length ? <Empty icon={Wallet} title="Nenhum lançamento" /> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Vencimento</th><th>Descrição</th><th>Categoria</th><th>{tab === 'pagar' ? 'Fornecedor' : 'Cliente'}</th><th>Forma</th><th>Situação</th><th className="right">Valor</th><th></th></tr></thead>
              <tbody>{list.map((e) => {
                const d = daysUntil(e.due_date), late = e.status === 'aberto' && d < 0
                return <tr key={e.id}>
                  <td className={late ? 'money-neg' : ''}>{dateFmt(e.due_date)}</td>
                  <td><b>{e.description}</b>{e.installments > 1 && <span className="muted small"> ({e.installment}/{e.installments})</span>}</td>
                  <td className="small muted">{catName(e.category_id) || '—'}</td>
                  <td className="small">{e.supplier?.name || e.customer?.name || '—'}</td>
                  <td className="small">{e.method ? methodName(e.method) : '—'}</td>
                  <td>{e.status === 'pago' ? <Badge tone="ok">{tab === 'pagar' ? 'Paga' : 'Recebida'} {dateFmt(e.paid_at).slice(0, 5)}</Badge> : e.status === 'cancelado' ? <Badge tone="bad">Cancelada</Badge> : late ? <Badge tone="bad">Vencida</Badge> : d <= 3 ? <Badge tone="warn">Vence {d === 0 ? 'hoje' : `em ${d}d`}</Badge> : <Badge>Aberta</Badge>}</td>
                  <td className={`right b ${tab === 'pagar' ? 'money-neg' : 'money-pos'}`}>{money(e.amount)}{Number(e.fee) > 0 && <div className="muted small" style={{ fontWeight: 400 }}>taxa {money(e.fee)}</div>}</td>
                  <td className="nowrap">
                    {e.status === 'aberto' && <button className="btn sm success" onClick={() => pay(e)}><Check size={14} /> {tab === 'pagar' ? 'Pagar' : 'Receber'}</button>}
                    {e.status === 'pago' && <button className="btn ghost sm icon" title="Desfazer" onClick={() => undo(e)}><Undo2 size={14} /></button>}
                    {e.status !== 'cancelado' && !e.ref_type && <button className="btn ghost sm icon" onClick={() => setEdit(e)} title="Editar">✎</button>}
                    {e.status !== 'cancelado' && !e.ref_type && <button className="btn ghost sm icon" onClick={() => del(e)}><Trash2 size={14} /></button>}
                  </td>
                </tr>
              })}</tbody>
              <tfoot><tr><td colSpan={6} className="right b">Total listado</td><td className="right b">{money(sum(list))}</td><td /></tr></tfoot>
            </table></div>
          )}
        </div>
      )}
      {edit && <EntryForm entry={edit} cats={cats || []} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload() }} />}
    </>
  )
}

function EntryForm({ entry, cats, onClose, onSaved }) {
  const { methods, toast } = useApp()
  const { data: sups } = useLoad(async () => q(supabase.from('ta_suppliers').select('id,name').order('name')), [])
  const [f, setF] = useState({ due_date: todayISO(), amount: '', status: 'aberto', ...entry })
  const [repeat, setRepeat] = useState(1)
  const [mode, setMode] = useState('mensal')
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e })
  async function save() {
    if (!f.description || !Number(f.amount)) return toast('Preencha descrição e valor', 'warn')
    const base = { kind: f.kind, description: f.description, category_id: f.category_id || null, supplier_id: f.supplier_id || null, method: f.method || null, amount: Number(f.amount), notes: f.notes || null,
      status: f.status, paid_at: f.status === 'pago' ? (f.paid_at || todayISO()) : null }
    try {
      if (f.id) await q(supabase.from('ta_financial_entries').update({ ...base, due_date: f.due_date }).eq('id', f.id))
      else {
        const n = Math.max(+repeat, 1)
        const rows = Array.from({ length: n }, (_, k) => {
          const d = new Date(f.due_date + 'T12:00')
          if (mode === 'mensal') d.setMonth(d.getMonth() + k); else d.setDate(d.getDate() + 7 * k)
          return { ...base, amount: mode === 'parcelado' ? round2(Number(f.amount) / n) : Number(f.amount), due_date: d.toISOString().slice(0, 10),
            installment: k + 1, installments: n, description: n > 1 && mode === 'parcelado' ? base.description : base.description, status: k === 0 ? base.status : 'aberto', paid_at: k === 0 ? base.paid_at : null }
        })
        if (mode === 'parcelado') rows.forEach((r, k) => { const d = new Date(f.due_date + 'T12:00'); d.setMonth(d.getMonth() + k); r.due_date = d.toISOString().slice(0, 10) })
        await q(supabase.from('ta_financial_entries').insert(rows))
      }
      toast('Lançamento salvo'); onSaved()
    } catch (e) { toast(e.message, 'bad') }
  }
  const kindCats = cats.filter((c) => c.kind === (f.kind === 'pagar' ? 'despesa' : 'receita'))
  return (
    <Modal title={f.id ? 'Editar lançamento' : f.kind === 'pagar' ? 'Nova conta a pagar' : 'Nova receita'} onClose={onClose} footer={<button className="btn primary" onClick={save}>Salvar</button>}>
      <div className="grid g2">
        <Input className="spanall" label="Descrição *" value={f.description} onChange={set('description')} autoFocus placeholder={f.kind === 'pagar' ? 'Ex.: Aluguel da loja, Energia, MDF 3mm' : 'Ex.: Serviço de arte'} />
        <MoneyInput label="Valor *" value={f.amount} onChange={set('amount')} />
        <Input label="Vencimento" type="date" value={f.due_date} onChange={set('due_date')} />
        <Select label="Categoria" value={f.category_id} onChange={set('category_id')} placeholder="—" options={kindCats.map((c) => ({ value: c.id, label: c.name }))} />
        {f.kind === 'pagar'
          ? <Select label="Fornecedor" value={f.supplier_id} onChange={set('supplier_id')} placeholder="—" options={(sups || []).map((s) => ({ value: s.id, label: s.name }))} />
          : <Select label="Forma" value={f.method} onChange={set('method')} placeholder="—" options={methods.map((m) => ({ value: m.key, label: m.name }))} />}
        <label className="check spanall"><input type="checkbox" checked={f.status === 'pago'} onChange={(e) => setF({ ...f, status: e.target.checked ? 'pago' : 'aberto' })} /> Já está {f.kind === 'pagar' ? 'pago' : 'recebido'}</label>
        {!f.id && <>
          <Select label="Repetir" value={mode} onChange={(e) => setMode(e.target.value)} options={[{ value: 'mensal', label: 'Todo mês (conta fixa)' }, { value: 'semanal', label: 'Toda semana' }, { value: 'parcelado', label: 'Parcelar o valor' }]} />
          <Input label={mode === 'parcelado' ? 'Nº de parcelas' : 'Quantas vezes'} type="number" min="1" max="60" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
        </>}
        <Textarea className="spanall" label="Observações" value={f.notes} onChange={set('notes')} />
      </div>
    </Modal>
  )
}

function Fluxo({ all, cats }) {
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 5 + i); return d.toISOString().slice(0, 7) })
  const chart = months.map((m) => {
    const ent = all.filter((e) => e.status !== 'cancelado' && (e.status === 'pago' ? e.paid_at : e.due_date)?.startsWith(m))
    return { mes: new Date(m + '-15').toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }), Receitas: round2(ent.filter((e) => e.kind === 'receber').reduce((s, e) => s + Number(e.amount), 0)), Despesas: round2(ent.filter((e) => e.kind === 'pagar').reduce((s, e) => s + Number(e.amount), 0)) }
  })
  const next = Array.from({ length: 30 }, (_, i) => todayISO(i))
  const upcoming = all.filter((e) => e.status === 'aberto' && e.due_date <= next[29])
  let bal = 0
  const proj = next.map((d) => { upcoming.filter((e) => e.due_date === d || (d === next[0] && e.due_date < d)).forEach((e) => { bal += e.kind === 'receber' ? Number(e.amount) : -Number(e.amount) }); return { d, bal } })
  const month = todayISO().slice(0, 7)
  const byCat = {}
  all.filter((e) => e.status !== 'cancelado' && (e.status === 'pago' ? e.paid_at : e.due_date)?.startsWith(month)).forEach((e) => {
    const n = cats.find((c) => c.id === e.category_id)?.name || (e.kind === 'receber' ? 'Outras receitas' : 'Outras despesas')
    byCat[n] = byCat[n] || { kind: e.kind, v: 0 }; byCat[n].v += Number(e.amount)
  })
  const fees = all.filter((e) => e.kind === 'receber' && e.status !== 'cancelado' && (e.paid_at || e.due_date)?.startsWith(month)).reduce((s, e) => s + Number(e.fee), 0)
  const rec = Object.values(byCat).filter((x) => x.kind === 'receber').reduce((s, x) => s + x.v, 0)
  const desp = Object.values(byCat).filter((x) => x.kind === 'pagar').reduce((s, x) => s + x.v, 0)
  const worst = Math.min(...proj.map((p) => p.bal))
  return (
    <div className="col gap-16">
      <div className="card"><div className="card-head"><h3>Receitas x despesas (6 meses)</h3></div>
        <div className="card-body" style={{ height: 280 }}><ResponsiveContainer><BarChart data={chart}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" /><XAxis dataKey="mes" fontSize={12} /><YAxis fontSize={12} width={70} tickFormatter={(v) => `R$${v}`} /><Tooltip formatter={(v) => money(v)} /><Legend /><Bar dataKey="Receitas" fill="#16a34a" radius={[6, 6, 0, 0]} /><Bar dataKey="Despesas" fill="#dc2626" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></div>
      <div className="grid g2">
        <div className="card"><div className="card-head"><h3>Resultado do mês (DRE simplificado)</h3></div><div className="card-body">
          {Object.entries(byCat).sort((a, b) => a[1].kind.localeCompare(b[1].kind) || b[1].v - a[1].v).map(([n, x]) => <div className="kv" key={n}><span>{n}</span><b className={x.kind === 'receber' ? 'money-pos' : 'money-neg'}>{x.kind === 'pagar' ? '- ' : ''}{money(x.v)}</b></div>)}
          <div className="kv"><span>Taxas de cartão (estimadas)</span><b className="money-neg">- {money(fees)}</b></div>
          <div className="kv" style={{ fontSize: 17 }}><b>Resultado</b><b className={rec - desp - fees >= 0 ? 'money-pos' : 'money-neg'}>{money(rec - desp - fees)}</b></div>
        </div></div>
        <div className="card"><div className="card-head"><h3>Próximos 30 dias</h3></div><div className="card-body">
          <div className="kv"><span>Entradas previstas</span><b className="money-pos">{money(upcoming.filter((e) => e.kind === 'receber').reduce((s, e) => s + Number(e.amount), 0))}</b></div>
          <div className="kv"><span>Saídas previstas</span><b className="money-neg">{money(upcoming.filter((e) => e.kind === 'pagar').reduce((s, e) => s + Number(e.amount), 0))}</b></div>
          <div className="kv"><span>Saldo projetado</span><b>{money(proj[29]?.bal || 0)}</b></div>
          {worst < 0 && <div className="alert warn mt-8"><AlertTriangle size={16} /> Em algum dia do mês as saídas passam as entradas em {money(-worst)}. Planeje o caixa.</div>}
        </div></div>
      </div>
    </div>
  )
}
