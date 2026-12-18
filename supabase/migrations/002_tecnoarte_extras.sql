-- Cores da marca, categorias extras (iluminação, laminação, festas, brindes…) e endurecimento de segurança
alter table public.ta_settings add column if not exists brand_color text;
alter table public.ta_settings add column if not exists accent_color text;

insert into public.ta_categories (name, area, color)
select v.name, v.area, v.color from (values
  ('Iluminação (luminárias LED personalizadas)', 'iluminacao', '#facc15'),
  ('Letreiros e placas', 'laser', '#f59e0b'),
  ('Topos de bolo e festas', 'festas', '#f43f5e'),
  ('Convites e papelaria personalizada', 'grafica', '#a855f7'),
  ('Chaveiros', 'brindes', '#10b981'),
  ('Brindes corporativos', 'brindes', '#0d9488'),
  ('Quadros, porta-retratos e molduras', 'laser', '#b45309'),
  ('Adesivos, rótulos e etiquetas', 'silhouette', '#0891b2'),
  ('Agendas, cadernos e planners', 'grafica', '#7c3aed'),
  ('Copos, squeezes e garrafas', 'sublimacao', '#ca8a04'),
  ('Azulejos e quebra-cabeças sublimados', 'sublimacao', '#d97706'),
  ('Bonés, ecobags e têxteis', 'camisetas', '#16a34a'),
  ('Lembrancinhas e kits', 'festas', '#ec4899'),
  ('Miniaturas e colecionáveis 3D', 'impressao3d', '#6366f1'),
  ('Laminação e plastificação', 'grafica', '#38bdf8')
) as v(name, area, color)
where not exists (select 1 from public.ta_categories c where c.name = v.name);

insert into public.ta_products (sku, name, type, unit, price, track_stock, category_id, ncm, cfop)
select v.sku, v.name, 'servico', v.unit, v.price, false, (select id from public.ta_categories where name='Laminação e plastificação'), '49111090', '5933'
from (values ('SRV-LAM-A4','Laminação A4 (fosca/brilho)','UN',3.00), ('SRV-LAM-A3','Laminação A3','UN',6.00), ('SRV-LAM-M2','Laminação por m² (adesivos/banners)','M2',35.00)) v(sku,name,unit,price)
where not exists (select 1 from public.ta_products p where p.sku = v.sku);

alter function public.ta_tg_set_updated_at() set search_path = public;
alter function public.ta_tg_apply_stock() set search_path = public;
alter function public.ta_tg_order_status() set search_path = public;
revoke execute on function public.ta_claim_access(text) from anon, public;
revoke execute on function public.ta_current_role_name() from anon, public;
revoke execute on function public.ta_is_admin() from anon, public;
revoke execute on function public.ta_is_staff() from anon, public;
grant execute on function public.ta_claim_access(text) to authenticated;
grant execute on function public.ta_current_role_name() to authenticated;
grant execute on function public.ta_is_admin() to authenticated;
grant execute on function public.ta_is_staff() to authenticated;
