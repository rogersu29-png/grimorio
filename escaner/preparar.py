"""Mantiene al día lo que el escáner sabe reconocer. Lo ejecuta GitHub cada semana (.github/workflows/escaner.yml).

Por cada carta guarda 184 bytes: 16 de su identificador en Scryfall, 8 de la ilustración y 160 números que resumen su aspecto.
El modelo da 256; los 160 que más distinguen aciertan igual (medido el 29 dic 2026) y ocupan menos. «ejes.bin» dice cómo pasar de unos a otros y no cambia nunca.
Las cartas en español van en archivos aparte («-es») con el identificador de la versión en inglés, que es el que usa Grimorio.
Uso: python preparar.py carpeta_de_datos
"""
import concurrent.futures as cf, glob, gzip, hashlib, json, os, shutil, subprocess, sys, time, urllib.request, uuid
import cv2, numpy as np, onnxruntime as ort

DIR = sys.argv[1]; RAW, DIM = 256, 160; MAX = int(os.environ.get("MAXIMO", 30000)); UA = {"User-Agent": "Grimorio/1.0 (github.com/rogersu29-png/grimorio)", "Accept": "*/*"}
HF = "https://huggingface.co/dhvazquez/"
MODELOS = {  # origen y huella: si el autor cambia el archivo, no se usa sin volver a medirlo
    "ilustracion": (HF + "mtg_card_identification_embeddings", "/onnx/", "fp16.onnx", "fe9e2e492b9f2acf380ce31632cc9dd2e700e601f90707d8b8d22d49514aed9d"),
    "bordes": (HF + "mtg_card_pose_estimation", "", "r4b_fp16.onnx", "e203415be3c526d486082f5a9b2de15bc03d6b443c5dc2a7f8bf5f3031a48471")}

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

def modelos():
    if all(os.path.exists(f"{DIR}/{n}") for n in ("bordes.onnx", "ilustracion.onnx", "texto.onnx", "letras.json")): return
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "onnx"], check=True)
    subprocess.run([sys.executable, "-m", "pip", "download", "-q", "--no-deps", "-d", "rapidocr", "rapidocr-onnxruntime==1.2.3"], check=True)
    subprocess.run(["unzip", "-qo", glob.glob("rapidocr/*.whl")[0], "-d", "rapidocr"], check=True)
    rutas = []
    for nombre, (repo, parte, fin, huella) in MODELOS.items():
        lista = json.loads(get(repo.replace(".co/", ".co/api/models/") + "/tree/main?recursive=true")); p = next(x["path"] for x in lista if parte in x["path"] and x["path"].endswith(fin))
        get(f"{repo}/resolve/main/{p}", nombre + ".origen")
        if hashlib.sha256(open(nombre + ".origen", "rb").read()).hexdigest() != huella: sys.exit(f"El modelo «{nombre}» ha cambiado en su origen.")
        rutas.append(nombre + ".origen")
    subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "modelos.py"), *rutas, "rapidocr/rapidocr_onnxruntime/models/ch_PP-OCRv3_rec_infer.onnx", DIR], check=True)

def bulk(tipo):
    b = next(x for x in json.loads(get("https://api.scryfall.com/bulk-data"))["data"] if x["type"] == tipo); get(next(v for k, v in b.items() if "download" in k and isinstance(v, str)), tipo)
    comprimido = open(tipo, "rb").read(2) == b"\x1f\x8b"
    with gzip.open(tipo, "rt", encoding="utf8") if comprimido else open(tipo, encoding="utf8") as f:
        for line in f:
            line = line.strip().rstrip(",")
            if line.startswith("{"): yield json.loads(line)
    os.remove(tipo)

def imagen(c):
    """Enlace a la imagen e identificador de la ilustración. Las que Scryfall aún no tiene bien se dejan para otra semana."""
    f = (c.get("card_faces") or [{}])[0]; u = c.get("image_uris") or f.get("image_uris")
    return (u["normal"], c.get("illustration_id") or f.get("illustration_id")) if u and c["image_status"] in ("highres_scan", "lowres") else None

def ejes():
    p = f"{DIR}/ejes.bin"; return np.fromfile(p, np.float32).reshape(RAW, DIM) if os.path.exists(p) else None
def largo(): return 24 + (RAW if ejes() is None else DIM)
def indices(): return [f for f in glob.glob(f"{DIR}/*.bin") if not f.endswith("ejes.bin")]
def entero(v): return np.clip(np.round(v * 127 / np.abs(v).max(-1, keepdims=True)), -127, 127).astype(np.int8)

def reducir():
    """Solo la primera vez: elige los 160 ejes con todo el índice y lo reescribe con ellos."""
    partes = []
    for f in indices():
        b = np.fromfile(f, np.uint8); n = len(b) // (24 + RAW); v = b[n * 24:].view(np.int8).reshape(n, RAW).astype(np.float32); partes.append((f, b[:n * 24].tobytes(), v / np.linalg.norm(v, axis=1, keepdims=True)))
    m = np.vstack([v for *_, v in partes]); w, e = np.linalg.eigh(m.T @ m); e = np.ascontiguousarray(e[:, ::-1][:, :DIM].astype(np.float32))
    for f, cab, v in partes: open(f, "wb").write(cab + entero(v @ e).tobytes())
    e.tofile(f"{DIR}/ejes.bin"); print("índice reducido:", len(m), "imágenes", flush=True)

def tiene(es):
    out = set(); fila = largo()
    for f in indices():
        if ("-es" in os.path.basename(f)) != es: continue
        b = open(f, "rb").read(); n = len(b) // fila; out |= {str(uuid.UUID(bytes=b[i * 16:i * 16 + 16])) for i in range(n)}
    return out

MEAN, STD = np.array([.485, .456, .406], np.float32), np.array([.229, .224, .225], np.float32)
def resumen(modelo, img, e):
    x = ((cv2.cvtColor(cv2.resize(img, (320, 448), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB).astype(np.float32) / 255 - MEAN) / STD).transpose(2, 0, 1)[None]
    v = modelo.run(None, {"input": x})[0][0]; return entero(v if e is None else v @ e)

def baja(x):
    try: return x, cv2.imdecode(np.frombuffer(get(x[1]), np.uint8), 1)
    except Exception: return x, None

def suma(nombre, lista, modelo):
    """Añade cartas al final de un índice."""
    ids, artes, vals, t, e, fila = [], [], [], time.time(), ejes(), largo()
    with cf.ThreadPoolExecutor(10) as ex:
        for z in range(0, len(lista), 500):
            for (i, _, a), img in ex.map(baja, lista[z:z + 500]):
                if img is None: continue
                ids.append(uuid.UUID(i).bytes); artes.append(uuid.UUID(a or i).bytes[:8]); vals.append(resumen(modelo, img, e).tobytes())
    if not ids: return 0
    p = f"{DIR}/{nombre}"; b = open(p, "rb").read() if os.path.exists(p) else b""; n = len(b) // fila
    open(p, "wb").write(b[:n * 16] + b"".join(ids) + b[n * 16:n * 24] + b"".join(artes) + b[n * 24:] + b"".join(vals))
    print(nombre, "+", len(ids), "de", len(lista), "en", round(time.time() - t), "s", flush=True); return len(ids)

if __name__ == "__main__":
    os.makedirs(DIR, exist_ok=True); modelos(); modelo = ort.InferenceSession(f"{DIR}/ilustracion.onnx", providers=["CPUExecutionProvider"])
    cat = {c["id"]: c for c in bulk("default_cards") if "paper" in c["games"]}; por = {(c["set"], c["collector_number"]): i for i, c in cat.items()}; ya = tiene(False)
    en = [(i, *x) for i, c in cat.items() if i not in ya and (x := imagen(c))]; ya = tiene(True); es, por_set, en_es = [], {}, {}
    for c in cat.values(): por_set[c["set"]] = por_set.get(c["set"], 0) + 1
    for c in bulk("all_cards"):
        i = por.get((c["set"], c["collector_number"]))
        if c["lang"] == "es" and i: en_es[c["set"]] = en_es.get(c["set"], 0) + 1
        if c["lang"] == "es" and i and i not in ya and "paper" in c["games"] and (x := imagen(c)):
            ya.add(i); otra = imagen(cat[i]); es.append((i, x[0], (otra or x)[1]))
    # Expansiones impresas en español: al menos una de cada diez cartas. Sirve para descartar las que solo salieron en inglés.
    json.dump(sorted(s for s, n in en_es.items() if n >= por_set[s] * .1), open(f"{DIR}/ediciones-es.json", "w"))
    print("faltan", len(en), "y", len(es), "en español", flush=True)
    base = ejes() is not None; n = suma("nuevas.bin" if base else "cartas.bin", en[:MAX], modelo) + suma("nuevas-es.bin" if base else "cartas-es.bin", es[:MAX], modelo)
    if not base: reducir()
    open(f"{DIR}/LEEME.txt", "w").write("Datos del escáner de Grimorio. Los prepara .github/workflows/escaner.yml.\n\nModelos de bordes e ilustración: dhvazquez (Hugging Face), licencia MIT.\nLector de texto: PP-OCRv3 de PaddleOCR, por RapidOCR, licencia Apache 2.0.\nParte del índice procede de maxhille/mtg-gallery-creator (Hugging Face), licencia CC-BY 4.0; el resto se ha calculado con las imágenes de Scryfall.\n")
    print("añadidas", n)
