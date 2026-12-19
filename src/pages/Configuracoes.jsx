import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Store, Printer, CreditCard, Plug, FileCheck2, Users, FileText, Upload, Save, Smartphone, RefreshCw, Trash2, UserPlus } from 'lucide-react'
import { supabase, q, uploadFile, callFn } from '../lib/supabase'
import { useApp, useLoad } from '../lib/store'
import { onlyDigits } from '../lib/format'
import { Input, Select, Textarea, Field, Tabs, Badge, Loading } from '../components/ui'
import { printReceipt } from '../lib/print'

export default function Configuracoes() {
  const [sp] = useSearchParams()
  const { settings, setSettings, toast, isAdmin } = useApp()
  const [tab, setTab] = useState(sp.get('tab') || 'loja')
  const [f, setF] = useState(settings)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e })
  if (!isAdmin) return <div className="alert warn">Apenas administradores acessam as configurações.</div>

  async function save(extra = {}) {
    setBusy(true)
    try {
      const row = { ...f, ...extra, receipt_width: Number(f.receipt_width), quote_validity_days: Number(f.quote_validity_days), default_deposit_pct: Number(f.default_deposit_pct) }
      delete row.updated_at
      const s = await q(supabase.from('ta_settings').update(row).eq('id', 1).select().single())
      setSettings(s); setF(s); toast('Configurações salvas')
    } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }
  async function cep(v) {
    const d = onlyDigits(v); if (d.length !== 8) return
    try { const r = await fetch(`https://viacep.com.br/ws/${d}/json/`).then((r) => r.json()); if (!r.erro) setF((x) => ({ ...x, street: r.logradouro, district: r.bairro, city: r.localidade, uf: r.uf, city_ibge: r.ibge })) } catch {}
  }
  const SaveBtn = () => <div className="row end mt-24"><button className="btn primary lg" disabled={busy} onClick={() => save()}><Save size={16} /> Salvar alterações</button></div>

  return (
    <>
      <div className="page-head"><div><h1>Configurações</h1><p>Dados da loja, cupom, formas de pagamento, maquininha, nota fiscal e usuários.</p></div></div>
      <Tabs value={tab} onChange={setTab} tabs={[
        { value: 'loja', label: 'Loja e logo', icon: Store }, { value: 'cupom', label: 'Cupom e impressora', icon: Printer },
        { value: 'pagamentos', label: 'Formas de pagamento', icon: CreditCard }, { value: 'integracoes', label: 'Maquininha', icon: Plug },
        { value: 'fiscal', label: 'Fiscal (NFC-e)', icon: FileCheck2 }, { value: 'orcamentos', label: 'Orçamentos', icon: FileText }, { value: 'usuarios', label: 'Usuários', icon: Users },
      ]} />

      {tab === 'loja' && (
        <div className="card card-pad">
          <div className="grid g3">
            <Field label="Logo da loja" className="spanall">
              <div className="row">
                <div style={{ width: 200, height: 90, border: '1px dashed var(--border-strong)', borderRadius: 12, display: 'grid', placeItems: 'center', background: '#fff' }}>
                  {f.logo_url ? <img src={f.logo_url} style={{ maxWidth: 180, maxHeight: 80 }} /> : <span className="muted small">Sem logo</span>}
                </div>
                <div className="col gap-8">
                  <label className="btn"><Upload size={16} /> Enviar logo (PNG)<input type="file" accept="image/*" hidden onChange={async (e) => {
                    const file = e.target.files[0]; if (!file) return
                    try { const url = await uploadFile(file, 'logo'); setF({ ...f, logo_url: url }); await save({ logo_url: url }) } catch (er) { toast(er.message, 'bad') }
                  }} /></label>
                  <span className="muted small">Aparece no menu, nos cupons, orçamentos e ordens de serviço.</span>
                </div>
              </div>
            </Field>
            <Field label="Cor principal do sistema"><div className="row"><input type="color" value={f.brand_color || '#1d4ed8'} onChange={set('brand_color')} style={{ width: 50, height: 40, border: 0 }} /><span className="mono small">{f.brand_color || '#1d4ed8'}</span></div></Field>
            <Input label="Nome fantasia" value={f.store_name} onChange={set('store_name')} />
            <Input label="Razão social" value={f.legal_name} onChange={set('legal_name')} />
            <Input label="CNPJ" value={f.cnpj} onChange={set('cnpj')} />
            <Input label="Inscrição Estadual" value={f.ie} onChange={set('ie')} />
            <Input label="Inscrição Municipal" value={f.im} onChange={set('im')} />
            <Select label="Regime tributário" value={f.regime_tributario} onChange={set('regime_tributario')} options={[{ value: 1, label: 'Simples Nacional' }, { value: 4, label: 'MEI' }, { value: 3, label: 'Regime normal' }]} />
            <Input label="Telefone" value={f.phone} onChange={set('phone')} />
            <Input label="WhatsApp" value={f.whatsapp} onChange={set('whatsapp')} />
            <Input label="Instagram" value={f.instagram} onChange={set('instagram')} placeholder="@tecnoarte" />
            <Input label="E-mail" value={f.email} onChange={set('email')} />
            <Input label="CEP" value={f.cep} onChange={(e) => { set('cep')(e); cep(e.target.value) }} />
            <Input label="Rua" value={f.street} onChange={set('street')} />
            <Input label="Número" value={f.number} onChange={set('number')} />
            <Input label="Bairro" value={f.district} onChange={set('district')} />
            <Input label="Cidade" value={f.city} onChange={set('city')} />
            <Input label="UF" value={f.uf} onChange={set('uf')} />
            <Input label="Código IBGE da cidade" value={f.city_ibge} onChange={set('city_ibge')} hint="preenchido pelo CEP · usado na NFC-e" />
            <Input label="Chave PIX" value={f.pix_key} onChange={set('pix_key')} hint="aparece no caixa, orçamentos e WhatsApp" />
          </div>
          <SaveBtn />
        </div>
      )}

      {tab === 'cupom' && (
        <div className="card card-pad">
          <div className="grid g2">
            <Select label="Largura da impressora térmica" value={f.receipt_width} onChange={set('receipt_width')} options={[{ value: 80, label: '80 mm (mais comum)' }, { value: 58, label: '58 mm (mini)' }]} />
            <Field label="Impressão automática"><label className="check" style={{ height: 40 }}><input type="checkbox" checked={f.auto_print} onChange={set('auto_print')} /> Imprimir o cupom ao concluir a venda</label></Field>
            <Textarea className="spanall" label="Mensagem no rodapé do cupom" value={f.receipt_footer} onChange={set('receipt_footer')} />
          </div>
          <div className="alert info mt-16">Dica: para imprimir sem a janela de confirmação, instale a impressora térmica como padrão no Windows e abra o sistema no Chrome com a opção <b className="mono">--kiosk-printing</b> no atalho. O leitor de código de barras USB funciona direto, sem instalar nada: é só passar o produto com a frente de caixa aberta.</div>
          <div className="row mt-16"><button className="btn" onClick={() => printReceipt({ sale: { number: 0, created_at: new Date().toISOString(), subtotal: 12.5, discount: 0, total: 12.5, change_amount: 7.5 }, items: [{ description: 'Teste de impressão', qty: 1, unit_price: 12.5, total: 12.5 }], payments: [{ method: 'dinheiro', amount: 20 }], settings: f, methodName: () => 'Dinheiro' })}><Printer size={16} /> Imprimir cupom de teste</button></div>
          <SaveBtn />
        </div>
      )}

      {tab === 'pagamentos' && <PaymentMethods />}
      {tab === 'integracoes' && <Integrations f={f} setF={setF} save={save} />}

      {tab === 'fiscal' && (
        <div className="card card-pad">
          <div className="alert info mb-16">A NFC-e é emitida pela <b>Focus NFe</b> (API). O token dela e o certificado ficam guardados com segurança no servidor (Supabase), nunca no navegador. Primeiro teste em <b>homologação</b> (notas sem valor fiscal); quando estiver tudo certo, mude para <b>produção</b>.</div>
          <div className="grid g3">
            <Field label="Emissão de NFC-e"><label className="check" style={{ height: 40 }}><input type="checkbox" checked={f.fiscal_enabled} onChange={set('fiscal_enabled')} /> Ativar NFC-e</label></Field>
            <Select label="Ambiente" value={f.fiscal_env} onChange={set('fiscal_env')} options={[{ value: 'homologacao', label: 'Homologação (testes)' }, { value: 'producao', label: 'Produção (valendo)' }]} />
            <Field label="Automático"><label className="check" style={{ height: 40 }}><input type="checkbox" checked={f.fiscal_auto} onChange={set('fiscal_auto')} /> Emitir em toda venda</label></Field>
          </div>
          <SaveBtn />
        </div>
      )}

      {tab === 'orcamentos' && (
        <div className="card card-pad">
          <div className="grid g2">
            <Input label="Validade padrão do orçamento (dias)" type="number" value={f.quote_validity_days} onChange={set('quote_validity_days')} />
            <Input label="Sinal padrão das encomendas (%)" type="number" value={f.default_deposit_pct} onChange={set('default_deposit_pct')} />
            <Textarea className="spanall" label="Condições padrão do orçamento" value={f.quote_terms} onChange={set('quote_terms')} />
          </div>
          <SaveBtn />
        </div>
      )}

      {tab === 'usuarios' && <UsersTab />}
    </>
  )
}

function PaymentMethods() {
  const { methods, setMethods, toast } = useApp()
  async function upd(m, patch) {
    try { await q(supabase.from('ta_payment_methods').update(patch).eq('key', m.key)); setMethods(methods.map((x) => x.key === m.key ? { ...x, ...patch } : x)) } catch (e) { toast(e.message, 'bad') }
  }
  return (
    <div className="card">
      <div className="card-head"><div><h3>Formas de pagamento e taxas</h3><div className="muted small">As taxas e prazos servem para calcular o valor líquido e quando o dinheiro cai na conta.</div></div></div>
      <table className="table">
        <thead><tr><th>Ativa</th><th>Nome</th><th style={{ width: 140 }}>Taxa (%)</th><th style={{ width: 160 }}>Recebe em (dias)</th></tr></thead>
        <tbody>{methods.map((m) => (
          <tr key={m.key}>
            <td><input type="checkbox" checked={m.active} onChange={(e) => upd(m, { active: e.target.checked })} /></td>
            <td><input className="input" defaultValue={m.name} onBlur={(e) => e.target.value !== m.name && upd(m, { name: e.target.value })} />{m.integrated && <Badge tone="brand">integrada</Badge>}</td>
            <td><input className="input" inputMode="decimal" defaultValue={String(m.fee_pct).replace('.', ',')} onBlur={(e) => upd(m, { fee_pct: parseFloat(e.target.value.replace(',', '.')) || 0 })} /></td>
            <td><input className="input" type="number" defaultValue={m.days_to_receive} onBlur={(e) => upd(m, { days_to_receive: +e.target.value || 0 })} /></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  )
}

function Integrations({ f, setF, save }) {
  const { toast } = useApp()
  const [terms, setTerms] = useState(null)
  const [busy, setBusy] = useState(false)
  async function list() {
    setBusy(true)
    try { const r = await callFn('mp-point', { action: 'terminals' }); setTerms(r.terminals || []) } catch (e) { toast('Mercado Pago: ' + e.message, 'bad') } finally { setBusy(false) }
  }
  async function pdv(id) {
    setBusy(true)
    try { await callFn('mp-point', { action: 'set_pdv', terminal_id: id }); toast('Maquininha em modo PDV. Reinicie a maquininha.'); list() } catch (e) { toast(e.message, 'bad') } finally { setBusy(false) }
  }
  return (
    <div className="grid g2">
      <div className="card card-pad">
        <div className="row mb-8"><Smartphone size={22} color="#009ee3" /><h3 className="grow">Mercado Pago Point (integrada)</h3><Badge tone={f.mp_enabled ? 'ok' : ''}>{f.mp_enabled ? 'Ativa' : 'Desativada'}</Badge></div>
        <p className="muted small" style={{ marginTop: 0 }}>Funciona com a <b>Point Smart 1, Point Smart 2 e Point Pro 2</b>. O caixa manda o valor direto para a maquininha e recebe a confirmação sozinho, sem digitar o valor duas vezes.</p>
        <ol className="small" style={{ paddingLeft: 18, lineHeight: 1.7 }}>
          <li>No painel <b>mercadopago.com.br/developers</b>, crie uma aplicação (“Pagamentos presenciais / Point”).</li>
          <li>Copie o <b>Access Token de produção</b> e me envie por um canal seguro: eu guardo como segredo no Supabase. Não cole aqui no sistema.</li>
          <li>Clique em <b>Buscar maquininhas</b>, coloque a sua em <b>modo PDV</b> e selecione-a.</li>
        </ol>
        <div className="row wrap mt-8">
          <label className="check"><input type="checkbox" checked={f.mp_enabled} onChange={(e) => setF({ ...f, mp_enabled: e.target.checked })} /> Ativar no caixa</label>
          <button className="btn" disabled={busy} onClick={list}><RefreshCw size={16} /> Buscar maquininhas</button>
        </div>
        {terms && (terms.length ? (
          <table className="table mt-16"><tbody>{terms.map((t) => (
            <tr key={t.id}><td className="mono small">{t.id}</td><td><Badge tone={t.operating_mode === 'PDV' ? 'ok' : 'warn'}>{t.operating_mode}</Badge></td>
              <td className="nowrap">{t.operating_mode !== 'PDV' && <button className="btn sm" onClick={() => pdv(t.id)}>Modo PDV</button>}
                <button className={`btn sm ${f.mp_terminal_id === t.id ? 'success' : ''}`} onClick={() => setF({ ...f, mp_terminal_id: t.id })}>{f.mp_terminal_id === t.id ? 'Selecionada' : 'Usar esta'}</button></td></tr>
          ))}</tbody></table>
        ) : <div className="alert warn mt-16">Nenhuma maquininha encontrada nesta conta.</div>)}
        {f.mp_terminal_id && <div className="small muted mt-8">Maquininha: <span className="mono">{f.mp_terminal_id}</span></div>}
        <div className="row end mt-16"><button className="btn primary" onClick={() => save()}><Save size={16} /> Salvar</button></div>
      </div>
      <div className="card card-pad">
        <div className="row mb-8"><CreditCard size={22} color="#00b894" /><h3 className="grow">InfinitePay</h3><Badge>Manual</Badge></div>
        <p className="muted small" style={{ marginTop: 0 }}>A maquininha física da InfinitePay <b>não permite</b> receber o valor de outro sistema. No caixa, escolha <b>“InfinitePay (maquininha)”</b>, passe o valor nela e confirme no sistema. A taxa configurada em <i>Formas de pagamento</i> é descontada no financeiro.</p>
        <p className="muted small">Ela permite integração só no modo <b>InfiniteTap</b> (celular como maquininha) e por <b>link de pagamento</b>. Se um dia quiser, dá para adicionar.</p>
        <div className="alert info small">Recomendação: use a <b>Mercado Pago Point</b> como maquininha principal do caixa (integrada) e a InfinitePay como reserva.</div>
      </div>
    </div>
  )
}

function UsersTab() {
  const { toast, profile, confirm } = useApp()
  const { data, loading, reload } = useLoad(async () => {
    const [users, invites] = await Promise.all([q(supabase.from('ta_profiles').select('*').order('created_at')), q(supabase.from('ta_allowed_emails').select('*').order('created_at'))])
    return { users, invites }
  }, [])
  const [inv, setInv] = useState({ email: '', name: '', role: 'vendedor' })
  const ROLES = [{ value: 'admin', label: 'Administrador' }, { value: 'gerente', label: 'Gerente' }, { value: 'vendedor', label: 'Vendedor (caixa)' }, { value: 'producao', label: 'Produção' }]
  if (loading) return <Loading />
  return (
    <div className="grid g2">
      <div className="card">
        <div className="card-head"><h3>Usuários</h3></div>
        <table className="table"><tbody>{data.users.map((u) => (
          <tr key={u.id}><td><b>{u.name}</b><div className="muted small">{u.email}</div></td>
            <td style={{ width: 170 }}><select className="input" value={u.role} disabled={u.id === profile.id} onChange={async (e) => { await q(supabase.from('ta_profiles').update({ role: e.target.value }).eq('id', u.id)); reload() }}>{ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select></td>
            <td><label className="check"><input type="checkbox" checked={u.active} disabled={u.id === profile.id} onChange={async (e) => { await q(supabase.from('ta_profiles').update({ active: e.target.checked }).eq('id', u.id)); reload() }} /> Ativo</label></td></tr>
        ))}</tbody></table>
      </div>
      <div className="card card-pad">
        <h3 className="mb-8"><UserPlus size={18} style={{ verticalAlign: -3 }} /> Liberar acesso para funcionário</h3>
        <p className="muted small" style={{ marginTop: 0 }}>Libere o e-mail aqui. Depois a pessoa abre o sistema, clica em “Criar acesso” e cria a senha dela.</p>
        <div className="col">
          <Input label="E-mail" value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} />
          <div className="grid g2"><Input label="Nome" value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} /><Select label="Função" value={inv.role} onChange={(e) => setInv({ ...inv, role: e.target.value })} options={ROLES} /></div>
          <button className="btn primary" onClick={async () => { if (!inv.email) return; try { await q(supabase.from('ta_allowed_emails').insert({ ...inv, email: inv.email.trim().toLowerCase() })); toast('Acesso liberado'); setInv({ email: '', name: '', role: 'vendedor' }); reload() } catch (e) { toast(e.message, 'bad') } }}>Liberar acesso</button>
        </div>
        {data.invites.length > 0 && <table className="table mt-16"><tbody>{data.invites.map((i) => <tr key={i.email}><td>{i.email}<div className="muted small">{i.role}</div></td><td><button className="btn ghost sm icon" onClick={async () => { if (await confirm({ message: 'Remover liberação?' })) { await q(supabase.from('ta_allowed_emails').delete().eq('email', i.email)); reload() } }}><Trash2 size={14} /></button></td></tr>)}</tbody></table>}
      </div>
    </div>
  )
}
