-- Fuerza y resistencia de cada carta, para la partida. Son texto porque algunas no son un número («*», «1+*»).
alter table public.oracles add column power text, add column toughness text;

-- Igual que antes, más esos dos datos. Si una descarga no los trae, se conservan los que hubiera.
create or replace function public.ingest_cards(p jsonb) returns integer language plpgsql set search_path = '' as $$
declare n int;
begin
  insert into public.oracles as t (oracle_id, name, oracle_text, color_identity, keywords, legalities, edhrec_rank, power, toughness)
  select distinct on (r.oracle_id) r.oracle_id, r.name, r.oracle_text, r.color_identity, r.keywords, r.legalities, r.edhrec_rank, r.power, r.toughness
  from jsonb_to_recordset(p) r(oracle_id uuid, name text, oracle_text text, color_identity text[], keywords text[], legalities jsonb, edhrec_rank int, power text, toughness text)
  where r.oracle_id is not null
  on conflict (oracle_id) do update set name = excluded.name, oracle_text = excluded.oracle_text, color_identity = excluded.color_identity,
    keywords = excluded.keywords, legalities = excluded.legalities, edhrec_rank = excluded.edhrec_rank,
    power = coalesce(excluded.power, t.power), toughness = coalesce(excluded.toughness, t.toughness)
  where (t.name, t.oracle_text, t.legalities, t.power, t.toughness)
    is distinct from (excluded.name, excluded.oracle_text, excluded.legalities, coalesce(excluded.power, t.power), coalesce(excluded.toughness, t.toughness));

  insert into public.cards as t (id, oracle_id, set_code, collector_number, sort_key, lang, name, search, rarity, layout, mana_cost, cmc, type_line,
    colors, finishes, artist, has_image, has_back, promo, cardmarket_id, eur, eur_foil, eur_etched)
  select r.id, r.oracle_id, r.set_code, r.collector_number, r.sort_key, r.lang, r.name, lower(extensions.unaccent(r.name)), r.rarity, r.layout, r.mana_cost, r.cmc, r.type_line,
    r.colors, r.finishes, r.artist, r.has_image, r.has_back, r.promo, r.cardmarket_id, r.eur, r.eur_foil, r.eur_etched
  from jsonb_to_recordset(p) r(id uuid, oracle_id uuid, set_code text, collector_number text, sort_key text, lang text, name text, rarity text, layout text,
    mana_cost text, cmc numeric, type_line text, colors text[], finishes text[], artist text, has_image boolean, has_back boolean, promo boolean, cardmarket_id int,
    eur numeric, eur_foil numeric, eur_etched numeric)
  on conflict (id) do update set oracle_id = excluded.oracle_id, set_code = excluded.set_code, collector_number = excluded.collector_number,
    sort_key = excluded.sort_key, lang = excluded.lang, name = excluded.name,
    search = lower(extensions.unaccent(excluded.name || coalesce(' ' || t.name_es, ''))),
    rarity = excluded.rarity, layout = excluded.layout, mana_cost = excluded.mana_cost, cmc = excluded.cmc, type_line = excluded.type_line,
    colors = excluded.colors, finishes = excluded.finishes, artist = excluded.artist, has_image = excluded.has_image, has_back = excluded.has_back,
    promo = excluded.promo, cardmarket_id = excluded.cardmarket_id
  where (t.name, t.collector_number, t.set_code, t.finishes, t.has_image, t.rarity, t.type_line, t.oracle_id, t.cardmarket_id)
    is distinct from (excluded.name, excluded.collector_number, excluded.set_code, excluded.finishes, excluded.has_image, excluded.rarity, excluded.type_line, excluded.oracle_id, excluded.cardmarket_id);
  get diagnostics n = row_count;
  return n;
end $$;
