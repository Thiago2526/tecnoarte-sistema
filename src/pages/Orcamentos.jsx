import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { FileText, Plus, Printer, MessageCircle, CheckCircle2, Trash2, Copy, XCircle, Hammer, ImagePlus, Download, Eye, Droplets } from 'lucide-react'
import { supabase, q, uploadBlob, uploadPrivate, privateUrl } from '../lib/supabase'
import { makePreview } from '../lib/watermark'
import { useApp, useLoad } from '../lib/store'
import { money, dateFmt, todayISO, parseNum, round2, whatsappLink, daysUntil } from '../lib/format'
import { Badge, Empty, Loading, Modal, SearchBox, Input, Textarea, MoneyInput, CustomerPicker, ProductSearch, Field, Select, Stat } from '../components/ui'
import { QUOTE_STATUS, SERVICE_TYPES } from '../lib/constants'
import { printQuote } from '../lib/print'

export default function Orcamentos() {
  const [sp, setSp] = useSearchParams()
  const [term, setTerm] = useState('')
  const [status, setStatus] = useState('abertos')
  const [edit, setEdit] = useState(sp.get('novo') ? {} : null)
  const { data, loading, reload } = useLoad(async () => q(supabase.from('ta_quotes').select('*').order('created_at', { ascending: false }).limit(1000)), [])
  useEffect(() => { if (sp.get('novo')) setSp({}, { replace: true }) }, []) // eslint-disable-line

  const list = (data || []).filter((x) =>
    (status === 'todos' || (status === 'abertos' ? ['rascunho', 'enviado', 'aprovado'].includes(x.status) : x.status === status)) &&
    (!term || String(x.number).includes(term) || x.customer_name?.toLowerCase().includes(term.toLowerCase())))
  const open = (data || []).filter((x) => ['rascunho', 'enviado'].includes(x.status))
  const conv = (data || []).filter((x) => x.status === 'convertido').length
  const decided = (data || []).filter((x) => ['convertido', 'aprovado', 'recusado'].includes(x.status)).length

  return (
    <>
      <div className="page-head">
        <div><h1>Orçamentos</h1><p>Crie, envie pelo WhatsApp e transforme em encomenda quando o cliente aprovar.</p></div>
        <button className="btn primary" onClick={() => setEdit({})}><Plus size={16} /> Novo orçamento</button>
      </div>
      <div className="grid g3 mb-16">
        <Stat icon={FileText} label="Aguardando resposta" value={open.length} hint={money(open.reduce((s, x) => s + Number(x.total), 0))} />
        <Stat icon={Hammer} tone="ok" label="Viraram encomenda" value={conv} />
        <Stat icon={CheckCircle2} tone="info" label="Taxa de aprovação" value={decided ? Math.round(conv / decided * 100) + '%' : '—'} />
      </div>
      <div className="card">
        <div className="card-head" style={{ flexWrap: 'wrap' }}>
          <SearchBox value={term} onChange={setTerm} placeholder="Nº ou cliente" style={{ flex: 1 }} />
          <div className="seg">{[['abertos', 'Em aberto'], ['convertido', 'Viraram encomenda'], ['recusado', 'Recusados'], ['todos', 'Todos']].map(([v, l]) => <button key={v} className={status === v ? 'on' : ''} onClick={() => setStatus(v)}>{l}</button>)}</div>
        </div>
        {loading ? <Loading /> : !list.length ? <Empty icon={FileText} title="Nenhum orçamento" action={<button className="btn primary" onClick={() => setEdit({})}>Criar orçamento</button>} /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Nº</th><th>Cliente</th><th>Data</th><th>Validade</th><th>Situação</th><th className="right">Total</th></tr></thead>
            <tbody>{list.map((x) => {
              const exp = x.valid_until && daysUntil(x.valid_until) < 0 && ['rascunho', 'enviado'].includes(x.status)
              const st = exp ? QUOTE_STATUS.expirado : QUOTE_STATUS[x.status]
              return <tr key={x.id} className="click" onClick={() => setEdit(x)}><td className="b">#{x.number}</td><td>{x.customer_name || '—'}</td><td>{dateFmt(x.created_at)}</td><td>{dateFmt(x.valid_until)}</td><td><Badge tone={st.tone}>{st.label}</Badge></td><td className="right b">{money(x.total)}</td></tr>
            })}</tbody>
          </table></div>
        )}
      </div>
      {edit && <QuoteEditor quote={edit} onClose={() => setEdit(null)} onSaved={reload} />}
    </>
  )
}

function QuoteEditor({ quote, onClose, onSaved }) {
  const { settings, toast, confirm } = useApp()
  const nav = useNavigate()
  const [f, setF] = useState({ valid_until: todayISO(settings.quote_validity_days || 7), delivery_days: 7, discount: 0, terms: settings.quote_terms, status: 'rascunho', ...quote })
  const [customer, setCustomer] = useState(null)
  const [items, setItems] = useState([])
  const [busy, setBusy] = useState(false)
  const [approve, setApprove] = useState(false)
  const [arts, setArts] = useState([])
  const locked = ['convertido'].includes(f.status)

  useEffect(() => {
    if (!quote.id) return
    supabase.from('ta_quote_items').select('*').eq('quote_id', quote.id).order('sort').order('id').then(({ data }) => setItems(data || []))
    supabase.from('ta_quote_arts').select('*').eq('quote_id', quote.id).order('sort').order('id').then(({ data }) => setArts(data || []))
    if (quote.customer_id) supabase.from('ta_customers').select('*').eq('id', quote.customer_id).single().then(({ data }) => setCustomer(data))
  }, [quote.id, quote.customer_id])

  const subtotal = round2(items.reduce((s, i) => s + Number(i.qty) * Number(i.unit_price), 0))
  const total = Math.max(round2(subtotal - (Number(f.discount) || 0)), 0)
  const upd = (k, patch) => setItems(items.map((x, j) => j === k ? { ...x, ...patch } : x))

  async function save(extra = {}) {
    if (!items.length) { toast('Adicione pelo menos um item', 'warn'); return null }
    setBusy(true)
    try {
      const row = {
        customer_id: customer?.id || null, customer_name: customer?.name || f.customer_name || null, customer_phone: customer?.phone || f.customer_phone || null,
        status: f.status, valid_until: f.valid_until || null, delivery_days: Number(f.delivery_days) || null,
        subtotal, discount: Number(f.discount) || 0, total, notes: f.notes || null, terms: f.terms || null, ...extra,
      }
      const saved = f.id ? await q(supabase.from('ta_quotes').update(row).eq('id', f.id).select().single()) : await q(supabase.from('ta_quotes').insert(row).select().single())
      if (f.id) await q(supabase.from('ta_quote_items').delete().eq('quote_id', f.id))
      await q(supabase.from('ta_quote_items').insert(items.map((i, k) => ({ quote_id: saved.id, product_id: i.product_id || null, description: i.description, details: i.details || null, qty: Number(i.qty) || 1, unit_price: Number(i.unit_price) || 0, total: round2(Number(i.qty) * Number(i.unit_price)), sort: k }))))
      setF(saved); onSaved?.(); return saved
    } catch (e) { toast(e.message, 'bad'); return null } finally { setBusy(false) }
  }

  async function sendWhats() {
    const s = await save({ status: f.status === 'rascunho' ? 'enviado' : f.status }); if (!s) return
    const phone = customer?.phone || f.customer_phone
    const txt = `Olá${s.customer_name ? ' ' + s.customer_name.split(' ')[0] : ''}! Segue o orçamento *Nº ${s.number}* da *${settings.store_name}*:\n\n` +
      items.map((i) => `• ${Number(i.qty)}x ${i.description}${i.details ? ` (${i.details})` : ''} — ${money(Number(i.qty) * Number(i.unit_price))}`).join('\n') +
      `${Number(s.discount) > 0 ? `\nDesconto: -${money(s.discount)}` : ''}\n\n*Total: ${money(s.total)}*\nPrazo: ${s.delivery_days ? s.delivery_days + ' dias úteis após aprovação' : 'a combinar'}\nVálido até ${dateFmt(s.valid_until)}.` +
      `${arts.length ? `\n\n🎨 *Prévia da arte para aprovação:*\n${arts.map((a, i) => `${arts.length > 1 ? `Arte ${i + 1}: ` : ''}${a.preview_url}`).join('\n')}\nConfira nomes, cores e medidas e me responda *APROVADO* ou o que precisa ajustar.` : ''}` +
      `${settings.pix_key ? `\n\nPIX para o sinal: ${settings.pix_key}` : ''}\n\nPosso confirmar? 😊`
    const link = whatsappLink(phone, txt) || `https://wa.me/?text=${encodeURIComponent(txt)}`
    window.open(link, '_blank')
  }

  return (
    <Modal title={f.id ? `Orçamento #${f.number}` : 'Novo orçamento'} size="xl" onClose={onClose}
      footer={<>
        {f.id && !locked && <button className="btn danger" onClick={async () => { if (await confirm({ message: 'Marcar como recusado?' })) { await save({ status: 'recusado' }); toast('Marcado como recusado'); onClose() } }}><XCircle size={16} /> Recusado</button>}
        {f.id && <button className="btn" onClick={() => { const { id, number, status, order_id, created_at, updated_at, ...rest } = f; setF({ ...rest, status: 'rascunho', valid_until: todayISO(settings.quote_validity_days || 7) }); toast('Cópia criada: ajuste e clique em Salvar') }} title="Duplicar"><Copy size={16} /></button>}
        <div className="grow" />
        {!locked && <button className="btn" disabled={busy} onClick={async () => { if (await save()) toast('Orçamento salvo') }}>Salvar</button>}
        <button className="btn" disabled={busy} onClick={async () => { const s = locked ? f : await save(); if (s) printQuote({ quote: s, items, settings, arts }) }}><Printer size={16} /> Imprimir / PDF</button>
        <button className="btn" disabled={busy} onClick={sendWhats}><MessageCircle size={16} color="#16a34a" /> WhatsApp</button>
        {locked
          ? <button className="btn primary" onClick={() => nav(`/encomendas?id=${f.order_id}`)}><Hammer size={16} /> Ver encomenda</button>
          : <button className="btn success" disabled={busy} onClick={async () => { const s = await save(); if (s) setApprove(true) }}><CheckCircle2 size={16} /> Aprovado → criar encomenda</button>}
      </>}>
      {locked && <div className="alert ok mb-16">Este orçamento já virou a encomenda. Alterações devem ser feitas na encomenda.</div>}
      <div className="grid g4 mb-16">
        <div className="span2"><CustomerPicker value={customer} onChange={setCustomer} /></div>
        <Input label="Validade" type="date" value={f.valid_until} onChange={(e) => setF({ ...f, valid_until: e.target.value })} />
        <Input label="Prazo de produção (dias úteis)" type="number" value={f.delivery_days} onChange={(e) => setF({ ...f, delivery_days: e.target.value })} />
      </div>
      {!locked && <ProductSearch onPick={(p) => setItems([...items, { product_id: p.id, description: p.name, qty: 1, unit_price: Number(p.price) || 0, details: '' }])} />}
      <div className="table-wrap mt-16"><table className="table">
        <thead><tr><th>Descrição / detalhes da personalização</th><th style={{ width: 100 }}>Qtd</th><th style={{ width: 150 }}>Unitário</th><th className="right" style={{ width: 120 }}>Total</th><th style={{ width: 40 }}></th></tr></thead>
        <tbody>{items.map((i, k) => (
          <tr key={k}>
            <td><input className="input" style={{ fontWeight: 700 }} value={i.description} disabled={locked} onChange={(e) => upd(k, { description: e.target.value })} />
              <input className="input mt-8" style={{ height: 34, fontSize: 13 }} placeholder="Detalhes: material, cor, tamanho, nome, arte…" value={i.details || ''} disabled={locked} onChange={(e) => upd(k, { details: e.target.value })} /></td>
            <td><input className="input" inputMode="decimal" value={i.qty} disabled={locked} onChange={(e) => upd(k, { qty: parseNum(e.target.value) })} /></td>
            <td><MoneyInput value={i.unit_price} onChange={(v) => upd(k, { unit_price: Number(v) || 0 })} /></td>
            <td className="right b">{money(Number(i.qty) * Number(i.unit_price))}</td>
            <td>{!locked && <button className="btn ghost sm icon" onClick={() => setItems(items.filter((_, j) => j !== k))}><Trash2 size={14} /></button>}</td>
          </tr>
        ))}</tbody>
      </table></div>
      {!items.length && <div className="muted center" style={{ padding: 24 }}>Busque um produto/serviço acima ou digite um item avulso.</div>}
      <QuoteArts quote={f} arts={arts} setArts={setArts} ensureSaved={async () => f.id ? f : await save()} locked={locked} />
      <div className="grid mt-16" style={{ gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)' }}>
        <div className="col">
          <Textarea label="Observações para o cliente" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          <Textarea label="Condições (aparece no PDF)" value={f.terms} onChange={(e) => setF({ ...f, terms: e.target.value })} />
        </div>
        <div className="card card-pad" style={{ background: 'var(--surface-2)', alignSelf: 'start' }}>
          <div className="kv"><span>Subtotal</span><b>{money(subtotal)}</b></div>
          <div className="kv" style={{ alignItems: 'center' }}><span>Desconto</span><div style={{ width: 150 }}><MoneyInput value={f.discount} onChange={(v) => setF({ ...f, discount: v })} /></div></div>
          <div className="kv"><span style={{ fontWeight: 800 }}>Total</span><b style={{ fontSize: 24, color: 'var(--brand)' }}>{money(total)}</b></div>
          <div className="kv"><span className="muted">Sinal sugerido ({settings.default_deposit_pct}%)</span><b>{money(total * settings.default_deposit_pct / 100)}</b></div>
        </div>
      </div>
      {approve && <ApproveModal quote={f} items={items} onClose={() => setApprove(false)} onDone={(o) => { setApprove(false); onSaved?.(); onClose(); nav(`/encomendas?id=${o.id}`) }} />}
    </Modal>
  )
}

function guessService(items) {
  const t = items.map((i) => (i.description + ' ' + (i.details || '')).toLowerCase()).join(' ')
  if (/3d|filamento|pla|petg|miniatura/.test(t)) return 'impressao_3d'
  if (/caneca|azulejo|sublima|squeeze|copo/.test(t)) return 'sublimacao'
  if (/camis|bon[eé]|ecobag|uniforme/.test(t)) return 'camiseta'
  if (/lamina|plastifica/.test(t)) return 'laminacao'
  if (/topo de bolo|festa|lembranc|caixinha/.test(t)) return 'festas'
  if (/corte|mdf|acr[ií]lico|placa|letreiro/.test(t)) return 'laser_corte'
  if (/grava/.test(t)) return 'laser_gravacao'
  if (/vinil|adesivo|silhouette|recorte/.test(t)) return 'silhouette'
  if (/cart[aã]o|panfleto|banner|convite|impress/.test(t)) return 'grafica'
  if (/chaveiro|brinde/.test(t)) return 'brindes'
  return 'outro'
}

function ApproveModal({ quote, items, onClose, onDone }) {
  const { methods, settings, toast } = useApp()
  const [service, setService] = useState(guessService(items))
  const [due, setDue] = useState(() => { const d = new Date(); let n = Number(quote.delivery_days) || 7; while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) n-- } return d.toISOString().slice(0, 10) })
  const [deposit, setDeposit] = useState(round2(quote.total * settings.default_deposit_pct / 100))
  const [method, setMethod] = useState('pix')
  const [busy, setBusy] = useState(false)
  async function go() {
    setBusy(true)
    try {
      const o = await q(supabase.rpc('ta_quote_to_order', { p_quote_id: quote.id, p_service_type: service, p_due_date: due }))
      if (Number(deposit) > 0) await q(supabase.rpc('ta_add_order_payment', { p_order_id: o.id, p_method: method, p_amount: Number(deposit), p_note: 'Sinal' }))
      toast(`Encomenda #${o.number} criada!`); onDone(o)
    } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }
  return (
    <Modal title="Cliente aprovou! Criar encomenda" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Voltar</button><button className="btn success" disabled={busy} onClick={go}><Hammer size={16} /> Criar encomenda</button></>}>
      <div className="grid g2">
        <Select className="spanall" label="Tipo de serviço" value={service} onChange={(e) => setService(e.target.value)} options={SERVICE_TYPES} />
        <Input label="Data de entrega" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        <Field label="Total da encomenda"><div className="input" style={{ display: 'flex', alignItems: 'center', fontWeight: 800 }}>{money(quote.total)}</div></Field>
        <MoneyInput label="Sinal recebido agora" value={deposit} onChange={setDeposit} hint="Deixe 0 se ainda não pagou" />
        <Select label="Forma do sinal" value={method} onChange={(e) => setMethod(e.target.value)} options={methods.filter((m) => m.active && m.key !== 'mp_point').map((m) => ({ value: m.key, label: m.name }))} />
      </div>
    </Modal>
  )
}

const ART_STATUS = { pendente: ['Aguardando aprovação', 'warn'], aprovada: ['Aprovada pelo cliente', 'ok'], ajustar: ['Pedir ajuste', 'bad'] }

function QuoteArts({ quote, arts, setArts, ensureSaved, locked }) {
  const { settings, toast, confirm } = useApp()
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState(null)

  async function onFiles(files) {
    const list = [...files].filter((f) => /^image\/(png|jpe?g|webp|gif|bmp)$/i.test(f.type))
    if (!list.length) return toast('Envie a arte como imagem (PNG ou JPG). Se for PDF/CorelDraw, exporte como imagem.', 'warn')
    const q0 = await ensureSaved(); if (!q0?.id) return
    setBusy(true)
    try {
      const added = []
      for (const file of list) {
        const preview = await makePreview(file, { storeName: settings.store_name || 'Tecnoarte', label: `· Orçamento ${q0.number}`, logoUrl: settings.logo_url })
        const [preview_url, original_path] = await Promise.all([uploadBlob(preview, 'previas', 'jpg'), uploadPrivate(file, `artes/orcamento-${q0.id}`)])
        const row = await q(supabase.from('ta_quote_arts').insert({ quote_id: q0.id, name: file.name, preview_url, original_path, sort: arts.length + added.length }).select().single())
        added.push(row)
      }
      setArts([...arts, ...added]); toast(added.length > 1 ? `${added.length} artes adicionadas com marca d'água` : "Arte adicionada com marca d'água")
    } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }
  async function setStatus(a, status) {
    await q(supabase.from('ta_quote_arts').update({ status }).eq('id', a.id))
    setArts(arts.map((x) => x.id === a.id ? { ...x, status } : x))
  }
  async function remove(a) {
    if (!(await confirm({ message: `Remover a arte "${a.name || ''}" deste orçamento?`, danger: true, ok: 'Remover' }))) return
    await q(supabase.from('ta_quote_arts').delete().eq('id', a.id))
    if (a.original_path) await supabase.storage.from('tecnoarte-privado').remove([a.original_path])
    setArts(arts.filter((x) => x.id !== a.id))
  }
  async function openOriginal(a, download) {
    try { window.open(await privateUrl(a.original_path, download), '_blank') } catch (e) { toast(e.message, 'bad') }
  }

  return (
    <div className="card card-pad mt-16">
      <div className="row between wrap mb-8">
        <div>
          <h3><Droplets size={16} style={{ verticalAlign: -2, color: 'var(--brand)' }} /> Artes para o cliente aprovar</h3>
          <div className="muted small">O cliente recebe só a <b>prévia com marca d'água</b> e em resolução baixa, que não serve pra imprimir. A arte original fica guardada só para a loja.</div>
        </div>
        {!locked && <label className={`btn ${busy ? '' : 'primary'}`} style={busy ? { pointerEvents: 'none', opacity: .6 } : undefined}>
          {busy ? <span className="spinner" /> : <ImagePlus size={16} />} {busy ? 'Aplicando marca d\'água…' : 'Adicionar arte'}
          <input type="file" accept="image/*" multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = '' }} />
        </label>}
      </div>
      {!arts.length ? (
        <div className="muted small center" style={{ padding: 18, border: '1px dashed var(--border-strong)', borderRadius: 12 }}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!locked) onFiles(e.dataTransfer.files) }}>
          Nenhuma arte ainda. Clique em “Adicionar arte” ou arraste a imagem aqui.
        </div>
      ) : (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 12 }}>
          {arts.map((a, i) => (
            <div key={a.id} className="card" style={{ overflow: 'hidden' }}>
              <img src={a.preview_url} style={{ width: '100%', height: 150, objectFit: 'cover', cursor: 'zoom-in', display: 'block', background: '#f1f1f1' }} onClick={() => setView(a)} />
              <div style={{ padding: 10 }} className="col gap-8">
                <div className="small b" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Arte {i + 1}{a.name ? ` · ${a.name}` : ''}</div>
                <select className="input" style={{ height: 32, fontSize: 12.5 }} value={a.status} onChange={(e) => setStatus(a, e.target.value)}>
                  {Object.entries(ART_STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
                </select>
                <div className="row gap-4">
                  <a className="btn sm grow" href={a.preview_url} target="_blank" rel="noreferrer" title="Prévia que vai para o cliente"><Eye size={13} /> Prévia</a>
                  {a.original_path && <button className="btn sm icon" title="Baixar arte original (só da loja)" onClick={() => openOriginal(a, true)}><Download size={13} /></button>}
                  {!locked && <button className="btn sm icon danger" title="Remover" onClick={() => remove(a)}><Trash2 size={13} /></button>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {view && (
        <Modal title={`Prévia · ${view.name || 'arte'}`} size="lg" onClose={() => setView(null)}>
          <img src={view.preview_url} style={{ width: '100%', borderRadius: 12 }} />
          <div className="muted small mt-8">É exatamente isso que o cliente recebe no WhatsApp e no PDF do orçamento.</div>
        </Modal>
      )}
    </div>
  )
}
