"""Mide «Caja» de verdad: la app compilada, en Chrome, con fotos simuladas de nueve cartas de Scryfall. Temporal: no forma parte de la app.
Solo se guardan cifras: ninguna imagen de carta sale de esta máquina."""
import gzip, shutil, traceback, urllib.request, urllib.parse, multiprocessing as mp
from simular import *
LOCAL = os.environ.get("LOCAL"); OUT = os.path.abspath("salida"); APP = os.path.abspath(os.environ.get("APP", "app")); os.makedirs(OUT, exist_ok=True); os.makedirs("img", exist_ok=True); os.makedirs("pags", exist_ok=True)
N = json.load(open("tamano.json"))
def di(*a): print(*a, flush=True)
def get(url, path=None, tries=5):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
                if path is None: return r.read()
                with open(path + ".t", "wb") as f: shutil.copyfileobj(r, f)
                os.replace(path + ".t", path); return path
        except Exception as e:
            if k == tries - 1: raise
            time.sleep(60 if getattr(e, "code", 0) == 429 else 2 * (k + 1))  # si Scryfall pide calma, se espera de verdad
def bulk(tipo):
    b = next(x for x in json.loads(get("https://api.scryfall.com/bulk-data"))["data"] if x["type"] == tipo); u = next(v for k, v in b.items() if "download" in k and isinstance(v, str)); get(u, tipo)
    f = gzip.open(tipo, "rt", encoding="utf8") if open(tipo, "rb").read(2) == b"\x1f\x8b" else open(tipo, encoding="utf8")
    with f:
        for line in f:
            line = line.strip().rstrip(",")
            if line.startswith("{"): yield json.loads(line)
    os.remove(tipo)
num = lambda v: float(v) if v else None
def fila(c):
    f = (c.get("card_faces") or [{}])[0]; u = c.get("image_uris") or f.get("image_uris"); p = c.get("prices") or {}; e, l, t = num(p.get("eur")), num(p.get("eur_foil")), num(p.get("eur_etched"))
    return dict(id=c["id"], oracle_id=c.get("oracle_id") or f.get("oracle_id"), set_code=c["set"], collector_number=c["collector_number"], sort_key=0, lang="en", name=c["name"], name_es=None, id_es=None, rarity=c["rarity"], mana_cost=None, cmc=0, type_line=c.get("type_line") or "", colors=[], finishes=c.get("finishes") or [], artist=None, has_image=True, has_back=False, is_base=True, retired=False, cardmarket_id=None,
        eur=e, eur_foil=l, eur_etched=t, eur_min=min([x for x in (e, l, t) if x is not None], default=None), eur_missing=False, foil_missing=False), dict(png=u and u["png"], st=c["image_status"], d=c["released_at"], art=c.get("illustration_id") or f.get("illustration_id"), b=c.get("border_color"), fe=c.get("frame_effects") or [], tl=c.get("type_line") or "", lay=c["layout"], pro=bool(c.get("promo")))

def catalogo():
    if LOCAL:
        nom = json.load(open("../nombres.json")); C = {}; X = {}; nv = collections.Counter(); S = ["lea", "leb", "2ed", "3ed", "4ed", "5ed", "6ed", "7ed", "8ed", "9ed"]
        for i, n in sorted(nom.items()): k = nv[n]; nv[n] += 1; C[i] = dict(id=i, oracle_id=n, set_code=S[k % 10], collector_number=str(k), sort_key=0, lang="en", name=n, name_es=None, id_es=None, rarity="common", mana_cost=None, cmc=0, type_line="", colors=[], finishes=["nonfoil"], artist=None, has_image=True, has_back=False, is_base=True, retired=False, cardmarket_id=None, eur=1, eur_foil=None, eur_etched=None, eur_min=1, eur_missing=False, foil_missing=False); X[i] = dict(art=n)
        G = {"antigua en": [(next(i for i in C if C[i]["name"] == n), f"/home/claude/ext/mcd/reference_card_images/LEA/{n}.jpg") for n in sorted(nv)]}
        return C, X, G, [dict(code=s, name=s, released_at=os.environ.get("FECHA", "1995-01-01")) for s in S]
    C, X = {}, {}
    for c in bulk("default_cards"):
        if "paper" in c["games"]: C[c["id"]], X[c["id"]] = fila(c)
    par = {(c["set_code"], c["collector_number"]): i for i, c in C.items()}; di("en papel", len(C))
    sets = [dict(code=s["code"], name=s["name"], released_at=s.get("released_at")) for s in json.loads(get("https://api.scryfall.com/sets"))["data"] if not s.get("digital")]
    raro = lambda i: X[i]["lay"] in ("token", "double_faced_token", "emblem", "art_series", "planar", "scheme", "vanguard") or not X[i]["png"]
    especial = lambda x: x["b"] == "borderless" or {"showcase", "extendedart"} & set(x["fe"])
    en = [i for i in C if X[i]["st"] == "highres_scan" and not raro(i) and not X[i]["pro"]]; G = {
        "antigua en": [(i, X[i]["png"]) for i in en if X[i]["d"] < "2014-07-18"], "moderna en": [(i, X[i]["png"]) for i in en if X[i]["d"] >= "2014-07-18" and not especial(X[i]) and "Basic Land" not in X[i]["tl"]],
        "especial en": [(i, X[i]["png"]) for i in en if especial(X[i])], "ficha": [(i, X[i]["png"]) for i in C if X[i]["lay"] in ("token", "double_faced_token") and X[i]["png"] and X[i]["st"] == "highres_scan"]}
    for g, q in (("moderna es", "lang:es game:paper date>=2014-07-18 -t:basic"), ("antigua es", "lang:es game:paper date<2014-07-18 date>1994")):
        l = []; u0 = "https://api.scryfall.com/cards/search?" + urllib.parse.urlencode(dict(q=q, unique="prints", order="set")); t = json.loads(get(u0))["total_cards"]; di(g, "en Scryfall", t)
        for p in random.sample(range(1, (t - 1) // 175 + 1), min(N["paginas_es"], (t - 1) // 175)):
            time.sleep(.7)
            for c in json.loads(get(f"{u0}&page={p}"))["data"]:
                i = par.get((c["set"], c["collector_number"])); x = fila(c)[1]
                if i and x["png"] and x["st"] in ("highres_scan", "lowres"): l.append((i, x["png"]))
        G[g] = l
    di({g: len(l) for g, l in G.items()}); return C, X, G, sets
FOTOS = {"vídeo": (1440, 1920, "mano"), "foto grande": (3000, 4000, "mano"), "foto mediocre": (1440, 1920, "normal")}
def baja(z):
    i, u = z
    if u.startswith("/"): return i, u
    p = "img/" + re.sub(r"\W", "_", u.split("scryfall.io/")[1].split("?")[0]) + ".png"
    try: return i, p if os.path.exists(p) else get(u, p)
    except Exception: return i, None

def trabaja(z):
    k, lote, C, sets, puerto = z; sys.path.insert(0, APP + "/pruebas"); os.makedirs(f"t{k}", exist_ok=True)
    import comun as K
    from urllib.parse import urlparse, parse_qs
    H = K.H; porset = collections.defaultdict(list)
    for c in C.values(): porset[c["set_code"]].append(c)
    vacio = dict(K.D["sets"][0], total=0, total_base=0, cover_id=None); S = [{**vacio, **s} for s in sets]
    def ap(r):
        q = r.request; u = urlparse(q.url); a = {x: v[0] for x, v in parse_qs(u.query).items()}; ds = int(a.get("offset", 0))
        if q.method == "GET" and u.path.endswith("/sets"): return r.fulfill(status=200, headers=H, json=S[ds:ds + int(a.get("limit", 1000))])
        if q.method == "GET" and u.path.endswith("/cards") and a.get("id", "").startswith("in."): return r.fulfill(status=200, headers=H, json=[C[i] for i in a["id"][4:-1].split(",") if i in C])
        if q.method == "GET" and u.path.endswith("/cards") and "collector_number" in a:
            n = re.sub('["()]', "", a["collector_number"][3:]).split(","); return r.fulfill(status=200, headers=H, json=[c for s in re.sub('["()]', "", a["set_code"][3:]).split(",") for c in porset[s] if c["collector_number"] in n][:20])
        return K.api3(r)
    out = []
    with K.sync_playwright() as pw:
        b = pw.chromium.launch(**K.NAVEGADOR); c = b.new_context(viewport=dict(width=390, height=844), service_workers="block", locale="es-ES", timezone_id="Europe/Madrid"); g = c.new_page(); g.set_default_timeout(120000)
        g.route("**/*supabase.co/**", ap); g.route("**/*.scryfall.io/**", lambda r: r.fulfill(status=404)); B = f"http://localhost:{puerto}/#/"
        g.goto(B.replace("#/", "")); g.evaluate("s=>localStorage.setItem('sb-tqtzesrqrrsszcpwszkg-auth-token',JSON.stringify(s))", K.sess); g.reload(); g.goto(B + "escanear/caja"); g.click('button:has-text("Descargar")')
        for n, p in enumerate(lote):
            try:
                g.wait_for_selector('button[aria-label="Elegir una foto"]:not([disabled])'); t = time.time(); g.set_input_files("input[type=file]", p["f"]); g.wait_for_selector(".box"); g.wait_for_function("()=>window.caja&&window.caja.shot&&!window.caja.step&&!document.querySelector('.box [role=progressbar]')&&document.querySelector('.box')"); g.wait_for_timeout(200)
                r = g.evaluate("""()=>{const {cards,shot}=window.caja;return shot.marks.map(m=>{const c=cards.find(x=>x.id===m.id);return c&&{q:m.quad,s:c.state,c:c.card&&c.card.id,o:c.options.map(x=>x.id),p:c.seen.printed,a:c.seen.arts.map(a=>[a.ids[0],+a.sim.toFixed(3),a.ids.length,a.ids])}}).filter(Boolean)}"""); out.append(dict(p, t=round(time.time() - t, 1), r=r))
                g.click('.box button:has-text("Vaciar")') if g.locator('.box button:has-text("Vaciar")').count() else g.click('.box button:has-text("Otra foto")')
            except Exception as e: di("fallo", p["f"], str(e)[:200]); g.goto(B + "coleccion"); g.wait_for_timeout(500); g.reload(); g.goto(B + "escanear/caja")
            if n % 5 == 0: di("hilo", k, n + 1, "de", len(lote))
        b.close()
    return out

if __name__ == "__main__":
    C, X, G, sets = catalogo(); lotes = []
    for g, l in G.items():
        for foto_ in FOTOS:
            for _ in range(N["paginas"]):
                W, H, niv = FOTOS[foto_]; pares = random.sample(l, 9)
                with cf.ThreadPoolExecutor(6) as ex: pares = [z for z in ex.map(baja, pares) if z[1]]
                img, gt = pagina([z[1] for z in pares], W, H, niv); f = os.path.abspath(f"pags/{len(lotes):03d}.jpg"); cv2.imwrite(f, img, [1, 92]); lotes.append(dict(f=f, g=g, foto=foto_, gt=[dict(id=pares[k][0], q=q.round().tolist()) for k, q in gt]))
        di("páginas", g, len(lotes))
    P = N.get("a_la_vez", 2); srv = subprocess.Popen(["npx", "vite", "preview", "--port", "4173", "--strictPort"], cwd=APP, stdout=-3, stderr=-3); time.sleep(4)
    try:
        with mp.get_context("spawn").Pool(P) as pool: R = [x for l in pool.map(trabaja, [(k, lotes[k::P], C, sets, 4173) for k in range(P)]) for x in l]
    finally: srv.kill()
    # Para analizar sin volver a pedir nada: solo lo que se nombra en los resultados.
    usa = {z["id"] for p in R for z in p["gt"]} | {i for p in R for r in p["r"] for a in r["a"] for i in a[3]} | {i for p in R for r in p["r"] for i in r["o"]}
    json.dump(dict(R=R, C={i: [C[i]["set_code"], C[i]["collector_number"], C[i]["name"], C[i]["oracle_id"], X[i].get("art"), X[i].get("d"), C[i]["eur"]] for i in usa if i in C}), gzip.open(f"{OUT}/caja.json.gz", "wt")); di("FIN", len(R))
