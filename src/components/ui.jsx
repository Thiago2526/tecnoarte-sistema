import { useEffect, useRef, useState } from 'react'
import { X, Search, Inbox } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { money, phoneFmt } from '../lib/format'
import { unitLabel } from '../lib/units'

export function Modal({ title, onClose, children, footer, size = '', closeOnOverlay = false }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  return (
    <div className="overlay" onMouseDown={(e) => { if (closeOnOverlay && e.target === e.currentTarget) onClose?.() }}>
      <div className={`modal ${size}`}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="btn ghost icon" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  )
}

export function Drawer({ title, subtitle, onClose, children, actions }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  return (
    <>
      <div className="drawer-overlay" onClick={onClose} />
      <aside className="drawer">
        <div className="drawer-head">
          <div className="grow">
            <h2>{title}</h2>
            {subtitle && <div className="muted small mt-8">{subtitle}</div>}
          </div>
          <div className="row gap-8">{actions}<button className="btn ghost icon" onClick={onClose}><X size={18} /></button></div>
        </div>
        <div className="drawer-body">{children}</div>
      </aside>
    </>
  )
}

export function Field({ label, hint, children, className = '' }) {
  return (
    <div className={`field ${className}`}>
      {label && <label>{label}</label>}
      {children}
      {hint && <span className="hint">{hint}</span>}
    </div>
  )
}

export function Input({ label, hint, className = '', ...props }) {
  return <Field label={label} hint={hint} className={className}><input className="input" {...props} value={props.value ?? ''} /></Field>
}
export function Textarea({ label, hint, className = '', ...props }) {
  return <Field label={label} hint={hint} className={className}><textarea className="input" {...props} value={props.value ?? ''} /></Field>
}
export function Select({ label, hint, className = '', options = [], placeholder, ...props }) {
  return (
    <Field label={label} hint={hint} className={className}>
      <select className="input" {...props} value={props.value ?? ''}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => typeof o === 'string'
          ? <option key={o} value={o}>{o}</option>
          : <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  )
}

/** Campo de dinheiro que aceita vírgula */
export function MoneyInput({ label, hint, value, onChange, className = '', autoFocus, onKeyDown, big }) {
  const [txt, setTxt] = useState(value === '' || value == null ? '' : String(value).replace('.', ','))
  const last = useRef(value)
  useEffect(() => {
    if (value !== last.current) { setTxt(value === '' || value == null ? '' : String(value).replace('.', ',')); last.current = value }
  }, [value])
  return (
    <Field label={label} hint={hint} className={className}>
      <div className="input-icon">
        <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)', fontWeight: 700, fontSize: big ? 16 : 13 }}>R$</span>
        <input className={`input ${big ? 'lg' : ''}`} style={{ paddingLeft: big ? 44 : 36 }} inputMode="decimal" autoFocus={autoFocus} onKeyDown={onKeyDown}
          value={txt}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const t = e.target.value.replace(/[^\d,.]/g, '')
            setTxt(t)
            let s = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t
            const n = s === '' ? '' : parseFloat(s)
            last.current = isNaN(n) ? '' : n
            onChange(isNaN(n) ? '' : n)
          }} />
      </div>
    </Field>
  )
}

export function Badge({ tone = '', children, dot }) {
  return <span className={`badge ${tone}`}>{dot && <span className="dot" style={{ background: dot }} />}{children}</span>
}

export function Empty({ icon: Icon = Inbox, title = 'Nada por aqui', text, action }) {
  return (
    <div className="empty">
      <Icon size={44} />
      <h3>{title}</h3>
      {text && <p style={{ margin: '0 0 14px' }}>{text}</p>}
      {action}
    </div>
  )
}

export function Loading({ text = 'Carregando…' }) {
  return <div className="loading-screen"><div className="row"><span className="spinner" /> {text}</div></div>
}

export function Stat({ icon: Icon, tone = 'brand', label, value, hint, onClick }) {
  return (
    <div className="card stat" style={{ cursor: onClick ? 'pointer' : undefined }} onClick={onClick}>
      <div className={`ic ic-${tone}`}><Icon size={20} /></div>
      <div className="grow">
        <div className="label">{label}</div>
        <div className="value">{value}</div>
        {hint && <div className="hint">{hint}</div>}
      </div>
    </div>
  )
}

export function SearchBox({ value, onChange, placeholder = 'Buscar…', autoFocus, style }) {
  return (
    <div className="input-icon" style={{ minWidth: 220, ...style }}>
      <Search size={16} />
      <input className="input" placeholder={placeholder} value={value} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button key={t.value} className={value === t.value ? 'on' : ''} onClick={() => onChange(t.value)}>
          {t.icon && <t.icon size={15} />}{t.label}{t.count != null && <span className="badge" style={{ padding: '0 7px' }}>{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

/** Busca de cliente com autocomplete + cadastro rápido */
export function CustomerPicker({ value, onChange, label = 'Cliente', allowQuick = true }) {
  const [term, setTerm] = useState('')
  const [list, setList] = useState([])
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const t = setTimeout(async () => {
      let qy = supabase.from('ta_customers').select('id,name,phone,doc').order('name').limit(12)
      if (term) qy = qy.or(`name.ilike.%${term}%,phone.ilike.%${term}%,doc.ilike.%${term}%`)
      const { data } = await qy
      setList(data || [])
    }, 200)
    return () => clearTimeout(t)
  }, [term, open])

  if (value) {
    return (
      <Field label={label}>
        <div className="row" style={{ border: '1px solid var(--border-strong)', borderRadius: 10, padding: '6px 6px 6px 12px', minHeight: 40 }}>
          <div className="grow"><b>{value.name}</b> {value.phone && <span className="muted small">· {phoneFmt(value.phone)}</span>}</div>
          <button type="button" className="btn sm ghost" onClick={() => onChange(null)}>Trocar</button>
        </div>
      </Field>
    )
  }
  return (
    <Field label={label}>
      <div style={{ position: 'relative' }}>
        <div className="input-icon"><Search size={16} />
          <input className="input" placeholder="Nome, telefone ou CPF…" value={term}
            onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 180)}
            onChange={(e) => setTerm(e.target.value)} />
        </div>
        {open && (
          <div className="scan-results" style={{ top: 44 }}>
            {list.map((c) => (
              <button type="button" key={c.id} onMouseDown={() => { onChange(c); setTerm('') }}>
                <div className="grow"><b>{c.name}</b><div className="muted small">{phoneFmt(c.phone)} {c.doc}</div></div>
              </button>
            ))}
            {allowQuick && term.trim().length > 1 && (
              <button type="button" onMouseDown={async () => {
                const isPhone = /^\d[\d\s()-]{7,}$/.test(term.trim())
                const { data } = await supabase.from('ta_customers').insert(isPhone ? { name: 'Cliente ' + term.trim(), phone: term.trim() } : { name: term.trim() }).select().single()
                if (data) { onChange(data); setTerm('') }
              }}>
                <div className="grow" style={{ color: 'var(--brand)', fontWeight: 700 }}>+ Cadastrar “{term.trim()}”</div>
              </button>
            )}
            {!list.length && term.trim().length <= 1 && <div className="muted small" style={{ padding: 12 }}>Digite para buscar…</div>}
          </div>
        )}
      </div>
    </Field>
  )
}

/** Busca de produto para orçamentos / encomendas */
export function ProductSearch({ onPick, placeholder = 'Adicionar produto ou serviço (nome, código)…' }) {
  const [term, setTerm] = useState('')
  const [list, setList] = useState([])
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!term) { setList([]); return }
    const t = setTimeout(async () => {
      const { data } = await supabase.from('ta_products').select('id,name,price,sku,barcode,unit,type').eq('active', true)
        .or(`name.ilike.%${term}%,sku.ilike.%${term}%,barcode.eq.${term}`).order('name').limit(10)
      setList(data || [])
    }, 200)
    return () => clearTimeout(t)
  }, [term])
  return (
    <div style={{ position: 'relative' }}>
      <div className="input-icon"><Search size={16} />
        <input className="input" placeholder={placeholder} value={term}
          onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 180)}
          onChange={(e) => setTerm(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && list[0]) { e.preventDefault(); onPick(list[0]); setTerm('') } }} />
      </div>
      {open && term && (
        <div className="scan-results" style={{ top: 44 }}>
          {list.map((p) => (
            <button type="button" key={p.id} onMouseDown={() => { onPick(p); setTerm('') }}>
              <div className="grow"><b>{p.name}</b><div className="muted small">{p.sku || p.barcode || ''} · {p.type === 'servico' ? 'Serviço' : 'Produto'}</div></div>
              <b>{money(p.price)}</b>
            </button>
          ))}
          <button type="button" onMouseDown={() => { onPick({ id: null, name: term, price: 0 }); setTerm('') }}>
            <div className="grow" style={{ color: 'var(--brand)', fontWeight: 700 }}>+ Item avulso “{term}”</div>
          </button>
        </div>
      )}
    </div>
  )
}

/** Busca só itens marcados como matéria-prima */
export function MaterialSearch({ onPick, placeholder = 'Adicionar matéria-prima (filamento, MDF, copo, acrílico…)' }) {
  const [term, setTerm] = useState('')
  const [list, setList] = useState([])
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const t = setTimeout(async () => {
      let qy = supabase.from('ta_products').select('id,name,cost,unit,stock,barcode,alt_unit,alt_factor').eq('active', true).eq('is_material', true).order('name').limit(12)
      if (term) qy = qy.or(`name.ilike.%${term}%,barcode.eq.${term},sku.ilike.%${term}%`)
      const { data } = await qy
      setList(data || [])
    }, 180)
    return () => clearTimeout(t)
  }, [term, open])
  return (
    <div style={{ position: 'relative' }}>
      <div className="input-icon"><Search size={16} />
        <input className="input" placeholder={placeholder} value={term}
          onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 180)}
          onChange={(e) => setTerm(e.target.value)} />
      </div>
      {open && (
        <div className="scan-results" style={{ top: 44 }}>
          {list.map((p) => (
            <button type="button" key={p.id} onMouseDown={() => { onPick(p); setTerm('') }}>
              <div className="grow"><b>{p.name}</b><div className="muted small">Estoque: {Number(p.stock).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} {unitLabel(p.unit)} · custo {money(p.cost)}/{unitLabel(p.unit)}</div></div>
            </button>
          ))}
          {!list.length && <div className="muted small" style={{ padding: 12 }}>Nenhuma matéria-prima encontrada. Cadastre em Produtos marcando “é matéria-prima”.</div>}
        </div>
      )}
    </div>
  )
}
