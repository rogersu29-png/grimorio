-- De la cuarta edición de borde negro («4bb») solo hay imagen de dos cartas. Las demás son las mismas que las de borde blanco, número a número:
-- image_id dice qué carta presta la suya, y la app le pinta el borde.
alter table public.cards add column image_id uuid;
update public.cards b set image_id = e.id from public.cards e
where b.set_code = '4bb' and b.id_es is not null and not b.es_image and e.set_code = '4ed' and e.collector_number = b.collector_number and e.name = b.name;
