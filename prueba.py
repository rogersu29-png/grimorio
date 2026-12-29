"""Descarga modelos, índice y cartas, simula fotos y guarda los datos en bruto para analizarlos después."""
import urllib.request, shutil, traceback
from medir import *
import onnxruntime as ort
from rapidocr_onnxruntime import RapidOCR
N = json.load(open("tamano.json")); OUT = "salida"; os.makedirs(OUT, exist_ok=True); os.makedirs("img", exist_ok=True)
LOG = open(f"{OUT}/registro.txt", "w")
def di(*a): print(*a, flush=True); print(*a, file=LOG, flush=True)
def get(url, path=None, tries=4):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
                if path is None: return r.read()
                with open(path + ".t", "wb") as f: shutil.copyfileobj(r, f)
                os.replace(path + ".t", path); return path
        except Exception:
            if k == tries - 1: raise
            time.sleep(2 * (k + 1))
HF = "https://huggingface.co"
def arbol(repo): return [(x["path"], x.get("size")) for x in json.loads(get(f"{HF}/api/models/{repo}/tree/main?recursive=true")) if x["type"] == "file"]
def baja(repo, p, pre=""):
    q = pre + os.path.basename(p)
    if not os.path.exists(q): get(f"{HF}/{repo}/resolve/main/{p}", q)
    return q
ID, POSE, GAL = "dhvazquez/mtg_card_identification_embeddings", "dhvazquez/mtg_card_pose_estimation", "maxhille/mtg-gallery-creator"
fi, fp, fg = arbol(ID), arbol(POSE), arbol(GAL); di("ID", fi); di("POSE", fp); di("GAL", fg)
pick = lambda l, *w: next(p for p, _ in l if all(x in p for x in w))
VAR = {"a": "/embedder.onnx/", "b": "/onnx/"}; MOD = {v: {k: baja(ID, pick(fi, d, k + ".onnx"), v + "_") for k in ("fp32", "int8", "fp16")} for v, d in VAR.items()}; pose16 = baja(POSE, pick(fp, "r4b_fp16.onnx"))
gb, gi = baja(GAL, pick(fg, "gallery_f16.bin")), baja(GAL, pick(fg, "gallery_ids.json"))
SO = ort.SessionOptions(); SO.intra_op_num_threads = 4
def ses(f):
    s = ort.InferenceSession(f, SO, providers=["CPUExecutionProvider"]); di(f, [(i.name, i.shape, i.type) for i in s.get_inputs()], [(o.name, o.shape, o.type) for o in s.get_outputs()]); return s
import onnx
for v in MOD:
    for k in MOD[v]:
        m = onnx.load(MOD[v][k], load_external_data=False); ext = [t.external_data for t in m.graph.initializer if t.external_data]; di(v, k, os.path.getsize(MOD[v][k]), "externos", len(ext), [e.value for e in ext[0]] if ext else "")
SES = {(v, k): ses(MOD[v][k]) for v in MOD for k in MOD[v]}
E = SES["b", "fp32"]
try: P = ses(pose16)
except Exception as e: di("pose fp16 no carga:", str(e)[:300]); P = None
MEAN, STD = np.array([.485, .456, .406], np.float32), np.array([.229, .224, .225], np.float32)
def emb(bgrs, s=None):
    s = s or E; i = s.get_inputs()[0]; TH, TW = i.shape[2:]; TH, TW = (TH, TW) if isinstance(TH, int) else (448, 320); v = []
    for b in bgrs:
        x = ((cv2.cvtColor(cv2.resize(b, (TW, TH), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB).astype(np.float32) / 255 - MEAN) / STD).transpose(2, 0, 1)[None]; v.append(s.run(None, {i.name: x.astype(np.float16) if "16" in i.type else x})[0][0].astype(np.float32))
    v = np.asarray(v, np.float32); return v / np.linalg.norm(v, axis=1, keepdims=True)
def ordena(q):
    """Sentido de las agujas del reloj, empezando por el lado corto de arriba. Queda la duda de si está del revés."""
    c = q.mean(0); q = q[np.argsort(np.arctan2(q[:, 1] - c[1], q[:, 0] - c[0]))]
    if np.linalg.norm(q[1] - q[0]) + np.linalg.norm(q[3] - q[2]) > np.linalg.norm(q[2] - q[1]) + np.linalg.norm(q[0] - q[3]): q = np.roll(q, -1, 0)
    return q if q[:2, 1].mean() <= q[2:, 1].mean() else np.roll(q, 2, 0)
def esquinas(img, modo="ajustar"):
    H, W = img.shape[:2]; L = max(H, W); ox, oy = ((L - W) // 2, (L - H) // 2) if modo == "ajustar" else (0, 0)
    b = cv2.copyMakeBorder(img, oy, L - H - oy, ox, L - W - ox, cv2.BORDER_CONSTANT, value=(114, 114, 114)) if modo == "ajustar" else img
    x = (cv2.cvtColor(cv2.resize(b, (640, 640), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB).astype(np.float32) / 255).transpose(2, 0, 1)[None]
    o = dict(zip([y.name for y in P.get_outputs()], P.run(None, {P.get_inputs()[0].name: x}))); kp = np.asarray(o["keypoints"], np.float32).reshape(-1, 4, 2); sc = np.asarray(o["scores"], np.float32).reshape(-1); j = int(sc.argmax())
    return ordena((kp[j] * [L, L] - [ox, oy] if modo == "ajustar" else kp[j] * [W, H]).astype(np.float32)), float(sc[j])

# ---------- Catálogo ----------
t = time.time(); b = next(x for x in json.loads(get("https://api.scryfall.com/bulk-data"))["data"] if x["type"] == "default_cards"); di(b); u = next(v for k, v in b.items() if "download" in k and isinstance(v, str)); get(u, "cartas.json")
if open("cartas.json", "rb").read(2) == b"\x1f\x8b":
    import gzip; open("c2", "wb").write(gzip.open("cartas.json").read()); os.replace("c2", "cartas.json"); di("catálogo", b["updated_at"], round(time.time() - t), "s")
CAT = {}
def todas():
    with open("cartas.json", encoding="utf8") as f:
        if f.read(1) == "[": f.seek(0); yield from json.load(f)
        else:
            f.seek(0)
            for line in f:
                if line.strip(): yield json.loads(line)
for c in todas():
    f = (c.get("card_faces") or [{}])[0]; u = c.get("image_uris") or f.get("image_uris")
    if not u or "paper" not in c["games"]: continue
    CAT[c["id"]] = dict(o=c.get("oracle_id") or f.get("oracle_id"), a=c.get("illustration_id") or f.get("illustration_id"), n=c["name"], s=c["set"], c=c["collector_number"], d=c["released_at"], l=c["lang"], st=c["image_status"], png=u["png"], normal=u["normal"], fr=c.get("frame"), ly=c["layout"], b=c.get("border_color"), fa=c.get("full_art"), r=c["rarity"][0].upper())
os.remove("cartas.json"); ids = json.load(open(gi)); G = np.fromfile(gb, np.float16).reshape(-1, 256).astype(np.float32); di("índice", G.shape, "en papel", sum(i in CAT for i in ids), "de", len(CAT))
k = [n for n, i in enumerate(ids) if i in CAT]; ids = [ids[n] for n in k]; G = G[k]; have = set(ids); fechas = sorted(CAT[i]["d"] for i in ids); di("última carta del índice", fechas[-1], "percentil 99,9", fechas[int(len(fechas) * .999)])
hoy = time.strftime("%Y-%m-%d"); nuevas = [i for i, c in CAT.items() if i not in have and c["st"] in ("highres_scan", "lowres") and c["d"] <= hoy]; di("publicadas y fuera del índice", len(nuevas), collections.Counter(CAT[i]["s"] for i in nuevas).most_common(12))

# ---------- Muestra ----------
buenas = [i for i in ids if CAT[i]["st"] == "highres_scan"]; viejas = [i for i in buenas if CAT[i]["d"] < "2014-07-18"]; modernas = [i for i in buenas if CAT[i]["d"] >= "2014-07-18"]
Q = [("antigua", i, None) for i in random.sample(viejas, N["viejas"])] + [("moderna", i, None) for i in random.sample(modernas, N["modernas"])]
hn = [i for i in nuevas if CAT[i]["st"] == "highres_scan"] or nuevas; Q += [("nueva", i, None) for i in random.sample(hn, min(N["nuevas"], len(hn)))]
porset = {(c["s"], c["c"]): i for i, c in CAT.items() if i in have}
for s in N["es"]:
    try:
        r = json.loads(get(f"https://api.scryfall.com/cards/search?q=lang%3Aes+set%3A{s}&unique=prints")); time.sleep(.2)
        l = [c for c in r["data"] if c.get("image_uris") and c["image_status"] == "highres_scan" and (c["set"], c["collector_number"]) in porset]
        Q += [("español", porset[c["set"], c["collector_number"]], c["image_uris"]["png"]) for c in random.sample(l, min(len(l), N["por_set_es"]))]
    except Exception as e: di("es", s, e)
di("muestra", collections.Counter(q[0] for q in Q))
def trae(url):
    p = "img/" + re.sub(r"\W", "_", url.split("scryfall.io/")[1].split("?")[0])
    if not os.path.exists(p): get(url, p)
    return p
with cf.ThreadPoolExecutor(6) as ex:
    rutas = list(ex.map(lambda q: trae(q[2] or CAT[q[1]]["png"]), Q)); nq = [q[1] for q in Q if q[0] == "nueva"]; ref = dict(zip(nq, ex.map(lambda i: trae(CAT[i]["normal"]), nq)))
# ¿Se reproduce el índice con las mismas imágenes?
chk = [n for n, q in enumerate(Q) if q[0] in ("antigua", "moderna")][:20]; pos = {i: n for n, i in enumerate(ids)}; PAR = {k: float(np.median([emb([cv2.imread(rutas[n])], SES[k])[0] @ G[pos[Q[n][1]]] / np.linalg.norm(G[pos[Q[n][1]]]) for n in chk])) for k in SES}; di("parecido con el índice al rehacerlo", {"".join(k): round(v, 3) for k, v in PAR.items()})
gana = max(VAR, key=lambda v: PAR[v, "fp32"]); E, E8, E16, m16 = SES[gana, "fp32"], SES[gana, "int8"], SES[gana, "fp16"], MOD[gana]["fp16"]; di("variante", gana, "norma índice", np.linalg.norm(G[:5], axis=1).round(3).tolist())
if PAR[gana, "fp32"] < .97: di("EL ÍNDICE NO CORRESPONDE A NINGUNA VARIANTE")
faltan = [i for i, c in CAT.items() if i not in have and c["st"] != "missing"] if N.get("completar") else nq
def trae2(i):
    try: return i, trae(CAT[i]["normal"])
    except Exception: return i, None
t = time.time(); extra, vec = [], []
with cf.ThreadPoolExecutor(8) as ex:
    for i, p in ex.map(trae2, faltan):
        im = cv2.imread(p) if p else None
        if im is None: continue
        extra.append(i); vec.append(emb([im])[0]); os.remove(p) if p not in rutas else None
G = np.vstack([G, np.array(vec, np.float32)]) if vec else G; ids += extra; di("añadidas al índice", len(extra), "de", len(faltan), round(time.time() - t), "s"); di("índice final", len(ids))
arte = {}; art = np.array([arte.setdefault(CAT[i]["a"] or i, len(arte)) for i in ids]); G8 = np.round(G * 127 / np.abs(G).max(1, keepdims=True)).astype(np.float32); G8 /= np.linalg.norm(G8, axis=1, keepdims=True)
mismas = collections.defaultdict(list)
for i in ids: mismas[CAT[i]["a"] or i].append(i)
OCR = RapidOCR(); REC = getattr(OCR, "text_recognizer", None) or OCR.text_rec
def linea(card):
    y0, y1, x0, x1 = int(.925 * CH), int(.99 * CH), int(.035 * CW), int(.40 * CW); k = cv2.resize(card[y0:y1, x0:x1], None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC); h = k.shape[0]
    return [[x[0], round(float(x[1]), 3)] for x in REC([k[:int(.5 * h)], k[int(.45 * h):]])[0]]

# ---------- Medición ----------
def busca(v, M):
    s = M @ v; j = int(s.argmax()); o = int(np.where(art != art[j], s, -1).argmax()); return [ids[j], round(float(s[j]), 4), ids[o], round(float(s[o]), 4)]
R, T = [], collections.defaultdict(list)
for n, ((grupo, i, _), ruta) in enumerate(zip(Q, rutas)):
    card = cv2.imread(ruta)
    if card is None: di("sin imagen", ruta); continue
    card = cv2.resize(card, (CW, CH), interpolation=cv2.INTER_CUBIC)
    for nivel in NIVEL:
        vuelta = 180 if n % 10 == 9 else 0; f, q = foto(card, nivel, vuelta); r = dict(g=grupo, id=i, nivel=nivel, vuelta=vuelta)
        jit = (q + np.random.normal(0, .008 * np.linalg.norm(q[1] - q[0]), (4, 2))).astype(np.float32); c = enderezar(f, jit, 320, 448)
        a = time.time(); v = emb([c])[0]; T["identificar"].append(time.time() - a); a = time.time(); r["corte"] = busca(v, G); T["buscar"].append(time.time() - a)
        a = time.time(); v8 = emb([c], E8)[0]; T["identificar int8"].append(time.time() - a); r["int8"] = busca(v8, G8); r["fp16"] = busca(emb([c], E16)[0], G8); q0 = jit
        if P is not None:
            try:
                for modo in ("ajustar", "estirar"):
                    a = time.time(); q1, sc = esquinas(f, modo); T["esquinas"].append(time.time() - a); lado = np.linalg.norm(q[1] - q[0]); dos = [q1, np.roll(q1, 2, 0)]
                    r["err_" + modo] = round(float(min(np.linalg.norm(z - q, axis=1).mean() for z in dos) / lado), 4); b2 = [busca(emb([enderezar(f, z, 320, 448)], E16)[0], G8) for z in dos]; k2 = int(b2[1][1] > b2[0][1]); r["pose_" + modo] = b2[k2]; r["sc_" + modo] = round(sc, 2)
                    if modo == "ajustar": q0 = dos[k2]; r["derecha"] = bool(np.linalg.norm(q0 - q, axis=1).mean() / lado < .25)
            except Exception:
                if n < 2: di(traceback.format_exc()[-900:])
        for e in (.02, .04, .07): r[f"error{int(e * 100)}"] = busca(emb([enderezar(f, (q + np.random.normal(0, e * .7 * np.linalg.norm(q[1] - q[0]), (4, 2))).astype(np.float32), 320, 448)], E16)[0], G8)
        r["ocr"] = linea(enderezar(f, q0)); r["ocr_corte"] = linea(enderezar(f, jit)); R.append(r)
    if n % 50 == 0: di(n, "de", len(Q))
limpio = [dict(id=q[1], g=q[0], t=linea(cv2.resize(cv2.imread(p), (CW, CH), interpolation=cv2.INTER_CUBIC))) for p, q in zip(rutas, Q)]
usadas = {x for r in R for k in ("corte", "int8", "fp16", "pose_ajustar", "pose_estirar", "error2", "error4", "error7") if k in r for x in (r[k][0], r[k][2])} | {r["id"] for r in R}; usadas |= {k for x in list(usadas) for k in mismas[CAT[x]["a"] or x]}
json.dump(dict(filas=R, limpio=limpio, cat={i: {k: CAT[i][k] for k in ("o", "a", "n", "s", "c", "d", "fr", "ly", "b", "fa", "r")} for i in usadas}, tiempos={k: [round(float(np.median(v)) * 1000, 1), len(v)] for k, v in T.items()}, indice=len(ids), artes=len(arte)), open(f"{OUT}/datos.json", "w"), ensure_ascii=False)
for f in (m16, pose16): shutil.copy(f, OUT)
if N.get("completar"): np.clip(np.round(G * 127 / np.abs(G).max(1, keepdims=True)), -127, 127).astype(np.int8).tofile(f"{OUT}/indice_i8.bin"); json.dump(ids, open(f"{OUT}/indice_ids.json", "w"))
di("tiempos ms", {k: round(float(np.median(v)) * 1000, 1) for k, v in T.items()}); di("FIN")
