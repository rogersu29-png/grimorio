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
pick = lambda l, *w: next(p for p, _ in l if all(x in p for x in w))
fi = arbol(ID); fp = arbol(POSE); F32 = baja(ID, pick(fi, "/onnx/", "fp32.onnx"), "b_"); F16 = baja(ID, pick(fi, "/onnx/", "fp16.onnx"), "b_"); pose16 = baja(POSE, pick(fp, "r4b_fp16.onnx"))
SO = ort.SessionOptions(); SO.intra_op_num_threads = 4
ses = lambda f: ort.InferenceSession(f, SO, providers=["CPUExecutionProvider"]); E, E16, P = ses(F32), ses(F16), ses(pose16)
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
def esquinas(img, modo="estirar"):
    H, W = img.shape[:2]; L = max(H, W); ox, oy = ((L - W) // 2, (L - H) // 2) if modo == "ajustar" else (0, 0)
    b = cv2.copyMakeBorder(img, oy, L - H - oy, ox, L - W - ox, cv2.BORDER_CONSTANT, value=(114, 114, 114)) if modo == "ajustar" else img
    x = (cv2.cvtColor(cv2.resize(b, (640, 640), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB).astype(np.float32) / 255).transpose(2, 0, 1)[None]
    o = dict(zip([y.name for y in P.get_outputs()], P.run(None, {P.get_inputs()[0].name: x}))); kp = np.asarray(o["keypoints"], np.float32).reshape(-1, 4, 2); sc = np.asarray(o["scores"], np.float32).reshape(-1); j = int(sc.argmax())
    return ordena((kp[j] * [L, L] - [ox, oy] if modo == "ajustar" else kp[j] * [W, H]).astype(np.float32)), float(sc[j])


import gzip, base64, uuid as U
REPO = "https://raw.githubusercontent.com/rogersu29-png/grimorio/datos-temporales/"
def bulk(tipo):
    b = next(x for x in json.loads(get("https://api.scryfall.com/bulk-data"))["data"] if x["type"] == tipo); u = next(v for k, v in b.items() if "download" in k and isinstance(v, str)); get(u, tipo); di(tipo, b["updated_at"], os.path.getsize(tipo))
    g = open(tipo, "rb").read(2) == b"\x1f\x8b"; f = gzip.open(tipo, "rt", encoding="utf8") if g else open(tipo, encoding="utf8")
    with f:
        for line in f:
            line = line.strip().rstrip(",")
            if line.startswith("{"): yield json.loads(line)
    os.remove(tipo)
def fila(c):
    f = (c.get("card_faces") or [{}])[0]; u = c.get("image_uris") or f.get("image_uris")
    return u and dict(o=c.get("oracle_id") or f.get("oracle_id"), a=c.get("illustration_id") or f.get("illustration_id"), n=c["name"], s=c["set"], c=c["collector_number"], d=c["released_at"], l=c["lang"], st=c["image_status"], png=u["png"], normal=u["normal"], r=c["rarity"][0].upper(), fi=c.get("finishes"))
get(REPO + "indice_ids.json", f"{OUT}/indice_ids.json"); get(REPO + "indice_i8.bin", f"{OUT}/indice_i8.bin")
CAT = {c["id"]: x for c in bulk("default_cards") if "paper" in c["games"] and (x := fila(c))}
par = {(c["s"], c["c"]): i for i, c in CAT.items()}
ES = {}
for c in bulk("all_cards"):
    if c["lang"] == "es" and "paper" in c["games"] and (c["set"], c["collector_number"]) in par and (x := fila(c)): ES[par[c["set"], c["collector_number"]]] = x
di("en papel", len(CAT), "con edición española", len(ES), collections.Counter(x["st"] for x in ES.values()))
ids = json.load(open(f"{OUT}/indice_ids.json")); G = np.fromfile(f"{OUT}/indice_i8.bin", np.int8).reshape(-1, 256).astype(np.float32); G /= np.linalg.norm(G, axis=1, keepdims=True); k = [n for n, i in enumerate(ids) if i in CAT]; ids = [ids[n] for n in k]; G = G[k]; di("índice que ya había", G.shape)
def trae(url):
    p = "img/" + re.sub(r"\W", "_", url.split("scryfall.io/")[1].split("?")[0])
    if not os.path.exists(p): get(url, p)
    return p
def trae2(x):
    try: return x, cv2.imread(p := trae(x[1])), p
    except Exception: return x, None, None
def calcula(lista):
    t = time.time(); out, v = [], []
    with cf.ThreadPoolExecutor(12) as ex:
        for z in range(0, len(lista), 600):
            for (i, _), im, p in ex.map(trae2, lista[z:z + 600]):
                if im is None: continue
                out.append(i); v.append(emb([im])[0]); os.remove(p)
            if z % 6000 == 0: di("calculadas", len(out), "de", len(lista), round(time.time() - t), "s")
    return out, np.array(v, np.float32).reshape(-1, 256)
ides, GE = calcula([(i, c["normal"]) for i, c in ES.items() if c["st"] in ("highres_scan", "lowres")][:N.get("tope_es", 10**9)]); di("españolas en el índice", len(ides))
q8 = lambda M: np.clip(np.round(M * 127 / np.abs(M).max(1, keepdims=True)), -127, 127).astype(np.int8)
def guarda(nombre, l, M):
    a = np.frombuffer(b"".join(U.UUID(i).bytes for i in l), np.uint8); b = np.frombuffer(b"".join(U.UUID(CAT[i]["a"] or i).bytes[:8] for i in l), np.uint8)
    open(f"{OUT}/{nombre}", "wb").write(a.tobytes() + b.tobytes() + q8(M).tobytes())
guarda("cartas.bin", ids, G); guarda("cartas-es.bin", ides, GE)
for f in (F16, pose16): shutil.copy(f, OUT)
T_ids = ids + ides; L = np.array([0] * len(ids) + [1] * len(ides)); norm = lambda M: (lambda f: f / np.linalg.norm(f, axis=1, keepdims=True))(M.astype(np.float32)); A = norm(q8(np.vstack([G, GE])))
arte = {}; art = np.array([arte.setdefault(CAT[i]["a"] or i, len(arte)) for i in T_ids])
SOLO = A.copy(); SOLO[len(ids):] = 0; w, V = np.linalg.eigh(A.T @ A); V = V[:, ::-1]; PC = {k: norm(q8(A @ V[:, :k])) for k in (96, 128, 160)}; di("energía que conserva", {k: round(float(w[::-1][:k].sum() / w.sum()), 3) for k in PC})
OCR = RapidOCR(); REC = getattr(OCR, "text_recognizer", None) or OCR.text_rec
def linea(card):
    y0, y1, x0, x1 = int(.925 * CH), int(.99 * CH), int(.035 * CW), int(.40 * CW); k = cv2.resize(card[y0:y1, x0:x1], None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC); h = k.shape[0]
    return [[x[0], round(float(x[1]), 3)] for x in REC([k[:int(.5 * h)], k[int(.45 * h):]])[0]]
def busca(v, M, n=5):
    s = M @ v; out = []
    for _ in range(n): j = int(s.argmax()); out.append([T_ids[j], round(float(s[j]), 4), int(L[j])]); s[art == art[j]] = -1
    return out
viejo = lambda i: CAT[i]["d"] < "2014-07-18"; bien = [i for i in ides if ES[i]["st"] == "highres_scan"]; di("españolas con buena imagen", len(bien), "del resto", len(ides) - len(bien)); en = [i for i in ids if CAT[i]["st"] == "highres_scan"]
def muestra(l, n): return random.sample(l, min(n, len(l)))
Q = [("es antigua", i, ES[i]["png"]) for i in muestra([i for i in ides if viejo(i)], N["es_viejas"])] + [("es moderna", i, ES[i]["png"]) for i in muestra([i for i in ides if not viejo(i)], N["es_modernas"])] + [("en antigua", i, CAT[i]["png"]) for i in muestra([i for i in en if viejo(i)], N["viejas"])] + [("en moderna", i, CAT[i]["png"]) for i in muestra([i for i in en if not viejo(i)], N["modernas"])]
di("muestra", collections.Counter(q[0] for q in Q)); R = []
with cf.ThreadPoolExecutor(6) as ex: rutas = list(ex.map(lambda q: trae(q[2]), Q))
for n, ((grupo, i, _), ruta) in enumerate(zip(Q, rutas)):
    card = cv2.imread(ruta)
    if card is None: continue
    card = cv2.resize(card, (CW, CH), interpolation=cv2.INTER_CUBIC)
    for nivel in NIVEL:
        vuelta = 180 if n % 10 == 9 else 0; f, q = foto(card, nivel, vuelta); q1, sc = esquinas(f); lado = np.linalg.norm(q[1] - q[0]); v = emb([enderezar(f, q1, 320, 448)], E16)[0]; b = busca(v, A)
        if b[0][1] < .6:
            q2 = np.roll(q1, 2, 0); v2 = emb([enderezar(f, q2, 320, 448)], E16)[0]; b2 = busca(v2, A)
            if b2[0][1] > b[0][1]: q1, v, b = q2, v2, b2
        R.append(dict(g=grupo, st=(ES if grupo[:2] == "es" else CAT)[i]["st"], id=i, nivel=nivel, vuelta=vuelta, sc=round(sc, 2), err=round(float(np.linalg.norm(q1 - q, axis=1).mean() / lado), 4), top=b, solo_en=busca(v, SOLO, 1), **{f"pc{k}": busca((lambda z: z / np.linalg.norm(z))(v @ V[:, :k]), PC[k], 2) for k in PC}, ocr=linea(enderezar(f, q1))))
    if n % 50 == 0: di(n, "de", len(Q))
json.dump(dict(filas=R, indice=[len(ids), len(ides)]), open(f"{OUT}/datos.json", "w"), ensure_ascii=False)
with gzip.open(f"{OUT}/cat.json.gz", "wt") as f: json.dump({i: [c["s"], c["c"], c["a"], c["o"], c["n"], c["d"], c["r"], c["fi"], int(i in ES)] for i, c in CAT.items()}, f)
di("FIN")
