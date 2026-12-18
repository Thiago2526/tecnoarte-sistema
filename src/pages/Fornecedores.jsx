import { useState } from 'react'
import { Truck, Plus, MessageCircle } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp, useLoad } from '../lib/store'
import { phoneFmt, docFmt, whatsappLink } from '../lib/format'
import { Empty, Loading, Modal, SearchBox, Input, Textarea } from '../components/ui'

export default function Fornecedores() {
  const { toast } = useApp()
  const [term, setTerm] = useState('')
  const [edit, setEdit] = useState(null)
  const { data, loading, reload } = useLoad(async () => q(supabase.from('ta_suppliers').select('*').order('name')), [])
  const list = (data || []).filter((s) => !term || s.name.toLowerCase().includes(term.toLowerCase()))
  async function save() {
    if (!edit.name) return
    const row = { ...edit }; delete row.created_at
    try { edit.id ? await q(supabase.from('ta_suppliers').update(row).eq('id', edit.id)) : await q(supabase.from('ta_suppliers').insert(row)); toast('Salvo'); setEdit(null); reload() } catch (e) { toast(e.message, 'bad') }
  }
  const set = (k) => (e) => setEdit({ ...edit, [k]: e.target.value })
  return (
    <>
      <div className="page-head"><div><h1>Fornecedores</h1><p>Papel, MDF, acrílico, filamento, tecidos, aviamentos…</p></div><button className="btn primary" onClick={() => setEdit({})}><Plus size={16} /> Novo fornecedor</button></div>
      <div className="card">
        <div className="card-head"><SearchBox value={term} onChange={setTerm} style={{ flex: 1 }} /></div>
        {loading ? <Loading /> : !list.length ? <Empty icon={Truck} title="Nenhum fornecedor" /> : (
          <table className="table"><thead><tr><th>Nome</th><th>Contato</th><th>Telefone</th><th>CNPJ</th><th></th></tr></thead>
            <tbody>{list.map((s) => <tr key={s.id} className="click" onClick={() => setEdit(s)}><td><b>{s.name}</b><div className="muted small">{s.email}</div></td><td>{s.contact}</td><td>{phoneFmt(s.phone)}</td><td className="small">{docFmt(s.doc)}</td>
              <td onClick={(e) => e.stopPropagation()}>{s.phone && <a className="btn ghost sm icon" href={whatsappLink(s.phone)} target="_blank" rel="noreferrer"><MessageCircle size={15} color="#16a34a" /></a>}</td></tr>)}</tbody></table>
        )}
      </div>
      {edit && (
        <Modal title={edit.id ? 'Editar fornecedor' : 'Novo fornecedor'} onClose={() => setEdit(null)} footer={<button className="btn primary" onClick={save}>Salvar</button>}>
          <div className="grid g2">
            <Input className="spanall" label="Nome *" value={edit.name} onChange={set('name')} autoFocus />
            <Input label="CNPJ / CPF" value={edit.doc} onChange={set('doc')} /><Input label="Contato" value={edit.contact} onChange={set('contact')} />
            <Input label="Telefone / WhatsApp" value={edit.phone} onChange={set('phone')} /><Input label="E-mail" value={edit.email} onChange={set('email')} />
            <Textarea className="spanall" label="Observações" value={edit.notes} onChange={set('notes')} placeholder="Prazo de entrega, pedido mínimo, site…" />
          </div>
        </Modal>
      )}
    </>
  )
}
