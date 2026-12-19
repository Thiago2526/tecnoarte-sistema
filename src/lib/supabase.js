import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL, SUPABASE_KEY } from '../config'

// guardado antes do roteador mexer no endereço (links de e-mail do Supabase)
export const INITIAL_HASH = typeof window !== 'undefined' ? window.location.hash : ''

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'tecnoarte-auth' }
})

/** Executa uma query do supabase e lança erro legível */
export async function q(promise) {
  const { data, error } = await promise
  if (error) throw new Error(translateError(error.message))
  return data
}

export function translateError(msg = '') {
  if (msg.includes('Invalid login credentials')) return 'E-mail ou senha incorretos.'
  if (msg.includes('Email not confirmed')) return 'Confirme seu e-mail (abra o link que chegou na sua caixa de entrada).'
  if (msg.includes('User already registered')) return 'Esse e-mail já tem conta. Use "Entrar".'
  if (msg.includes('duplicate key') && msg.includes('barcode')) return 'Já existe um produto com esse código de barras.'
  if (msg.includes('duplicate key')) return 'Registro duplicado.'
  if (msg.includes('ta_one_open_cash')) return 'Já existe um caixa aberto.'
  if (msg.includes('Password should be')) return 'A senha precisa ter pelo menos 6 caracteres.'
  return msg
}

export async function uploadFile(file, folder = 'misc') {
  const ext = file.name.split('.').pop()
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const { error } = await supabase.storage.from('tecnoarte').upload(path, file, { upsert: false, cacheControl: '3600' })
  if (error) throw new Error(error.message)
  return supabase.storage.from('tecnoarte').getPublicUrl(path).data.publicUrl
}

/** Chama uma Edge Function (Mercado Pago / NFC-e) */
export async function callFn(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (error) {
    let msg = error.message
    try { const j = await error.context.json(); msg = j.error || j.message || msg } catch {}
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data
}
