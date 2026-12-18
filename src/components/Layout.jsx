import { useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, ScanBarcode, Receipt, Package, Boxes, Users, Truck, FileText, Hammer,
  Wallet, Landmark, FileCheck2, BarChart3, Settings, LogOut, Menu,
} from 'lucide-react'
import { useApp } from '../lib/store'
import { supabase } from '../lib/supabase'

const NAV = [
  { section: 'Vender' },
  { to: '/', icon: LayoutDashboard, label: 'Painel', end: true },
  { to: '/pdv', icon: ScanBarcode, label: 'Frente de caixa', kbd: 'F1' },
  { to: '/vendas', icon: Receipt, label: 'Vendas' },
  { to: '/caixa', icon: Landmark, label: 'Caixa' },
  { section: 'Personalizados' },
  { to: '/orcamentos', icon: FileText, label: 'Orçamentos' },
  { to: '/encomendas', icon: Hammer, label: 'Encomendas', countKey: 'orders' },
  { section: 'Cadastros' },
  { to: '/produtos', icon: Package, label: 'Produtos e serviços' },
  { to: '/estoque', icon: Boxes, label: 'Estoque', countKey: 'low' },
  { to: '/clientes', icon: Users, label: 'Clientes' },
  { to: '/fornecedores', icon: Truck, label: 'Fornecedores' },
  { section: 'Gestão' },
  { to: '/financeiro', icon: Wallet, label: 'Financeiro' },
  { to: '/fiscal', icon: FileCheck2, label: 'Notas fiscais' },
  { to: '/relatorios', icon: BarChart3, label: 'Relatórios' },
  { to: '/configuracoes', icon: Settings, label: 'Configurações', admin: true },
]

export default function Layout({ children }) {
  const { profile, settings, isAdmin } = useApp()
  const [open, setOpen] = useState(false)
  const [counts, setCounts] = useState({})
  const loc = useLocation()
  const nav = useNavigate()

  useEffect(() => { setOpen(false) }, [loc.pathname])
  useEffect(() => {
    const h = (e) => {
      if (e.key === 'F1') { e.preventDefault(); nav('/pdv') }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [nav])
  useEffect(() => {
    const load = async () => {
      const { data } = await supabase.rpc('ta_dashboard_stats')
      if (data) setCounts({ orders: data.orders_late || 0, low: data.low_stock || 0 })
    }
    load()
    const t = setInterval(load, 120000)
    return () => clearInterval(t)
  }, [loc.pathname])

  const title = NAV.find((n) => n.to && (n.end ? loc.pathname === n.to : loc.pathname.startsWith(n.to)))?.label

  return (
    <div className="app">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">
          {settings.logo_url
            ? <img src={settings.logo_url} alt={settings.store_name} style={{ background: '#fff', borderRadius: 10, padding: 4 }} />
            : <div className="brand-mark">T</div>}
          <div>
            <div className="brand-name">{settings.store_name || 'Tecnoarte'}</div>
            <div className="brand-sub">Gráfica · Papelaria · Personalizados</div>
          </div>
        </div>
        <nav className="nav">
          {NAV.map((n, i) => n.section
            ? <div key={i} className="nav-section">{n.section}</div>
            : (!n.admin || isAdmin) && (
              <NavLink key={n.to} to={n.to} end={n.end}>
                <n.icon size={18} /> {n.label}
                {n.countKey && counts[n.countKey] > 0 && <span className="count">{counts[n.countKey]}</span>}
                {n.kbd && !(n.countKey && counts[n.countKey]) && <span className="kbd">{n.kbd}</span>}
              </NavLink>
            ))}
        </nav>
        <div className="user">
          <div className="avatar">{(profile.name || '?')[0].toUpperCase()}</div>
          <div className="grow">
            <div style={{ color: '#fff', fontWeight: 700, fontSize: 13 }}>{profile.name}</div>
            <div style={{ fontSize: 11, color: '#8f87b3', textTransform: 'capitalize' }}>{profile.role}</div>
          </div>
          <button className="btn ghost icon sm" title="Sair" style={{ color: '#cfc9e6' }} onClick={() => supabase.auth.signOut()}><LogOut size={16} /></button>
        </div>
      </aside>
      {open && <div className="drawer-overlay" style={{ zIndex: 55 }} onClick={() => setOpen(false)} />}
      <main className="main">
        <div className="topbar hide-print">
          <button className="btn ghost icon menu-btn" onClick={() => setOpen(true)}><Menu size={20} /></button>
          <h3 className="grow">{title}</h3>
          <span className="muted small">{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}</span>
        </div>
        <div className="content">{children}</div>
      </main>
    </div>
  )
}
