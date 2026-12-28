"""Lee los 90 días de Cardmarket que guarda MTGJSON y los deja por carta, un precio por día, en céntimos."""
import duckdb, json, os, requests, traceback
os.makedirs("salida", exist_ok=True); info = {}
def guardar(): json.dump(info, open("salida/info.json", "w"), indent=1, default=str)
try:
    base = "https://mtgjson.com/api/v5/parquet/"
    for f in ("AllPrices.parquet", "cardIdentifiers.parquet", "tokenIdentifiers.parquet"):
        with requests.get(base + f, stream=True, timeout=120, headers={"User-Agent": "Grimorio/1.0"}) as r:
            info[f] = {"status": r.status_code, "bytes": r.headers.get("content-length"), "modified": r.headers.get("last-modified")}; guardar()
            if r.status_code == 200:
                with open(f, "wb") as o:
                    for b in r.iter_content(1 << 20): o.write(b)
    c = duckdb.connect(); c.execute("set memory_limit='10GB'")
    for f in ("AllPrices.parquet", "cardIdentifiers.parquet"): info[f]["columnas"] = c.execute(f"describe select * from '{f}'").fetchall()
    guardar()
    info["proveedores"] = c.execute("select source, provider, price_type, finish, currency, count(*) from 'AllPrices.parquet' where provider='cardmarket' group by all").fetchall(); guardar()
    ids = "select uuid, scryfallId from 'cardIdentifiers.parquet'" + (" union all select uuid, scryfallId from 'tokenIdentifiers.parquet'" if os.path.exists("tokenIdentifiers.parquet") else "")
    c.execute(f"""create table p as select i.scryfallId id, cast(date as date) d,
        max(case when finish='normal' then price end) e, max(case when finish in ('foil','etched') then price end) f
        from 'AllPrices.parquet' a join ({ids}) i using (uuid)
        where provider='cardmarket' and price_type='retail' and source='paper' group by all""")
    info["dias"] = c.execute("select d, count(*), count(e), count(f) from p group by d order by d").fetchall()
    info["cartas"] = c.execute("select count(distinct id) from p").fetchone()[0]
    c.execute("""create table q as select *, lag(e) over w pe, lag(f) over w pf, lag(d) over w pd from p window w as (partition by id order by d)""")
    info["cambian_por_dia"] = c.execute("select d, count(*) filter (where e is distinct from pe or f is distinct from pf) cambian, count(*) from q where pd is not null group by d order by d").fetchall()
    guardar()
    dias = [r[0] for r in info["dias"]]; pos = {d: i for i, d in enumerate(dias)}
    cur = c.execute("select id, d, round(e*100)::int, round(f*100)::int from p order by id, d")
    trozo, n, k, actual, e, f = [], 0, 0, None, None, None
    def serie(v):  # vacío: sin precio; «=»: igual que el día anterior
        out, ant = [], object()
        for x in v: out.append("=" if x == ant and x is not None else "" if x is None else str(x)); ant = x
        return ",".join(out) if any(x is not None for x in v) else ""
    def cerrar():
        global trozo, k
        open(f"salida/t{k:03d}.txt", "w").write("\n".join(trozo)); k += 1; trozo = []
    size = 0
    while True:
        filas = cur.fetchmany(200000)
        if not filas: break
        for i, d, a, b in filas:
            if i != actual:
                if actual: l = f"{actual}|{serie(e)}|{serie(f)}"; trozo.append(l); size += len(l) + 1
                if size > 900000: cerrar(); size = 0
                actual, e, f = i, [None] * len(dias), [None] * len(dias)
            e[pos[d]] = a or None; f[pos[d]] = b or None
    if actual: trozo.append(f"{actual}|{serie(e)}|{serie(f)}")
    cerrar(); info["trozos"] = k; info["ok"] = True
except Exception: info["error"] = traceback.format_exc()
guardar()
