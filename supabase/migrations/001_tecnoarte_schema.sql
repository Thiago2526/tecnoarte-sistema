-- =====================================================================
-- TECNOARTE · Sistema de gestão (PDV, estoque, financeiro, orçamentos,
-- produção e fiscal) · Schema Supabase / Postgres
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Utilitário: updated_at automático
-- ---------------------------------------------------------------------
create or replace function public.ta_tg_set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Configurações da loja (linha única id = 1)
-- ---------------------------------------------------------------------
create table if not exists public.ta_settings (
  id               int primary key default 1 check (id = 1),
  store_name       text not null default 'Tecnoarte',
  legal_name       text,
  cnpj             text,
  ie               text,
  im               text,
  regime_tributario int not null default 1,          -- 1 = Simples Nacional
  phone            text,
  whatsapp         text,
  email            text,
  instagram        text,
  cep              text,
  street           text,
  number           text,
  district         text,
  city             text,
  uf               text,
  city_ibge        text,
  logo_url         text,
  pix_key          text,
  receipt_width    int  not null default 80,           -- 58 ou 80 mm
  receipt_footer   text default 'Obrigado pela preferência! Volte sempre.',
  auto_print       boolean not null default true,
  fiscal_enabled   boolean not null default false,
  fiscal_env       text not null default 'homologacao' check (fiscal_env in ('homologacao','producao')),
  fiscal_auto      boolean not null default false,     -- emitir NFC-e automaticamente ao finalizar
  mp_enabled       boolean not null default false,
  mp_terminal_id   text,
  quote_validity_days int not null default 7,
  quote_terms      text default 'Orçamento válido pelo prazo indicado. Produção iniciada após aprovação da arte e pagamento do sinal de 50%.',
  default_deposit_pct numeric(5,2) not null default 50,
  updated_at       timestamptz not null default now()
);
insert into public.ta_settings (id) values (1) on conflict do nothing;

-- ---------------------------------------------------------------------
-- Usuários (perfis) e convites
-- ---------------------------------------------------------------------
create table if not exists public.ta_profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  name       text,
  email      text,
  role       text not null default 'vendedor' check (role in ('admin','gerente','vendedor','producao')),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.ta_allowed_emails (
  email      text primary key,
  role       text not null default 'vendedor',
  name       text,
  created_at timestamptz not null default now()
);

-- Acesso ao sistema: o projeto Supabase é compartilhado com outros sites,
-- então NÃO usamos gatilho em auth.users. Depois de entrar, o app chama
-- ta_claim_access(): o primeiro usuário vira administrador; depois disso,
-- só e-mails liberados pelo administrador (ta_allowed_emails) ganham acesso.
create or replace function public.ta_claim_access(p_name text default null) returns public.ta_profiles
language plpgsql security definer set search_path = public as $$
declare
  v_prof    public.ta_profiles;
  v_allowed public.ta_allowed_emails%rowtype;
  v_email   text := (select email from auth.users where id = auth.uid());
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  select * into v_prof from public.ta_profiles where id = auth.uid();
  if found then return v_prof; end if;
  perform pg_advisory_xact_lock(778899);
  if not exists (select 1 from public.ta_profiles) then
    insert into public.ta_profiles (id, name, email, role)
    values (auth.uid(), coalesce(nullif(p_name,''), split_part(v_email,'@',1)), v_email, 'admin')
    returning * into v_prof;
    return v_prof;
  end if;
  select * into v_allowed from public.ta_allowed_emails where lower(email) = lower(v_email);
  if not found then
    raise exception 'Sem acesso: peça ao administrador da Tecnoarte para liberar o e-mail %', v_email;
  end if;
  insert into public.ta_profiles (id, name, email, role)
  values (auth.uid(), coalesce(v_allowed.name, nullif(p_name,''), split_part(v_email,'@',1)), v_email, v_allowed.role)
  returning * into v_prof;
  return v_prof;
end $$;
grant execute on function public.ta_claim_access(text) to authenticated;

-- Diz à tela de login se ainda não existe nenhum usuário (primeiro acesso)
create or replace function public.ta_is_first_access() returns boolean
language sql security definer set search_path = public as $$
  select not exists (select 1 from public.ta_profiles);
$$;
grant execute on function public.ta_is_first_access() to anon, authenticated;

create or replace function public.ta_current_role_name() returns text
language sql stable security definer set search_path = public as $$
  select role from public.ta_profiles where id = auth.uid();
$$;

-- ---------------------------------------------------------------------
-- Cadastros
-- ---------------------------------------------------------------------
create table if not exists public.ta_categories (
  id         bigserial primary key,
  name       text not null,
  area       text not null default 'papelaria',  -- papelaria, armarinho, grafica, laser, impressao3d, silhouette, sublimacao, camisetas, servicos
  color      text default '#6366f1',
  created_at timestamptz not null default now()
);

create table if not exists public.ta_suppliers (
  id         bigserial primary key,
  name       text not null,
  doc        text,
  contact    text,
  phone      text,
  email      text,
  notes      text,
  created_at timestamptz not null default now()
);

create table if not exists public.ta_customers (
  id         bigserial primary key,
  name       text not null,
  doc        text,                   -- CPF/CNPJ
  phone      text,
  email      text,
  birthday   date,
  cep        text,
  street     text,
  number     text,
  district   text,
  city       text,
  uf         text,
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ta_customers_name_idx on public.ta_customers using gin (to_tsvector('portuguese', name));
create trigger customers_updated before update on public.ta_customers for each row execute function public.ta_tg_set_updated_at();

create table if not exists public.ta_products (
  id          bigserial primary key,
  sku         text,
  barcode     text unique,
  name        text not null,
  description text,
  category_id bigint references public.ta_categories(id) on delete set null,
  supplier_id bigint references public.ta_suppliers(id) on delete set null,
  type        text not null default 'produto' check (type in ('produto','servico','materia_prima')),
  unit        text not null default 'UN',
  cost        numeric(12,2) not null default 0,
  price       numeric(12,2) not null default 0,
  stock       numeric(12,3) not null default 0,
  min_stock   numeric(12,3) not null default 0,
  track_stock boolean not null default true,
  location    text,
  image_url   text,
  -- dados fiscais (NFC-e)
  ncm         text default '49111090',
  cfop        text default '5102',
  cest        text,
  csosn       text default '102',
  origem      int  default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists ta_products_name_idx on public.ta_products (lower(name));
create index if not exists ta_products_sku_idx on public.ta_products (sku);
create trigger products_updated before update on public.ta_products for each row execute function public.ta_tg_set_updated_at();

-- ---------------------------------------------------------------------
-- Estoque: toda alteração passa por uma movimentação
-- ---------------------------------------------------------------------
create table if not exists public.ta_stock_movements (
  id         bigserial primary key,
  product_id bigint not null references public.ta_products(id) on delete cascade,
  type       text not null check (type in ('entrada','saida','ajuste','venda','cancelamento','producao','perda')),
  qty        numeric(12,3) not null,        -- positivo entra, negativo sai
  unit_cost  numeric(12,2),
  reason     text,
  ref_type   text,
  ref_id     bigint,
  user_id    uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists ta_stock_mov_product_idx on public.ta_stock_movements (product_id, created_at desc);

create or replace function public.ta_tg_apply_stock() returns trigger
language plpgsql as $$
begin
  if new.type = 'ajuste' and new.reason like 'INVENTARIO:%' then
    -- inventário: qty já é a diferença calculada pelo app
    null;
  end if;
  update public.ta_products set stock = stock + new.qty where id = new.product_id;
  if new.type = 'entrada' and new.unit_cost is not null and new.unit_cost > 0 then
    update public.ta_products set cost = new.unit_cost where id = new.product_id;
  end if;
  return new;
end $$;
create trigger stock_apply after insert on public.ta_stock_movements for each row execute function public.ta_tg_apply_stock();

-- ---------------------------------------------------------------------
-- Formas de pagamento (com taxas para calcular o líquido)
-- ---------------------------------------------------------------------
create table if not exists public.ta_payment_methods (
  key       text primary key,
  name      text not null,
  fee_pct   numeric(6,3) not null default 0,
  days_to_receive int not null default 0,
  active    boolean not null default true,
  integrated boolean not null default false,
  sort      int not null default 0
);
insert into public.ta_payment_methods (key, name, fee_pct, days_to_receive, integrated, sort) values
  ('dinheiro',    'Dinheiro',                0,    0, false, 1),
  ('pix',         'PIX',                     0,    0, false, 2),
  ('debito',      'Cartão de débito',        1.99, 1, false, 3),
  ('credito',     'Cartão de crédito',       4.98, 30, false, 4),
  ('mp_point',    'Mercado Pago Point',      0,    0, true,  5),
  ('infinitepay', 'InfinitePay (maquininha)',0,    0, false, 6),
  ('crediario',   'Fiado / A prazo',         0,    30, false, 7),
  ('vale',        'Vale / Crédito do cliente',0,   0, false, 8)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- Caixa (abertura / fechamento / sangria / suprimento)
-- ---------------------------------------------------------------------
create table if not exists public.ta_cash_sessions (
  id              bigserial primary key,
  status          text not null default 'aberto' check (status in ('aberto','fechado')),
  opened_by       uuid default auth.uid(),
  opened_at       timestamptz not null default now(),
  opening_amount  numeric(12,2) not null default 0,
  closed_by       uuid,
  closed_at       timestamptz,
  counted_amount  numeric(12,2),
  expected_amount numeric(12,2),
  notes           text
);
create unique index if not exists ta_one_open_cash on public.ta_cash_sessions ((status)) where status = 'aberto';

create table if not exists public.ta_cash_movements (
  id         bigserial primary key,
  session_id bigint not null references public.ta_cash_sessions(id) on delete cascade,
  type       text not null check (type in ('sangria','suprimento')),
  amount     numeric(12,2) not null check (amount > 0),
  reason     text,
  user_id    uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Vendas
-- ---------------------------------------------------------------------
create sequence if not exists public.ta_sales_number_seq start 1;
create table if not exists public.ta_sales (
  id            bigserial primary key,
  number        bigint not null default nextval('public.ta_sales_number_seq'),
  customer_id   bigint references public.ta_customers(id) on delete set null,
  customer_doc  text,                 -- CPF na nota
  session_id    bigint references public.ta_cash_sessions(id),
  user_id       uuid default auth.uid(),
  origin        text not null default 'pdv',
  order_id      bigint,
  subtotal      numeric(12,2) not null default 0,
  discount      numeric(12,2) not null default 0,
  total         numeric(12,2) not null default 0,
  paid          numeric(12,2) not null default 0,
  change_amount numeric(12,2) not null default 0,
  status        text not null default 'concluida' check (status in ('concluida','cancelada')),
  fiscal_status text not null default 'nao_emitido' check (fiscal_status in ('nao_emitido','processando','autorizado','erro','cancelado')),
  notes         text,
  cancel_reason text,
  canceled_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists ta_sales_created_idx on public.ta_sales (created_at desc);

create table if not exists public.ta_sale_items (
  id          bigserial primary key,
  sale_id     bigint not null references public.ta_sales(id) on delete cascade,
  product_id  bigint references public.ta_products(id) on delete set null,
  description text not null,
  qty         numeric(12,3) not null,
  unit_price  numeric(12,2) not null,
  discount    numeric(12,2) not null default 0,
  total       numeric(12,2) not null,
  cost        numeric(12,2) not null default 0
);
create index if not exists ta_sale_items_sale_idx on public.ta_sale_items (sale_id);

create table if not exists public.ta_sale_payments (
  id           bigserial primary key,
  sale_id      bigint not null references public.ta_sales(id) on delete cascade,
  method       text not null references public.ta_payment_methods(key),
  amount       numeric(12,2) not null,
  installments int not null default 1,
  external_id  text,           -- id da order no Mercado Pago
  details      jsonb,
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Orçamentos
-- ---------------------------------------------------------------------
create sequence if not exists public.ta_quotes_number_seq start 1;
create table if not exists public.ta_quotes (
  id            bigserial primary key,
  number        bigint not null default nextval('public.ta_quotes_number_seq'),
  customer_id   bigint references public.ta_customers(id) on delete set null,
  customer_name text,
  customer_phone text,
  status        text not null default 'rascunho' check (status in ('rascunho','enviado','aprovado','recusado','convertido','expirado')),
  valid_until   date,
  delivery_days int,
  subtotal      numeric(12,2) not null default 0,
  discount      numeric(12,2) not null default 0,
  total         numeric(12,2) not null default 0,
  notes         text,
  terms         text,
  order_id      bigint,
  user_id       uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger quotes_updated before update on public.ta_quotes for each row execute function public.ta_tg_set_updated_at();

create table if not exists public.ta_quote_items (
  id          bigserial primary key,
  quote_id    bigint not null references public.ta_quotes(id) on delete cascade,
  product_id  bigint references public.ta_products(id) on delete set null,
  description text not null,
  details     text,
  qty         numeric(12,3) not null default 1,
  unit_price  numeric(12,2) not null default 0,
  total       numeric(12,2) not null default 0,
  sort        int not null default 0
);

-- ---------------------------------------------------------------------
-- Pedidos / Ordens de produção (personalizados)
-- ---------------------------------------------------------------------
create sequence if not exists public.ta_orders_number_seq start 1;
create table if not exists public.ta_orders (
  id              bigserial primary key,
  number          bigint not null default nextval('public.ta_orders_number_seq'),
  customer_id     bigint references public.ta_customers(id) on delete set null,
  customer_name   text,
  customer_phone  text,
  quote_id        bigint references public.ta_quotes(id) on delete set null,
  title           text not null,
  service_type    text not null default 'outro',  -- laser_gravacao, laser_corte, impressao_3d, grafica, silhouette, sublimacao, camiseta, papelaria, outro
  status          text not null default 'aguardando_arte' check (status in ('aguardando_arte','aprovacao','fila','producao','acabamento','pronto','entregue','cancelado')),
  priority        text not null default 'normal' check (priority in ('baixa','normal','alta','urgente')),
  due_date        date,
  subtotal        numeric(12,2) not null default 0,
  discount        numeric(12,2) not null default 0,
  total           numeric(12,2) not null default 0,
  paid            numeric(12,2) not null default 0,
  materials       text,
  machine_time_min int,
  filament_g      numeric(10,2),
  art_url         text,
  notes           text,
  assigned_to     uuid,
  delivery_type   text not null default 'retirada' check (delivery_type in ('retirada','entrega')),
  delivery_address text,
  checklist       jsonb not null default '[]'::jsonb,
  started_at      timestamptz,
  finished_at     timestamptz,
  delivered_at    timestamptz,
  user_id         uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create trigger orders_updated before update on public.ta_orders for each row execute function public.ta_tg_set_updated_at();

create table if not exists public.ta_order_items (
  id          bigserial primary key,
  order_id    bigint not null references public.ta_orders(id) on delete cascade,
  product_id  bigint references public.ta_products(id) on delete set null,
  description text not null,
  details     text,
  qty         numeric(12,3) not null default 1,
  unit_price  numeric(12,2) not null default 0,
  total       numeric(12,2) not null default 0
);

create table if not exists public.ta_order_events (
  id         bigserial primary key,
  order_id   bigint not null references public.ta_orders(id) on delete cascade,
  status     text,
  note       text,
  user_id    uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.ta_order_payments (
  id         bigserial primary key,
  order_id   bigint not null references public.ta_orders(id) on delete cascade,
  method     text not null references public.ta_payment_methods(key),
  amount     numeric(12,2) not null,
  note       text,
  user_id    uuid default auth.uid(),
  created_at timestamptz not null default now()
);


create or replace function public.ta_tg_order_status() returns trigger
language plpgsql as $$
begin
  if new.status is distinct from old.status then
    insert into public.ta_order_events (order_id, status, note) values (new.id, new.status, 'Etapa alterada');
    if new.status = 'producao' and new.started_at is null then new.started_at := now(); end if;
    if new.status = 'pronto' then new.finished_at := now(); end if;
    if new.status = 'entregue' then new.delivered_at := now(); end if;
  end if;
  return new;
end $$;
create trigger orders_status before update on public.ta_orders for each row execute function public.ta_tg_order_status();

-- ---------------------------------------------------------------------
-- Financeiro
-- ---------------------------------------------------------------------
create table if not exists public.ta_fin_categories (
  id    bigserial primary key,
  name  text not null,
  kind  text not null check (kind in ('receita','despesa'))
);
insert into public.ta_fin_categories (name, kind)
select * from (values
  ('Vendas PDV','receita'), ('Pedidos personalizados','receita'), ('Serviços gráficos','receita'), ('Outras receitas','receita'),
  ('Compra de mercadorias','despesa'), ('Matéria-prima (MDF, acrílico, filamento, papel)','despesa'),
  ('Aluguel','despesa'), ('Energia','despesa'), ('Internet/Telefone','despesa'), ('Água','despesa'),
  ('Impostos (DAS)','despesa'), ('Taxas de cartão','despesa'), ('Salários/Pró-labore','despesa'),
  ('Manutenção de máquinas','despesa'), ('Marketing','despesa'), ('Embalagens','despesa'), ('Outras despesas','despesa')
) as v(name, kind)
where not exists (select 1 from public.ta_fin_categories);

create table if not exists public.ta_financial_entries (
  id          bigserial primary key,
  kind        text not null check (kind in ('receber','pagar')),
  description text not null,
  category_id bigint references public.ta_fin_categories(id) on delete set null,
  customer_id bigint references public.ta_customers(id) on delete set null,
  supplier_id bigint references public.ta_suppliers(id) on delete set null,
  method      text,
  amount      numeric(12,2) not null,
  fee         numeric(12,2) not null default 0,
  due_date    date not null default current_date,
  paid_at     date,
  status      text not null default 'aberto' check (status in ('aberto','pago','cancelado')),
  installment int not null default 1,
  installments int not null default 1,
  ref_type    text,
  ref_id      bigint,
  notes       text,
  user_id     uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists ta_fin_due_idx on public.ta_financial_entries (status, due_date);

-- ---------------------------------------------------------------------
-- Documentos fiscais (NFC-e)
-- ---------------------------------------------------------------------
create table if not exists public.ta_fiscal_documents (
  id          bigserial primary key,
  sale_id     bigint references public.ta_sales(id) on delete set null,
  model       text not null default 'nfce',
  ref         text unique,
  env         text,
  status      text not null default 'processando',
  number      text,
  series      text,
  access_key  text,
  protocol    text,
  danfe_url   text,
  xml_url     text,
  qrcode_url  text,
  message     text,
  response    jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- =====================================================================
-- FUNÇÕES DE NEGÓCIO
-- =====================================================================

-- Finaliza uma venda de forma atômica:
-- cria venda + itens + pagamentos, baixa estoque e lança no financeiro.
create or replace function public.ta_finalize_sale(p jsonb) returns public.ta_sales
language plpgsql security invoker set search_path = public as $$
declare
  v_sale     public.ta_sales;
  v_item     jsonb;
  v_pay      jsonb;
  v_prod     public.ta_products;
  v_subtotal numeric(12,2) := 0;
  v_paid     numeric(12,2) := 0;
  v_total    numeric(12,2);
  v_discount numeric(12,2) := coalesce((p->>'discount')::numeric, 0);
  v_session  bigint;
  v_method   public.ta_payment_methods;
  v_cat      bigint;
  v_amount   numeric(12,2);
  v_change   numeric(12,2);
  v_inst     int;
  i          int;
begin
  if jsonb_array_length(coalesce(p->'items','[]'::jsonb)) = 0 then
    raise exception 'Venda sem itens';
  end if;

  select id into v_session from public.ta_cash_sessions where status = 'aberto' limit 1;
  if v_session is null and coalesce((p->>'require_cash')::boolean, true) then
    raise exception 'Abra o caixa antes de vender';
  end if;

  for v_item in select * from jsonb_array_elements(p->'items') loop
    v_subtotal := v_subtotal + round((v_item->>'qty')::numeric * (v_item->>'unit_price')::numeric - coalesce((v_item->>'discount')::numeric,0), 2);
  end loop;
  v_total := greatest(v_subtotal - v_discount, 0);

  for v_pay in select * from jsonb_array_elements(coalesce(p->'payments','[]'::jsonb)) loop
    v_paid := v_paid + (v_pay->>'amount')::numeric;
  end loop;
  if v_paid + 0.009 < v_total then
    raise exception 'Pagamento insuficiente: falta R$ %', to_char(v_total - v_paid, 'FM999G990D00');
  end if;
  v_change := greatest(v_paid - v_total, 0);

  insert into public.ta_sales (customer_id, customer_doc, session_id, origin, order_id, subtotal, discount, total, paid, change_amount, notes)
  values (nullif(p->>'customer_id','')::bigint, nullif(p->>'customer_doc',''), v_session, coalesce(p->>'origin','pdv'),
          nullif(p->>'order_id','')::bigint, v_subtotal, v_discount, v_total, v_paid, v_change, p->>'notes')
  returning * into v_sale;

  for v_item in select * from jsonb_array_elements(p->'items') loop
    v_prod := null;
    if nullif(v_item->>'product_id','') is not null then
      select * into v_prod from public.ta_products where id = (v_item->>'product_id')::bigint;
    end if;
    insert into public.ta_sale_items (sale_id, product_id, description, qty, unit_price, discount, total, cost)
    values (v_sale.id, v_prod.id, coalesce(v_item->>'description', v_prod.name, 'Item'),
            (v_item->>'qty')::numeric, (v_item->>'unit_price')::numeric, coalesce((v_item->>'discount')::numeric,0),
            round((v_item->>'qty')::numeric * (v_item->>'unit_price')::numeric - coalesce((v_item->>'discount')::numeric,0),2),
            coalesce(v_prod.cost,0));
    if v_prod.id is not null and v_prod.track_stock and v_prod.type <> 'servico' then
      insert into public.ta_stock_movements (product_id, type, qty, reason, ref_type, ref_id)
      values (v_prod.id, 'venda', -(v_item->>'qty')::numeric, 'Venda #' || v_sale.number, 'sale', v_sale.id);
    end if;
  end loop;

  select id into v_cat from public.ta_fin_categories where name = 'Vendas PDV' limit 1;

  for v_pay in select * from jsonb_array_elements(coalesce(p->'payments','[]'::jsonb)) loop
    select * into v_method from public.ta_payment_methods where key = v_pay->>'method';
    v_amount := (v_pay->>'amount')::numeric;
    -- o troco sai do dinheiro
    if v_pay->>'method' = 'dinheiro' and v_change > 0 then
      v_amount := v_amount - v_change;
      v_change := 0;
    end if;
    insert into public.ta_sale_payments (sale_id, method, amount, installments, external_id, details)
    values (v_sale.id, v_pay->>'method', (v_pay->>'amount')::numeric, coalesce((v_pay->>'installments')::int,1),
            v_pay->>'external_id', v_pay->'details');

    if v_amount > 0 then
      v_inst := greatest(coalesce((v_pay->>'installments')::int,1),1);
      if v_pay->>'method' = 'crediario' then
        for i in 1..v_inst loop
          insert into public.ta_financial_entries (kind, description, category_id, customer_id, method, amount, due_date, status, installment, installments, ref_type, ref_id)
          values ('receber', 'Venda #' || v_sale.number || ' (fiado)', v_cat, v_sale.customer_id, 'crediario',
                  round(v_amount / v_inst, 2), current_date + (30 * i), 'aberto', i, v_inst, 'sale', v_sale.id);
        end loop;
      else
        insert into public.ta_financial_entries (kind, description, category_id, customer_id, method, amount, fee, due_date, paid_at, status, installments, ref_type, ref_id)
        values ('receber', 'Venda #' || v_sale.number, v_cat, v_sale.customer_id, v_pay->>'method', v_amount,
                round(v_amount * coalesce(v_method.fee_pct,0) / 100, 2),
                current_date + coalesce(v_method.days_to_receive,0),
                case when coalesce(v_method.days_to_receive,0) = 0 then current_date end,
                case when coalesce(v_method.days_to_receive,0) = 0 then 'pago' else 'aberto' end,
                v_inst, 'sale', v_sale.id);
      end if;
    end if;
  end loop;

  -- venda vinda de um pedido: marca como pago/entregue
  if v_sale.order_id is not null then
    update public.ta_orders set paid = paid + v_total where id = v_sale.order_id;
  end if;

  return v_sale;
end $$;

-- Cancela uma venda: devolve estoque e cancela lançamentos financeiros
create or replace function public.ta_cancel_sale(p_sale_id bigint, p_reason text) returns public.ta_sales
language plpgsql security invoker set search_path = public as $$
declare
  v_sale public.ta_sales;
  r record;
begin
  select * into v_sale from public.ta_sales where id = p_sale_id for update;
  if v_sale.id is null then raise exception 'Venda não encontrada'; end if;
  if v_sale.status = 'cancelada' then raise exception 'Venda já cancelada'; end if;

  for r in select si.*, p.track_stock, p.type as ptype from public.ta_sale_items si
           left join public.ta_products p on p.id = si.product_id where si.sale_id = p_sale_id loop
    if r.product_id is not null and r.track_stock and r.ptype <> 'servico' then
      insert into public.ta_stock_movements (product_id, type, qty, reason, ref_type, ref_id)
      values (r.product_id, 'cancelamento', r.qty, 'Cancelamento venda #' || v_sale.number, 'sale', v_sale.id);
    end if;
  end loop;

  update public.ta_financial_entries set status = 'cancelado'
  where ref_type = 'sale' and ref_id = p_sale_id;

  update public.ta_sales set status = 'cancelada', cancel_reason = p_reason, canceled_at = now()
  where id = p_sale_id returning * into v_sale;
  return v_sale;
end $$;

-- Converte orçamento aprovado em pedido de produção
create or replace function public.ta_quote_to_order(p_quote_id bigint, p_service_type text default 'outro', p_due_date date default null)
returns public.ta_orders
language plpgsql security invoker set search_path = public as $$
declare
  v_q public.ta_quotes;
  v_o public.ta_orders;
begin
  select * into v_q from public.ta_quotes where id = p_quote_id;
  if v_q.id is null then raise exception 'Orçamento não encontrado'; end if;
  if v_q.order_id is not null then raise exception 'Orçamento já convertido no pedido %', v_q.order_id; end if;

  insert into public.ta_orders (customer_id, customer_name, customer_phone, quote_id, title, service_type, due_date, subtotal, discount, total, notes)
  values (v_q.customer_id, v_q.customer_name, v_q.customer_phone, v_q.id,
          coalesce((select description from public.ta_quote_items where quote_id = v_q.id order by sort, id limit 1), 'Pedido do orçamento #' || v_q.number),
          coalesce(p_service_type,'outro'),
          coalesce(p_due_date, current_date + coalesce(v_q.delivery_days, 7)),
          v_q.subtotal, v_q.discount, v_q.total, v_q.notes)
  returning * into v_o;

  insert into public.ta_order_items (order_id, product_id, description, details, qty, unit_price, total)
  select v_o.id, product_id, description, details, qty, unit_price, total from public.ta_quote_items where quote_id = v_q.id order by sort, id;

  insert into public.ta_order_events (order_id, status, note) values (v_o.id, v_o.status, 'Criado a partir do orçamento #' || v_q.number);
  update public.ta_quotes set status = 'convertido', order_id = v_o.id where id = v_q.id;
  return v_o;
end $$;

-- Registra pagamento (sinal/restante) de um pedido e lança no financeiro
create or replace function public.ta_add_order_payment(p_order_id bigint, p_method text, p_amount numeric, p_note text default null)
returns public.ta_orders
language plpgsql security invoker set search_path = public as $$
declare
  v_o public.ta_orders;
  v_m public.ta_payment_methods;
  v_cat bigint;
begin
  select * into v_o from public.ta_orders where id = p_order_id for update;
  if v_o.id is null then raise exception 'Pedido não encontrado'; end if;
  select * into v_m from public.ta_payment_methods where key = p_method;
  select id into v_cat from public.ta_fin_categories where name = 'Pedidos personalizados' limit 1;

  insert into public.ta_order_payments (order_id, method, amount, note) values (p_order_id, p_method, p_amount, p_note);
  insert into public.ta_financial_entries (kind, description, category_id, customer_id, method, amount, fee, due_date, paid_at, status, ref_type, ref_id)
  values ('receber', 'Encomenda #' || v_o.number || coalesce(' · ' || p_note, ''), v_cat, v_o.customer_id, p_method, p_amount,
          round(p_amount * coalesce(v_m.fee_pct,0) / 100, 2),
          current_date + coalesce(v_m.days_to_receive,0),
          case when coalesce(v_m.days_to_receive,0) = 0 then current_date end,
          case when coalesce(v_m.days_to_receive,0) = 0 then 'pago' else 'aberto' end,
          'order', p_order_id);
  insert into public.ta_order_events (order_id, status, note) values (p_order_id, v_o.status, 'Pagamento ' || coalesce(v_m.name,p_method) || ': R$ ' || to_char(p_amount,'FM999G990D00'));
  update public.ta_orders set paid = paid + p_amount where id = p_order_id returning * into v_o;
  return v_o;
end $$;

-- Resumo do caixa aberto (para o fechamento)
create or replace function public.ta_cash_summary(p_session_id bigint) returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'opening', (select opening_amount from public.ta_cash_sessions where id = p_session_id),
    'sales_count', (select count(*) from public.ta_sales where session_id = p_session_id and status = 'concluida'),
    'sales_total', (select coalesce(sum(total),0) from public.ta_sales where session_id = p_session_id and status = 'concluida'),
    'by_method', (select coalesce(jsonb_object_agg(method, amt), '{}'::jsonb) from (
        select sp.method, sum(sp.amount) - sum(case when sp.method = 'dinheiro' then s.change_amount else 0 end) as amt
        from public.ta_sale_payments sp join public.ta_sales s on s.id = sp.sale_id
        where s.session_id = p_session_id and s.status = 'concluida' group by sp.method) t),
    'sangrias', (select coalesce(sum(amount),0) from public.ta_cash_movements where session_id = p_session_id and type = 'sangria'),
    'suprimentos', (select coalesce(sum(amount),0) from public.ta_cash_movements where session_id = p_session_id and type = 'suprimento')
  );
$$;

-- Indicadores do painel
create or replace function public.ta_dashboard_stats() returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'today_total',  (select coalesce(sum(total),0) from public.ta_sales where status='concluida' and created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
    'today_count',  (select count(*) from public.ta_sales where status='concluida' and created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
    'month_total',  (select coalesce(sum(total),0) from public.ta_sales where status='concluida' and created_at >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
    'month_profit', (select coalesce(sum(si.total - si.cost*si.qty),0) from public.ta_sale_items si join public.ta_sales s on s.id=si.sale_id where s.status='concluida' and s.created_at >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
    'receivable',   (select coalesce(sum(amount),0) from public.ta_financial_entries where kind='receber' and status='aberto'),
    'payable',      (select coalesce(sum(amount),0) from public.ta_financial_entries where kind='pagar' and status='aberto'),
    'overdue_pay',  (select count(*) from public.ta_financial_entries where kind='pagar' and status='aberto' and due_date < current_date),
    'due_week_pay', (select coalesce(sum(amount),0) from public.ta_financial_entries where kind='pagar' and status='aberto' and due_date <= current_date + 7),
    'low_stock',    (select count(*) from public.ta_products where active and track_stock and type <> 'servico' and stock <= min_stock),
    'orders_open',  (select count(*) from public.ta_orders where status not in ('entregue','cancelado')),
    'orders_late',  (select count(*) from public.ta_orders where status not in ('entregue','cancelado','pronto') and due_date < current_date),
    'orders_ready', (select count(*) from public.ta_orders where status = 'pronto'),
    'quotes_open',  (select count(*) from public.ta_quotes where status in ('rascunho','enviado')),
    'last7', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'total', coalesce(t.total,0)) order by d), '[]'::jsonb)
              from generate_series(current_date - 6, current_date, interval '1 day') d
              left join (select (created_at at time zone 'America/Sao_Paulo')::date as day, sum(total) total
                         from public.ta_sales where status='concluida' and created_at > now() - interval '8 days' group by 1) t on t.day = d::date)
  );
$$;

-- =====================================================================
-- SEGURANÇA (RLS): só usuários logados e ativos acessam os dados
-- =====================================================================
create or replace function public.ta_is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.ta_profiles where id = auth.uid() and active);
$$;
create or replace function public.ta_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.ta_profiles where id = auth.uid() and active and role in ('admin','gerente'));
$$;

do $$
declare t text;
begin
  foreach t in array array['ta_categories','ta_suppliers','ta_customers','ta_products','ta_stock_movements','ta_payment_methods',
    'ta_cash_sessions','ta_cash_movements','ta_sales','ta_sale_items','ta_sale_payments','ta_quotes','ta_quote_items','ta_orders','ta_order_items',
    'ta_order_events','ta_order_payments','ta_fin_categories','ta_financial_entries','ta_fiscal_documents','ta_settings']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy staff_all on public.%I for all to authenticated using (public.ta_is_staff()) with check (public.ta_is_staff())', t);
  end loop;
end $$;

alter table public.ta_profiles enable row level security;
create policy profiles_read on public.ta_profiles for select to authenticated using (public.ta_is_staff() or id = auth.uid());
create policy profiles_admin on public.ta_profiles for update to authenticated using (public.ta_is_admin()) with check (public.ta_is_admin());

alter table public.ta_allowed_emails enable row level security;
create policy allowed_admin on public.ta_allowed_emails for all to authenticated using (public.ta_is_admin()) with check (public.ta_is_admin());

-- =====================================================================
-- STORAGE: logo, artes dos pedidos e fotos de produtos
-- =====================================================================
insert into storage.buckets (id, name, public) values ('tecnoarte', 'tecnoarte', true)
on conflict (id) do nothing;

create policy "tecnoarte read" on storage.objects for select using (bucket_id = 'tecnoarte');
create policy "tecnoarte write" on storage.objects for insert to authenticated with check (bucket_id = 'tecnoarte' and public.ta_is_staff());
create policy "tecnoarte update" on storage.objects for update to authenticated using (bucket_id = 'tecnoarte' and public.ta_is_staff());
create policy "tecnoarte remove" on storage.objects for delete to authenticated using (bucket_id = 'tecnoarte' and public.ta_is_staff());

-- =====================================================================
-- DADOS INICIAIS: categorias por área da loja
-- =====================================================================
insert into public.ta_categories (name, area, color)
select * from (values
  ('Papelaria', 'papelaria', '#3b82f6'),
  ('Material escolar', 'papelaria', '#60a5fa'),
  ('Armarinho', 'armarinho', '#ec4899'),
  ('Aviamentos', 'armarinho', '#f472b6'),
  ('Impressão e cópias', 'grafica', '#0ea5e9'),
  ('Gráfica rápida (cartões, panfletos, adesivos)', 'grafica', '#06b6d4'),
  ('Gravação a laser', 'laser', '#f97316'),
  ('Corte a laser (MDF / acrílico)', 'laser', '#fb923c'),
  ('Impressão 3D', 'impressao3d', '#8b5cf6'),
  ('Silhouette (recorte / vinil)', 'silhouette', '#14b8a6'),
  ('Canecas sublimadas', 'sublimacao', '#eab308'),
  ('Camisetas personalizadas', 'camisetas', '#22c55e'),
  ('Matéria-prima', 'materia_prima', '#64748b')
) as v(name, area, color)
where not exists (select 1 from public.ta_categories);

-- Serviços prontos para começar a vender
insert into public.ta_products (sku, name, type, unit, price, track_stock, category_id, ncm, cfop)
select v.sku, v.name, 'servico', v.unit, v.price, false, c.id, '49111090', '5933'
from (values
  ('SRV-COPIA-PB', 'Cópia / impressão P&B (A4)', 'UN', 0.50, 'Impressão e cópias'),
  ('SRV-COPIA-COR', 'Impressão colorida (A4)', 'UN', 2.00, 'Impressão e cópias'),
  ('SRV-PLAST', 'Plastificação A4', 'UN', 4.00, 'Impressão e cópias'),
  ('SRV-ENCAD', 'Encadernação espiral', 'UN', 8.00, 'Impressão e cópias'),
  ('SRV-LASER-MIN', 'Gravação a laser (minuto de máquina)', 'MIN', 2.50, 'Gravação a laser'),
  ('SRV-3D-HORA', 'Impressão 3D (hora de máquina)', 'H', 8.00, 'Impressão 3D'),
  ('SRV-ARTE', 'Criação de arte', 'UN', 30.00, 'Gráfica rápida (cartões, panfletos, adesivos)')
) as v(sku, name, unit, price, cat)
join public.ta_categories c on c.name = v.cat
where not exists (select 1 from public.ta_products where type = 'servico');
