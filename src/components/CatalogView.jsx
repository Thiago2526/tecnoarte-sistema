import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MessageCircle, AtSign, Clock, Minus, Plus, ShoppingCart, Store, Trash2, X } from 'lucide-react'
import { money, whatsappLink } from '../lib/format'
import { isLocal } from '../lib/estudio'

/** Itens por seção. local = true traz só os serviços feitos na loja; false, só o que dá para pedir */
export const sectionsOf = (c, local = false) => { const m = new Map(); for (const i of c.items || []) { if (isLocal(i) !== local) continue; const k = i.section || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(i) } return [...m] }
export const priceText = (c, i) => !c.show_prices || i.price === '' || i.price == null || !(Number(i.price) > 0) ? 'Sob consulta' : `${i.from ? 'a partir de ' : ''}${money(i.price)}`
const safeUrl = (u) => /^(https:|data:image\/)/.test(u || '') ? u : null

const priced = (c, i) => c.show_prices && Number(i.price) > 0

/** Como o item pode ser pedido. stock = null quando não mostra estoque; order = aceita encomenda */
const offer = (i) => ({ stock: i.stk ? Math.max(0, Math.floor(Number(i.stock) || 0)) : null, order: !!i.order })
const E = '~e' // no carrinho, "id" é pronta entrega/balcão e "id~e" é encomenda

/** Carrinho do cliente: fica guardado no aparelho dele (cartKey), some só quando ele esvazia */
function useCart(key) {
  const [cart, setCart] = useState(() => { try { const v = key && JSON.parse(localStorage.getItem('carrinho-' + key)); return v && typeof v === 'object' && v.q ? v : { q: {}, n: {} } } catch { return { q: {}, n: {} } } })
  useEffect(() => { if (key) try { localStorage.setItem('carrinho-' + key, JSON.stringify(cart)) } catch { /* sem armazenamento */ } }, [cart, key])
  return [cart, setCart]
}

/** Texto do pedido que vai para o WhatsApp */
export function orderText(c, lines, { name, obs } = {}) {
  const one = (l) => [`*${l.q}x* ${l.i.name}${priced(c, l.i) ? ` - ${l.i.from ? 'a partir de ' : ''}${money(l.i.price * l.q)}` : ' - a combinar'}`, ...(l.n?.trim() ? [`   _${l.n.trim().replace(/\s+/g, ' ')}_`] : [])]
  const groups = [['pronta', '*PRONTA ENTREGA*'], ['encomenda', '*ENCOMENDA*'], ['balcao', '*OUTROS*']].map(([k, t]) => [t, lines.filter((l) => l.kind === k)]).filter(([, ls]) => ls.length)
  const titled = !(groups.length === 1 && groups[0][0] === '*OUTROS*')
  const known = lines.filter((l) => priced(c, l.i)), total = known.reduce((t, l) => t + l.i.price * l.q, 0)
  const loose = lines.length > known.length || known.some((l) => l.i.from)
  return [
    `Olá! Quero fazer este pedido do *${c.title}*:`,
    ...groups.flatMap(([t, ls]) => ['', ...(titled ? [t] : []), ...ls.flatMap(one)]),
    ...(total > 0 ? ['', `*Total${loose ? ' estimado' : ''}: ${money(total)}*${lines.length > known.length ? ' + itens a combinar' : ''}`] : []),
    ...(obs?.trim() ? ['', `Observação: ${obs.trim()}`] : []),
    ...(name?.trim() ? ['', `Nome: ${name.trim()}`] : []),
  ].join('\n')
}

/** Selo de disponibilidade e botões do item */
function Buy({ i, on, inCart, setQ }) {
  const o = offer(i), ready = inCart(i.id), enc = inCart(i.id + E), canReady = o.stock == null ? !o.order : o.stock > 0
  return <>
    {o.stock > 0 && <span className="cat-tag ok">Pronta entrega: {o.stock} {o.stock === 1 ? 'disponível' : 'disponíveis'}</span>}
    {!canReady && o.order && <span className="cat-tag">Sob encomenda</span>}
    {o.stock === 0 && !o.order && <span className="cat-tag off">Esgotado</span>}
    {on && canReady && (ready ? <Qty q={ready.q} max={o.stock} set={(q) => setQ(i.id, q)} name={i.name} /> : <button className="cat-add" onClick={() => setQ(i.id, 1)}><Plus size={17} /> Adicionar</button>)}
    {on && o.order && (enc ? <div className="cat-enc">{canReady && <small>Encomenda</small>}<Qty q={enc.q} set={(q) => setQ(i.id + E, q)} name={`${i.name} (encomenda)`} /></div> : <button className={canReady ? 'cat-add line' : 'cat-add'} onClick={() => setQ(i.id + E, 1)}>{canReady ? 'Fazer encomenda' : <><Plus size={17} /> Encomendar</>}</button>)}
  </>
}

function Qty({ q, set, name, max }) {
  return <div className="cat-qty"><button onClick={() => set(q - 1)} aria-label={`Tirar um ${name}`}>{q === 1 ? <Trash2 size={17} /> : <Minus size={17} />}</button><b aria-live="polite">{q}</b><button onClick={() => set(q + 1)} disabled={max != null && q >= max} aria-label={`Mais um ${name}`}><Plus size={17} /></button></div>
}

/** O catálogo como o cliente vê (na prévia e no link público) */
export default function CatalogView({ c, cartKey }) {
  const [cart, setCart] = useCart(cartKey)
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  const lines = (c.items || []).filter((i) => !isLocal(i)).flatMap((i) => {
    const o = offer(i), out = [], ready = o.stock == null ? cart.q[i.id] || 0 : Math.min(o.stock, cart.q[i.id] || 0)
    if (ready > 0 && !(o.stock == null && o.order)) out.push({ key: i.id, i, q: ready, max: o.stock, kind: o.stock == null ? 'balcao' : 'pronta', n: cart.n?.[i.id] || '' })
    if (o.order && cart.q[i.id + E] > 0) out.push({ key: i.id + E, i, q: cart.q[i.id + E], kind: 'encomenda', n: cart.n?.[i.id + E] || '' })
    return out
  })
  const inCart = (k) => lines.find((l) => l.key === k)
  const count = lines.reduce((t, l) => t + l.q, 0), total = lines.reduce((t, l) => t + (priced(c, l.i) ? l.i.price * l.q : 0), 0)
  const loose = lines.some((l) => !priced(c, l.i)), from = lines.some((l) => priced(c, l.i) && l.i.from)
  const setQ = (id, q) => { setSent(false); setCart((v) => { const n = { ...v.q }; if (q > 0) n[id] = Math.min(999, q); else delete n[id]; return { ...v, q: n } }) }
  const color = /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#1d4ed8'
  useEffect(() => {
    if (!open) return
    const esc = (e) => e.key === 'Escape' && setOpen(false), old = document.body.style.overflow
    document.body.style.overflow = 'hidden'; window.addEventListener('keydown', esc)
    return () => { document.body.style.overflow = old; window.removeEventListener('keydown', esc) }
  }, [open])
  const localRef = useRef(null), here = sectionsOf(c, true), forSale = sectionsOf(c)
  const talk = whatsappLink(c.whatsapp, 'Olá! Vi o catálogo de vocês e queria tirar uma dúvida.')
  return (
    <div className="cat" style={{ '--cat': color }}>
      <header className={safeUrl(c.cover) ? 'cat-head with-cover' : 'cat-head'}>
        {safeUrl(c.cover) && <img className="cat-cover" src={safeUrl(c.cover)} alt="" />}
        <div className="cat-head-in">
          {safeUrl(c.logo) && <img className="cat-logo" src={safeUrl(c.logo)} alt={c.store || 'TecnoArte'} />}
          <h1>{c.title}</h1>
          {c.subtitle && <p>{c.subtitle}</p>}
          {c.whatsapp && <a className="cat-btn" href={talk} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Tirar dúvida no WhatsApp</a>}
        </div>
      </header>
      <div className="cat-body">
        {here.length > 0 && forSale.length > 0 && <button className="cat-jump" onClick={() => localRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })}><Store size={18} /> Ver preços dos serviços na loja</button>}
        {forSale.map(([s, items]) => (
          <section key={s}>
            {s && <h2>{s}</h2>}
            <div className="cat-grid">{items.map((i) => (
              <article key={i.id}>
                {safeUrl(i.image) ? <img src={safeUrl(i.image)} alt={i.name} loading="lazy" /> : <div className="cat-noimg">{(i.name || '?')[0]}</div>}
                <div className="cat-info">
                  <h3>{i.name}</h3>
                  {i.desc && <p>{i.desc}</p>}
                  <div className="cat-price">{priceText(c, i)}</div>
                  <Buy i={i} on={!!c.whatsapp} inCart={inCart} setQ={setQ} />
                </div>
              </article>
            ))}</div>
          </section>
        ))}
        {here.length > 0 && <section className="cat-local" ref={localRef}>
          <h2><Store size={22} /> Serviços na loja</h2>
          <p>Feitos na hora, somente no local. É só vir até a loja!{c.hours && <><br /><Clock size={15} /> {c.hours}</>}</p>
          {here.map(([s, items]) => <div key={s} className="cat-table">{s && <h3>{s}</h3>}<ul>{items.map((i) => <li key={i.id}><span>{i.name}{i.desc && <small>{i.desc}</small>}</span><b>{priceText(c, i)}</b></li>)}</ul></div>)}
        </section>}
      </div>
      <footer className="cat-foot">
        {c.note && <p>{c.note}</p>}
        <div>{c.instagram && <a href={`https://instagram.com/${encodeURIComponent(c.instagram.replace('@', ''))}`} target="_blank" rel="noreferrer"><AtSign size={16} />{c.instagram.replace('@', '')}</a>}{c.hours && <span><Clock size={16} /> {c.hours}</span>}</div>
      </footer>
      {c.whatsapp && count > 0 && <div className="cat-bar"><button onClick={() => setOpen(true)}><ShoppingCart size={20} /><span>Ver carrinho ({count})</span>{total > 0 && <b>{money(total)}</b>}</button></div>}
      {open && createPortal(
        <div className="cat-over" style={{ '--cat': color }} onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="cat-sheet" role="dialog" aria-modal="true" aria-label="Seu carrinho">
            <div className="cat-sheet-head"><b>Seu carrinho</b>{lines.length > 0 && <button className="cat-clear" onClick={() => { setCart({ ...cart, q: {}, n: {}, obs: '' }); setSent(false) }}>Esvaziar</button>}<button className="cat-x" onClick={() => setOpen(false)} aria-label="Fechar"><X size={22} /></button></div>
            <div className="cat-lines">
              {!lines.length && <p className="cat-empty">Seu carrinho está vazio.</p>}
              {lines.map((l) => (
                <div key={l.key} className="cat-line">
                  {safeUrl(l.i.image) ? <img src={safeUrl(l.i.image)} alt="" /> : <span className="cat-noimg">{(l.i.name || '?')[0]}</span>}
                  <div>
                    <strong>{l.i.name}</strong>
                    {l.kind !== 'balcao' && <div><span className={l.kind === 'pronta' ? 'cat-tag ok' : 'cat-tag'}>{l.kind === 'pronta' ? 'Pronta entrega' : 'Encomenda'}</span></div>}
                    <div className="cat-line-row"><Qty q={l.q} max={l.max} set={(q) => setQ(l.key, q)} name={l.i.name} /><span>{priced(c, l.i) ? money(l.i.price * l.q) : 'a combinar'}</span></div>
                    {l.kind === 'pronta' && l.q >= l.max && <p className="cat-hint">{l.max === 1 ? 'É o último pronto.' : `São os ${l.max} que temos prontos.`}{l.i.order && !inCart(l.i.id + E) && <button onClick={() => setQ(l.i.id + E, 1)}>Encomendar mais</button>}</p>}
                    {l.kind !== 'pronta' && <input value={l.n} maxLength={200} placeholder={l.kind === 'encomenda' ? 'Como você quer? Nome, cor, tema…' : 'Detalhes (opcional)'} aria-label={`Detalhes de ${l.i.name}`} onChange={(e) => setCart({ ...cart, n: { ...cart.n, [l.key]: e.target.value } })} />}
                  </div>
                </div>))}
              {lines.length > 0 && <>
                <input value={cart.name || ''} maxLength={80} placeholder="Seu nome" aria-label="Seu nome" autoComplete="name" onChange={(e) => setCart({ ...cart, name: e.target.value })} />
                <textarea value={cart.obs || ''} maxLength={400} rows={2} placeholder="Alguma observação? Data que precisa, entrega…" aria-label="Observação" onChange={(e) => setCart({ ...cart, obs: e.target.value })} />
              </>}
            </div>
            <div className="cat-sheet-foot">
              {total > 0 && <div className="cat-total"><span>{loose || from ? 'Total estimado' : 'Total'}</span><b>{money(total)}{loose && <small> + itens a combinar</small>}</b></div>}
              {lines.length > 0 && <a className="cat-send" href={whatsappLink(c.whatsapp, orderText(c, lines, cart))} target="_blank" rel="noreferrer" onClick={() => setSent(true)}><MessageCircle size={20} /> Enviar pedido no WhatsApp</a>}
              {sent && lines.length > 0 ? <p>Já enviou a mensagem? Pode tocar em “Esvaziar”.</p> : <button className="cat-more" onClick={() => setOpen(false)}>Continuar escolhendo</button>}
            </div>
          </div>
        </div>, document.body)}
    </div>
  )
}
