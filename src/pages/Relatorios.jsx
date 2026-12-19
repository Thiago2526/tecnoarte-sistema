import { useMemo, useState } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell } from 'recharts'
import { BarChart3, Download, DollarSign, TrendingUp, ShoppingBag, Hammer } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp, useLoad } from '../lib/store'
import { money, todayISO, qtyFmt, pct, round2 } from '../lib/format'
import { Loading, Stat, Badge } from '../components/ui'
import { serviceLabel, serviceColor } from '../lib/constants'

const COLORS = ['#1d4ed8', '#f0a500', '#0ea5e9', '#16a34a', '#eab308', '#ec4899', '#14b8a6', '#64748b', '#ef4444', '#8b5cf6']

function csv(name, rows) {
  const txt = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\n')
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + txt], { type: 'text/csv' })); a.download = name; a.click()
}

export default function Relatorios() {
  const { methodName, categories } = useApp()
  const [from, setFrom] = useState(todayISO().slice(0, 8) + '01')
  const [to, setTo] = useState(todayISO())
  const { data, loading } = useLoad(async () => {
    const range = (qy, col = 'created_at') => qy.gte(col, from + 'T00:00:00-03:00').lte(col, to + 'T23:59:59-03:00')
    const [sales, orders] = await Promise.all([
      q(range(supabase.from('ta_sales').select('id,total,discount,created_at,user_id, items:ta_sale_items(product_id,description,qty,total,cost, product:ta_products(category_id)), payments:ta_sale_payments(method,amount)').eq('status', 'concluida')).limit(5000)),
      q(range(supabase.from('ta_orders').select('id,total,paid,service_type,status,created_at').neq('status', 'cancelado')).limit(5000)),
    ])
    return { sales, orders }
  }, [from, to])

  const r = useMemo(() => {
    if (!data) return null
    const { sales, orders } = data
    const total = sales.reduce((s, x) => s + Number(x.total), 0)
    const cost = sales.reduce((s, x) => s + x.items.reduce((a, i) => a + Number(i.cost) * Number(i.qty), 0), 0)
    const byDay = {}, byPay = {}, byCat = {}, byProd = {}
    sales.forEach((s) => {
      const d = new Date(s.created_at).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
      byDay[d] = (byDay[d] || 0) + Number(s.total)
      s.payments.forEach((p) => { byPay[p.method] = (byPay[p.method] || 0) + Number(p.amount) })
      s.items.forEach((i) => {
        const c = categories.find((c) => c.id === i.product?.category_id)?.name || 'Sem categoria'
        byCat[c] = (byCat[c] || 0) + Number(i.total)
        const k = i.description
        byProd[k] = byProd[k] || { name: k, qty: 0, total: 0, cost: 0 }
        byProd[k].qty += Number(i.qty); byProd[k].total += Number(i.total); byProd[k].cost += Number(i.cost) * Number(i.qty)
      })
    })
    const days = []; for (let d = new Date(from + 'T12:00'); d <= new Date(to + 'T12:00'); d.setDate(d.getDate() + 1)) { const k = d.toISOString().slice(0, 10); days.push({ dia: k.slice(8, 10) + '/' + k.slice(5, 7), total: round2(byDay[k] || 0) }) }
    const prods = Object.values(byProd).sort((a, b) => b.total - a.total)
    let acc = 0; prods.forEach((p) => { acc += p.total; p.abc = acc / (total || 1) <= 0.8 ? 'A' : acc / (total || 1) <= 0.95 ? 'B' : 'C' })
    const bySrv = {}
    orders.forEach((o) => { bySrv[o.service_type] = bySrv[o.service_type] || { n: 0, total: 0 }; bySrv[o.service_type].n++; bySrv[o.service_type].total += Number(o.total) })
    const ordersTotal = orders.reduce((s, o) => s + Number(o.total), 0)
    return { total, cost, count: sales.length, days, prods, ordersTotal, ordersCount: orders.length,
      pay: Object.entries(byPay).map(([k, v]) => ({ name: methodName(k), value: round2(v) })).sort((a, b) => b.value - a.value),
      cat: Object.entries(byCat).map(([k, v]) => ({ name: k, value: round2(v) })).sort((a, b) => b.value - a.value),
      srv: Object.entries(bySrv).map(([k, v]) => ({ key: k, ...v })).sort((a, b) => b.total - a.total) }
  }, [data, from, to, categories, methodName])

  return (
    <>
      <div className="page-head">
        <div><h1>Relatórios</h1><p>Vendas, lucro, produtos mais vendidos (curva ABC), formas de pagamento e encomendas.</p></div>
        <div className="row wrap">
          <div className="seg">
            <button onClick={() => { setFrom(todayISO()); setTo(todayISO()) }}>Hoje</button>
            <button onClick={() => { setFrom(todayISO(-6)); setTo(todayISO()) }}>7 dias</button>
            <button onClick={() => { setFrom(todayISO().slice(0, 8) + '01'); setTo(todayISO()) }}>Este mês</button>
            <button onClick={() => { const d = new Date(); d.setDate(0); setTo(d.toISOString().slice(0, 10)); d.setDate(1); setFrom(d.toISOString().slice(0, 10)) }}>Mês passado</button>
          </div>
          <input type="date" className="input" style={{ width: 150 }} value={from} onChange={(e) => setFrom(e.target.value)} />
          <input type="date" className="input" style={{ width: 150 }} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      {loading || !r ? <Loading /> : (
        <>
          <div className="grid g4 mb-16">
            <Stat icon={DollarSign} label="Vendas no balcão" value={money(r.total)} hint={`${r.count} vendas · ticket ${money(r.count ? r.total / r.count : 0)}`} />
            <Stat icon={TrendingUp} tone="ok" label="Lucro bruto (balcão)" value={money(r.total - r.cost)} hint={`margem ${pct(r.total ? (r.total - r.cost) / r.total * 100 : 0)}`} />
            <Stat icon={Hammer} tone="accent" label="Encomendas fechadas" value={money(r.ordersTotal)} hint={`${r.ordersCount} encomenda(s)`} />
            <Stat icon={ShoppingBag} tone="info" label="Faturamento total" value={money(r.total + r.ordersTotal)} />
          </div>
          <div className="card mb-16"><div className="card-head"><h3>Vendas por dia</h3></div>
            <div className="card-body" style={{ height: 260 }}><ResponsiveContainer><LineChart data={r.days}><CartesianGrid strokeDasharray="3 3" stroke="#eee" vertical={false} /><XAxis dataKey="dia" fontSize={11} /><YAxis fontSize={11} width={60} tickFormatter={(v) => `R$${v}`} /><Tooltip formatter={(v) => money(v)} /><Line type="monotone" dataKey="total" stroke="#1d4ed8" strokeWidth={3} dot={false} /></LineChart></ResponsiveContainer></div></div>
          <div className="grid g3 mb-16">
            {[['Formas de pagamento', r.pay], ['Por categoria', r.cat.slice(0, 10)]].map(([t, d]) => (
              <div className="card" key={t}><div className="card-head"><h3>{t}</h3></div><div className="card-body">
                <div style={{ height: 180 }}><ResponsiveContainer><PieChart><Pie data={d} dataKey="value" nameKey="name" innerRadius={45} outerRadius={80} paddingAngle={2}>{d.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip formatter={(v) => money(v)} /></PieChart></ResponsiveContainer></div>
                {d.map((x, i) => <div className="kv small" key={x.name}><span><span className="dot" style={{ background: COLORS[i % COLORS.length] }} /> {x.name}</span><b>{money(x.value)}</b></div>)}
              </div></div>
            ))}
            <div className="card"><div className="card-head"><h3>Encomendas por serviço</h3></div><div className="card-body">
              {r.srv.length ? r.srv.map((s) => <div className="kv small" key={s.key}><span><span className="dot" style={{ background: serviceColor(s.key) }} /> {serviceLabel(s.key)} <span className="muted">({s.n})</span></span><b>{money(s.total)}</b></div>) : <span className="muted">Sem encomendas no período.</span>}
            </div></div>
          </div>
          <div className="card">
            <div className="card-head"><h3>Produtos mais vendidos · curva ABC</h3>
              <button className="btn sm" onClick={() => csv(`produtos_${from}_${to}.csv`, [['Produto', 'Qtd', 'Faturamento', 'Custo', 'Lucro', 'Curva'], ...r.prods.map((p) => [p.name, p.qty, p.total.toFixed(2), p.cost.toFixed(2), (p.total - p.cost).toFixed(2), p.abc])])}><Download size={14} /> Exportar Excel (CSV)</button></div>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>#</th><th>Produto / serviço</th><th className="right">Qtd</th><th className="right">Faturamento</th><th className="right">Lucro</th><th className="right">Margem</th><th>Curva</th></tr></thead>
              <tbody>{r.prods.slice(0, 50).map((p, i) => <tr key={p.name}><td className="muted">{i + 1}</td><td>{p.name}</td><td className="right">{qtyFmt(p.qty)}</td><td className="right b">{money(p.total)}</td><td className="right">{money(p.total - p.cost)}</td><td className="right">{pct(p.total ? (p.total - p.cost) / p.total * 100 : 0)}</td><td><Badge tone={p.abc === 'A' ? 'ok' : p.abc === 'B' ? 'warn' : ''}>{p.abc}</Badge></td></tr>)}</tbody>
            </table></div>
          </div>
        </>
      )}
    </>
  )
}
