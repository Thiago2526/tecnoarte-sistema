# Tecnoarte · Sistema de gestão

Sistema completo da **Tecnoarte** (gráfica, papelaria, armarinho e personalizados): frente de caixa com leitor de código de barras, cupom/NFC-e, maquininha Mercado Pago Point integrada, estoque, orçamentos, encomendas (produção), financeiro, caixa e relatórios.

**Endereço:** https://thiago2526.github.io/tecnoarte-sistema/

## Módulos
| Módulo | O que faz |
|---|---|
| Painel | Vendas do dia/mês, contas, encomendas atrasadas, estoque baixo |
| Frente de caixa (F1) | Leitor de código de barras USB ou câmera, `3*código`, desconto, vários pagamentos, troco, fiado, cupom 58/80 mm, NFC-e |
| Caixa | Abertura, sangria, suprimento, fechamento com conferência e comprovante |
| Orçamentos | PDF/impressão, envio por WhatsApp, aprovação vira encomenda com sinal |
| Encomendas | Quadro (kanban) arte → aprovação → fila → produção → acabamento → pronto → entregue; checklist por tipo de serviço, arte anexada, pagamentos, histórico, aviso no WhatsApp, OS impressa |
| Estúdio | Mockup 3D (caneca, xícara, copo, camiseta, placas, chaveiro…), fatiador 3D com perfil da AD5X e cálculo de preço, laser (G-code GRBL, SVG, quadro de teste), galeria e catálogo com link público (`#/c/nome`) ou PDF |
| Produtos e serviços | Código de barras (gera EAN interno), margem/markup, categorias, foto, dados fiscais, etiquetas |
| Estoque | Entrada de mercadoria (com contas a pagar), perdas, uso na produção, inventário |
| Financeiro | Contas a pagar/receber, recorrentes e parceladas, taxas de cartão, fluxo de caixa, DRE |
| Relatórios | Vendas por dia, pagamento, categoria, curva ABC, encomendas por serviço, exportação CSV |
| Configurações | Loja/logo/cores, impressora, taxas, Mercado Pago Point, NFC-e, usuários e permissões |

## Tecnologia
- React + Vite, hospedado no GitHub Pages (deploy automático a cada push na `main`).
- Supabase (Postgres + Auth + Storage + Edge Functions). Tabelas com prefixo `ta_`, com RLS: só usuários liberados acessam.
- Edge Functions: `mp-point` (Mercado Pago Point, API de Orders) e `nfce` (Focus NFe).

## Licença do fatiador
A aba Estúdio > Impressão 3D usa [three-slicer](https://github.com/kimgh06/Three_Slicer) (derivado do OrcaSlicer), licença AGPL-3.0-or-later. Por isso o código deste sistema precisa continuar disponível para quem o usa.

## Segredos (nunca vão para o código)
Configure no Supabase → Edge Functions → Secrets:
- `MP_ACCESS_TOKEN`: Access Token de produção da aplicação Mercado Pago
- `FOCUS_NFE_TOKEN` / `FOCUS_NFE_TOKEN_HOMOLOG`: tokens da Focus NFe

## Banco de dados
`supabase/migrations/` contém o schema completo.
