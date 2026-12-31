import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, BookOpen, Copy, ExternalLink, Globe, ImagePlus, Images, Link2, MessageCircle, Package, Plus, Printer, Store, Trash2 } from 'lucide-react'
import { supabase, q } from '../../lib/supabase'
import { useApp, useLoad } from '../../lib/store'
import { money, dateFmt, qtyFmt } from '../../lib/format'
import { fileSlug } from '../../lib/arte'
import { listGallery, saveToGallery, publishCatalog, unpublishCatalog, catalogLink, isCounter, isLocal } from '../../lib/estudio'
import { DEFAULT_LOGO } from '../../config'
import { Badge, Empty, Input, Loading, Modal, MoneyInput, SearchBox, Textarea } from '../../components/ui'
import CatalogView, { priceText, sectionsOf } from '../../components/CatalogView'
import { printHTML } from '../../lib/print'

const parse = (v) => Number(String(v ?? '').replace(/\./g, (m, k, s) => s.includes(',') ? '' : m).replace(',', '.')) || 0
/** Preenche estoque e encomenda pelo tipo do produto; serviço de balcão (cópia, plastificação…) fica sem os dois */
const withOffer = (i, p) => { const b = isCounter(i); return { ...i, pid: p?.id ?? null, local: b, order: !b, stk: !b && !!p?.track_stock && p.type !== 'servico' } }
const uid = () => Math.random().toString(36).slice(2, 9)
const blank = (st) => ({
  title: 'Catálogo TecnoArte', subtitle: 'Onde a tecnologia encontra a criatividade!', color: '#1d4ed8', logo: DEFAULT_LOGO, cover: '', show_prices: true,
  whatsapp: st.whatsapp || st.phone || '6184836224', instagram: st.instagram || 'TecnoArte2026', hours: 'Segunda a sábado 7h30 às 18h30, domingo 9h às 16h', note: 'Valores sujeitos a alteração. Personalizamos do seu jeito!', items: [],
})

export default function Catalogos() {
  const { settings } = useApp()
  const [edit, setEdit] = useState(null)
  const { data, loading, error, reload } = useLoad(() => q(supabase.from('ta_catalogs').select('*').order('updated_at', { ascending: false })), [])
  if (edit) return <Editor row={edit} onClose={() => { setEdit(null); reload() }} />
  if (loading) return <Loading />
  if (error) return <div className="alert bad">{error}</div>
  return data.length ? (
    <>
      <div className="row end mb-16"><button className="btn primary" onClick={() => setEdit({ data: blank(settings) })}><Plus size={16} /> Novo catálogo</button></div>
      <div className="grid g3">{data.map((c) => (
        <button key={c.id} className="card cat-card" onClick={() => setEdit(c)}>
          <div className="cat-thumb"><img src={DEFAULT_LOGO} alt="" /></div>
          <div className="card-pad"><b>{c.data.title}</b><div className="muted small">{(c.data.items || []).length} itens · {dateFmt(c.updated_at)}</div><div className="mt-8">{c.published_at ? <Badge tone="ok">No ar</Badge> : <Badge>Só na loja</Badge>}</div></div>
        </button>))}</div>
    </>
  ) : <div className="card"><Empty icon={BookOpen} title="Nenhum catálogo ainda" text="Monte com seus produtos e as fotos de mockup, mande o link pelo WhatsApp ou imprima em PDF." action={<button className="btn primary" onClick={() => setEdit({ data: blank(settings) })}><Plus size={16} /> Criar catálogo</button>} /></div>
}

function Editor({ row, onClose }) {
  const { toast, confirm } = useApp()
  const [r, setR] = useState(row)
  const [c, setC] = useState({ ...row.data })
  const [dirty, setDirty] = useState(!row.id)
  const [busy, setBusy] = useState(false)
  const [add, setAdd] = useState(null) // 'produtos' | 'galeria' | {item} | 'capa'
  const set = (p) => { setC((v) => ({ ...v, ...p })); setDirty(true) }
  const items = c.items || []
  const upd = (id, p) => set({ items: items.map((i) => i.id === id ? { ...i, ...p } : i) })
  const move = (k, d) => { const a = [...items], t = k + d; if (t < 0 || t >= a.length) return; [a[k], a[t]] = [a[t], a[k]]; set({ items: a }) }
  // estoque: item ligado a um produto que controla estoque usa o número do sistema; os outros, o digitado aqui
  const { data: prods, reload: reloadProds } = useLoad(() => q(supabase.from('ta_products').select('id,name,type,stock,track_stock').eq('active', true)), [])
  const [sys, setSys] = useState({}) // estoque do sistema editado aqui, ainda não salvo { idProduto: texto }
  const prodOf = (i) => { const p = i.pid && prods?.find((x) => x.id === i.pid); return p && p.track_stock && p.type !== 'servico' ? p : null }
  const stockOf = (i) => { const p = prodOf(i); return p ? (sys[p.id] !== undefined ? parse(sys[p.id]) : Number(p.stock)) : parse(i.stock) }
  useEffect(() => { // itens antigos, de antes do estoque e da encomenda: preenche o mais provável
    if (!prods || !(c.items || []).some((i) => i.order === undefined)) return
    set({ items: c.items.map((i) => i.order === undefined ? withOffer(i, prods.find((p) => p.id === i.pid) || prods.find((p) => p.name === i.name)) : i) })
  }, [prods, c.items]) // eslint-disable-line
  const secs = useMemo(() => [...new Set(items.map((i) => i.section).filter(Boolean))], [items])

  async function save() {
    for (const [id, v] of Object.entries(sys)) { // passa por movimentação, como no cadastro do produto
      if (String(v).trim() === '') continue
      const now = await q(supabase.from('ta_products').select('stock').eq('id', id).single()), diff = +(parse(v) - Number(now.stock)).toFixed(3)
      if (diff) await q(supabase.from('ta_stock_movements').insert({ product_id: Number(id), type: 'ajuste', qty: diff, reason: 'Ajuste no catálogo' }))
    }
    if (Object.keys(sys).length) { setSys({}); reloadProds() }
    const s = r.id ? await q(supabase.from('ta_catalogs').update({ data: c, updated_at: new Date().toISOString() }).eq('id', r.id).select().single()) : await q(supabase.from('ta_catalogs').insert({ data: c }).select().single())
    setR(s); setDirty(false); return s
  }
  const run = (fn) => async () => { setBusy(true); try { await fn() } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) } }
  const publish = run(async () => {
    if (!items.length) { toast('Coloque pelo menos um item', 'warn'); return }
    const stocks = Object.fromEntries(items.map((i) => [i.id, stockOf(i)]))
    let s = await save(); const slug = s.slug || `${fileSlug(c.title)}-${uid().slice(0, 4)}`
    // só vai para o arquivo público o que o cliente vê; com preço escondido, o preço nem é enviado
    await publishCatalog(slug, { ...c, items: items.map(({ id, name, desc, price, from, image, section, stk, order, ...i }) => { const local = isLocal({ name, section, stk, order, local: i.local }); return { id, name, desc, from, image, section, local, stk: !local && !!stk, stock: !local && stk ? stocks[id] : null, order: !local && !!order, price: c.show_prices ? price : null } }) })
    s = await q(supabase.from('ta_catalogs').update({ slug, published_at: new Date().toISOString() }).eq('id', s.id).select().single()); setR(s); toast('Catálogo no ar!')
  })
  const link = r.published_at && r.slug ? catalogLink(r.slug) : null

  return (
    <>
      <div className="row wrap between mb-16">
        <button className="btn" onClick={async () => { if (!dirty || await confirm({ message: 'Sair sem salvar as mudanças?', ok: 'Sair' })) onClose() }}>← Catálogos</button>
        <div className="row wrap gap-8">
          {r.id && <button className="btn danger icon" title="Apagar" aria-label="Apagar catálogo" onClick={async () => { if (await confirm({ message: 'Apagar este catálogo? O link para de funcionar e não dá para desfazer.', danger: true, ok: 'Apagar' })) run(async () => { if (r.slug) await unpublishCatalog(r.slug); await q(supabase.from('ta_catalogs').delete().eq('id', r.id)); onClose() })() }}><Trash2 size={16} /></button>}
          <button className="btn" onClick={() => printCatalog(c)}><Printer size={16} /> Imprimir / PDF</button>
          <button className="btn" disabled={busy || !dirty} onClick={run(async () => { await save(); toast('Catálogo salvo') })}>Salvar</button>
          <button className="btn success" disabled={busy} onClick={publish}><Globe size={16} /> {link ? 'Atualizar o link' : 'Publicar link'}</button>
        </div>
      </div>
      {link && <div className="alert ok mb-16"><div className="row wrap gap-8"><Link2 size={16} /><b className="grow" style={{ overflowWrap: 'anywhere' }}>{link}</b>
        <button className="btn sm" onClick={() => navigator.clipboard.writeText(link).then(() => toast('Link copiado'), () => toast('Não consegui copiar. Selecione o link e copie.', 'warn'))}><Copy size={14} /> Copiar</button>
        <a className="btn sm" href={link} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Ver</a>
        <a className="btn sm" href={`https://wa.me/?text=${encodeURIComponent(`Olha o nosso catálogo: ${link}`)}`} target="_blank" rel="noreferrer"><MessageCircle size={14} /> WhatsApp</a>
        <button className="btn sm" disabled={busy} onClick={run(async () => { await unpublishCatalog(r.slug); setR(await q(supabase.from('ta_catalogs').update({ published_at: null }).eq('id', r.id).select().single())); toast('O link saiu do ar') })}>Tirar do ar</button></div>
        {dirty && <div className="small mt-8">Você mudou o catálogo. O cliente só vê depois de “Atualizar o link”.</div>}</div>}
      <div className="studio">
        <div className="col">
          <div className="card card-pad col">
            <Input label="Título" value={c.title} onChange={(e) => set({ title: e.target.value })} />
            <Input label="Frase" value={c.subtitle} onChange={(e) => set({ subtitle: e.target.value })} />
            <div className="grid g2"><Input label="WhatsApp dos pedidos (com DDD)" value={c.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} /><Input label="Instagram" value={c.instagram} onChange={(e) => set({ instagram: e.target.value })} /></div>
            <Input label="Horário" value={c.hours} onChange={(e) => set({ hours: e.target.value })} />
            <Input label="Recado no final" value={c.note} onChange={(e) => set({ note: e.target.value })} />
            <div className="row wrap"><label className="row gap-8 small b">Cor <input type="color" className="color" value={c.color} onChange={(e) => set({ color: e.target.value })} /></label>
              <label className="check"><input type="checkbox" checked={c.show_prices} onChange={(e) => set({ show_prices: e.target.checked })} /> Mostrar preços</label>
              <button className="btn sm" onClick={() => setAdd('capa')}><Images size={14} /> {c.cover ? 'Trocar capa' : 'Foto de capa'}</button>{c.cover && <button className="btn sm ghost" onClick={() => set({ cover: '' })}>Tirar capa</button>}</div>
          </div>
          <div className="card card-pad col">
            <div className="row wrap gap-8"><h3 style={{ flex: "1 0 100%" }}>Itens ({items.length})</h3>
              <button className="btn sm primary" onClick={() => setAdd('produtos')}><Package size={14} /> Dos produtos</button>
              <button className="btn sm" onClick={() => setAdd('galeria')}><Images size={14} /> Da galeria</button>
              <button className="btn sm" onClick={() => set({ items: [...items, { id: uid(), name: 'Novo item', desc: '', price: '', section: secs.at(-1) || '', image: '', stk: false, order: true }] })}><Plus size={14} /> Em branco</button>
              <button className="btn sm" onClick={() => set({ items: [...items, { id: uid(), name: 'Novo serviço', desc: '', price: '', section: items.filter(isLocal).at(-1)?.section || '', image: '', local: true, stk: false, order: false }] })}><Store size={14} /> Serviço na loja</button></div>
            <datalist id="cat-secs">{secs.map((s) => <option key={s} value={s} />)}</datalist>
            {items.map((i, k) => (
              <div key={i.id} className="cat-item">
                <button className="cat-pic" onClick={() => setAdd({ item: i.id })} title="Trocar foto">{i.image ? <img src={i.image} alt="" /> : <ImagePlus size={20} />}</button>
                <div className="col gap-8 grow">
                  <input className="input" value={i.name} aria-label="Nome" onChange={(e) => upd(i.id, { name: e.target.value })} />
                  <Textarea value={i.desc} aria-label="Descrição" placeholder="Descrição (tamanho, material, prazo…)" style={{ minHeight: 54 }} onChange={(e) => upd(i.id, { desc: e.target.value })} />
                  <div className="row wrap gap-8"><MoneyInput value={i.price} onChange={(v) => upd(i.id, { price: v })} className="cat-pr" /><label className="check small"><input type="checkbox" checked={!!i.from} onChange={(e) => upd(i.id, { from: e.target.checked })} /> a partir de</label>
                    <input className="input" list="cat-secs" style={{ flex: 1, minWidth: 130 }} placeholder="Seção (ex.: Canecas)" aria-label="Seção" value={i.section || ''} onChange={(e) => upd(i.id, { section: e.target.value })} /></div>
                  <div className="row wrap gap-8" style={{ minHeight: 40 }}>
                    <label className="check small"><input type="checkbox" checked={isLocal(i)} onChange={(e) => upd(i.id, e.target.checked ? { local: true, order: false, stk: false } : { local: false, order: true })} /> Só na loja (o cliente só vê o valor)</label>
                    {!isLocal(i) && <><label className="check small"><input type="checkbox" checked={!!i.order} onChange={(e) => upd(i.id, { order: e.target.checked })} /> Aceita encomenda</label>
                    <label className="check small"><input type="checkbox" checked={!!i.stk} onChange={(e) => upd(i.id, { stk: e.target.checked })} /> Tem pronto, no estoque</label></>}
                    {i.stk && <input className="input" inputMode="decimal" style={{ width: 80 }} aria-label={`Estoque de ${i.name}`} placeholder="Qtd." value={prodOf(i) ? sys[i.pid] ?? qtyFmt(prodOf(i).stock) : i.stock ?? ''} onChange={(e) => { if (prodOf(i)) { setSys({ ...sys, [i.pid]: e.target.value }); setDirty(true) } else upd(i.id, { stock: e.target.value }) }} />}
                    {i.stk && <span className="muted small">{prodOf(i) ? 'Estoque do sistema: baixa sozinho quando você vende no caixa.' : 'Este número não baixa sozinho. Mude aqui quando vender.'}</span>}
                  </div>
                </div>
                <div className="col gap-4"><button className="btn sm icon" aria-label="Subir" disabled={!k} onClick={() => move(k, -1)}><ArrowUp size={14} /></button><button className="btn sm icon" aria-label="Descer" disabled={k === items.length - 1} onClick={() => move(k, 1)}><ArrowDown size={14} /></button><button className="btn sm icon danger" aria-label="Tirar" onClick={() => set({ items: items.filter((x) => x.id !== i.id) })}><Trash2 size={14} /></button></div>
              </div>))}
            {!items.length && <p className="muted" style={{ margin: 0 }}>Comece trazendo seus produtos ou as fotos da galeria.</p>}
          </div>
        </div>
        <div className="card cat-preview"><CatalogView c={{ ...c, items: items.map((i) => ({ ...i, stock: stockOf(i) })) }} /></div>
      </div>
      {add === 'produtos' && <PickProducts onClose={() => setAdd(null)} onAdd={(ps) => { set({ items: [...items, ...ps.map((p) => withOffer({ id: uid(), name: p.name, desc: p.description || '', price: Number(p.price) || '', image: p.image_url || '', section: p.cat || '' }, p))] }); setAdd(null) }} />}
      {(add === 'galeria' || add === 'capa' || add?.item) && <PickPhoto many={add === 'galeria'} onClose={() => setAdd(null)} onPick={(g) => {
        if (add === 'capa') set({ cover: g[0].url }); else if (add?.item) upd(add.item, { image: g[0].url })
        else set({ items: [...items, ...g.map((x) => ({ id: uid(), name: x.name.replace(/^./, (l) => l.toUpperCase()), desc: '', price: '', image: x.url, section: '', stk: false, order: true }))] })
        setAdd(null)
      }} />}
    </>
  )
}

function PickProducts({ onClose, onAdd }) {
  const { categories } = useApp()
  const [term, setTerm] = useState(''), [sel, setSel] = useState([])
  const { data } = useLoad(async () => (await q(supabase.from('ta_products').select('id,name,description,price,image_url,category_id,type,stock,track_stock').eq('active', true).neq('type', 'materia_prima').order('name'))).map((p) => ({ ...p, cat: categories.find((x) => x.id === p.category_id)?.name })), [])
  const list = (data || []).filter((p) => p.name.toLowerCase().includes(term.toLowerCase()))
  return <Modal title="Escolha os produtos" onClose={onClose} footer={<button className="btn primary" disabled={!sel.length} onClick={() => onAdd(data.filter((p) => sel.includes(p.id)))}>Colocar {sel.length || ''} no catálogo</button>}>
    <SearchBox value={term} onChange={setTerm} autoFocus />
    <div className="pick-list mt-8">{list.map((p) => <label key={p.id} className="check"><input type="checkbox" checked={sel.includes(p.id)} onChange={() => setSel(sel.includes(p.id) ? sel.filter((x) => x !== p.id) : [...sel, p.id])} />{p.image_url ? <img src={p.image_url} className="thumb" alt="" /> : <span className="thumb"><Package size={16} /></span>}<span className="grow">{p.name}<br /><span className="muted small">{p.cat || 'Sem categoria'} · {money(p.price)}</span></span></label>)}</div>
  </Modal>
}

export function PickPhoto({ many, onClose, onPick }) {
  const { toast } = useApp()
  const [sel, setSel] = useState([])
  const { data, loading, reload } = useLoad(listGallery, [])
  return <Modal title={many ? 'Escolha as fotos' : 'Escolha a foto'} size="lg" onClose={onClose} footer={many && <button className="btn primary" disabled={!sel.length} onClick={() => onPick(sel)}>Colocar {sel.length || ''} no catálogo</button>}>
    <label className="btn sm mb-16"><ImagePlus size={14} /> Enviar do computador<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { await saveToGallery(f, f.name.replace(/\.\w+$/, '')); reload() } catch (er) { toast(er.message, 'bad') } }} /></label>
    {loading ? <Loading /> : !data?.length ? <Empty icon={Images} title="Galeria vazia" text="Salve um mockup na galeria ou envie uma foto." /> :
      <div className="gal">{data.map((g) => { const on = sel.some((s) => s.path === g.path); return <button key={g.path} className={on ? 'on' : ''} onClick={() => many ? setSel(on ? sel.filter((s) => s.path !== g.path) : [...sel, g]) : onPick([g])}><img src={g.url} alt={g.name} loading="lazy" /></button> })}</div>}
  </Modal>
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (x) => `&#${x.charCodeAt(0)};`)
function printCatalog(c) {
  const col = /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#1d4ed8'
  printHTML(`<style>
    @page{size:A4;margin:12mm} *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact} body{font:12px/1.4 'Segoe UI',Arial,sans-serif;color:#0f172a;margin:0}
    .h{background:${col};color:#fff;border-radius:6mm;padding:9mm;text-align:center;margin-bottom:7mm}.h img.l{max-height:26mm;max-width:80mm}.h img.c{width:100%;height:70mm;object-fit:cover;border-radius:4mm;margin-bottom:5mm}.h h1{font-size:26px;margin:3mm 0 1mm}.h p{margin:0;font-size:14px}
    h2{color:${col};font-size:18px;border-bottom:.6mm solid ${col};padding-bottom:1.5mm;margin:6mm 0 4mm;break-after:avoid}
    .g{display:grid;grid-template-columns:repeat(3,1fr);gap:5mm}.i{break-inside:avoid;border:.3mm solid #dfe4ee;border-radius:3mm;overflow:hidden}.i img,.i .n{width:100%;aspect-ratio:1;object-fit:cover;display:block;background:#eef2fb}.i div.t{padding:3mm}.i b{font-size:13px}.i p{margin:1mm 0;color:#4b5568;font-size:11px;white-space:pre-line}.pr{color:${col};font-weight:800;font-size:15px;margin-top:1mm}
    .sv{display:flex;justify-content:space-between;gap:6mm;padding:2mm 0;border-bottom:.2mm solid #dfe4ee;font-size:13px;break-inside:avoid}.sv b{white-space:nowrap}.sv small{display:block;color:#4b5568}h3{font-size:14px;margin:4mm 0 1mm;break-after:avoid}
    .f{margin-top:8mm;text-align:center;color:#4b5568;break-inside:avoid}.f b{color:#0f172a}
  </style><div class="h">${c.cover ? `<img class="c" src="${esc(c.cover)}">` : ''}${c.logo ? `<img class="l" src="${esc(c.logo)}">` : ''}<h1>${esc(c.title)}</h1><p>${esc(c.subtitle)}</p></div>
  ${sectionsOf(c).map(([s, it]) => `${s ? `<h2>${esc(s)}</h2>` : ''}<div class="g">${it.map((i) => `<div class="i">${i.image ? `<img src="${esc(i.image)}">` : '<div class="n"></div>'}<div class="t"><b>${esc(i.name)}</b><p>${esc(i.desc)}</p><div class="pr">${esc(priceText(c, i))}</div></div></div>`).join('')}</div>`).join('')}
  ${sectionsOf(c, true).length ? `<h2>Serviços na loja</h2><p>Feitos na hora, somente no local.</p>${sectionsOf(c, true).map(([s, it]) => `${s ? `<h3>${esc(s)}</h3>` : ''}${it.map((i) => `<div class="sv"><span>${esc(i.name)}${i.desc ? `<small>${esc(i.desc)}</small>` : ''}</span><b>${esc(priceText(c, i))}</b></div>`).join('')}`).join('')}` : ''}
  <div class="f"><p>${esc(c.note)}</p><b>${c.whatsapp ? `WhatsApp ${esc(c.whatsapp)}` : ''}${c.instagram ? ` · @${esc(c.instagram.replace('@', ''))}` : ''}</b><p>${esc(c.hours)}</p></div>`, { title: esc(c.title) })
}
