// Tecnoarte · Integração com a maquininha Mercado Pago Point (API de Orders)
// Segredo necessário no Supabase: MP_ACCESS_TOKEN (Access Token de produção da aplicação)
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } })
const MP = 'https://api.mercadopago.com'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
    const { data: staff } = await sb.rpc('ta_is_staff')
    if (!staff) return json({ error: 'Sem permissão' }, 403)

    const mpToken = Deno.env.get('MP_ACCESS_TOKEN')
    if (!mpToken) return json({ error: 'Access Token do Mercado Pago ainda não configurado no servidor (segredo MP_ACCESS_TOKEN).' }, 400)
    const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + mpToken }
    const body = await req.json()

    const call = async (path: string, init: RequestInit = {}) => {
      const r = await fetch(MP + path, { ...init, headers: { ...H, ...(init.headers || {}) } })
      const t = await r.text()
      let d: any = {}; try { d = t ? JSON.parse(t) : {} } catch { d = { raw: t } }
      if (!r.ok) throw new Error(d.message || d.error || (d.errors && JSON.stringify(d.errors)) || `HTTP ${r.status}`)
      return d
    }

    switch (body.action) {
      case 'terminals': {
        const d = await call('/terminals/v1/list?limit=50')
        return json({ terminals: d.data?.terminals || [] })
      }
      case 'set_pdv': {
        const d = await call('/terminals/v1/setup', { method: 'PATCH', body: JSON.stringify({ terminals: [{ id: body.terminal_id, operating_mode: 'PDV' }] }) })
        return json(d)
      }
      case 'create': {
        const amount = Number(body.amount)
        if (!(amount > 0)) return json({ error: 'Valor inválido' }, 400)
        const inst = Math.max(1, Number(body.installments) || 1)
        const order: any = {
          type: 'point',
          external_reference: `tecnoarte-${Date.now()}`,
          expiration_time: 'PT16M',
          transactions: { payments: [{ amount: amount.toFixed(2) }] },
          config: { point: { terminal_id: body.terminal_id, print_on_terminal: 'no_ticket' } },
          description: String(body.description || 'Tecnoarte').slice(0, 150),
        }
        if (inst > 1) order.config.payment_method = { default_type: 'credit_card', default_installments: inst, installments_cost: 'seller' }
        const d = await call('/v1/orders', { method: 'POST', headers: { 'X-Idempotency-Key': crypto.randomUUID() }, body: JSON.stringify(order) })
        return json({ id: d.id, status: d.status })
      }
      case 'get': {
        const d = await call(`/v1/orders/${body.id}`)
        const p = d.transactions?.payments?.[0] || {}
        return json({ id: d.id, status: d.status, status_detail: d.status_detail || p.status_detail, payment_method: p.payment_method, payment_status: p.status })
      }
      case 'cancel': {
        const d = await call(`/v1/orders/${body.id}/cancel`, { method: 'POST', headers: { 'X-Idempotency-Key': crypto.randomUUID(), 'x-allow-cancelable-status': 'at_terminal' } })
        return json({ id: d.id, status: d.status })
      }
      default:
        return json({ error: 'Ação inválida' }, 400)
    }
  } catch (e) {
    return json({ error: (e as Error).message }, 400)
  }
})
