import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Banknote, QrCode, CreditCard, Nfc, NotebookPen, Ticket, Wallet, Package } from 'lucide-react'
import { ScanBarcode, Trash2, User, Percent, X, Plus, Minus, ShoppingCart, Camera, Landmark, Printer, FileCheck2, CheckCircle2, Smartphone, Loader2, PackagePlus } from 'lucide-react'
import { supabase, q, callFn } from '../lib/supabase'
import { useApp } from '../lib/store'
import { money, parseNum, round2, qtyFmt, onlyDigits, validCPF } from '../lib/format'
import { Modal, MoneyInput, CustomerPicker, Empty, Field, Badge } from '../components/ui'
import { printReceipt } from '../lib/print'
import { PAYMENT_ICONS } from '../lib/format'
const Icons = { Banknote, QrCode, CreditCard, Smartphone, Nfc, NotebookPen, Ticket, Wallet, Package }

const CART_KEY = 'tecnoarte-pdv-cart'
function beep(freq = 880) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.frequency.value = freq; o.connect(g); g.connect(ctx.destination); g.gain.value = 0.08
    o.start(); o.stop(ctx.currentTime + 0.12)
  } catch {}
}

export default function PDV() {
  const { settings, methods, toast, confirm, methodName } = useApp()
  const nav = useNavigate()
  const [session, setSession] = useState(undefined)
  const [cart, setCart] = useState(() => { try { return JSON.parse(localStorage.getItem(CART_KEY)) || [] } catch { return [] } })
  const [customer, setCustomer] = useState(null)
  const [discount, setDiscount] = useState(0)
  const [term, setTerm] = useState('')
  const [results, setResults] = useState([])
  const [sel, setSel] = useState(0)
  const [modal, setModal] = useState(null) // 'pay' | 'customer' | 'discount' | 'open' | 'avulso' | 'camera' | 'done'
  const [lastSale, setLastSale] = useState(null)
  const [selectedRow, setSelectedRow] = useState(null)
  const scanRef = useRef(null)

  const loadSession = useCallback(async () => {
    const { data } = await supabase.from('ta_cash_sessions').select('*').eq('status', 'aberto').maybeSingle()
    setSession(data || null)
    if (!data) setModal('open')
  }, [])
  useEffect(() => { loadSession() }, [loadSession])
  useEffect(() => { localStorage.setItem(CART_KEY, JSON.stringify(cart)) }, [cart])

  const subtotal = useMemo(() => round2(cart.reduce((s, i) => s + i.qty * i.unit_price, 0)), [cart])
  const total = Math.max(round2(subtotal - (Number(discount) || 0)), 0)
  const itemsCount = cart.reduce((s, i) => s + Number(i.qty), 0)

  const focusScan = () => setTimeout(() => scanRef.current?.focus(), 30)

  const addProduct = useCallback((p, qty = 1) => {
    if (p.track_stock && p.type !== 'servico' && Number(p.stock) < qty) toast(`Atenção: estoque de "${p.name}" é ${qtyFmt(p.stock)}`, 'warn')
    setCart((c) => {
      const i = c.findIndex((x) => x.product_id === p.id && p.id && x.unit_price === Number(p.price))
      if (i >= 0) { const n = [...c]; n[i] = { ...n[i], qty: round2(n[i].qty + qty) }; setSelectedRow(i); return n }
      setSelectedRow(c.length)
      return [...c, { key: Math.random().toString(36).slice(2), product_id: p.id, description: p.name, unit_price: Number(p.price), qty, unit: p.unit, barcode: p.barcode }]
    })
    setTerm(''); setResults([]); focusScan(); beep()
  }, [toast])

  // busca/scan: "3*789..." multiplica
  const handleScan = useCallback(async (raw) => {
    let txt = raw.trim(); if (!txt) return
    let qty = 1
    const m = txt.match(/^(\d+(?:[.,]\d+)?)\s*[*xX]\s*(.+)$/)
    if (m) { qty = parseNum(m[1]); txt = m[2].trim() }
    const { data } = await supabase.from('ta_products').select('*').eq('active', true).or(`barcode.eq.${txt},sku.eq.${txt}`).limit(1)
    if (data?.[0]) return addProduct(data[0], qty)
    if (results[sel]) return addProduct(results[sel], qty)
    toast(`Produto "${txt}" não encontrado`, 'bad')
    beep(220)
  }, [results, sel, addProduct, toast])

  useEffect(() => {
    const t = term.replace(/^\d+(?:[.,]\d+)?\s*[*xX]\s*/, '').trim()
    if (t.length < 2 || /^\d{8,}$/.test(t)) { setResults([]); return }
    const h = setTimeout(async () => {
      const { data } = await supabase.from('ta_products').select('*').eq('active', true)
        .or(`name.ilike.%${t}%,sku.ilike.%${t}%,barcode.ilike.${t}%`).order('name').limit(12)
      setResults(data || []); setSel(0)
    }, 160)
    return () => clearTimeout(h)
  }, [term])

  // leitor de código de barras mesmo quando o campo não está focado
  useEffect(() => {
    let buf = '', last = 0
    const h = (e) => {
      const tag = document.activeElement?.tagName
      if (modal || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const now = Date.now()
      if (now - last > 60) buf = ''
      last = now
      if (e.key === 'Enter' && buf.length >= 4) { handleScan(buf); buf = ''; e.preventDefault() }
      else if (e.key.length === 1) buf += e.key
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [modal, handleScan])

  // atalhos de teclado
  useEffect(() => {
    const h = (e) => {
      if (modal && e.key !== 'Escape') return
      const map = {
        F2: () => focusScan(),
        F3: () => setModal('customer'),
        F4: () => setModal('discount'),
        F6: () => cancelSale(),
        F7: () => setModal('avulso'),
        F9: () => openPay(),
        F10: () => openPay(),
      }
      if (map[e.key]) { e.preventDefault(); map[e.key]() }
      if (e.key === 'Delete' && selectedRow != null && document.activeElement !== scanRef.current) removeRow(selectedRow)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })

  function openPay() {
    if (!cart.length) return toast('Adicione itens primeiro', 'warn')
    if (!session) return setModal('open')
    setModal('pay')
  }
  async function cancelSale() {
    if (!cart.length) return
    if (await confirm({ title: 'Cancelar venda atual?', message: 'Todos os itens do carrinho serão removidos.', danger: true, ok: 'Limpar carrinho' })) {
      setCart([]); setCustomer(null); setDiscount(0); focusScan()
    }
  }
  const removeRow = (i) => { setCart((c) => c.filter((_, j) => j !== i)); setSelectedRow(null); focusScan() }
  const updRow = (i, patch) => setCart((c) => c.map((r, j) => j === i ? { ...r, ...patch } : r))

  async function onFinished(sale) {
    setLastSale(sale)
    setCart([]); setCustomer(null); setDiscount(0)
    setModal('done')
  }

  if (session === undefined) return null

  return (
    <>
      <div className="pdv">
        <div className="pdv-left">
          <div className="card pdv-scan">
            <div className="scan-wrap">
              <ScanBarcode size={24} />
              <input ref={scanRef} className="scan-input" autoFocus placeholder="Passe o código de barras ou digite o nome do produto…"
                value={term} onChange={(e) => setTerm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); handleScan(term) }
                  else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)) }
                  else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
                  else if (e.key === 'Escape') { setTerm(''); setResults([]) }
                }} />
              {results.length > 0 && (
                <div className="scan-results">
                  {results.map((p, i) => (
                    <button key={p.id} className={i === sel ? 'sel' : ''} onMouseDown={(e) => { e.preventDefault(); addProduct(p) }}>
                      <div className="thumb">{p.image_url ? <img src={p.image_url} className="thumb" /> : <Icons.Package size={18} />}</div>
                      <div className="grow">
                        <b>{p.name}</b>
                        <div className="muted small">{p.barcode || p.sku || '—'} · {p.type === 'servico' ? 'Serviço' : `Estoque: ${qtyFmt(p.stock)} ${p.unit}`}</div>
                      </div>
                      <b style={{ fontSize: 16 }}>{money(p.price)}</b>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {'BarcodeDetector' in window && <button className="btn lg icon" title="Ler com a câmera" onClick={() => setModal('camera')}><Camera size={20} /></button>}
          </div>

          <div className="card cart">
            {cart.length === 0 ? (
              <Empty icon={ShoppingCart} title="Caixa livre" text="Passe o leitor no código de barras do produto ou digite o nome. Use 3*código para lançar 3 unidades." />
            ) : cart.map((it, i) => (
              <div key={it.key} className="cart-row" style={selectedRow === i ? { background: 'var(--brand-50)' } : undefined} onClick={() => setSelectedRow(i)}>
                <div className="n">{i + 1}</div>
                <div className="grow">
                  <div style={{ fontWeight: 700 }}>{it.description}</div>
                  <div className="row gap-8 small muted">
                    <span>Unit.</span>
                    <input className="input" style={{ height: 26, width: 96, fontSize: 13, padding: '0 6px' }} defaultValue={String(it.unit_price).replace('.', ',')}
                      onBlur={(e) => updRow(i, { unit_price: round2(parseNum(e.target.value)) })}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.target.blur(); focusScan() } }} />
                    {it.barcode && <span className="mono">{it.barcode}</span>}
                  </div>
                </div>
                <div className="qty">
                  <button onClick={() => it.qty > 1 ? updRow(i, { qty: round2(it.qty - 1) }) : removeRow(i)}><Minus size={14} /></button>
                  <input value={it.qty} onChange={(e) => updRow(i, { qty: parseNum(e.target.value) || 0 })} onFocus={(e) => e.target.select()} onKeyDown={(e) => e.key === 'Enter' && focusScan()} />
                  <button onClick={() => updRow(i, { qty: round2(it.qty + 1) })}><Plus size={14} /></button>
                </div>
                <div className="right ctot" style={{ fontWeight: 800, fontSize: 15 }}>{money(it.qty * it.unit_price)}</div>
                <button className="btn ghost sm icon" onClick={(e) => { e.stopPropagation(); removeRow(i) }}><Trash2 size={15} color="var(--bad)" /></button>
              </div>
            ))}
          </div>
        </div>

        <div className="pdv-right">
          <div className="card card-pad">
            <div className="row between">
              <div className="row gap-8"><Landmark size={16} className="muted" /><span className="small muted">Caixa #{session?.id || '—'}</span></div>
              {session ? <Badge tone="ok">Aberto</Badge> : <Badge tone="bad">Fechado</Badge>}
            </div>
            <div className="divider" style={{ margin: '12px 0' }} />
            <button className="btn block" style={{ justifyContent: 'flex-start' }} onClick={() => setModal('customer')}>
              <User size={16} /> {customer ? <b className="grow" style={{ textAlign: 'left' }}>{customer.name}</b> : <span className="grow muted" style={{ textAlign: 'left' }}>Consumidor final</span>} <kbd>F3</kbd>
            </button>
          </div>

          <div className="total-box">
            <div className="row between"><span className="lbl">TOTAL A PAGAR</span><span className="lbl">{qtyFmt(itemsCount)} item(s)</span></div>
            <div className="big">{money(total)}</div>
            <div className="row between small" style={{ opacity: .9, marginTop: 6 }}>
              <span>Subtotal {money(subtotal)}</span>
              {Number(discount) > 0 && <span>Desconto -{money(discount)}</span>}
            </div>
          </div>

          <button className="btn success xl block" disabled={!cart.length} onClick={openPay}>Finalizar venda <kbd style={{ background: 'rgba(255,255,255,.2)', color: '#fff', borderColor: 'transparent' }}>F9</kbd></button>

          <div className="shortcuts">
            <button className="btn" onClick={focusScan}><ScanBarcode size={15} /> Buscar <kbd>F2</kbd></button>
            <button className="btn" onClick={() => setModal('discount')}><Percent size={15} /> Desconto <kbd>F4</kbd></button>
            <button className="btn" onClick={() => setModal('avulso')}><PackagePlus size={15} /> Item avulso <kbd>F7</kbd></button>
            <button className="btn danger" onClick={cancelSale}><X size={15} /> Cancelar <kbd>F6</kbd></button>
            <button className="btn" onClick={() => nav('/caixa')}><Landmark size={15} /> Sangria / Fechar</button>
            <button className="btn" onClick={() => nav('/vendas')}><Printer size={15} /> Reimprimir</button>
          </div>
          <div className="muted small center">Use <kbd>↑</kbd><kbd>↓</kbd> na busca · <kbd>Del</kbd> remove item selecionado</div>
        </div>
      </div>

      {modal === 'open' && <OpenCashModal onClose={() => { setModal(null); if (!session) nav('/') }} onOpened={(s) => { setSession(s); setModal(null); focusScan() }} />}
      {modal === 'customer' && (
        <Modal title="Cliente da venda" onClose={() => { setModal(null); focusScan() }}>
          <CustomerPicker value={customer} onChange={(c) => { setCustomer(c); if (c) { setModal(null); focusScan() } }} />
          <p className="muted small mt-8">Deixe em branco para consumidor final. O CPF na nota é informado na hora de pagar.</p>
        </Modal>
      )}
      {modal === 'discount' && <DiscountModal subtotal={subtotal} value={discount} onClose={() => { setModal(null); focusScan() }} onApply={(v) => { setDiscount(v); setModal(null); focusScan() }} />}
      {modal === 'avulso' && <AvulsoModal onClose={() => { setModal(null); focusScan() }} onAdd={(it) => { addProduct({ id: null, name: it.name, price: it.price }, it.qty); setModal(null) }} />}
      {modal === 'camera' && <CameraModal onClose={() => { setModal(null); focusScan() }} onCode={(c) => { setModal(null); handleScan(c) }} />}
      {modal === 'pay' && (
        <PaymentModal total={total} subtotal={subtotal} discount={discount} cart={cart} customer={customer}
          onClose={() => { setModal(null); focusScan() }} onFinished={onFinished} />
      )}
      {modal === 'done' && lastSale && <DoneModal sale={lastSale} onClose={() => { setModal(null); setLastSale(null); focusScan() }} />}
    </>
  )
}

export function OpenCashModal({ onClose, onOpened }) {
  const { toast } = useApp()
  const [amount, setAmount] = useState(0)
  const [busy, setBusy] = useState(false)
  async function open() {
    setBusy(true)
    try {
      const s = await q(supabase.from('ta_cash_sessions').insert({ opening_amount: amount || 0 }).select().single())
      toast('Caixa aberto!'); onOpened(s)
    } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }
  return (
    <Modal title="Abrir caixa" onClose={onClose} size="sm"
      footer={<><button className="btn" onClick={onClose}>Agora não</button><button className="btn primary" disabled={busy} onClick={open}>Abrir caixa</button></>}>
      <p className="muted" style={{ marginTop: 0 }}>Informe quanto tem de dinheiro na gaveta para troco.</p>
      <MoneyInput label="Fundo de troco" value={amount} onChange={setAmount} autoFocus big onKeyDown={(e) => e.key === 'Enter' && open()} />
    </Modal>
  )
}

function DiscountModal({ subtotal, value, onClose, onApply }) {
  const [mode, setMode] = useState('valor')
  const [v, setV] = useState(value || '')
  const calc = mode === 'valor' ? Number(v) || 0 : round2(subtotal * (Number(v) || 0) / 100)
  return (
    <Modal title="Desconto na venda" onClose={onClose} size="sm"
      footer={<><button className="btn" onClick={() => onApply(0)}>Remover</button><button className="btn primary" onClick={() => onApply(Math.min(calc, subtotal))}>Aplicar</button></>}>
      <div className="seg mb-16"><button className={mode === 'valor' ? 'on' : ''} onClick={() => setMode('valor')}>R$ valor</button><button className={mode === 'pct' ? 'on' : ''} onClick={() => setMode('pct')}>% porcentagem</button></div>
      {mode === 'valor'
        ? <MoneyInput label="Valor do desconto" value={v} onChange={setV} autoFocus big onKeyDown={(e) => e.key === 'Enter' && onApply(Math.min(calc, subtotal))} />
        : <Field label="Porcentagem"><input className="input lg" autoFocus inputMode="decimal" value={v} onChange={(e) => setV(parseNum(e.target.value))} onKeyDown={(e) => e.key === 'Enter' && onApply(Math.min(calc, subtotal))} /></Field>}
      <div className="kv mt-16"><span>Desconto</span><b>{money(calc)}</b></div>
      <div className="kv"><span>Total com desconto</span><b>{money(subtotal - calc)}</b></div>
    </Modal>
  )
}

function AvulsoModal({ onClose, onAdd }) {
  const [f, setF] = useState({ name: '', price: '', qty: 1 })
  const ok = f.name && Number(f.price) > 0
  return (
    <Modal title="Item avulso" onClose={onClose} size="sm"
      footer={<button className="btn primary" disabled={!ok} onClick={() => onAdd(f)}>Adicionar</button>}>
      <div className="col">
        <Field label="Descrição"><input className="input" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ex.: Impressão de foto 10x15" /></Field>
        <div className="grid g2">
          <MoneyInput label="Preço unitário" value={f.price} onChange={(v) => setF({ ...f, price: v })} onKeyDown={(e) => e.key === 'Enter' && ok && onAdd(f)} />
          <Field label="Quantidade"><input className="input" inputMode="decimal" value={f.qty} onChange={(e) => setF({ ...f, qty: parseNum(e.target.value) || 1 })} /></Field>
        </div>
      </div>
    </Modal>
  )
}

function CameraModal({ onClose, onCode }) {
  const vid = useRef(null)
  useEffect(() => {
    let stream, stop = false
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        vid.current.srcObject = stream; await vid.current.play()
        const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'code_128', 'upc_a', 'upc_e', 'qr_code'] })
        while (!stop) {
          const r = await det.detect(vid.current).catch(() => [])
          if (r[0]) { onCode(r[0].rawValue); break }
          await new Promise((res) => setTimeout(res, 200))
        }
      } catch (e) { alert('Não consegui abrir a câmera: ' + e.message); onClose() }
    })()
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()) }
  }, [onClose, onCode])
  return <Modal title="Aponte para o código de barras" onClose={onClose}><video ref={vid} playsInline muted style={{ width: '100%', borderRadius: 12, background: '#000' }} /></Modal>
}

function PaymentModal({ total, subtotal, discount, cart, customer, onClose, onFinished }) {
  const { methods, settings, toast, methodName } = useApp()
  const active = methods.filter((m) => m.active && (m.key !== 'mp_point' || settings.mp_enabled))
  const [payments, setPayments] = useState([])
  const paid = round2(payments.reduce((s, p) => s + Number(p.amount), 0))
  const remaining = Math.max(round2(total - paid), 0)
  const change = Math.max(round2(paid - total), 0)
  const [method, setMethod] = useState('dinheiro')
  const [amount, setAmount] = useState(total)
  const [inst, setInst] = useState(1)
  const [cpf, setCpf] = useState(customer?.doc || '')
  const [busy, setBusy] = useState(false)
  const [mp, setMp] = useState(null) // {order_id, status}
  const amountRef = useRef(null)

  useEffect(() => { setAmount(remaining) }, [remaining])
  useEffect(() => {
    const h = (e) => {
      if (e.target.tagName === 'INPUT' && !e.altKey) return
      const n = parseInt(e.key, 10)
      if (n >= 1 && n <= active.length) { e.preventDefault(); pick(active[n - 1].key) }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })

  function pick(k) { setMethod(k); setInst(1); setTimeout(() => amountRef.current?.querySelector('input')?.focus(), 30) }

  function addPayment() {
    const a = round2(Number(amount) || 0)
    if (a <= 0) return
    if (method !== 'dinheiro' && a > remaining + 0.001) return toast('Só dinheiro pode passar do valor (troco).', 'warn')
    if (method === 'crediario' && !customer) return toast('Fiado precisa de cliente selecionado (F3).', 'warn')
    if (method === 'mp_point') return sendToPoint(a)
    setPayments((p) => [...p, { method, amount: a, installments: inst }])
  }

  async function sendToPoint(a) {
    if (!settings.mp_terminal_id) return toast('Configure a maquininha Mercado Pago em Configurações > Integrações.', 'warn')
    setBusy(true)
    try {
      const r = await callFn('mp-point', { action: 'create', amount: a, terminal_id: settings.mp_terminal_id, description: 'Venda Tecnoarte', installments: inst })
      setMp({ order_id: r.id, status: r.status, amount: a })
      poll(r.id, a)
    } catch (e) { toast('Mercado Pago: ' + e.message, 'bad'); setBusy(false) }
  }
  async function poll(id, a) {
    for (let i = 0; i < 120; i++) {
      await new Promise((r) => setTimeout(r, 2500))
      try {
        const r = await callFn('mp-point', { action: 'get', id })
        setMp((m) => m && { ...m, status: r.status, detail: r.status_detail })
        if (['processed', 'approved', 'accredited'].includes(r.status)) {
          setPayments((p) => [...p, { method: 'mp_point', amount: a, installments: inst, external_id: id, details: { status: r.status, payment_method: r.payment_method } }])
          setMp(null); setBusy(false); toast('Pagamento aprovado na maquininha!'); return
        }
        if (['canceled', 'cancelled', 'failed', 'expired', 'refunded', 'rejected'].includes(r.status)) {
          setMp(null); setBusy(false); toast('Pagamento não aprovado: ' + r.status, 'bad'); return
        }
      } catch { /* continua tentando */ }
    }
    setBusy(false)
  }
  async function cancelPoint() {
    try { await callFn('mp-point', { action: 'cancel', id: mp.order_id }) } catch {}
    setMp(null); setBusy(false)
  }

  async function finish() {
    if (paid + 0.009 < total) return toast(`Falta receber ${money(remaining)}`, 'warn')
    const doc = onlyDigits(cpf)
    if (doc && doc.length === 11 && !validCPF(doc)) return toast('CPF inválido', 'bad')
    setBusy(true)
    try {
      const sale = await q(supabase.rpc('ta_finalize_sale', { p: {
        customer_id: customer?.id || null, customer_doc: doc || null, discount: Number(discount) || 0,
        items: cart.map((i) => ({ product_id: i.product_id, description: i.description, qty: i.qty, unit_price: i.unit_price })),
        payments,
      } }))
      const items = cart.map((i) => ({ ...i, total: round2(i.qty * i.unit_price) }))
      let fiscal = null
      if (settings.fiscal_enabled && settings.fiscal_auto) {
        try { fiscal = await callFn('nfce', { action: 'emit', sale_id: sale.id }) } catch (e) { toast('NFC-e: ' + e.message, 'bad') }
      }
      if (settings.auto_print) printReceipt({ sale, items, payments, customer, settings, methodName, fiscal })
      onFinished({ ...sale, _items: items, _payments: payments, _customer: customer, _fiscal: fiscal })
    } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }

  return (
    <Modal title="Pagamento" size="lg" onClose={busy ? () => {} : onClose}>
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr)' }}>
        <div className="col">
          <div className="pay-grid">
            {active.map((m, i) => {
              const Ic = Icons[PAYMENT_ICONS[m.key]] || Icons.Wallet
              return <button key={m.key} className={`pay-btn ${method === m.key ? 'on' : ''}`} onClick={() => pick(m.key)}><Ic size={22} />{m.name}<span className="k">{i + 1}</span></button>
            })}
          </div>
          <div className="row start gap-8" ref={amountRef}>
            <MoneyInput className="grow" label={`Valor em ${methodName(method)}`} value={amount} onChange={setAmount} big autoFocus
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (remaining <= 0.001 && payments.length) finish(); else addPayment() } }} />
            {['credito', 'crediario', 'mp_point'].includes(method) && (
              <Field label="Parcelas"><select className="input lg" style={{ width: 100 }} value={inst} onChange={(e) => setInst(+e.target.value)}>
                {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}x</option>)}</select></Field>
            )}
          </div>
          {method === 'pix' && settings.pix_key && <div className="alert info">Chave PIX: <b className="mono">{settings.pix_key}</b></div>}
          {method === 'infinitepay' && <div className="alert info">Passe o valor na maquininha InfinitePay e confirme aqui quando aprovar.</div>}
          {mp ? (
            <div className="alert warn" style={{ alignItems: 'center' }}>
              <Loader2 className="spin" size={20} style={{ animation: 'spin 1s linear infinite' }} />
              <div className="grow"><b>Aguardando pagamento na maquininha… {money(mp.amount)}</b><div className="small">Status: {mp.status}</div></div>
              <button className="btn sm danger" onClick={cancelPoint}>Cancelar</button>
            </div>
          ) : (
            <button className="btn primary lg" onClick={addPayment} disabled={busy || remaining <= 0.001}>
              {method === 'mp_point' ? <><Smartphone size={18} /> Enviar para a maquininha</> : <><Plus size={18} /> Adicionar pagamento</>}
            </button>
          )}
          <Field label="CPF/CNPJ na nota (opcional)"><input className="input" value={cpf} onChange={(e) => setCpf(e.target.value)} placeholder="000.000.000-00" /></Field>
        </div>

        <div className="col">
          <div className="card card-pad" style={{ background: 'var(--surface-2)' }}>
            <div className="kv"><span>Subtotal</span><b>{money(subtotal)}</b></div>
            {Number(discount) > 0 && <div className="kv"><span>Desconto</span><b>- {money(discount)}</b></div>}
            <div className="kv"><span style={{ fontWeight: 800 }}>Total</span><b style={{ fontSize: 20 }}>{money(total)}</b></div>
            {payments.map((p, i) => (
              <div className="kv" key={i}><span>{methodName(p.method)}{p.installments > 1 ? ` ${p.installments}x` : ''}
                {p.method !== 'mp_point' && <button className="btn ghost sm icon" onClick={() => setPayments((ps) => ps.filter((_, j) => j !== i))}><X size={13} /></button>}</span><b>{money(p.amount)}</b></div>
            ))}
            <div className="kv"><span>Falta</span><b className={remaining > 0 ? 'money-neg' : ''}>{money(remaining)}</b></div>
            {change > 0 && <div className="kv" style={{ fontSize: 20 }}><b>TROCO</b><b className="money-pos">{money(change)}</b></div>}
          </div>
          <button className="btn success xl block" disabled={busy || remaining > 0.001 || !payments.length} onClick={finish}>
            {busy && !mp ? <span className="spinner" /> : <CheckCircle2 size={22} />} Concluir venda
          </button>
          <div className="muted small center">Teclas <kbd>1</kbd>–<kbd>{active.length}</kbd> escolhem a forma · <kbd>Enter</kbd> adiciona / conclui</div>
        </div>
      </div>
    </Modal>
  )
}

function DoneModal({ sale, onClose }) {
  const { settings, methodName, toast } = useApp()
  const [fiscal, setFiscal] = useState(sale._fiscal)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const h = (e) => { if (e.key === 'Enter') { e.preventDefault(); onClose() } }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  async function emit() {
    setBusy(true)
    try { const f = await callFn('nfce', { action: 'emit', sale_id: sale.id }); setFiscal(f); toast(f.status === 'autorizado' ? 'NFC-e autorizada!' : 'NFC-e: ' + (f.message || f.status), f.status === 'autorizado' ? 'ok' : 'warn') }
    catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }
  return (
    <Modal title="Venda concluída" size="sm" onClose={onClose}
      footer={<button className="btn primary lg block" autoFocus onClick={onClose}>Nova venda (Enter)</button>}>
      <div className="center">
        <CheckCircle2 size={56} color="var(--ok)" />
        <h2 className="mt-8">Venda #{sale.number}</h2>
        <div style={{ fontSize: 30, fontWeight: 800 }}>{money(sale.total)}</div>
        {Number(sale.change_amount) > 0 && <div className="alert ok mt-8" style={{ justifyContent: 'center', fontSize: 18 }}>Troco: <b>{money(sale.change_amount)}</b></div>}
      </div>
      <div className="grid g2 mt-16">
        <button className="btn" onClick={() => printReceipt({ sale, items: sale._items, payments: sale._payments, customer: sale._customer, settings, methodName, fiscal })}><Printer size={16} /> Imprimir cupom</button>
        {settings.fiscal_enabled
          ? <button className="btn" disabled={busy || fiscal?.status === 'autorizado'} onClick={emit}>{busy ? <span className="spinner" /> : <FileCheck2 size={16} />} {fiscal?.status === 'autorizado' ? 'NFC-e emitida' : 'Emitir NFC-e'}</button>
          : <button className="btn" disabled title="Ative em Configurações > Fiscal"><FileCheck2 size={16} /> NFC-e (desativada)</button>}
      </div>
    </Modal>
  )
}
