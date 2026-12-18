export const SERVICE_TYPES = [
  { value: 'laser_gravacao', label: 'Gravação a laser', color: '#f97316' },
  { value: 'laser_corte', label: 'Corte a laser (MDF/acrílico)', color: '#fb923c' },
  { value: 'iluminacao', label: 'Iluminação / Luminária LED', color: '#eab308' },
  { value: 'impressao_3d', label: 'Impressão 3D', color: '#8b5cf6' },
  { value: 'grafica', label: 'Gráfica (cartões, panfletos, banners)', color: '#0ea5e9' },
  { value: 'laminacao', label: 'Laminação / plastificação', color: '#38bdf8' },
  { value: 'silhouette', label: 'Silhouette (recorte / vinil / adesivo)', color: '#14b8a6' },
  { value: 'sublimacao', label: 'Sublimação (canecas, azulejos, copos)', color: '#ca8a04' },
  { value: 'camiseta', label: 'Camisetas e têxteis', color: '#22c55e' },
  { value: 'festas', label: 'Festas (topos de bolo, lembrancinhas)', color: '#f43f5e' },
  { value: 'brindes', label: 'Brindes e chaveiros', color: '#10b981' },
  { value: 'papelaria', label: 'Papelaria personalizada', color: '#a855f7' },
  { value: 'outro', label: 'Outro', color: '#64748b' },
]
export const serviceLabel = (v) => SERVICE_TYPES.find((s) => s.value === v)?.label || v
export const serviceColor = (v) => SERVICE_TYPES.find((s) => s.value === v)?.color || '#64748b'

export const ORDER_STATUS = [
  { value: 'aguardando_arte', label: 'Aguardando arte', short: 'Arte', color: '#94a3b8', tone: '' },
  { value: 'aprovacao', label: 'Arte em aprovação', short: 'Aprovação', color: '#0ea5e9', tone: 'info' },
  { value: 'fila', label: 'Na fila', short: 'Fila', color: '#a855f7', tone: 'brand' },
  { value: 'producao', label: 'Em produção', short: 'Produção', color: '#f97316', tone: 'accent' },
  { value: 'acabamento', label: 'Acabamento', short: 'Acabamento', color: '#eab308', tone: 'warn' },
  { value: 'pronto', label: 'Pronto p/ retirar', short: 'Pronto', color: '#16a34a', tone: 'ok' },
  { value: 'entregue', label: 'Entregue', short: 'Entregue', color: '#334155', tone: '' },
  { value: 'cancelado', label: 'Cancelado', short: 'Cancelado', color: '#dc2626', tone: 'bad' },
]
export const FLOW = ORDER_STATUS.filter((s) => !['cancelado'].includes(s.value))
export const statusInfo = (v) => ORDER_STATUS.find((s) => s.value === v) || { label: v, color: '#999', tone: '' }

// checklist sugerido por tipo de serviço
export const CHECKLIST_TEMPLATES = {
  laser_gravacao: ['Receber arte/foto do cliente', 'Vetorizar / ajustar arte', 'Enviar prévia para aprovação', 'Teste de potência no material', 'Gravar', 'Limpar e embalar'],
  laser_corte: ['Receber medidas', 'Desenhar arquivo de corte', 'Aprovar prévia', 'Cortar', 'Lixar / montar / colar', 'Embalar'],
  iluminacao: ['Definir arte e cor do LED', 'Gravar acrílico', 'Cortar base (MDF)', 'Montar fita LED / fonte / controle', 'Testar acendimento', 'Embalar com manual'],
  impressao_3d: ['Modelo 3D recebido / criado', 'Fatiar (filamento, tempo)', 'Imprimir', 'Retirar suportes / acabamento', 'Pintura (se houver)', 'Embalar'],
  grafica: ['Arte recebida / criada', 'Aprovação da arte', 'Imprimir', 'Refile / corte / laminação', 'Embalar'],
  silhouette: ['Arte vetorizada', 'Aprovação', 'Recortar', 'Retirar excesso (depilar)', 'Aplicar transfer', 'Embalar'],
  sublimacao: ['Arte no tamanho do produto', 'Aprovação', 'Imprimir papel sublimático', 'Prensar', 'Conferir e embalar'],
  camiseta: ['Conferir tamanhos e quantidades', 'Arte aprovada', 'Imprimir / recortar', 'Prensar / estampar', 'Dobrar e embalar'],
  festas: ['Tema e nomes conferidos', 'Arte aprovada', 'Produzir peças', 'Montagem', 'Embalar'],
  brindes: ['Quantidade e modelo definidos', 'Arte aprovada', 'Produzir', 'Conferir quantidade', 'Embalar'],
  laminacao: ['Conferir material e tamanho', 'Escolher acabamento (fosco/brilho)', 'Laminar', 'Refilar', 'Embalar'],
  papelaria: ['Arte aprovada', 'Imprimir', 'Encadernar / montar', 'Embalar'],
  outro: ['Detalhes conferidos', 'Produzir', 'Conferir', 'Embalar'],
}

export const AREAS = [
  { value: 'papelaria', label: 'Papelaria' }, { value: 'armarinho', label: 'Armarinho' }, { value: 'grafica', label: 'Gráfica' },
  { value: 'laser', label: 'Laser' }, { value: 'iluminacao', label: 'Iluminação' }, { value: 'impressao3d', label: 'Impressão 3D' },
  { value: 'silhouette', label: 'Silhouette' }, { value: 'sublimacao', label: 'Sublimação' }, { value: 'camisetas', label: 'Camisetas' },
  { value: 'festas', label: 'Festas' }, { value: 'brindes', label: 'Brindes' }, { value: 'materia_prima', label: 'Matéria-prima' },
]

export const QUOTE_STATUS = {
  rascunho: { label: 'Rascunho', tone: '' }, enviado: { label: 'Enviado', tone: 'info' }, aprovado: { label: 'Aprovado', tone: 'ok' },
  recusado: { label: 'Recusado', tone: 'bad' }, convertido: { label: 'Virou encomenda', tone: 'brand' }, expirado: { label: 'Expirado', tone: 'warn' },
}
export const UNITS = ['UN', 'PC', 'CX', 'PCT', 'KG', 'G', 'M', 'CM', 'M2', 'L', 'ML', 'FL', 'RL', 'H', 'MIN', 'PAR', 'JG', 'KIT']
