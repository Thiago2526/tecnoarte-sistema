import { useState } from 'react'
import { Receipt, Printer, Ban, FileCheck2, Eye } from 'lucide-react'
import { supabase, q, callFn } from '../lib/supabase'
import { useApp, useLoad } from '../lib/store'
import { money, dateTimeFmt, todayISO, qtyFmt, docFmt } from '../lib/format'
import { Badge, Empty, Loading, Modal, SearchBox, Stat } from '../components/ui'
import { printReceipt } from '../lib/print'

const FISCAL = { nao_emitido: ['Sem nota', ''], processando: ['Processando', 'warn'], autorizado: ['NFC-e autorizada', 'ok'], erro: ['Erro NFC-e', 'bad'], cancelado: ['NFC-e cancelada', 'bad'] }

export default function Vendas() {
  const [from, setFrom] = useState(todayISO(-6))
  const [to, setTo] = useState(todayISO())
  const [term, setTerm] = useState('')
  const [open, setOpen] = useState(null)
  const { data, loading, reload } = useLoad(async () => q(
    supabase.from('ta_sales').select('*, customer:ta_customers(name), payments:ta_sale_payments(method,amount)')
      .gte('created_at', from + 'T00:00:00-03:00').lte('created_at', to + 'T23:59:59-03:00')
      .order('created_at', { ascending: false }).limit(1000)
  ), [from, to])
  const { methodName } = useApp()

  const list = (data || []).filter((s) => !term || String(s.number).includes(term) || s.customer?.name?.toLowerCase().includes(term.toLowerCase()))
  const ok = list.filter((s) => s.status === 'concluida')
  const total = ok.reduce((a, s) => a + Number(s.total), 0)

  return (
    <>
      <div className="page-head">
        <div><h1>Vendas</h1><p>Histórico, reimpressão de cupom, cancelamento e notas.</p></div>
        <div className="row wrap">
          <input type="date" className="input" style={{ width: 160 }} value={from} onChange={(e) => setFrom(e.target.value)} />
          <span className="muted">até</span>
          <input type="date" className="input" style={{ width: 160 }} value={to} onChange={(e) => setTo(e.target.value)} />
          <SearchBox value={term} onChange={setTerm} placeholder="Nº ou cliente" />
        </div>
      </div>
      <div className="grid g3 mb-16">
        <Stat icon={Receipt} label="Faturamento no período" value={money(total)} />
        <Stat icon={Receipt} tone="info" label="Vendas" value={ok.length} hint={`${list.length - ok.length} cancelada(s)`} />
        <Stat icon={Receipt} tone="ok" label="Ticket médio" value={money(ok.length ? total / ok.length : 0)} />
      </div>
      <div className="card">
        {loading ? <Loading /> : !list.length ? <Empty icon={Receipt} title="Nenhuma venda no período" /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Nº</th><th>Data</th><th>Cliente</th><th>Pagamento</th><th>Nota</th><th className="right">Total</th><th></th></tr></thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id} className="click" onClick={() => setOpen(s.id)} style={s.status === 'cancelada' ? { opacity: .55 } : undefined}>
                  <td className="b">#{s.number}</td>
                  <td className="nowrap">{dateTimeFmt(s.created_at)}</td>
                  <td>{s.customer?.name || <span className="muted">Consumidor</span>}</td>
                  <td className="small">{[...new Set(s.payments.map((p) => methodName(p.method)))].join(', ')}</td>
                  <td>{s.status === 'cancelada' ? <Badge tone="bad">Cancelada</Badge> : <Badge tone={FISCAL[s.fiscal_status][1]}>{FISCAL[s.fiscal_status][0]}</Badge>}</td>
                  <td className="right b">{money(s.total)}</td>
                  <td><button className="btn ghost sm icon"><Eye size={15} /></button></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>
      {open && <SaleDetail id={open} onClose={() => setOpen(null)} onChanged={reload} />}
    </>
  )
}

export function SaleDetail({ id, onClose, onChanged }) {
  const { settings, methodName, toast, confirm, isAdmin } = useApp()
  const [busy, setBusy] = useState(false)
  const { data, loading, reload } = useLoad(async () => {
    const [sale, items, payments, fiscal] = await Promise.all([
      q(supabase.from('ta_sales').select('*, customer:ta_customers(*)').eq('id', id).single()),
      q(supabase.from('ta_sale_items').select('*').eq('sale_id', id).order('id')),
      q(supabase.from('ta_sale_payments').select('*').eq('sale_id', id)),
      q(supabase.from('ta_fiscal_documents').select('*').eq('sale_id', id).order('id', { ascending: false }).limit(1)),
    ])
    return { sale, items, payments, fiscal: fiscal[0] || null }
  }, [id])

  async function cancel() {
    const reason = prompt('Motivo do cancelamento:')
    if (!reason) return
    if (!(await confirm({ title: 'Cancelar venda?', message: 'O estoque volta e os lançamentos financeiros são cancelados.' + (data.fiscal?.status === 'autorizado' ? '\nA NFC-e também será cancelada (até 30 min após emissão, na maioria dos estados).' : ''), danger: true, ok: 'Cancelar venda' }))) return
    setBusy(true)
    try {
      if (data.fiscal?.status === 'autorizado') {
        try { await callFn('nfce', { action: 'cancel', sale_id: id, reason: reason.padEnd(15, '.') }) } catch (e) { toast('NFC-e: ' + e.message, 'bad') }
      }
      await q(supabase.rpc('ta_cancel_sale', { p_sale_id: id, p_reason: reason }))
      toast('Venda cancelada'); reload(); onChanged?.()
    } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }
  async function emit() {
    setBusy(true)
    try { const f = await callFn('nfce', { action: 'emit', sale_id: id }); toast(f.status === 'autorizado' ? 'NFC-e autorizada!' : 'NFC-e: ' + (f.message || f.status), f.status === 'autorizado' ? 'ok' : 'warn'); reload(); onChanged?.() }
    catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }

  return (
    <Modal title={data ? `Venda #${data.sale.number}` : 'Venda'} size="lg" onClose={onClose} closeOnOverlay
      footer={data && <>
        {data.sale.status === 'concluida' && isAdmin && <button className="btn danger" disabled={busy} onClick={cancel}><Ban size={16} /> Cancelar venda</button>}
        <div className="grow" />
        {data.sale.status === 'concluida' && settings.fiscal_enabled && data.sale.fiscal_status !== 'autorizado' && <button className="btn" disabled={busy} onClick={emit}><FileCheck2 size={16} /> Emitir NFC-e</button>}
        {data.fiscal?.danfe_url && <a className="btn" href={data.fiscal.danfe_url} target="_blank" rel="noreferrer"><FileCheck2 size={16} /> DANFE</a>}
        <button className="btn primary" onClick={() => printReceipt({ ...data, customer: data.sale.customer, settings, methodName })}><Printer size={16} /> Imprimir cupom</button>
      </>}>
      {loading || !data ? <Loading /> : (
        <div className="col gap-16">
          <div className="row wrap gap-24">
            <div><div className="muted small">Data</div><b>{dateTimeFmt(data.sale.created_at)}</b></div>
            <div><div className="muted small">Cliente</div><b>{data.sale.customer?.name || 'Consumidor final'}</b></div>
            {data.sale.customer_doc && <div><div className="muted small">CPF/CNPJ</div><b>{docFmt(data.sale.customer_doc)}</b></div>}
            <div><div className="muted small">Situação</div>{data.sale.status === 'cancelada' ? <Badge tone="bad">Cancelada</Badge> : <Badge tone="ok">Concluída</Badge>}</div>
          </div>
          {data.sale.cancel_reason && <div className="alert bad">Motivo do cancelamento: {data.sale.cancel_reason}</div>}
          {data.fiscal?.message && data.fiscal.status !== 'autorizado' && <div className="alert warn">NFC-e: {data.fiscal.message}</div>}
          <table className="table">
            <thead><tr><th>Item</th><th className="right">Qtd</th><th className="right">Unit.</th><th className="right">Total</th></tr></thead>
            <tbody>{data.items.map((i) => <tr key={i.id}><td>{i.description}</td><td className="right">{qtyFmt(i.qty)}</td><td className="right">{money(i.unit_price)}</td><td className="right b">{money(i.total)}</td></tr>)}</tbody>
          </table>
          <div className="grid g2">
            <div className="card card-pad">{data.payments.map((p) => <div className="kv" key={p.id}><span>{methodName(p.method)}{p.installments > 1 ? ` ${p.installments}x` : ''}</span><b>{money(p.amount)}</b></div>)}
              {Number(data.sale.change_amount) > 0 && <div className="kv"><span>Troco</span><b>{money(data.sale.change_amount)}</b></div>}</div>
            <div className="card card-pad">
              <div className="kv"><span>Subtotal</span><b>{money(data.sale.subtotal)}</b></div>
              <div className="kv"><span>Desconto</span><b>{money(data.sale.discount)}</b></div>
              <div className="kv"><span>Total</span><b style={{ fontSize: 18 }}>{money(data.sale.total)}</b></div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}
