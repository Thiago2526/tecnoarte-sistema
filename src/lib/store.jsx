import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { supabase, q, INITIAL_HASH } from './supabase'

const AppCtx = createContext(null)
export const useApp = () => useContext(AppCtx)

export function AppProvider({ children }) {
  const [session, setSession] = useState(undefined)
  const [profile, setProfile] = useState(null)
  const [accessError, setAccessError] = useState(null)
  const [settings, setSettings] = useState(null)
  const [methods, setMethods] = useState([])
  const [categories, setCategories] = useState([])
  const [toasts, setToasts] = useState([])
  const [confirmState, setConfirmState] = useState(null)
  const [recovery, setRecovery] = useState(() => INITIAL_HASH.includes('type=recovery'))
  const idRef = useRef(0)

  const toast = useCallback((msg, type = 'ok') => {
    const id = ++idRef.current
    setToasts((t) => [...t, { id, msg, type }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === 'bad' ? 6000 : 3500)
  }, [])

  const confirm = useCallback((opts) => new Promise((resolve) => {
    setConfirmState({ ...(typeof opts === 'string' ? { message: opts } : opts), resolve })
  }), [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((e, s) => {
      if (e === 'PASSWORD_RECOVERY') setRecovery(true)
      setSession(s)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const loadBase = useCallback(async () => {
    const [st, pm, cats] = await Promise.all([
      q(supabase.from('ta_settings').select('*').eq('id', 1).single()),
      q(supabase.from('ta_payment_methods').select('*').order('sort')),
      q(supabase.from('ta_categories').select('*').order('name')),
    ])
    setSettings(st); setMethods(pm); setCategories(cats)
  }, [])

  useEffect(() => {
    if (!session) { setProfile(null); return }
    let alive = true
    ;(async () => {
      try {
        setAccessError(null)
        const name = session.user.user_metadata?.name || ''
        const prof = await q(supabase.rpc('ta_claim_access', { p_name: name }))
        if (!alive) return
        if (!prof.active) throw new Error('Seu usuário está desativado.')
        setProfile(prof)
        await loadBase()
      } catch (e) {
        if (alive) setAccessError(e.message)
      }
    })()
    return () => { alive = false }
  }, [session, loadBase])

  // aplica a cor principal escolhida nas configurações
  useEffect(() => {
    if (settings?.brand_color) document.documentElement.style.setProperty('--brand', settings.brand_color)
  }, [settings])

  const value = {
    session, profile, accessError, settings, setSettings, methods, setMethods, categories, setCategories,
    reloadBase: loadBase, toast, confirm, recovery, setRecovery,
    isAdmin: profile && ['admin', 'gerente'].includes(profile.role),
    methodName: (k) => methods.find((m) => m.key === k)?.name || k,
  }

  return (
    <AppCtx.Provider value={value}>
      {children}
      <div className="toasts">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.type}`}>{t.msg}</div>)}
      </div>
      {confirmState && (
        <div className="overlay" onClick={() => { confirmState.resolve(false); setConfirmState(null) }}>
          <div className="modal sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-body">
              <h2 className="mb-8">{confirmState.title || 'Confirmar'}</h2>
              <p className="muted" style={{ margin: 0, whiteSpace: 'pre-line' }}>{confirmState.message}</p>
            </div>
            <div className="modal-foot">
              <button className="btn" onClick={() => { confirmState.resolve(false); setConfirmState(null) }}>Voltar</button>
              <button autoFocus className={`btn ${confirmState.danger ? 'danger' : 'primary'}`} onClick={() => { confirmState.resolve(true); setConfirmState(null) }}>
                {confirmState.ok || 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppCtx.Provider>
  )
}

/** Hook simples para carregar dados */
export function useLoad(fn, deps = []) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const run = useCallback(async () => {
    setLoading(true); setError(null)
    try { setData(await fn()) } catch (e) { setError(e.message) } finally { setLoading(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => { run() }, [run])
  return { data, setData, loading, error, reload: run }
}
