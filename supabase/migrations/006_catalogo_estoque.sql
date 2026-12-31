-- Estoque ao vivo no catálogo público. O cliente (sem login) só recebe a quantidade dos itens
-- que estão num catálogo publicado e marcados para mostrar estoque. Nada mais do banco é aberto.
create or replace function public.ta_catalog_stock(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(i->>'id', greatest(0, floor(p.stock))), '{}'::jsonb)
  from public.ta_catalogs c
  cross join lateral jsonb_array_elements(case when jsonb_typeof(c.data->'items') = 'array' then c.data->'items' else '[]'::jsonb end) i
  join public.ta_products p on p.id::text = i->>'pid'
  where c.slug = p_slug and c.published_at is not null and i->>'stk' = 'true' and i->>'id' is not null
    and p.active and p.track_stock and p.type <> 'servico'
$$;
revoke execute on function public.ta_catalog_stock(text) from public;
grant execute on function public.ta_catalog_stock(text) to anon, authenticated;
