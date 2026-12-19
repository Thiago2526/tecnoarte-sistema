-- Matéria-prima: item que também é insumo, ficha técnica (BOM) e materiais usados nas encomendas.
-- A venda baixa as matérias-primas da ficha técnica; o cancelamento devolve tudo.
-- (Aplicada no Supabase pela migração "tecnoarte_materia_prima"; ver também ta_finalize_sale/ta_cancel_sale atualizadas.)
alter table public.ta_products add column if not exists is_material boolean not null default false;
update public.ta_products set is_material = true where type = 'materia_prima';

create table if not exists public.ta_product_materials (
  id bigserial primary key,
  product_id bigint not null references public.ta_products(id) on delete cascade,
  material_id bigint not null references public.ta_products(id),
  qty numeric(12,3) not null check (qty > 0),
  created_at timestamptz not null default now(),
  unique (product_id, material_id)
);
alter table public.ta_product_materials enable row level security;
create policy staff_all on public.ta_product_materials for all to authenticated using (public.ta_is_staff()) with check (public.ta_is_staff());

create table if not exists public.ta_order_materials (
  id bigserial primary key,
  order_id bigint not null references public.ta_orders(id) on delete cascade,
  material_id bigint not null references public.ta_products(id),
  qty numeric(12,3) not null check (qty > 0),
  unit_cost numeric(12,4) not null default 0,
  note text,
  user_id uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.ta_order_materials enable row level security;
create policy staff_all on public.ta_order_materials for all to authenticated using (public.ta_is_staff()) with check (public.ta_is_staff());
-- gatilho ta_tg_order_material: insert baixa estoque (producao), delete estorna (ajuste)

-- Unidades: medida alternativa de uso (ex.: 1 CHAPA = 2400 CM2) e unidade usada na ficha/encomenda
alter table public.ta_products add column if not exists alt_unit text;
alter table public.ta_products add column if not exists alt_factor numeric(14,4);
alter table public.ta_product_materials add column if not exists use_unit text;
alter table public.ta_order_materials add column if not exists use_unit text;
