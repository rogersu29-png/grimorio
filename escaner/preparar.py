"""Mantiene al día lo que el escáner sabe reconocer. Lo ejecuta GitHub cada semana (.github/workflows/escaner.yml).

Por cada imagen guarda 156 bytes: 16 del identificador de la carta en Scryfall, 8 de la ilustración, 4 de la carta en las reglas y 128 números que resumen su aspecto.
Cada archivo lleva primero todos los identificadores, luego todas las ilustraciones, y así. Las cartas en español van en archivos aparte («-es»)
con el identificador de la versión en inglés, que es el que usa Grimorio. De las cartas de dos caras se guardan las dos.
De las cartas de arte («art_series»), solo la de delante, porque el dorso es igual en muchas; y con otro nombre de ilustración, para no mezclarlas con la carta de juego.
Los modelos (busca.onnx, ojo.onnx y texto.onnx) no cambian aquí: cómo se entrenaron, en escaner/entreno.
Uso: python preparar.py carpeta_de_datos
"""
import concurrent.futures as cf, glob, gzip, json, os, shutil, sys, time, urllib.request, uuid
import cv2, numpy as np, onnxruntime as ort
DIR = sys.argv[1]; DIM = 128; FILA = 28 + DIM; MAX = int(os.environ.get("MAXIMO", 30000)); UA = {"User-Agent": "Grimorio/1.0 (github.com/rogersu29-png/grimorio)", "Accept": "*/*"}
W, H, MX = 160, 224, 9.6; ANCHO = W - 2 * MX; ALTO = ANCHO * 88 / 63

def get(url, path=None, tries=4):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
                if path is None: return r.read()
                with open(path, "wb") as f: shutil.copyfileobj(r, f)
                return path
        except Exception:
            if k == tries - 1: raise
            time.sleep(2 * (k + 1))

def bulk(tipo):
    b = next(x for x in json.loads(get("https://api.scryfall.com/bulk-data"))["data"] if x["type"] == tipo); get(next(v for k, v in b.items() if "download" in k and isinstance(v, str)), tipo)
    comprimido = open(tipo, "rb").read(2) == b"\x1f\x8b"
    with gzip.open(tipo, "rt", encoding="utf8") if comprimido else open(tipo, encoding="utf8") as f:
        for line in f:
            line = line.strip().rstrip(",")
            if line.startswith("{"): yield json.loads(line)
    os.remove(tipo)

def caras(c, i):
    """Cada cara con imagen: carta, dirección, ilustración y carta en las reglas. Las que Scryfall aún no tiene bien se dejan para otra semana."""
    if c["image_status"] not in ("highres_scan", "lowres"): return []
    suelta = c.get("layout") == "art_series"; fs = c.get("card_faces") or [{}]; o = c.get("oracle_id") or fs[0].get("oracle_id"); o = uuid.UUID(o).bytes[:4] if o else b"\0" * 4
    def arte(a, k): b = uuid.UUID(a).bytes[:8] if a else uuid.UUID(i).bytes[:7] + bytes([k]); return b[:7] + bytes([b[7] ^ 255]) if suelta else b
    if c.get("image_uris"): return [(uuid.UUID(i).bytes, arte(c.get("illustration_id") or fs[0].get("illustration_id"), 0), o, c["image_uris"]["normal"])]
    return [(uuid.UUID(i).bytes, arte(f.get("illustration_id"), k), o, f["image_uris"]["normal"]) for k, f in enumerate(fs[:1 if suelta else 2]) if f.get("image_uris")]

def lee(nombre):
    """Los cuatro bloques de un índice."""
    p = f"{DIR}/{nombre}"; b = open(p, "rb").read() if os.path.exists(p) else b""; n = len(b) // FILA; return [b[:n * 16], b[n * 16:n * 24], b[n * 24:n * 28], b[n * 28:n * FILA]]
def tiene(es):
    out = set()
    for f in glob.glob(f"{DIR}/*.bin"):
        if ("-es" in os.path.basename(f)) != es: continue
        i, a, *_ = lee(os.path.basename(f)); out |= {(i[k * 16:k * 16 + 16], a[k * 8:k * 8 + 8]) for k in range(len(i) // 16)}
    return out

def esquinas_redondas(w, h, r=.046):
    m = np.zeros((h, w), np.uint8); r = max(1, int(round(w * r))); cv2.rectangle(m, (r, 0), (w - r - 1, h - 1), 255, -1); cv2.rectangle(m, (0, r), (w - 1, h - r - 1), 255, -1)
    for x, y in ((r, r), (w - r - 1, r), (r, h - r - 1), (w - r - 1, h - r - 1)): cv2.circle(m, (x, y), r, 255, -1, cv2.LINE_AA)
    return m
MASCARA = esquinas_redondas(round(ANCHO), round(ALTO))[..., None].astype(np.float32) / 255
def limpia(im):
    """La carta recta en su sitio, sin nada alrededor, igual que al entrenar: primero a 200 puntos de ancho y luego al tamaño que mira el modelo."""
    w, h = round(ANCHO), round(ALTO); x, y = round(MX), round((H - ALTO) / 2); o = np.full((H, W, 3), 110, np.uint8); c = cv2.resize(cv2.resize(im, (200, 279), interpolation=cv2.INTER_AREA), (w, h), interpolation=cv2.INTER_AREA)
    o[y:y + h, x:x + w] = (c * MASCARA + o[y:y + h, x:x + w] * (1 - MASCARA)).astype(np.uint8); return o
def huella(modelo, im): v = modelo.run(["huella"], {"x": limpia(im)[..., ::-1].transpose(2, 0, 1)[None].astype(np.float32)})[0][0]; return np.clip(np.round(v * 127 / np.abs(v).max()), -127, 127).astype(np.int8).tobytes()
def baja(x):
    try: return x, cv2.imdecode(np.frombuffer(get(x[3]), np.uint8), 1)
    except Exception: return x, None

def suma(nombre, lista, modelo):
    """Añade cartas al final de un índice."""
    t = time.time(); nuevo = [[], [], [], []]
    with cf.ThreadPoolExecutor(10) as ex:
        for z in range(0, len(lista), 500):
            for x, im in ex.map(baja, lista[z:z + 500]):
                if im is None: continue
                for l, v in zip(nuevo, (*x[:3], huella(modelo, im))): l.append(v)
    if not nuevo[0]: return 0
    open(f"{DIR}/{nombre}", "wb").write(b"".join(a + b"".join(b) for a, b in zip(lee(nombre), nuevo))); print(nombre, "+", len(nuevo[0]), "de", len(lista), "en", round(time.time() - t), "s", flush=True); return len(nuevo[0])

if __name__ == "__main__":
    modelo = ort.InferenceSession(f"{DIR}/ojo.onnx", providers=["CPUExecutionProvider"]); cat = {c["id"]: c for c in bulk("default_cards") if "paper" in c["games"]}; por = {(c["set"], c["collector_number"]): i for i, c in cat.items()}
    ya = tiene(False); en = [x for i, c in cat.items() if c["lang"] != "es" for x in caras(c, i) if x[:2] not in ya]; ya = tiene(True); es, por_set, en_es = [], {}, {}
    for c in cat.values(): por_set[c["set"]] = por_set.get(c["set"], 0) + 1
    for c in bulk("all_cards"):
        i = por.get((c["set"], c["collector_number"]))
        if c["lang"] != "es" or not i: continue
        en_es[c["set"]] = en_es.get(c["set"], 0) + 1
        if "paper" in c["games"]: es += [x for x in caras(c, i) if x[:2] not in ya]; ya |= {x[:2] for x in caras(c, i)}
    # Expansiones impresas en español: al menos una de cada diez cartas. Sirve para descartar las que solo salieron en inglés.
    json.dump(sorted(s for s, n in en_es.items() if n >= por_set[s] * .1), open(f"{DIR}/ediciones-es.json", "w")); print("faltan", len(en), "y", len(es), "en español", flush=True)
    print("añadidas", suma("nuevas.bin", en[:MAX], modelo) + suma("nuevas-es.bin", es[:MAX], modelo))
