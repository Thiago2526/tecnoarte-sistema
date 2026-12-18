// Tecnoarte · Emissão de NFC-e via Focus NFe
// Segredos no Supabase: FOCUS_NFE_TOKEN (produção) e, opcional, FOCUS_NFE_TOKEN_HOMOLOG (homologação)
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } })
const digits = (s: string | null | undefined) => String(s || '').replace(/\D/g, '')
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

// códigos de forma de pagamento da NFC-e
const FORMA: Record<string, string> = { dinheiro: '01', credito: '03', debito: '04', crediario: '05', vale: '99', pix: '17', infinitepay: '03', mp_point: '03' }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
    const { data: staff } = await sb.rpc('ta_is_staff')
    if (!staff) return json({ error: 'Sem permissão' }, 403)

    const { action, sale_id, reason } = await req.json()
    const { data: st } = await sb.from('ta_settings').select('*').eq('id', 1).single()
    if (!st?.fiscal_enabled) return json({ error: 'NFC-e desativada nas configurações.' }, 400)
    const prod = st.fiscal_env === 'producao'
    const token = prod ? Deno.env.get('FOCUS_NFE_TOKEN') : (Deno.env.get('FOCUS_NFE_TOKEN_HOMOLOG') || Deno.env.get('FOCUS_NFE_TOKEN'))
    if (!token) return json({ error: 'Token da Focus NFe ainda não configurado no servidor.' }, 400)
    const base = prod ? 'https://api.focusnfe.com.br' : 'https://homologacao.focusnfe.com.br'
    const auth = 'Basic ' + btoa(token + ':')
    const ref = `ta-venda-${sale_id}`

    const saveDoc = async (d: any, status: string) => {
      const row = {
        sale_id, ref, env: st.fiscal_env, status,
        number: d.numero ? String(d.numero) : null, series: d.serie ? String(d.serie) : null,
        access_key: d.chave_nfe ? String(d.chave_nfe).replace(/^NFe/, '') : null, protocol: d.protocolo || null,
        danfe_url: d.caminho_danfe ? (d.caminho_danfe.startsWith('http') ? d.caminho_danfe : base + d.caminho_danfe) : null,
        xml_url: d.caminho_xml_nota_fiscal ? (d.caminho_xml_nota_fiscal.startsWith('http') ? d.caminho_xml_nota_fiscal : base + d.caminho_xml_nota_fiscal) : null,
        qrcode_url: d.qrcode_url || null, message: d.mensagem_sefaz || d.mensagem || null, response: d, updated_at: new Date().toISOString(),
      }
      const { data } = await sb.from('ta_fiscal_documents').upsert(row, { onConflict: 'ref' }).select().single()
      const map: Record<string, string> = { autorizado: 'autorizado', cancelado: 'cancelado', processando_autorizacao: 'processando', erro_autorizacao: 'erro', denegado: 'erro' }
      await sb.from('ta_sales').update({ fiscal_status: map[status] || (status === 'processando' ? 'processando' : 'erro') }).eq('id', sale_id)
      return data
    }

    if (action === 'consult') {
      const r = await fetch(`${base}/v2/nfce/${ref}?completa=0`, { headers: { Authorization: auth } })
      const d = await r.json()
      return json(await saveDoc(d, d.status || 'erro'))
    }

    if (action === 'cancel') {
      const r = await fetch(`${base}/v2/nfce/${ref}`, { method: 'DELETE', headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ justificativa: String(reason || 'Cancelamento a pedido do cliente').slice(0, 255).padEnd(15, '.') }) })
      const d = await r.json()
      if (d.status === 'cancelado') return json(await saveDoc(d, 'cancelado'))
      return json({ error: d.mensagem_sefaz || d.mensagem || 'Não foi possível cancelar' }, 400)
    }

    if (action !== 'emit') return json({ error: 'Ação inválida' }, 400)

    const { data: sale } = await sb.from('ta_sales').select('*').eq('id', sale_id).single()
    if (!sale || sale.status !== 'concluida') return json({ error: 'Venda não encontrada ou cancelada' }, 400)
    if (sale.fiscal_status === 'autorizado') return json({ error: 'Esta venda já tem NFC-e autorizada' }, 400)
    const { data: items } = await sb.from('ta_sale_items').select('*, product:ta_products(*)').eq('sale_id', sale_id).order('id')
    const { data: pays } = await sb.from('ta_sale_payments').select('*').eq('sale_id', sale_id)

    // serviços (ISS) não entram na NFC-e
    const goods = (items || []).filter((i: any) => !i.product || i.product.type !== 'servico')
    if (!goods.length) return json({ error: 'Venda só com serviços: não gera NFC-e (serviço usa NFS-e).' }, 400)
    const goodsTotal = r2(goods.reduce((s: number, i: any) => s + Number(i.total), 0))
    const allTotal = r2((items || []).reduce((s: number, i: any) => s + Number(i.total), 0))
    const discountShare = allTotal > 0 ? r2(Number(sale.discount) * goodsTotal / allTotal) : 0

    let distributed = 0
    const itens = goods.map((i: any, k: number) => {
      const p = i.product || {}
      const bruto = r2(Number(i.qty) * Number(i.unit_price))
      let desc = k === goods.length - 1 ? r2(discountShare - distributed) : r2(discountShare * Number(i.total) / goodsTotal)
      desc = r2(desc + Number(i.discount || 0)); distributed = r2(distributed + desc - Number(i.discount || 0))
      return {
        numero_item: k + 1,
        codigo_produto: p.sku || p.barcode || String(p.id || k + 1),
        codigo_barras_comercial: p.barcode && /^\d{8,14}$/.test(p.barcode) && !p.barcode.startsWith('2') ? p.barcode : 'SEM GTIN',
        codigo_barras_tributavel: p.barcode && /^\d{8,14}$/.test(p.barcode) && !p.barcode.startsWith('2') ? p.barcode : 'SEM GTIN',
        descricao: prod ? String(i.description).slice(0, 120) : 'NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL',
        codigo_ncm: digits(p.ncm) || '49111090',
        cest: p.cest || undefined,
        cfop: p.cfop || '5102',
        unidade_comercial: p.unit || 'UN', unidade_tributavel: p.unit || 'UN',
        quantidade_comercial: Number(i.qty), quantidade_tributavel: Number(i.qty),
        valor_unitario_comercial: Number(i.unit_price), valor_unitario_tributavel: Number(i.unit_price),
        valor_bruto: bruto,
        valor_desconto: desc > 0 ? desc : undefined,
        icms_origem: Number(p.origem ?? 0),
        icms_situacao_tributaria: p.csosn || '102',
      }
    })
    const nfTotal = r2(goodsTotal - discountShare)

    // formas de pagamento proporcionais ao valor da nota
    const paid = r2((pays || []).reduce((s: number, p: any) => s + Number(p.amount), 0))
    const ratio = paid > 0 ? (nfTotal + (goods.length === items!.length ? Number(sale.change_amount) : 0)) / paid : 1
    let acc = 0
    const formas = (pays || []).map((p: any, k: number, arr: any[]) => {
      const v = k === arr.length - 1 ? r2(nfTotal + (goods.length === items!.length ? Number(sale.change_amount) : 0) - acc) : r2(Number(p.amount) * ratio)
      acc = r2(acc + v)
      let forma = FORMA[p.method] || '99'
      if (p.method === 'mp_point' && /debit/.test(p.details?.payment_method?.type || '')) forma = '04'
      if (p.method === 'mp_point' && /pix|bank_transfer/.test(p.details?.payment_method?.type || '')) forma = '17'
      const f: any = { forma_pagamento: forma, valor_pagamento: v }
      if (['03', '04'].includes(forma)) f.tipo_integracao = p.method === 'mp_point' ? 1 : 2
      return f
    })

    const doc = digits(sale.customer_doc)
    const nf: any = {
      cnpj_emitente: digits(st.cnpj),
      data_emissao: new Date().toISOString(),
      presenca_comprador: 1,
      modalidade_frete: 9,
      local_destino: 1,
      natureza_operacao: 'VENDA AO CONSUMIDOR',
      items: itens,
      formas_pagamento: formas,
    }
    if (Number(sale.change_amount) > 0 && goods.length === items!.length) nf.valor_troco = Number(sale.change_amount)
    if (doc.length === 11) nf.cpf_destinatario = doc
    if (doc.length === 14) nf.cnpj_destinatario = doc

    const r = await fetch(`${base}/v2/nfce?ref=${ref}`, { method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify(nf) })
    const d = await r.json()
    if (!r.ok && !d.status) {
      await saveDoc({ mensagem: d.mensagem || JSON.stringify(d.erros || d) }, 'erro')
      return json({ status: 'erro', message: d.mensagem || (d.erros ? d.erros.map((e: any) => e.mensagem).join('; ') : 'Erro na emissão') })
    }
    const saved = await saveDoc(d, d.status)
    return json(saved)
  } catch (e) {
    return json({ error: (e as Error).message }, 400)
  }
})
