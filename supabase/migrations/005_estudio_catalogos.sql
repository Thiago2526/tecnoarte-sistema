-- Estúdio: catálogos da loja. O link público usa um arquivo no Storage (catalogos/<slug>.json), esta tabela continua fechada.
create table if not exists public.ta_catalogs (
  id bigserial primary key,
  slug text unique,
  data jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ta_catalogs enable row level security;
create policy staff_all on public.ta_catalogs for all to authenticated using (public.ta_is_staff()) with check (public.ta_is_staff());
