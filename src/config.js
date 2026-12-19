// Dados PÚBLICOS do Supabase (podem ficar no código: a proteção é feita pelas
// regras de segurança RLS do banco). Chaves secretas (Mercado Pago, Focus NFe)
// NUNCA ficam aqui: elas são guardadas como "secrets" das Edge Functions.
export const SUPABASE_URL = 'https://khgkneegpxcgufslupby.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_yiQJTpp-mB2sD3QGtSBrOA_euX6346G'
export const APP_NAME = 'Tecnoarte'
// logo padrão (pasta public/). Se você enviar outra em Configurações, ela substitui esta.
export const DEFAULT_LOGO = typeof document !== 'undefined' ? new URL('logo.png', document.baseURI).href : 'logo.png'
