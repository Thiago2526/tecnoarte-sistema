import { useNavigate } from 'react-router-dom'
import { FileCheck2, RefreshCw, ExternalLink, Settings, CheckCircle2, Circle } from 'lucide-react'
import { supabase, q, callFn } from '../lib/supabase'
import { useApp, useLoad } from '../lib/store'
import { dateTimeFmt, money } from '../lib/format'
import { Badge, Empty, Loading } from '../components/ui'

const ST = { autorizado: 'ok', processando: 'warn', erro: 'bad', cancelado: 'bad', erro_autorizacao: 'bad' }

export default function Fiscal() {
  const { settings, toast } = useApp()
  const nav = useNavigate()
  const { data, loading, reload } = useLoad(async () => q(supabase.from('ta_fiscal_documents').select('*, sale:ta_sales(number,total)').order('created_at', { ascending: false }).limit(300)), [])
  const steps = [
    ['Dados da empresa (CNPJ, Inscrição Estadual, endereço) preenchidos', !!(settings.cnpj && settings.ie && settings.city_ibge)],
    ['Certificado digital A1 (arquivo .pfx) do CNPJ', null],
    ['Credenciamento para NFC-e na SEFAZ do seu estado e o CSC (código de segurança)', null],
    ['Conta na Focus NFe com a empresa, o certificado e o CSC cadastrados', null],
    ['Token da Focus NFe guardado no Supabase (eu configuro para você)', null],
    ['NCM correto em cada produto (confira com o contador)', null],
    ['Ativar a emissão em Configurações › Fiscal', settings.fiscal_enabled],
  ]
  async function consult(d) {
    try { const r = await callFn('nfce', { action: 'consult', sale_id: d.sale_id }); toast('Status: ' + r.status); reload() } catch (e) { toast(e.message, 'bad') }
  }
  return (
    <>
      <div className="page-head">
        <div><h1>Notas fiscais (NFC-e)</h1><p>Cupom fiscal eletrônico emitido direto da frente de caixa.</p></div>
        <div className="row"><Badge tone={settings.fiscal_enabled ? 'ok' : ''}>{settings.fiscal_enabled ? `Ativa · ${settings.fiscal_env}` : 'Desativada'}</Badge>
          <button className="btn" onClick={() => nav('/configuracoes?tab=fiscal')}><Settings size={16} /> Configurar</button></div>
      </div>
      {!settings.fiscal_enabled && (
        <div className="card card-pad mb-16">
          <h3 className="mb-8">Para começar a emitir NFC-e</h3>
          <p className="muted" style={{ marginTop: 0 }}>Hoje o cupom fiscal é eletrônico (NFC-e): você não precisa de impressora fiscal, só de uma impressora térmica comum (58 ou 80 mm) para imprimir o DANFE com QR Code. O sistema já está pronto e emite pela <b>Focus NFe</b>.</p>
          {steps.map(([t, ok], i) => <div key={i} className="row" style={{ padding: '6px 0' }}>{ok ? <CheckCircle2 size={18} color="var(--ok)" /> : <Circle size={18} className="muted" />}<span>{t}</span></div>)}
          <div className="alert info mt-16">Enquanto a nota não estiver ativa, o caixa imprime o <b>cupom não fiscal</b> normalmente.</div>
        </div>
      )}
      <div className="card">
        {loading ? <Loading /> : !data?.length ? <Empty icon={FileCheck2} title="Nenhuma NFC-e emitida ainda" /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Data</th><th>Venda</th><th>Nº / Série</th><th>Ambiente</th><th>Situação</th><th className="right">Valor</th><th></th></tr></thead>
            <tbody>{data.map((d) => <tr key={d.id}>
              <td>{dateTimeFmt(d.created_at)}</td><td>#{d.sale?.number}</td><td>{d.number ? `${d.number} / ${d.series}` : '—'}</td><td className="small">{d.env}</td>
              <td><Badge tone={ST[d.status]}>{d.status}</Badge>{d.message && d.status !== 'autorizado' && <div className="small muted" style={{ maxWidth: 320 }}>{d.message}</div>}</td>
              <td className="right b">{money(d.sale?.total)}</td>
              <td className="nowrap">{d.danfe_url && <a className="btn ghost sm" href={d.danfe_url} target="_blank" rel="noreferrer"><ExternalLink size={14} /> DANFE</a>}
                {d.status === 'processando' && <button className="btn ghost sm" onClick={() => consult(d)}><RefreshCw size={14} /> Consultar</button>}</td>
            </tr>)}</tbody>
          </table></div>
        )}
      </div>
    </>
  )
}
