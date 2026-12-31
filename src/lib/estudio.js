import { supabase, q } from './supabase'
import { fileSlug } from './arte'

const pub = (path) => supabase.storage.from('tecnoarte').getPublicUrl(path).data.publicUrl
export const canvasBlob = (c, type = 'image/jpeg', ql = 0.9) => new Promise((res, rej) => c.toBlob((b) => b ? res(b) : rej(new Error('Não consegui gerar a imagem.')), type, ql))

/** Galeria: fotos de mockup guardadas na pasta mockups/ do armazenamento da loja */
export async function saveToGallery(blob, name) {
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `mockups/${Date.now()}-${fileSlug(name)}.${ext}`
  await q(supabase.storage.from('tecnoarte').upload(path, blob, { cacheControl: '31536000', contentType: blob.type }))
  return pub(path)
}
export async function listGallery() {
  const d = await q(supabase.storage.from('tecnoarte').list('mockups', { limit: 500, sortBy: { column: 'name', order: 'desc' } }))
  return d.filter((f) => f.id).map((f) => ({ path: `mockups/${f.name}`, url: pub(`mockups/${f.name}`), name: f.name.replace(/^\d+-/, '').replace(/\.\w+$/, '').replace(/-/g, ' ') }))
}
export const removeFromGallery = (path) => q(supabase.storage.from('tecnoarte').remove([path]))

/** Catálogo público: um arquivo só com o que o cliente pode ver. O banco continua fechado. */
const catPath = (slug) => `catalogos/${slug}.json`
export const catalogLink = (slug) => `${location.origin}${location.pathname}#/c/${slug}`
export async function publishCatalog(slug, data) {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
  await q(supabase.storage.from('tecnoarte').upload(catPath(slug), blob, { upsert: true, cacheControl: '60', contentType: 'application/json' }))
}
export const unpublishCatalog = (slug) => q(supabase.storage.from('tecnoarte').remove([catPath(slug)]))
/** Serviço feito na hora, no balcão: não tem encomenda nem estoque para mostrar */
export const isCounter = (i) => { const t = `${i.name || ''} ${i.section || ''}`; return /c[óo]pia|xerox|digitaliza|escanea|plastifica|lamina[çc]|encaderna/i.test(t) || (/impress[ãa]o/i.test(t) && /\ba[34]\b|p&b|preto e branco/i.test(t) && !/3d/i.test(t)) }
/** Só na loja: aparece na tabela de preços, sem carrinho. Item antigo, sem a marcação, vai pelo tipo de serviço */
export const isLocal = (i) => i.local ?? (!i.order && !i.stk && isCounter(i))
/** Estoque ao vivo dos itens de um catálogo publicado: { idDoItem: quantidade } */
export async function fetchCatalogStock(slug) {
  const { data, error } = await supabase.rpc('ta_catalog_stock', { p_slug: slug })
  return error ? {} : data || {}
}
export async function fetchCatalog(slug) {
  if (!/^[a-z0-9-]+$/.test(slug || '')) return null
  const r = await fetch(`${pub(catPath(slug))}?t=${Math.floor(Date.now() / 60000)}`)
  return r.ok ? r.json() : null
}

export function recall(key, init) { // só para lembrar valores neste computador
  try { return { ...init, ...JSON.parse(localStorage.getItem('estudio-' + key) || '{}') } } catch { return init }
}
export function remember(key, v) { try { localStorage.setItem('estudio-' + key, JSON.stringify(v)) } catch { /* sem armazenamento */ } }
