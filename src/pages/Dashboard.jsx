import { useNavigate } from 'react-router-dom'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { DollarSign, TrendingUp, ShoppingBag, AlertTriangle, Hammer, CheckCircle2, ArrowDownCircle, ArrowUpCircle, FileText, ScanBarcode, Plus, Clock } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp, useLoad } from '../lib/store'
import { money, dateFmt, relDays, daysUntil } from '../lib/format'
import { Stat, Loading, Badge, Empty } from '../components/ui'
import { statusInfo, serviceLabel } from '../lib/constants'

export default function Dashboard() {
  const nav = useNavigate()
  const { profile } = useApp()
  const { data, loading } = useLoad(async () => {
    const [stats, orders, bills, low] = await Promise.all([
      q(supabase.rpc('ta_dashboard_stats')),
      q(supabase.from('ta_orders').select('id,number,title,customer_name,status,due_date,service_type,total,paid').not('status', 'in', '(entregue,cancelado)').order('due_date', { ascending: true, nullsFirst: false }).limit(8)),
      q(supabase.from('ta_financial_entries').select('id,description,amount,due_date,kind').eq('status', 'aberto').eq('kind', 'pagar').order('due_date').limit(6)),
      q(supabase.from('ta_products').select('id,name,stock,min_stock,unit').eq('active', true).eq('track_stock', true).neq('type', 'servico').order('stock').limit(50)),
    ])
    return { stats, orders, bills, low: low.filter((p) => Number(p.stock) <= Number(p.min_stock)).slice(0, 6) }
  }, [])

  if (loading || !data) return <Loading />
  const s = data.stats
  const chart = (s.last7 || []).map((d) => ({ dia: new Date(d.day + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit' }), total: Number(d.total) }))
  const hour = new Date().getHours()

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'}, {profile.name?.split(' ')[0]}!</h1>
          <p>Resumo da Tecnoarte agora.</p>
        </div>
        <div className="row wrap">
          <button className="btn" onClick={() => nav('/orcamentos?novo=1')}><FileText size={16} /> Novo orçamento</button>
          <button className="btn" onClick={() => nav('/encomendas?nova=1')}><Plus size={16} /> Nova encomenda</button>
          <button className="btn primary" onClick={() => nav('/pdv')}><ScanBarcode size={16} /> Abrir frente de caixa</button>
        </div>
      </div>

      <div className="grid g4">
        <Stat icon={DollarSign} label="Vendas de hoje" value={money(s.today_total)} hint={`${s.today_count} venda(s)`} onClick={() => nav('/vendas')} />
        <Stat icon={TrendingUp} tone="ok" label="Vendas do mês" value={money(s.month_total)} hint={`Lucro bruto ${money(s.month_profit)}`} onClick={() => nav('/relatorios')} />
        <Stat icon={ArrowDownCircle} tone="info" label="A receber" value={money(s.receivable)} hint="cartões, fiado e sinais" onClick={() => nav('/financeiro')} />
        <Stat icon={ArrowUpCircle} tone={s.overdue_pay ? 'bad' : 'warn'} label="A pagar" value={money(s.payable)} hint={s.overdue_pay ? `${s.overdue_pay} conta(s) vencida(s)!` : `${money(s.due_week_pay)} nos próximos 7 dias`} onClick={() => nav('/financeiro?tab=pagar')} />
        <Stat icon={Hammer} tone="accent" label="Encomendas em aberto" value={s.orders_open} hint={s.orders_late ? `${s.orders_late} atrasada(s)` : 'nenhuma atrasada'} onClick={() => nav('/encomendas')} />
        <Stat icon={CheckCircle2} tone="ok" label="Prontas p/ retirar" value={s.orders_ready} hint="avise o cliente" onClick={() => nav('/encomendas')} />
        <Stat icon={FileText} tone="brand" label="Orçamentos pendentes" value={s.quotes_open} hint="aguardando resposta" onClick={() => nav('/orcamentos')} />
        <Stat icon={AlertTriangle} tone={s.low_stock ? 'bad' : 'ok'} label="Estoque baixo" value={s.low_stock} hint="produtos no mínimo" onClick={() => nav('/estoque?baixo=1')} />
      </div>

      <div className="grid mt-16" style={{ gridTemplateColumns: 'minmax(0,1.4fr) minmax(0,1fr)' }}>
        <div className="card">
          <div className="card-head"><h3>Vendas dos últimos 7 dias</h3><ShoppingBag size={18} className="muted" /></div>
          <div className="card-body" style={{ height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={chart}>
                <defs><linearGradient id="gb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2563eb" /><stop offset="1" stopColor="#1e3a8a" /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
                <XAxis dataKey="dia" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} fontSize={12} tickFormatter={(v) => `R$${v}`} width={60} />
                <Tooltip formatter={(v) => money(v)} cursor={{ fill: '#eef3ff' }} />
                <Bar dataKey="total" fill="url(#gb)" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-head"><h3>Próximas entregas</h3><button className="btn sm ghost" onClick={() => nav('/encomendas')}>Ver todas</button></div>
          {data.orders.length === 0 ? <Empty icon={Hammer} title="Sem encomendas em aberto" /> : (
            <div>
              {data.orders.map((o) => {
                const st = statusInfo(o.status), d = daysUntil(o.due_date)
                return (
                  <div key={o.id} className="row" style={{ padding: '10px 18px', borderBottom: '1px solid var(--border)', cursor: 'pointer' }} onClick={() => nav(`/encomendas?id=${o.id}`)}>
                    <div className="grow">
                      <div style={{ fontWeight: 700 }}>#{o.number} · {o.title}</div>
                      <div className="muted small">{o.customer_name || 'Sem cliente'} · {serviceLabel(o.service_type)}</div>
                    </div>
                    <div className="right">
                      <Badge tone={st.tone}>{st.short}</Badge>
                      <div className={`small ${d !== null && d < 0 && o.status !== 'pronto' ? 'money-neg' : 'muted'}`} style={{ marginTop: 3 }}><Clock size={11} /> {o.due_date ? relDays(o.due_date) : 'sem prazo'}</div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      <div className="grid g2 mt-16">
        <div className="card">
          <div className="card-head"><h3>Contas a pagar</h3><button className="btn sm ghost" onClick={() => nav('/financeiro?tab=pagar')}>Abrir financeiro</button></div>
          {data.bills.length === 0 ? <Empty title="Nenhuma conta em aberto" /> : (
            <table className="table"><tbody>
              {data.bills.map((b) => (
                <tr key={b.id}><td>{b.description}</td>
                  <td className={daysUntil(b.due_date) < 0 ? 'money-neg' : 'muted'}>{dateFmt(b.due_date)}</td>
                  <td className="right b">{money(b.amount)}</td></tr>
              ))}
            </tbody></table>
          )}
        </div>
        <div className="card">
          <div className="card-head"><h3>Repor estoque</h3><button className="btn sm ghost" onClick={() => nav('/estoque?baixo=1')}>Ver estoque</button></div>
          {data.low.length === 0 ? <Empty icon={CheckCircle2} title="Estoque em dia" /> : (
            <table className="table"><tbody>
              {data.low.map((p) => (
                <tr key={p.id}><td>{p.name}</td><td className="right"><Badge tone="bad">{Number(p.stock)} {p.unit}</Badge></td><td className="right muted small">mín. {Number(p.min_stock)}</td></tr>
              ))}
            </tbody></table>
          )}
        </div>
      </div>
    </>
  )
}
