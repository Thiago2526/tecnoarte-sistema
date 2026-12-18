import { useState } from 'react'
import { Landmark, ArrowDownToLine, ArrowUpFromLine, Lock, Printer, Unlock } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp, useLoad } from '../lib/store'
import { money, dateTimeFmt, round2 } from '../lib/format'
import { Badge, Empty, Loading, Modal, MoneyInput, Input, Stat, Textarea } from '../components/ui'
import { printCashReport } from '../lib/print'
import { OpenCashModal } from './PDV'

export default function Caixa() {
  const { settings, methodName, toast } = useApp()
  const [modal, setModal] = useState(null)
  const { data, loading, reload } = useLoad(async () => {
    const [cur, hist] = await Promise.all([
      q(supabase.from('ta_cash_sessions').select('*').eq('status', 'aberto').maybeSingle()),
      q(supabase.from('ta_cash_sessions').select('*').eq('status', 'fechado').order('closed_at', { ascending: false }).limit(30)),
    ])
    let summary = null, movs = []
    if (cur) {
      ;[summary, movs] = await Promise.all([
        q(supabase.rpc('ta_cash_summary', { p_session_id: cur.id })),
        q(supabase.from('ta_cash_movements').select('*').eq('session_id', cur.id).order('created_at')),
      ])
    }
    return { cur, hist, summary, movs }
  }, [])
  if (loading || !data) return <Loading />
  const { cur, summary } = data
  const by = summary?.by_method || {}
  const expectedCash = summary ? round2(Number(summary.opening) + Number(by.dinheiro || 0) + Number(summary.suprimentos) - Number(summary.sangrias)) : 0

  return (
    <>
      <div className="page-head">
        <div><h1>Caixa</h1><p>Abertura, sangria, suprimento e fechamento com conferência.</p></div>
        {cur ? (
          <div className="row">
            <button className="btn" onClick={() => setModal('suprimento')}><ArrowDownToLine size={16} /> Suprimento</button>
            <button className="btn" onClick={() => setModal('sangria')}><ArrowUpFromLine size={16} /> Sangria</button>
            <button className="btn primary" onClick={() => setModal('fechar')}><Lock size={16} /> Fechar caixa</button>
          </div>
        ) : <button className="btn primary" onClick={() => setModal('abrir')}><Unlock size={16} /> Abrir caixa</button>}
      </div>

      {cur ? (
        <>
          <div className="grid g4 mb-16">
            <Stat icon={Landmark} label={`Caixa #${cur.id} aberto`} value={money(summary.sales_total)} hint={`${summary.sales_count} venda(s) desde ${dateTimeFmt(cur.opened_at)}`} />
            <Stat icon={Landmark} tone="ok" label="Dinheiro esperado na gaveta" value={money(expectedCash)} hint={`troco inicial ${money(summary.opening)}`} />
            <Stat icon={ArrowDownToLine} tone="info" label="Suprimentos" value={money(summary.suprimentos)} />
            <Stat icon={ArrowUpFromLine} tone="warn" label="Sangrias" value={money(summary.sangrias)} />
          </div>
          <div className="grid g2">
            <div className="card"><div className="card-head"><h3>Vendas por forma de pagamento</h3></div><div className="card-body">
              {Object.keys(by).length ? Object.entries(by).map(([k, v]) => <div className="kv" key={k}><span>{methodName(k)}</span><b>{money(v)}</b></div>) : <span className="muted">Nenhuma venda ainda.</span>}
            </div></div>
            <div className="card"><div className="card-head"><h3>Movimentos do caixa</h3></div><div className="card-body">
              {data.movs.length ? data.movs.map((m) => <div className="kv" key={m.id}><span><Badge tone={m.type === 'sangria' ? 'warn' : 'info'}>{m.type}</Badge> {m.reason} <span className="muted small">{dateTimeFmt(m.created_at)}</span></span><b>{money(m.amount)}</b></div>) : <span className="muted">Sem sangrias ou suprimentos.</span>}
            </div></div>
          </div>
        </>
      ) : <div className="card"><Empty icon={Landmark} title="Caixa fechado" text="Abra o caixa para começar a vender." action={<button className="btn primary" onClick={() => setModal('abrir')}>Abrir caixa</button>} /></div>}

      <div className="card mt-16">
        <div className="card-head"><h3>Caixas anteriores</h3></div>
        {!data.hist.length ? <Empty title="Nenhum fechamento ainda" /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>#</th><th>Abertura</th><th>Fechamento</th><th className="right">Esperado</th><th className="right">Contado</th><th className="right">Diferença</th><th></th></tr></thead>
            <tbody>{data.hist.map((s) => {
              const diff = round2(Number(s.counted_amount) - Number(s.expected_amount))
              return <tr key={s.id}><td>#{s.id}</td><td>{dateTimeFmt(s.opened_at)}</td><td>{dateTimeFmt(s.closed_at)}</td><td className="right">{money(s.expected_amount)}</td><td className="right">{money(s.counted_amount)}</td>
                <td className={`right b ${diff < 0 ? 'money-neg' : diff > 0 ? 'money-pos' : ''}`}>{money(diff)}</td>
                <td><button className="btn ghost sm icon" onClick={async () => printCashReport({ session: s, summary: await q(supabase.rpc('ta_cash_summary', { p_session_id: s.id })), settings, methodName })}><Printer size={14} /></button></td></tr>
            })}</tbody>
          </table></div>
        )}
      </div>

      {modal === 'abrir' && <OpenCashModal onClose={() => setModal(null)} onOpened={() => { setModal(null); reload() }} />}
      {(modal === 'sangria' || modal === 'suprimento') && <MovModal type={modal} session={cur} onClose={() => setModal(null)} onDone={() => { setModal(null); reload() }} />}
      {modal === 'fechar' && <CloseModal session={cur} summary={summary} expected={expectedCash} onClose={() => setModal(null)} onDone={() => { setModal(null); reload(); toast('Caixa fechado') }} />}
    </>
  )
}

function MovModal({ type, session, onClose, onDone }) {
  const { toast } = useApp()
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  async function save() {
    if (!Number(amount)) return
    try { await q(supabase.from('ta_cash_movements').insert({ session_id: session.id, type, amount: Number(amount), reason: reason || null })); toast(type === 'sangria' ? 'Sangria registrada' : 'Suprimento registrado'); onDone() } catch (e) { toast(e.message, 'bad') }
  }
  return (
    <Modal title={type === 'sangria' ? 'Sangria (retirar dinheiro)' : 'Suprimento (colocar dinheiro)'} size="sm" onClose={onClose} footer={<button className="btn primary" onClick={save}>Confirmar</button>}>
      <div className="col"><MoneyInput label="Valor" value={amount} onChange={setAmount} big autoFocus /><Input label="Motivo" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={type === 'sangria' ? 'Ex.: depósito no banco, pagamento de fornecedor' : 'Ex.: troco extra'} /></div>
    </Modal>
  )
}

function CloseModal({ session, summary, expected, onClose, onDone }) {
  const { settings, methodName, toast } = useApp()
  const [counted, setCounted] = useState('')
  const [notes, setNotes] = useState('')
  const diff = counted === '' ? null : round2(Number(counted) - expected)
  async function save() {
    if (counted === '') return toast('Conte o dinheiro da gaveta e informe o valor', 'warn')
    try {
      const s = await q(supabase.from('ta_cash_sessions').update({ status: 'fechado', closed_at: new Date().toISOString(), closed_by: (await supabase.auth.getUser()).data.user.id, counted_amount: Number(counted), expected_amount: expected, notes: notes || null }).eq('id', session.id).select().single())
      printCashReport({ session: s, summary, settings, methodName })
      onDone()
    } catch (e) { toast(e.message, 'bad') }
  }
  return (
    <Modal title={`Fechar caixa #${session.id}`} onClose={onClose} footer={<button className="btn primary" onClick={save}><Lock size={16} /> Fechar e imprimir</button>}>
      <div className="col">
        <div className="card card-pad" style={{ background: 'var(--surface-2)' }}>
          <div className="kv"><span>Total vendido</span><b>{money(summary.sales_total)}</b></div>
          {Object.entries(summary.by_method || {}).map(([k, v]) => <div className="kv" key={k}><span className="muted">{methodName(k)}</span><span>{money(v)}</span></div>)}
          <div className="kv"><span><b>Dinheiro esperado na gaveta</b></span><b style={{ fontSize: 18 }}>{money(expected)}</b></div>
        </div>
        <MoneyInput label="Dinheiro contado na gaveta" value={counted} onChange={setCounted} big autoFocus />
        {diff !== null && <div className={`alert ${diff === 0 ? 'ok' : diff > 0 ? 'info' : 'bad'}`}>{diff === 0 ? 'Caixa batendo certinho! ✓' : diff > 0 ? `Sobrando ${money(diff)}` : `Faltando ${money(-diff)}`}</div>}
        <Textarea label="Observações" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </Modal>
  )
}
