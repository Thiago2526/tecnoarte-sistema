import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useApp } from './lib/store'
import Layout from './components/Layout'
import Login, { NewPassword } from './pages/Login'
import { Loading } from './components/ui'
import { supabase } from './lib/supabase'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const PDV = lazy(() => import('./pages/PDV'))
const Vendas = lazy(() => import('./pages/Vendas'))
const Produtos = lazy(() => import('./pages/Produtos'))
const Estoque = lazy(() => import('./pages/Estoque'))
const Clientes = lazy(() => import('./pages/Clientes'))
const Fornecedores = lazy(() => import('./pages/Fornecedores'))
const Orcamentos = lazy(() => import('./pages/Orcamentos'))
const Encomendas = lazy(() => import('./pages/Encomendas'))
const Financeiro = lazy(() => import('./pages/Financeiro'))
const Caixa = lazy(() => import('./pages/Caixa'))
const Fiscal = lazy(() => import('./pages/Fiscal'))
const Relatorios = lazy(() => import('./pages/Relatorios'))
const Estudio = lazy(() => import('./pages/Estudio'))
const CatalogoPublico = lazy(() => import('./pages/CatalogoPublico'))
const Configuracoes = lazy(() => import('./pages/Configuracoes'))

export default function App() {
  const { session, profile, accessError, settings, recovery } = useApp()
  const loc = useLocation()
  // catálogo público: o cliente abre sem login
  if (loc.pathname.startsWith('/c/')) return <Suspense fallback={<Loading />}><Routes><Route path="/c/:slug" element={<CatalogoPublico />} /><Route path="*" element={<CatalogoPublico />} /></Routes></Suspense>
  if (session === undefined) return <Loading />
  if (recovery && session) return <NewPassword />
  if (!session) return <Login />
  if (accessError) return (
    <div className="login-form" style={{ minHeight: '100vh' }}>
      <div className="card">
        <h2 className="mb-8">Acesso não liberado</h2>
        <p className="muted">{accessError}</p>
        <button className="btn block mt-16" onClick={() => supabase.auth.signOut()}>Sair</button>
      </div>
    </div>
  )
  if (!profile || !settings) return <Loading text="Abrindo o sistema…" />
  return (
    <Layout>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/pdv" element={<PDV />} />
          <Route path="/vendas" element={<Vendas />} />
          <Route path="/produtos" element={<Produtos />} />
          <Route path="/estoque" element={<Estoque />} />
          <Route path="/clientes" element={<Clientes />} />
          <Route path="/fornecedores" element={<Fornecedores />} />
          <Route path="/orcamentos" element={<Orcamentos />} />
          <Route path="/estudio" element={<Estudio />} />
          <Route path="/encomendas" element={<Encomendas />} />
          <Route path="/financeiro" element={<Financeiro />} />
          <Route path="/caixa" element={<Caixa />} />
          <Route path="/fiscal" element={<Fiscal />} />
          <Route path="/relatorios" element={<Relatorios />} />
          <Route path="/configuracoes" element={<Configuracoes />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </Suspense>
    </Layout>
  )
}
