import { useEffect, useState } from 'react'
import { ScanBarcode, Hammer, Wallet, FileText, Boxes, Lightbulb } from 'lucide-react'
import { supabase, translateError } from '../lib/supabase'
import { useApp } from '../lib/store'
import { DEFAULT_LOGO } from '../config'

export default function Login() {
  const [mode, setMode] = useState('login')
  const [first, setFirst] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  useEffect(() => {
    supabase.rpc('ta_is_first_access').then(({ data }) => { if (data) { setFirst(true) } })
  }, [])
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault(); setBusy(true); setMsg(null)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: form.email.trim(), password: form.password })
        if (error) throw error
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: form.email.trim(), password: form.password,
          options: { data: { name: form.name, app: 'tecnoarte' }, emailRedirectTo: window.location.origin + window.location.pathname },
        })
        if (error) throw error
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setMode('login')
          setMsg({ type: 'warn', text: 'Esse e-mail já tem conta (por exemplo, do painel do Dindin). Entre com a senha dessa conta ou use "Esqueci a senha" para criar uma nova.' })
        } else if (!data.session) setMsg({ type: 'ok', text: 'Conta criada! Abra o e-mail de confirmação que enviamos e depois volte aqui para entrar.' })
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(form.email.trim(), { redirectTo: window.location.origin + window.location.pathname })
        if (error) throw error
        setMsg({ type: 'ok', text: 'Enviamos um link para redefinir sua senha.' })
      }
    } catch (err) {
      setMsg({ type: 'bad', text: translateError(err.message) })
    } finally { setBusy(false) }
  }

  return (
    <div className="login">
      <div className="login-art">
        <div />
        <div style={{ position: 'relative', zIndex: 1 }}>
          <img src={DEFAULT_LOGO} alt="Tecnoarte" className="login-logo" />
          <h1>Sua loja inteira em um só lugar.</h1>
          <ul>
            <li><ScanBarcode size={20} /> Frente de caixa com leitor de código de barras</li>
            <li><FileText size={20} /> Orçamentos que viram encomendas com um clique</li>
            <li><Hammer size={20} /> Produção de laser, 3D, laminação, sublimação e gráfica</li>
            <li><Boxes size={20} /> Estoque de papelaria, armarinho e matéria-prima</li>
            <li><Wallet size={20} /> Financeiro, caixa e cupom fiscal</li>
          </ul>
        </div>
        <div style={{ opacity: .75, fontSize: 13 }}><Lightbulb size={14} style={{ verticalAlign: -2 }} /> Gráfica · Papelaria · Armarinho · Personalizados</div>
      </div>
      <div className="login-form">
        <form className="card" onSubmit={submit}>
          <img src={DEFAULT_LOGO} alt="Tecnoarte" className="login-mobile-logo" />
          <h1>{mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar acesso' : 'Recuperar senha'}</h1>
          <p className="muted" style={{ margin: '6px 0 22px' }}>
            {first && mode !== 'reset' ? 'Primeiro acesso: a primeira conta criada vira administradora do sistema.' : 'Acesse o sistema da Tecnoarte.'}
          </p>
          {first && mode === 'login' && <div className="alert info mb-16">Ainda não há usuários. Clique em <b>Criar acesso</b> abaixo — ou entre com uma conta que você já tem neste Supabase.</div>}
          <div className="col">
            {mode === 'signup' && <div className="field"><label>Seu nome</label><input className="input" required value={form.name} onChange={set('name')} /></div>}
            <div className="field"><label>E-mail</label><input className="input" type="email" required autoFocus value={form.email} onChange={set('email')} /></div>
            {mode !== 'reset' && <div className="field"><label>Senha</label><input className="input" type="password" required minLength={6} value={form.password} onChange={set('password')} /></div>}
            {msg && <div className={`alert ${msg.type}`}>{msg.text}</div>}
            <button className="btn primary lg block" disabled={busy}>{busy ? <span className="spinner" /> : mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : 'Enviar link'}</button>
          </div>
          <div className="row between mt-16 small">
            {mode === 'login'
              ? <><a href="#" onClick={(e) => { e.preventDefault(); setMode('signup'); setMsg(null) }}>Criar acesso</a>
                  <a href="#" onClick={(e) => { e.preventDefault(); setMode('reset'); setMsg(null) }}>Esqueci a senha</a></>
              : <a href="#" onClick={(e) => { e.preventDefault(); setMode('login'); setMsg(null) }}>← Voltar para entrar</a>}
          </div>
        </form>
      </div>
    </div>
  )
}

export function NewPassword() {
  const { setRecovery, toast } = useApp()
  const [p1, setP1] = useState('')
  const [p2, setP2] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  async function save(e) {
    e.preventDefault(); setErr(null)
    if (p1.length < 6) return setErr('A senha precisa ter pelo menos 6 caracteres.')
    if (p1 !== p2) return setErr('As duas senhas não são iguais.')
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: p1 })
    setBusy(false)
    if (error) return setErr(translateError(error.message))
    toast('Senha alterada! Você já está dentro do sistema.')
    window.history.replaceState(null, '', window.location.pathname + '#/')
    setRecovery(false)
  }
  return (
    <div className="login-form" style={{ minHeight: '100vh' }}>
      <form className="card" onSubmit={save}>
        <h1>Criar nova senha</h1>
        <p className="muted" style={{ margin: '6px 0 22px' }}>Digite a nova senha que você vai usar para entrar.</p>
        <div className="col">
          <div className="field"><label>Nova senha</label><input className="input" type="password" autoFocus value={p1} onChange={(e) => setP1(e.target.value)} /></div>
          <div className="field"><label>Repita a nova senha</label><input className="input" type="password" value={p2} onChange={(e) => setP2(e.target.value)} /></div>
          {err && <div className="alert bad">{err}</div>}
          <button className="btn primary lg block" disabled={busy}>{busy ? <span className="spinner" /> : 'Salvar nova senha'}</button>
        </div>
      </form>
    </div>
  )
}
