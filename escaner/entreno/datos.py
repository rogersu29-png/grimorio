"""Baja de Scryfall las imágenes de todas las cartas en papel (inglés y español) y las deja pequeñas en un solo archivo, para entrenar. Temporal.
Se guardan en la caché privada de Actions: no se publica ninguna imagen."""
import concurrent.futures as cf, gzip, io, json, multiprocessing as mp, os, random, shutil, sys, time, urllib.request, zipfile
import cv2, numpy as np
UA = {"User-Agent": "Grimorio/1.0 (github.com/rogersu29-png/grimorio)", "Accept": "*/*"}; D = sys.argv[1]; os.makedirs(D, exist_ok=True); MAX = int(os.environ.get("MAXIMO", 0)); W, H = 200, 279
def di(*a): print(*a, flush=True)
def get(url, path=None, tries=5):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
                if path is None: return r.read()
                with open(path, "wb") as f: shutil.copyfileobj(r, f)
                return path
        except Exception as e:
            if k == tries - 1: raise
            time.sleep(30 if getattr(e, "code", 0) == 429 else 1.5 * (k + 1))
def bulk(tipo):
    b = next(x for x in json.loads(get("https://api.scryfall.com/bulk-data"))["data"] if x["type"] == tipo); get(next(v for k, v in b.items() if "download" in k and isinstance(v, str)), tipo)
    f = gzip.open(tipo, "rt", encoding="utf8") if open(tipo, "rb").read(2) == b"\x1f\x8b" else open(tipo, encoding="utf8")
    with f:
        for line in f:
            line = line.strip().rstrip(",")
            if line.startswith("{"): yield json.loads(line)
    os.remove(tipo)
def caras(c):
    """Cada cara con imagen: dirección, ilustración y si es la de atrás."""
    fs = c.get("card_faces") or [{}]
    if c.get("image_uris"): return [(c["image_uris"]["normal"], c.get("illustration_id") or fs[0].get("illustration_id"), 0)]
    return [(f["image_uris"]["normal"], f.get("illustration_id"), k) for k, f in enumerate(fs[:2]) if f.get("image_uris")]
def fila(c, i, lang): return [[i, a or c["id"] + str(k), c["set"], c["collector_number"], c["name"], lang, c.get("released_at"), c.get("frame"), c.get("border_color"), c["layout"], bool(c.get("full_art")), k, c.get("oracle_id") or (c.get("card_faces") or [{}])[0].get("oracle_id"), u, c["image_status"]] for u, a, k in caras(c)]
def una(z):
    k, u = z
    try: im = cv2.imdecode(np.frombuffer(get(u), np.uint8), 1)
    except Exception: return k, None, None
    if im is None: return k, None, None
    grande = cv2.imencode(".jpg", cv2.resize(im, (350, 488), interpolation=cv2.INTER_AREA), [1, 88])[1].tobytes() if k % 9 == 0 else None
    return k, cv2.imencode(".jpg", cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA), [1, 91])[1].tobytes(), grande
def lote(l):
    cv2.setNumThreads(1)
    with cf.ThreadPoolExecutor(20) as ex: return list(ex.map(una, l))
if __name__ == "__main__":
    filas = []; por = {}
    for c in bulk("default_cards"):
        if "paper" in c["games"] and c["image_status"] in ("highres_scan", "lowres"): por[(c["set"], c["collector_number"])] = c["id"]; filas += fila(c, c["id"], "en" if c["lang"] == "en" else c["lang"])
    di("caras en inglés", len(filas)); n = len(filas)
    for c in bulk("all_cards"):
        if c["lang"] == "es" and "paper" in c["games"] and c["image_status"] in ("highres_scan", "lowres") and (i := por.get((c["set"], c["collector_number"]))): filas += fila(c, i, "es")
    di("en español", len(filas) - n); random.seed(1)
    if MAX: filas = random.sample(filas, MAX)
    t = time.time(); tam = np.zeros(len(filas), np.int64); tg = {}; trozos = [list(range(a, min(a + 200, len(filas)))) for a in range(0, len(filas), 200)]
    with open(D + "/cartas.pack", "wb") as f, open(D + "/grandes.pack", "wb") as g, mp.Pool(6) as pool:
        # En orden: así la posición de cada una en el archivo se sabe con los tamaños.
        for j, r in enumerate(pool.imap(lote, [[(k, filas[k][13]) for k in l] for l in trozos])):
            for k, b, gr in r:
                if b: f.write(b); tam[k] = len(b)
                if gr: g.write(gr); tg[k] = len(gr)
            if j % 50 == 0: di(j * 200, "de", len(filas), round(time.time() - t), "s")
    np.save(D + "/cartas.npy", tam); json.dump(filas, gzip.open(D + "/filas.json.gz", "wt")); json.dump(list(tg.items()), open(D + "/grandes.json", "w"))
    di("fallidas", int((tam == 0).sum()), "tamaño", round(tam.sum() / 1e9, 2), "GB y", round(sum(tg.values()) / 1e9, 2), "GB en", round(time.time() - t), "s")
    # Fondos: fotos corrientes de COCO, que solo se usan para entrenar.
    z = zipfile.ZipFile(get("http://images.cocodataset.org/zips/val2017.zip", "coco.zip")); ns = [x for x in z.namelist() if x.endswith(".jpg")]; tf = []
    with open(D + "/fondos.pack", "wb") as f:
        for x in ns:
            im = cv2.imdecode(np.frombuffer(z.read(x), np.uint8), 1); k = 560 / min(im.shape[:2]); im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA) if k < 1 else im
            b = cv2.imencode(".jpg", im, [1, 86])[1].tobytes(); f.write(b); tf.append(len(b))
    json.dump(tf, open(D + "/fondos.json", "w")); os.remove("coco.zip"); di("fondos", len(tf), round(sum(tf) / 1e9, 2), "GB"); os.system(f"ls -la {D}")
