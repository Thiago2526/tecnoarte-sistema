import JsBarcode from 'jsbarcode'
import QRCode from 'qrcode'
import { DEFAULT_LOGO } from '../config'
import { money, dateTimeFmt, dateFmt, qtyFmt, docFmt, phoneFmt } from './format'

/** Imprime um HTML usando um iframe invisível (funciona com impressora térmica e A4) */
export function printHTML(html, { title = 'Impressão' } = {}) {
  const iframe = document.createElement('iframe')
  Object.assign(iframe.style, { position: 'fixed', right: 0, bottom: 0, width: 0, height: 0, border: 0 })
  document.body.appendChild(iframe)
  const doc = iframe.contentDocument
  doc.open()
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body>${html}</body></html>`)
  doc.close()
  const go = () => {
    iframe.contentWindow.focus()
    iframe.contentWindow.print()
    setTimeout(() => iframe.remove(), 2000)
  }
  const imgs = [...doc.images]
  if (!imgs.length) setTimeout(go, 150)
  else Promise.all(imgs.map((i) => i.complete ? 1 : new Promise((r) => { i.onload = r; i.onerror = r }))).then(() => setTimeout(go, 100))
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

function storeHeader(st, thermal) {
  const logo = st.logo_url || DEFAULT_LOGO
  const addr = [st.street, st.number, st.district].filter(Boolean).join(', ')
  const city = [st.city, st.uf].filter(Boolean).join('/')
  return `
    ${logo ? `<div class="c"><img src="${logo}" style="max-width:${thermal ? '60%' : '180px'};max-height:${thermal ? '70px' : '80px'};${thermal ? 'filter:grayscale(1) contrast(1.4)' : ''}"></div>` : ''}
    <div class="c b big">${esc(st.legal_name || st.store_name)}</div>
    ${st.cnpj ? `<div class="c">CNPJ ${esc(docFmt(st.cnpj))}${st.ie ? ' · IE ' + esc(st.ie) : ''}</div>` : ''}
    ${addr ? `<div class="c">${esc(addr)}${city ? ' - ' + esc(city) : ''}</div>` : ''}
    ${st.phone || st.whatsapp ? `<div class="c">${esc(phoneFmt(st.whatsapp || st.phone))}${st.instagram ? ' · @' + esc(st.instagram.replace('@', '')) : ''}</div>` : ''}`
}

/** Cupom da venda (impressora térmica 58/80mm) */
export async function printReceipt({ sale, items, payments, customer, settings: st, methodName, fiscal }) {
  const w = st.receipt_width === 58 ? 58 : 80
  let qr = ''
  if (fiscal?.qrcode_url) qr = await QRCode.toDataURL(fiscal.qrcode_url, { margin: 0, width: 220 })
  const html = `
  <style>
    @page { size: ${w}mm auto; margin: 0; }
    body { width: ${w - 6}mm; margin: 0 auto; padding: 3mm 0; font: ${w === 58 ? '10px' : '11.5px'}/1.35 'Courier New', monospace; color: #000; }
    .c { text-align: center; } .r { text-align: right; } .b { font-weight: 700; } .big { font-size: 1.25em; }
    hr { border: 0; border-top: 1px dashed #000; margin: 5px 0; }
    table { width: 100%; border-collapse: collapse; } td { vertical-align: top; padding: 1px 0; }
    .tot td { font-size: 1.3em; font-weight: 700; padding-top: 3px; }
  </style>
  ${storeHeader(st, true)}
  <hr>
  <div class="c b">${fiscal?.status === 'autorizado' ? 'DANFE NFC-e - Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica' : 'CUPOM NÃO FISCAL'}</div>
  <div class="c">Venda Nº ${sale.number} · ${dateTimeFmt(sale.created_at)}</div>
  <hr>
  <table>
    ${items.map((it, i) => `
      <tr><td colspan="3">${String(i + 1).padStart(3, '0')} ${esc(it.description)}</td></tr>
      <tr><td>&nbsp;&nbsp;${qtyFmt(it.qty)} x ${money(it.unit_price)}</td><td></td><td class="r">${money(it.total)}</td></tr>`).join('')}
  </table>
  <hr>
  <table>
    <tr><td>Qtd. itens</td><td class="r">${items.length}</td></tr>
    <tr><td>Subtotal</td><td class="r">${money(sale.subtotal)}</td></tr>
    ${Number(sale.discount) > 0 ? `<tr><td>Desconto</td><td class="r">- ${money(sale.discount)}</td></tr>` : ''}
    <tr class="tot"><td>TOTAL</td><td class="r">${money(sale.total)}</td></tr>
  </table>
  <hr>
  <table>
    ${payments.map((p) => `<tr><td>${esc(methodName(p.method))}${p.installments > 1 ? ` (${p.installments}x)` : ''}</td><td class="r">${money(p.amount)}</td></tr>`).join('')}
    ${Number(sale.change_amount) > 0 ? `<tr><td class="b">Troco</td><td class="r b">${money(sale.change_amount)}</td></tr>` : ''}
  </table>
  ${customer || sale.customer_doc ? `<hr><div>Consumidor: ${esc(customer?.name || '')} ${sale.customer_doc ? 'CPF/CNPJ ' + esc(docFmt(sale.customer_doc)) : ''}</div>` : ''}
  ${fiscal?.status === 'autorizado' ? `
    <hr>
    <div class="c">NFC-e nº ${esc(fiscal.number)} Série ${esc(fiscal.series)}</div>
    <div class="c">Consulte pela chave de acesso em<br>${esc((fiscal.qrcode_url || '').split('?')[0])}</div>
    <div class="c" style="word-break:break-all;font-size:.9em">${esc((fiscal.access_key || '').replace(/(\d{4})/g, '$1 '))}</div>
    <div class="c">Protocolo: ${esc(fiscal.protocol || '')}</div>
    ${qr ? `<div class="c" style="margin-top:4px"><img src="${qr}" style="width:${w === 58 ? 30 : 38}mm"></div>` : ''}
    ${st.fiscal_env === 'homologacao' ? '<div class="c b">EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO - SEM VALOR FISCAL</div>' : ''}
  ` : ''}
  <hr>
  <div class="c">${esc(st.receipt_footer || '')}</div>
  <div class="c" style="margin-top:6px;font-size:.85em">Tecnoarte Sistema</div>
  <div style="height:8mm"></div>`
  printHTML(html, { title: `Venda ${sale.number}` })
}

/** Comprovante de caixa (abertura/fechamento) */
export function printCashReport({ session, summary, settings: st, methodName }) {
  const w = st.receipt_width === 58 ? 58 : 80
  const by = summary?.by_method || {}
  const cash = Number(summary.opening || 0) + Number(by.dinheiro || 0) + Number(summary.suprimentos || 0) - Number(summary.sangrias || 0)
  printHTML(`
  <style>@page{size:${w}mm auto;margin:0}body{width:${w - 6}mm;margin:0 auto;padding:3mm 0;font:11px/1.4 'Courier New',monospace}.c{text-align:center}.r{text-align:right}.b{font-weight:700}hr{border:0;border-top:1px dashed #000}table{width:100%}</style>
  <div class="c b">${esc(st.store_name)}</div><div class="c b">FECHAMENTO DE CAIXA #${session.id}</div>
  <div class="c">Aberto: ${dateTimeFmt(session.opened_at)}</div>${session.closed_at ? `<div class="c">Fechado: ${dateTimeFmt(session.closed_at)}</div>` : ''}
  <hr><table>
  <tr><td>Fundo de troco</td><td class="r">${money(summary.opening)}</td></tr>
  <tr><td>Vendas (${summary.sales_count})</td><td class="r">${money(summary.sales_total)}</td></tr>
  ${Object.entries(by).map(([k, v]) => `<tr><td>&nbsp;${esc(methodName(k))}</td><td class="r">${money(v)}</td></tr>`).join('')}
  <tr><td>Suprimentos</td><td class="r">${money(summary.suprimentos)}</td></tr>
  <tr><td>Sangrias</td><td class="r">- ${money(summary.sangrias)}</td></tr>
  </table><hr><table>
  <tr class="b"><td>Dinheiro esperado</td><td class="r">${money(cash)}</td></tr>
  ${session.counted_amount != null ? `<tr><td>Contado</td><td class="r">${money(session.counted_amount)}</td></tr><tr class="b"><td>Diferença</td><td class="r">${money(Number(session.counted_amount) - cash)}</td></tr>` : ''}
  </table><hr><div class="c">Assinatura: ____________________</div><div style="height:8mm"></div>`, { title: 'Caixa' })
}

const a4Style = `
  <style>
    @page { size: A4; margin: 14mm; }
    body { font: 12px/1.45 'Segoe UI', Arial, sans-serif; color: #1c1830; margin: 0; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; border-bottom: 3px solid #1d4ed8; padding-bottom: 14px; margin-bottom: 18px; }
    .top .c { text-align: left !important; }
    h1 { font-size: 22px; margin: 0; color: #1d4ed8; } .muted { color: #6b6785; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th { text-align: left; background: #eef3ff; color: #1e3a8a; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; padding: 8px; }
    td { padding: 8px; border-bottom: 1px solid #e6e3f0; vertical-align: top; }
    .r { text-align: right; } .b { font-weight: 700; } .c { text-align: center; } .big { font-size: 16px; }
    .box { border: 1px solid #e6e3f0; border-radius: 10px; padding: 12px 14px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .total { font-size: 20px; font-weight: 800; color: #1d4ed8; }
    .foot { margin-top: 26px; font-size: 11px; color: #6b6785; }
    .sign { margin-top: 48px; display: grid; grid-template-columns: 1fr 1fr; gap: 40px; }
    .sign div { border-top: 1px solid #1c1830; padding-top: 4px; text-align: center; font-size: 11px; }
  </style>`

/** Orçamento em A4 (também serve para salvar em PDF) */
export function printQuote({ quote, items, settings: st, arts = [] }) {
  printHTML(`${a4Style}
  <div class="top">
    <div>${storeHeader(st, false)}</div>
    <div style="text-align:right"><h1>ORÇAMENTO</h1><div class="big b">Nº ${quote.number}</div>
      <div class="muted">Emitido em ${dateFmt(quote.created_at)}</div>
      ${quote.valid_until ? `<div class="muted">Válido até <b>${dateFmt(quote.valid_until)}</b></div>` : ''}</div>
  </div>
  <div class="grid">
    <div class="box"><div class="muted">Cliente</div><div class="b big">${esc(quote.customer_name || '—')}</div>${quote.customer_phone ? `<div>${esc(phoneFmt(quote.customer_phone))}</div>` : ''}</div>
    <div class="box"><div class="muted">Prazo de produção</div><div class="b big">${quote.delivery_days ? quote.delivery_days + ' dias úteis' : 'A combinar'}</div><div class="muted">após aprovação da arte</div></div>
  </div>
  <table>
    <thead><tr><th style="width:40px">#</th><th>Descrição</th><th class="r" style="width:70px">Qtd</th><th class="r" style="width:110px">Unitário</th><th class="r" style="width:110px">Total</th></tr></thead>
    <tbody>${items.map((it, i) => `<tr><td>${i + 1}</td><td><b>${esc(it.description)}</b>${it.details ? `<div class="muted">${esc(it.details).replace(/\n/g, '<br>')}</div>` : ''}</td><td class="r">${qtyFmt(it.qty)}</td><td class="r">${money(it.unit_price)}</td><td class="r b">${money(it.total)}</td></tr>`).join('')}</tbody>
  </table>
  <table style="width:300px;margin-left:auto">
    <tr><td>Subtotal</td><td class="r">${money(quote.subtotal)}</td></tr>
    ${Number(quote.discount) > 0 ? `<tr><td>Desconto</td><td class="r">- ${money(quote.discount)}</td></tr>` : ''}
    <tr><td class="b">TOTAL</td><td class="r total">${money(quote.total)}</td></tr>
  </table>
  ${quote.notes ? `<div class="box" style="margin-top:14px"><div class="muted">Observações</div>${esc(quote.notes).replace(/\n/g, '<br>')}</div>` : ''}
  ${arts.length ? `<div style="margin-top:16px;page-break-inside:avoid"><div class="b" style="margin-bottom:8px">Prévia da arte para aprovação</div>
    <div style="display:grid;grid-template-columns:repeat(${arts.length > 1 ? 2 : 1},1fr);gap:10px">${arts.map((a) => `<img src="${a.preview_url}" style="width:100%;max-height:${arts.length > 1 ? 260 : 420}px;object-fit:contain;border:1px solid #e3e7f0;border-radius:8px">`).join('')}</div>
    <div class="muted" style="font-size:10.5px;margin-top:6px">Imagem ilustrativa com marca d'água, apenas para conferência. Confira textos, nomes, cores e medidas antes de aprovar.</div></div>` : ''}
  <div class="foot">${esc(quote.terms || st.quote_terms || '').replace(/\n/g, '<br>')}${st.pix_key ? `<br><b>PIX:</b> ${esc(st.pix_key)}` : ''}</div>
  <div class="sign"><div>${esc(st.store_name)}</div><div>De acordo - Cliente</div></div>`, { title: `Orçamento ${quote.number}` })
}

/** Ordem de serviço da encomenda (A4) */
export function printOrder({ order, items, settings: st, statusLabel, serviceLabel }) {
  const rest = Math.max(Number(order.total) - Number(order.paid), 0)
  printHTML(`${a4Style}
  <div class="top">
    <div>${storeHeader(st, false)}</div>
    <div style="text-align:right"><h1>ENCOMENDA</h1><div class="big b">Nº ${order.number}</div>
      <div class="muted">Aberta em ${dateFmt(order.created_at)}</div>
      <div>Entrega: <b>${dateFmt(order.due_date)}</b></div></div>
  </div>
  <div class="grid">
    <div class="box"><div class="muted">Cliente</div><div class="b big">${esc(order.customer_name || '—')}</div>${order.customer_phone ? `<div>${esc(phoneFmt(order.customer_phone))}</div>` : ''}</div>
    <div class="box"><div class="muted">Serviço · Etapa</div><div class="b big">${esc(serviceLabel)}</div><div>${esc(statusLabel)} · Prioridade ${esc(order.priority)}</div></div>
  </div>
  <h2 style="margin:16px 0 0">${esc(order.title)}</h2>
  <table>
    <thead><tr><th>Item</th><th class="r" style="width:70px">Qtd</th><th class="r" style="width:110px">Unitário</th><th class="r" style="width:110px">Total</th></tr></thead>
    <tbody>${items.map((it) => `<tr><td><b>${esc(it.description)}</b>${it.details ? `<div class="muted">${esc(it.details)}</div>` : ''}</td><td class="r">${qtyFmt(it.qty)}</td><td class="r">${money(it.unit_price)}</td><td class="r b">${money(it.total)}</td></tr>`).join('')}</tbody>
  </table>
  <div class="grid" style="margin-top:14px">
    <div class="box"><div class="muted">Produção</div>
      ${order.materials ? `<div><b>Material:</b> ${esc(order.materials)}</div>` : ''}
      ${order.machine_time_min ? `<div><b>Tempo de máquina:</b> ${order.machine_time_min} min</div>` : ''}
      ${order.filament_g ? `<div><b>Filamento:</b> ${order.filament_g} g</div>` : ''}
      ${order.notes ? `<div style="margin-top:6px">${esc(order.notes).replace(/\n/g, '<br>')}</div>` : ''}
    </div>
    <div class="box"><table style="margin:0">
      <tr><td>Total</td><td class="r b">${money(order.total)}</td></tr>
      <tr><td>Pago</td><td class="r">${money(order.paid)}</td></tr>
      <tr><td class="b">Falta pagar</td><td class="r total">${money(rest)}</td></tr></table></div>
  </div>
  ${order.art_url && /\.(png|jpe?g|webp|gif)$/i.test(order.art_url) ? `<div class="box" style="margin-top:14px"><div class="muted">Arte aprovada</div><img src="${order.art_url}" style="max-width:100%;max-height:300px"></div>` : ''}
  <div class="sign"><div>Responsável Tecnoarte</div><div>Recebi conforme combinado - Cliente</div></div>`, { title: `Encomenda ${order.number}` })
}

/** Etiquetas com código de barras (folha A4 ou rolo de etiquetas) */
export function printLabels(products, { copies = 1, size = '50x30' } = {}) {
  const [w, h] = size.split('x').map(Number)
  const labels = []
  for (const p of products) {
    const code = p.barcode || p.sku || String(p.id)
    const canvas = document.createElement('canvas')
    try {
      JsBarcode(canvas, code, { format: /^\d{13}$/.test(code) ? 'EAN13' : 'CODE128', width: 2, height: 50, fontSize: 14, margin: 0, displayValue: true })
    } catch { JsBarcode(canvas, code, { format: 'CODE128', width: 2, height: 50, fontSize: 14, margin: 0 }) }
    const img = canvas.toDataURL('image/png')
    for (let i = 0; i < (p.copies || copies); i++) labels.push({ name: p.name, price: p.price, img })
  }
  printHTML(`
  <style>
    @page { size: ${w}mm ${h}mm; margin: 0; }
    body { margin: 0; font-family: Arial, sans-serif; }
    .lb { width: ${w}mm; height: ${h}mm; padding: 1.5mm 2mm; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: space-between; page-break-after: always; overflow: hidden; }
    .n { font-size: 8.5pt; font-weight: 700; text-align: center; line-height: 1.1; max-height: 2.3em; overflow: hidden; }
    .p { font-size: 12pt; font-weight: 800; }
    img { max-width: 100%; height: ${Math.max(h - 15, 10)}mm; object-fit: contain; }
  </style>
  ${labels.map((l) => `<div class="lb"><div class="n">${esc(l.name)}</div><img src="${l.img}"><div class="p">${money(l.price)}</div></div>`).join('')}`, { title: 'Etiquetas' })
}
