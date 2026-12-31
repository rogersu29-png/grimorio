-- Repaso de los torneos. Fuera los mazos de draft que la fuente cuela en los Pro Tour, los torneos repetidos y los mal etiquetados. Dentro, las cartas que en Magic Online se llaman de otra forma.

-- Las cartas de Marvel's Spider-Man llevan otro nombre en Magic Online y en Arena (conjunto «om1» de Scryfall). De las de dos caras basta la primera.
create table private.card_aliases (name text primary key, oracle_id uuid not null);
insert into private.card_aliases values
  ('a most helpful weaver', '7fbe9056-190f-40a1-bee9-59ebd6f981f5'), ('a trail of teacups', 'e74efcf2-d77f-4fb5-9027-77e462ec829e'), ('ademi of the silkchutes', 'eed5e0cc-8f88-4779-bf10-6a823c72df7f'),
  ('aggressive symbiosis', '19504e19-2886-4d28-a813-b798a9a446a2'), ('alenni, brood recruiter', '50477dc8-9a2a-41eb-984d-c9e1e78e08a2'), ('alessos and pras, acrobats', '8933297c-62f1-4df9-91b8-2d3481db77e5'),
  ('ancestral carvings', '4fd74a8c-a4e7-4988-ae02-9a73ab6ec89e'), ('angler''s shield', '7d27c583-469c-42d7-a547-8c65654e9d95'), ('arachnomania', '7ef7d902-1f05-40b3-8997-dec197b0b678'),
  ('arala, hedron scaler', '87972de1-c1d7-408e-8d56-995590f639b8'), ('archangler''s skyrod', 'ec528198-a38a-4ef7-9804-78a25c94ecc1'), ('argyr, tidal spinner', '845472ca-3fcb-4bcd-953c-96eb8d914af9'),
  ('bane-marked leonin', 'eb54d807-624b-471e-8c44-07322003903e'), ('basil, cabaretti loudmouth', 'f536a518-160e-4267-89da-3d34accc6d2c'), ('bayo, irritable instructor', '3db16fb8-5650-4568-b975-42ad3d44ebcd'),
  ('belion, the parched', 'a93a8edf-2879-4cae-b3b9-b46298270823'), ('borys, the spider rider', '13ab2f3f-f65e-42b5-b743-39b30a4c4751'), ('brako, heartless hunter', '3e2bfa3a-ae83-453a-8e3f-ca6205a9af12'),
  ('cactarantula saddle', 'ba08b4cf-9a13-40fd-8522-9504d2ff1a19'), ('caldaia brawlers', '40b43763-3fbf-4ecd-8187-5d2c2c9cda82'), ('cam and farrik, havoc duo', '1d453331-6b8e-4d3d-b658-683eab2760da'),
  ('carlo, suave schemer', '76742bfc-ae99-4b06-b29d-e0e41d92ae14'), ('carriage of dreams', 'e9832d58-0ee6-4641-a9fd-d34d54b3b11c'), ('chizak, apex arachnosaur', '58b771d4-dfaf-4189-a5f6-4bc0fb4c0fa3'),
  ('chosen by valgavoth', 'dfedb968-f27c-4117-aff6-da707dd43e82'), ('cirina bargainspinner', '2d961997-4f5f-4ce2-b062-11411147e2f7'), ('clandestine work', '47d52cd7-d72f-455f-aad3-70f08d54691f'),
  ('confessor''s bindings', '3fe1530d-bcf2-440b-a905-5a2216daa7eb'), ('crash, reckless endrider', '5773ae05-44bc-423c-846c-f323dd8a5079'), ('cren, undercity dreamer', 'be48c721-bdc6-4f2c-96d6-82d934b31615'),
  ('crime-scene instructor', 'ece77a64-8d99-430e-8407-bdb321828d63'), ('cruel caracals', '976db753-9887-448a-8e67-ec7937b6505c'), ('damning caress', '8388faa0-f64e-4b01-836e-617f99b808a4'),
  ('darval, whose web protects', '505231d8-714f-4c5b-a635-d1662bd18a78'), ('data scrubber', 'b0672aa3-3207-4ff8-af8f-bdabacbb4d04'), ('deathflame burst', 'e9222f89-e495-4502-bb0c-f5e802686b01'),
  ('demera, soul of a spider', '6d44c87b-8945-4c39-b034-7690cf483992'), ('desecrex, gift of servitude', 'c0efafc6-8ffb-4908-ae64-3f391722370a'), ('detect intrusion', 'c4485bf9-e7ff-48b5-a983-02900939ee9d'),
  ('diligent webkeepers', '3b23e4f8-882d-4cce-9b61-171ae2cc3a18'), ('dreadfang, loathed by fans', '12b8b4bf-ba85-419c-8005-1ec34b2b1deb'), ('drix interception', '0466f23c-d07c-4015-82d5-eab4b226f1ff'),
  ('druneth, reviver of the hive', '5998f07e-01f9-4d02-94dd-867c7166463f'), ('duskmourn''s claim', '03d1a4e9-3ebc-491f-8741-5d933b500abf'), ('eccentric arachnologist', '83eb74df-1c77-48b0-83be-55d7aa4d3618'),
  ('egrix the bile bulwark', 'c48cf135-b280-4e9f-a9d9-225104870741'), ('error-9, viral node', 'b255e13d-01b2-4348-80bd-8d9a8f29be91'), ('exclusive nightclub', 'f432eb6a-f1bf-4ce7-b915-1488dccb4bb9'),
  ('eztli of the thousand moons', '13fd7ca6-c278-409f-a9c4-57f16051ffce'), ('fateweaver', 'f15bd5c0-99ff-42c6-8eed-48de6df81b61'), ('favored fighter', '3dd92eea-02ca-4e55-8f69-8c8059dd7ee6'),
  ('fearsome ridgeline', '483e0c6c-8131-486c-b482-cc3396c9786b'), ('fire-brained scheme', '43306a78-85b5-4df4-a018-75dd75aa8997'), ('fizik, etherium mechanic', 'e123fd7d-ace9-48a4-9510-eedcc837d8e8'),
  ('freestrider aces', '294b2aa7-cb46-46bd-8241-69b26d73aa2d'), ('full-throttle fanatic', 'a17a92f7-e95c-4d0e-a43e-7e6b41a59139'), ('galvanized workforce', 'cf6dc79e-840c-4d47-8f94-c8623528acd2'),
  ('generous betty wray', '40b82dee-98c7-4b86-88b8-28388cd0331f'), ('giantcraft helm', 'a5a18764-eb29-4bd8-a2e9-0ce55f4f6c88'), ('gloria, the great armorer', 'a16037f2-a0f6-465d-8d6e-cec34b4a6320'),
  ('goben, gene-splice savant', 'aa5b06a4-90c3-45e7-ab83-cb5c96ded21d'), ('goro rel, scourge to spiders', 'ca68f436-2522-4007-87bf-2669c7743db0'), ('hex of undeath', '6fa27f8a-bade-460f-853a-abc1c05c946a'),
  ('hide in mundanity', '163f1fce-70c8-44e3-a679-f97d52cd1e9a'), ('janai and hoppy, roofskippers', 'd459b3f5-a18c-4c17-a855-dc147f7c2161'), ('kavaero, mind-bitten', '636cc915-9d1b-4ffe-9e74-795b78663911'),
  ('kazuo, ruthless rival', '564dac59-97f7-4988-9f30-d82a891e29ef'), ('kephon, rage incubator', '5c94b616-8edf-465c-b316-4599df95c52a'), ('king of the coldblood curse', '48d1b217-b068-468c-bc6c-4bef9e44cc6e'),
  ('kivni, orb weaver', '4ec8a5ea-b750-4711-8843-2bc98f4ce060'), ('knife trick', '37827e84-9f5f-49ed-b939-0cf80dac82e7'), ('kraza, the swarm as one', '03bf7a90-78c1-4e83-8553-e22d85e49876'),
  ('kroble, envoy of the bog', '2efd6494-c5e1-41de-bc6e-8490ff046cd1'), ('kumonosu, the watchful', '722ab6e4-a2e0-4aaa-a050-7b6436e22b40'), ('lavaborn goblins', 'c807b53f-2917-41a0-812c-57240b623365'),
  ('lavabrink repels the magmaloth', '7351fca5-8672-4ba3-a015-bd4b6b289efc'), ('lazlo, enthusiastic accuser', 'de861715-fd0b-493e-9a7c-c470a23044c0'), ('leyline weaver', '8281f2b9-e81b-48da-812a-8713b2adf8ab'),
  ('lively leap', 'f7d11254-b48a-4016-a035-c0d6642fdfae'), ('lost in littjara', '0f0282c6-aceb-4879-8ec8-482d0501204a'), ('luis, pompous pillager', '273ad15c-366a-4691-978b-d6028b57005a'),
  ('makdee and itla, skysnarers', 'be2b9c6d-4ecb-49ec-b276-4aa93c5dfc00'), ('margot, on the case', '38684c31-e8c6-4825-8740-1a3d34b58b39'), ('merata, neuron hacker', '8e51fdb8-4f83-4e94-b36c-40a501075ecb'),
  ('miasmic mist', 'f2b376d2-a2f4-4d23-a1fb-eb7b6ebd0b7a'), ('mothwing shroud', '9b9b086c-d201-4574-a1e9-0d6f8de53d7d'), ('neach, pinnacle pariah', '2fecfbef-e521-4025-94ea-451c9abde3de'),
  ('nia, skysail storyteller', '5f143d87-35fb-40e3-94ae-f85cfff9adb5'), ('nill, vessel of valgavoth', '6ad2cbb6-2291-420c-bfc8-ed3f079b59bf'), ('nu and sumi, career criminals', '67175889-02f9-4ad8-a9ab-11db44328b67'),
  ('obscura alleylurkers', 'ae91c16c-5267-4957-b36c-5aa787fa6b5e'), ('olx, mouth to many eyes', 'b1e0841d-b004-40f9-a644-aecb422f6ad5'), ('opulent valet', '192dd1e2-b6c2-432a-a1b4-e52ff39b3db2'),
  ('orris, last of the web lords', '4074e897-82a4-4f57-86c2-4aab3f29ef9b'), ('outsmart the amateur', 'af2275ea-1085-4145-aa6b-36924d53d88a'), ('ozor, chronicler of collapse', 'dbaa70e6-26de-4ce9-9543-e652cbe387c1'),
  ('perfected pastry', '1389c9fa-fec2-4212-a7aa-6dfb318dc202'), ('perilous lunge', 'd6eabbff-cc0c-4000-8feb-4826e1b6bc66'), ('phantasmal vision', '99419378-8a23-44f3-aebe-e62d6e20e877'),
  ('phenomena recorder', '10777360-c046-43e3-ab44-9d0b926fbbf8'), ('pinnacle research team', '4d2e233c-0173-417f-82a0-1e692a400ae1'), ('principled referee', '2e677ded-7af3-4af0-81df-b70d6ee616ec'),
  ('qoneus, horizon splicer', 'a5dfa7ad-9637-4da8-9ed2-0ac863617d9a'), ('quint''s insight', 'f343b6f9-41c3-419b-a57c-a7b08603ef5c'), ('reality fulcrum', '456dbec4-1b0e-48c4-abae-5c8205651872'),
  ('remarkable readings', '10fe402e-8d6f-4058-9f42-86f229055359'), ('remorseless coup', '3ceac6ce-acde-42ab-b79d-ff153074d2d8'), ('restless razorkin', 'a6a7af21-e52c-4f7f-a57f-bd365d075966'),
  ('rhilex the accursed', '14c356aa-178d-4c14-a88e-fbe92ee6d89f'), ('rishei, getaway accomplice', '0409765a-bbb4-465e-99b3-3687bffc3cf9'), ('rizna, the spider-crowned', 'daca1d5e-349d-4e8a-abc7-427dab43fb0c'),
  ('rouse the swarm', '4a09536e-dfc1-4b15-adc1-07ef866ebda0'), ('ruzic, booed but victorious', 'b5b43d01-fce6-4a00-9c19-7a7e2a09d833'), ('sadistic string-puller', '2d1a15dc-3123-4425-b036-a3b5a83fcdf8'),
  ('sarn of the silken throne', 'ebf8d006-2997-431b-b4cb-9692741b45ca'), ('scions of the ur-spider', '0334a2f8-a74a-44c9-ba64-d9b7fabe160c'), ('scorvus ames, crimelord', 'c357230a-afde-4c2a-b390-9f6928599236'),
  ('scuttling spidercoach', '3c322d99-2bc4-4618-aeb3-5583fce54f1b'), ('selesnya archivist', 'c0f9e604-a8bf-4c7d-8480-487e8076e1d8'), ('skittering kitten', 'a0037ff8-64db-45dd-bba1-db5c49095083'),
  ('skv''x the augmenter', 'bc681ecf-2a52-4782-9a47-90f5a9f435d8'), ('snatch back', '855353e2-b686-482a-b987-c6ae456f088c'), ('spectral restitching', '376fa374-ead1-4728-ab8b-aca230b72031'),
  ('steelweb surveyor', 'e4bb33b2-adde-4176-9274-7598b559aa6a'), ('stitcher''s wings', '5db9121d-934a-44f1-b178-b389c6595af7'), ('surris, spidersilk innovator', 'f1b7488c-c675-42e9-818a-24a50347ec2c'),
  ('tarantusk, unwisely awoken', '00b50215-e832-417f-9c80-2bc3050b6ebb'), ('tearle, entropic hunger', '1a947e4d-8a14-45f1-bb80-760a317b1ed0'), ('temple trap', '3a07e22c-71cd-4723-b07e-0ff02009a878'),
  ('tethex, gift of malice', '6731d861-cc52-4a2e-8c33-154681fd50e4'), ('the clutter cluster', 'd21d7557-9702-46c1-8277-42a3442084c2'), ('the house grows hungry', '2624b5c5-ba59-4e20-8e66-e463268366e4'),
  ('the infernus', 'c6fcf3c1-0626-4d53-92c0-caa22fa61e9a'), ('the scouring stormsoul', '8b205480-b1fb-490c-b1c9-cf5cc3c5acdb'), ('the terminus of return', '92cfba68-12f6-4f97-9187-0f6a39656a0f'),
  ('the watcher on the road', '40f664d8-4c73-44aa-8fb1-d38771a42520'), ('through the omenpath', '33d556c5-1bb4-49bb-88c2-627311eb8c9b'), ('treat trolley', 'cf27f1f8-2d95-4a00-97f8-72a244837f08'),
  ('uharis, the stormspinner', '19845456-3d96-48a4-89fa-9b8e583774c9'), ('vazin, two-faced trickster', '1ce239f2-79ad-4a30-8e8f-f985045f78dc'), ('verilax the havenskin', '3c7bafe9-80cd-48d0-bcae-e7910c9fb83b'),
  ('vexed bots', '5ef8925c-5f43-49ca-83f0-e2ca8e655600'), ('viggo, enforcer of ig''s crossing', 'fe01c96b-eb78-4477-bec2-944b2a28c778'), ('vinewoven chariot', '6d4472ad-3fbf-4a5d-94de-dfee04fda9c3'),
  ('wardens of silverweb summit', '2648559d-1d96-47d2-a769-cfa2cbca2be5'), ('wekhdu, midnight hunter', '10c8cf3b-2530-49e7-b38e-95cdaae8a6e7'), ('withar, cocoon keeper', 'c8da3262-826d-4ea8-bb22-06374bebefe5'),
  ('wonderweave aerialist', 'd6ba76fa-441c-4a74-bfea-8ae2a2c9e391'), ('wrench, speedway saboteur', 'f5cdb413-2b72-4dc6-b93d-2532ac2ae568'), ('xecau, predation''s shadow', '9a6bf8a3-7640-4890-ac62-d5028f41978b'),
  ('yera and oski, weaver and guide', '28d500ea-720f-4332-891e-404fb03acb5c'), ('zan, tunnelweb explorer', '2ca85872-9436-4515-af50-c13e59605627'), ('zora, spider fancier', 'bdb769b5-c861-4ec1-ad6b-e2a56ca05fd1');
revoke all on private.card_aliases from public, anon, authenticated;
grant select on private.card_aliases to service_role;

create or replace function private.cards_named(p text[]) returns table (name text, n integer) language sql stable set search_path to '' as $$
  select x.name, private.print_of(v.oracle_id)
  from (select y.name, y.k, split_part(y.k, ' // ', 1) as half from (select u as name, public.name_key(u) as k from unnest(p) u group by u) y) x cross join lateral (
    select m.oracle_id from (
      select o.oracle_id, 0 as r from public.oracles o where public.plain_name(o.name) = x.k
      union all select o.oracle_id, 1 from public.oracles o where o.name like '% // %' and split_part(public.plain_name(o.name), ' // ', 1) = x.k
      union all select a.oracle_id, 2 from private.card_aliases a where a.name = x.half
      -- Alguna lista repite el nombre a los dos lados de la barra.
      union all select o.oracle_id, 3 from public.oracles o where x.k <> x.half and public.plain_name(o.name) = x.half) m
    where public.in_decks(m.oracle_id) order by m.r limit 1) v
$$;

alter table public.tournaments add column rules smallint not null default 1;
comment on column public.tournaments.rules is 'Con qué reglas se leyó (RULES, en sync-torneos/nivel.ts). Los de unas reglas anteriores se vuelven a leer.';

-- Igual que antes, y además: quita la otra copia de un torneo de Magic Online publicado con dos fechas, no guarda mazos de menos de 60 cartas y aparta el torneo si sus cartas no son del formato que dice.
create or replace function public.ingest_event(p jsonb) returns jsonb language plpgsql set search_path to '' as $$
declare k integer; v_names jsonb; r jsonb; z record; v_lost jsonb := '[]'; saved integer := 0; odd integer;
begin
  select coalesce(jsonb_object_agg(c.name, c.n) filter (where c.n is not null), '{}') into v_names from private.cards_named(array(
    select distinct l->>0 from jsonb_array_elements(p->'decks') d, jsonb_array_elements(coalesce(d->'chief', '[]') || coalesce(d->'main', '[]') || coalesce(d->'side', '[]')) l)) c;
  -- El número del final del archivo es el del torneo: no cambia aunque cambie la fecha.
  delete from public.tournaments t where t.file = p->>'file' or (t.file like 'Tournaments/mtgo.com%' and p->>'file' like 'Tournaments/mtgo.com%' and right(t.file, 13) = right(p->>'file', 13));
  insert into public.tournaments (file, name, format, held, url, players, level, rules)
    values (p->>'file', p->>'name', p->>'format', (p->>'held')::date, p->>'url', (p->>'players')::integer, (p->>'level')::smallint, coalesce((p->>'rules')::smallint, 1)) returning id into k;
  for r in select d from jsonb_array_elements(p->'decks') d loop
    select coalesce(array_agg(y.n * 256 + y.q order by y.n) filter (where y.b = 'chief' and y.n is not null), '{}') as chief,
      coalesce(array_agg(y.n * 256 + y.q order by y.n) filter (where y.b = 'main' and y.n is not null), '{}') as main,
      coalesce(array_agg(y.n * 256 + y.q order by y.n) filter (where y.b = 'side' and y.n is not null), '{}') as side,
      coalesce(sum(y.q) filter (where y.b <> 'side'), 0)::integer as total, coalesce(sum(y.q) filter (where y.n is null), 0)::integer as lost into z
    from (select (v_names->>(l->>0))::integer as n, b.b, sum((l->>1)::integer)::integer as q
      from (values ('chief'), ('main'), ('side')) b(b), jsonb_array_elements(coalesce(r->b.b, '[]')) l where (l->>1)::integer between 1 and 255 group by 1, 2) y;
    -- Con 40 cartas es el mazo de draft de ese torneo, no el del formato.
    continue when z.total < case when p->>'format' like '%Commander' then 90 else 60 end or z.lost * 10 > z.total;
    insert into public.shelf_decks (event_id, place, player, url, colors, chief, main, side, total, lost)
      values (k, (r->>'place')::smallint, left(r->>'player', 60), r->>'url', private.shelf_colors(z.chief, z.main), z.chief, z.main, z.side, z.total, z.lost);
    saved := saved + 1;
  end loop;
  select coalesce(jsonb_agg(distinct l->>0), '[]') into v_lost from jsonb_array_elements(p->'decks') d, jsonb_array_elements(coalesce(d->'chief', '[]') || coalesce(d->'main', '[]') || coalesce(d->'side', '[]')) l where not v_names ? (l->>0);
  -- En los formatos que no rotan, una carta que no es legal no lo ha sido nunca (las prohibidas constan como prohibidas). Si hay varias, el torneo era de otro formato.
  select count(distinct o.oracle_id) into odd from public.shelf_decks d cross join lateral unnest(d.main || d.side) u join public.cards c on c.n = u >> 8 join public.oracles o on o.oracle_id = c.oracle_id
    where d.event_id = k and p->>'format' in ('Pioneer', 'Modern', 'Legacy', 'Vintage', 'Pauper') and o.legalities->>lower(p->>'format') = 'not_legal';
  if saved = 0 or odd > 3 then
    delete from public.tournaments t where t.id = k;
    insert into public.shelf_skips values (p->>'file', case when saved = 0 then 'sin mazos' else format('no es de %s: %s cartas que no valen', p->>'format', odd) end) on conflict (file) do update set why = excluded.why, read_at = now();
    saved := 0;
  end if;
  return jsonb_build_object('saved', saved, 'lost', v_lost);
end $$;

-- La lista dice además cuánto valen las cartas que ya se tienen, para saber qué cuesta completar cada mazo. Las copias de los mazos montados están ocupadas, como en la ficha.
-- Un torneo recién leído espera a tener nombre y precio, que se ponen a las 7:20.
create or replace function public.shelf(p_kind text, p_basics boolean default true) returns jsonb language sql stable set search_path to '' as $$
  with d as materialized (select * from public.shelf_decks d where (d.event_id is not null) = (p_kind = 'event') and d.lead is not null),
  busy as materialized (select c.oracle_id, sum(k.quantity) as q from public.decks b join public.deck_cards k on k.deck_id = b.id join public.cards c on c.id = k.card_id where b.user_id = (select auth.uid()) and b.built_at is not null group by 1),
  mine as materialized (select c.oracle_id, (sum(i.quantity) - coalesce(min(b.q), 0))::integer as q from public.collection_items i join public.cards c on c.id = i.card_id left join busy b on b.oracle_id = c.oracle_id
    where i.user_id = (select auth.uid()) and c.oracle_id is not null group by 1 having sum(i.quantity) > coalesce(min(b.q), 0)),
  low as materialized (select x.oracle_id, min(x.eur_min) as low from public.cards x join public.sets s on s.code = x.set_code where x.oracle_id in (select m.oracle_id from mine m) and not x.retired and s.set_type <> 'memorabilia' and coalesce(x.type_line, '') not like 'Basic%' group by 1),
  -- Las básicas se dan por hechas, si así se ha elegido.
  basics as materialized (select o.oracle_id, 10000 as q from public.oracles o where p_basics and public.plain_name(o.name) = any('{plains,island,swamp,mountain,forest,wastes,snow-covered plains,snow-covered island,snow-covered swamp,snow-covered mountain,snow-covered forest,snow-covered wastes}'::text[])),
  have as materialized (select c.n, h.oracle_id, h.q, l.low from (select * from basics union all select m.* from mine m where not exists (select 1 from basics b where b.oracle_id = m.oracle_id)) h join public.cards c on c.oracle_id = h.oracle_id left join low l on l.oracle_id = h.oracle_id),
  own as (select z.id, sum(least(z.need, z.q))::integer as own, coalesce(sum(z.need) filter (where z.q = 10000), 0)::integer as free, coalesce(round(sum(least(z.need, z.q) * z.low) * 100), 0)::integer as worth from (
    select d.id, h.oracle_id, min(h.q) as q, min(h.low) as low, sum(u.c & 255) as need from d cross join lateral unnest(d.chief || d.main || d.side) u(c) join have h on h.n = u.c >> 8 group by 1, 2) z group by 1)
  select jsonb_build_object(
    'decks', (select coalesce(jsonb_agg(jsonb_build_array(d.id, d.name, d.type, d.set_code, d.released, d.colors, d.total + (select coalesce(sum(s & 255), 0) from unnest(d.side) s), d.cost, d.unpriced, coalesce(own.own, 0),
        l.id, l.name, l.name_es, l.artist, d.event_id, d.place, d.player, m.name, m.name_es, coalesce(own.free, 0), coalesce(own.worth, 0)) order by coalesce(d.released, t.held) desc nulls last, t.level desc, t.players desc, d.event_id, d.place, d.name), '[]')
      from d left join public.tournaments t on t.id = d.event_id left join own on own.id = d.id left join public.cards l on l.n = d.lead left join public.cards m on m.n = d.mate),
    'events', case when p_kind = 'event' then (select coalesce(jsonb_agg(jsonb_build_array(t.id, t.name, t.format, t.held, t.players, t.level) order by t.held desc, t.level desc, t.players desc, t.id), '[]') from public.tournaments t where t.id in (select d.event_id from d)) else '[]' end)
$$;
