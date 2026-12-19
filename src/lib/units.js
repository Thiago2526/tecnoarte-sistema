// Unidades de medida e conversões (estoque sempre guardado na unidade do produto)
export const UNITS = [
  { value: 'UN', label: 'UN · unidade' }, { value: 'PC', label: 'PC · peça' }, { value: 'PAR', label: 'PAR · par' }, { value: 'KIT', label: 'KIT · kit' },
  { value: 'CX', label: 'CX · caixa' }, { value: 'PCT', label: 'PCT · pacote' }, { value: 'DZ', label: 'DZ · dúzia' },
  { value: 'KG', label: 'KG · quilo' }, { value: 'G', label: 'G · grama' },
  { value: 'M', label: 'M · metro' }, { value: 'CM', label: 'CM · centímetro' }, { value: 'MM', label: 'MM · milímetro' },
  { value: 'M2', label: 'M² · metro quadrado' }, { value: 'CM2', label: 'CM² · centímetro quadrado' },
  { value: 'L', label: 'L · litro' }, { value: 'ML', label: 'ML · mililitro' },
  { value: 'FL', label: 'FL · folha' }, { value: 'RESMA', label: 'RESMA · resma' }, { value: 'RL', label: 'RL · rolo' }, { value: 'CHAPA', label: 'CHAPA · chapa' },
  { value: 'H', label: 'H · hora' }, { value: 'MIN', label: 'MIN · minuto' },
]
export const unitLabel = (u) => ({ M2: 'm²', CM2: 'cm²', KG: 'kg', G: 'g', M: 'm', CM: 'cm', MM: 'mm', L: 'L', ML: 'ml', H: 'h', MIN: 'min' }[u] || u)

// quantas "unidade de uso" existem em 1 "unidade de estoque"
const STD = {
  KG: { G: 1000 }, G: { KG: 0.001 },
  M: { CM: 100, MM: 1000 }, CM: { M: 0.01, MM: 10 }, MM: { M: 0.001, CM: 0.1 },
  M2: { CM2: 10000 }, CM2: { M2: 0.0001 },
  L: { ML: 1000 }, ML: { L: 0.001 },
  H: { MIN: 60 }, MIN: { H: 1 / 60 },
  DZ: { UN: 12 }, RESMA: { FL: 500 },
}

/** Unidades em que um item pode ser consumido, com o fator de conversão */
export function usageUnits(p) {
  if (!p) return []
  const out = [{ unit: p.unit, factor: 1 }]
  Object.entries(STD[p.unit] || {}).forEach(([u, f]) => out.push({ unit: u, factor: f }))
  if (p.alt_unit && Number(p.alt_factor) > 0 && !out.some((o) => o.unit === p.alt_unit)) out.push({ unit: p.alt_unit, factor: Number(p.alt_factor) })
  return out
}
export function factorFor(p, useUnit) { return usageUnits(p).find((u) => u.unit === useUnit)?.factor || 1 }
/** converte quantidade digitada na unidade de uso para a unidade de estoque */
export const toStock = (qty, p, useUnit) => Number(qty) / factorFor(p, useUnit)
/** converte da unidade de estoque para a unidade de uso */
export const fromStock = (qty, p, useUnit) => Number(qty) * factorFor(p, useUnit)

/** escolhe uma unidade “bonita” para mostrar quantidades pequenas (0,085 kg → 85 g) */
export function bestUnit(p, qtyInStock) {
  const units = usageUnits(p)
  if (Number(qtyInStock) >= 1 || units.length === 1) return p.unit
  const smaller = units.filter((u) => u.factor > 1).sort((a, b) => a.factor - b.factor)
  return (smaller.find((u) => Number(qtyInStock) * u.factor >= 1) || smaller[smaller.length - 1] || { unit: p.unit }).unit
}
export function fmtQtyUnit(qty, unit) {
  const n = Number(qty) || 0
  return `${n.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${unitLabel(unit)}`
}
