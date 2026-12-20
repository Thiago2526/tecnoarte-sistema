-- Artes para aprovação nos orçamentos: prévia com marca d'água (pública) + original em pasta privada
insert into storage.buckets (id, name, public) values ('tecnoarte-privado', 'tecnoarte-privado', false) on conflict (id) do nothing;
create policy "tecnoarte privado ler" on storage.objects for select to authenticated using (bucket_id = 'tecnoarte-privado' and public.ta_is_staff());
create policy "tecnoarte privado enviar" on storage.objects for insert to authenticated with check (bucket_id = 'tecnoarte-privado' and public.ta_is_staff());
create policy "tecnoarte privado apagar" on storage.objects for delete to authenticated using (bucket_id = 'tecnoarte-privado' and public.ta_is_staff());

create table if not exists public.ta_quote_arts (
  id bigserial primary key,
  quote_id bigint not null references public.ta_quotes(id) on delete cascade,
  name text, preview_url text not null, original_path text,
  status text not null default 'pendente' check (status in ('pendente','aprovada','ajustar')),
  note text, sort int not null default 0, created_at timestamptz not null default now()
);
alter table public.ta_quote_arts enable row level security;
create policy staff_all on public.ta_quote_arts for all to authenticated using (public.ta_is_staff()) with check (public.ta_is_staff());
alter table public.ta_orders add column if not exists art_original_path text;
-- ta_quote_to_order atualizada: leva a arte (aprovada primeiro) para a encomenda; se aprovada, a encomenda já entra "Na fila"
