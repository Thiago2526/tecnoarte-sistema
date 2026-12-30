import { MessageCircle, AtSign, Clock } from 'lucide-react'
import { money, whatsappLink } from '../lib/format'

export const sectionsOf = (c) => { const m = new Map(); for (const i of c.items || []) { const k = i.section || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(i) } return [...m] }
export const priceText = (c, i) => !c.show_prices || i.price === '' || i.price == null || !(Number(i.price) > 0) ? 'Sob consulta' : `${i.from ? 'a partir de ' : ''}${money(i.price)}`
const safeUrl = (u) => /^(https:|data:image\/)/.test(u || '') ? u : null

/** O catálogo como o cliente vê (na prévia e no link público) */
export default function CatalogView({ c }) {
  const order = (i) => whatsappLink(c.whatsapp, i ? `Olá! Vi no catálogo e tenho interesse em: *${i.name}*. Pode me passar mais detalhes?` : 'Olá! Vi o catálogo de vocês e gostaria de fazer um pedido.')
  return (
    <div className="cat" style={{ '--cat': /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#1d4ed8' }}>
      <header className={safeUrl(c.cover) ? 'cat-head with-cover' : 'cat-head'}>
        {safeUrl(c.cover) && <img className="cat-cover" src={safeUrl(c.cover)} alt="" />}
        <div className="cat-head-in">
          {safeUrl(c.logo) && <img className="cat-logo" src={safeUrl(c.logo)} alt={c.store || 'TecnoArte'} />}
          <h1>{c.title}</h1>
          {c.subtitle && <p>{c.subtitle}</p>}
          {c.whatsapp && <a className="cat-btn" href={order()} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Pedir pelo WhatsApp</a>}
        </div>
      </header>
      <div className="cat-body">
        {sectionsOf(c).map(([s, items]) => (
          <section key={s}>
            {s && <h2>{s}</h2>}
            <div className="cat-grid">{items.map((i) => (
              <article key={i.id}>
                {safeUrl(i.image) ? <img src={safeUrl(i.image)} alt={i.name} loading="lazy" /> : <div className="cat-noimg">{(i.name || '?')[0]}</div>}
                <div className="cat-info">
                  <h3>{i.name}</h3>
                  {i.desc && <p>{i.desc}</p>}
                  <div className="cat-price">{priceText(c, i)}</div>
                  {c.whatsapp && <a href={order(i)} target="_blank" rel="noreferrer">Quero este</a>}
                </div>
              </article>
            ))}</div>
          </section>
        ))}
      </div>
      <footer className="cat-foot">
        {c.note && <p>{c.note}</p>}
        <div>{c.instagram && <a href={`https://instagram.com/${encodeURIComponent(c.instagram.replace('@', ''))}`} target="_blank" rel="noreferrer"><AtSign size={16} />{c.instagram.replace('@', '')}</a>}{c.hours && <span><Clock size={16} /> {c.hours}</span>}</div>
      </footer>
    </div>
  )
}
