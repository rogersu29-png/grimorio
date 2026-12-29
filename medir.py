"""Mide cuánto acierta un escáner de cartas que funciona dentro del móvil. Fotos simuladas a partir de imágenes de Scryfall.
Temporal: no forma parte de la app. Modelos MIT de dhvazquez; índice CC-BY 4.0 de maxhille."""
import json, os, re, sys, time, math, random, subprocess, collections, concurrent.futures as cf
import numpy as np, cv2

random.seed(7); np.random.seed(7)
UA = {"User-Agent": "GrimorioPrueba/1.0 (rogersu29-png/grimorio)", "Accept": "*/*"}
CW, CH = 745, 1040

# ---------- Foto simulada ----------
def fondo(w, h):
    k = random.randrange(3); base = np.array([random.randint(25, 200) for _ in range(3)], np.float32)
    g = cv2.resize(np.random.normal(0, 1, (random.choice([6, 40, 160]), random.choice([6, 12, 90]))).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
    img = np.clip(base + g[..., None] * random.uniform(8, 30), 0, 255)
    if k == 2:  # otras formas alrededor
        for _ in range(12): cv2.rectangle(img, (random.randrange(w), random.randrange(h)), (random.randrange(w), random.randrange(h)), [random.randint(0, 255) for _ in range(3)], random.choice([2, 5, 14]))
    return img.astype(np.uint8)

NIVEL = {  # inclinación, giro, desenfoque, movimiento, reflejo, luz desigual, funda, ruido
    "buena": dict(persp=.04, giro=6, blur=.7, mov=0, brillo=0, luz=.12, funda=0, ruido=3),
    "normal": dict(persp=.09, giro=14, blur=1.3, mov=0, brillo=.4, luz=.3, funda=.05, ruido=7),
    "mala": dict(persp=.16, giro=25, blur=2.3, mov=7, brillo=.85, luz=.5, funda=.14, ruido=13)}

def foto(card, nivel, vuelta=0):
    p = NIVEL[nivel]; W, H = 1000, 1778; w = random.uniform(.68, .84) * W; h = w * CH / CW
    c = card.astype(np.float32)
    if p["funda"]: c = c * (1 - p["funda"]) + 235 * p["funda"]
    if p["brillo"]:  # reflejo ancho y punto de luz
        yy, xx = np.mgrid[0:CH, 0:CW].astype(np.float32); a = random.uniform(0, math.pi); d = (xx - random.uniform(.2, .8) * CW) * math.cos(a) + (yy - random.uniform(.1, .7) * CH) * math.sin(a)
        m = np.exp(-(d / random.uniform(45, 110)) ** 2) * .6 + np.exp(-(((xx - random.uniform(.2, .8) * CW) / 120) ** 2 + ((yy - random.uniform(.1, .6) * CH) / 120) ** 2)) * .8
        c = c + (255 - c) * np.clip(m * p["brillo"], 0, .95)[..., None]
    q = np.array([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], np.float32)
    q += np.random.uniform(-p["persp"] / 2, p["persp"] / 2, (4, 2)) * w
    a = math.radians(random.uniform(-p["giro"], p["giro"]) + vuelta); q = q @ np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]], np.float32) + [W / 2 + random.uniform(-30, 30), H / 2 + random.uniform(-40, 40)]
    q = q.astype(np.float32); src = np.array([[0, 0], [CW, 0], [CW, CH], [0, CH]], np.float32); M = cv2.getPerspectiveTransform(src, q)
    r = 38; mask = np.zeros((CH, CW), np.uint8); cv2.rectangle(mask, (r, 0), (CW - r, CH), 255, -1); cv2.rectangle(mask, (0, r), (CW, CH - r), 255, -1)
    for x, y in ((r, r), (CW - r, r), (r, CH - r), (CW - r, CH - r)): cv2.circle(mask, (x, y), r, 255, -1)
    img = fondo(W, H).astype(np.float32); m = cv2.warpPerspective(mask, M, (W, H), flags=cv2.INTER_AREA)[..., None] / 255.0
    img = img * (1 - m) + cv2.warpPerspective(np.clip(c, 0, 255), M, (W, H), flags=cv2.INTER_AREA) * m
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); t = random.uniform(0, 2 * math.pi); g = ((xx / W - .5) * math.cos(t) + (yy / H - .5) * math.sin(t)); img *= (1 + g * 2 * p["luz"])[..., None] * random.uniform(1 - p["luz"] * .6, 1 + p["luz"] * .3)
    img *= np.array([random.uniform(1 - p["luz"] * .5, 1), 1, random.uniform(1, 1 + p["luz"] * .4)], np.float32)  # luz cálida
    if p["mov"]: k = np.zeros((p["mov"], p["mov"]), np.float32); k[p["mov"] // 2] = 1 / p["mov"]; img = cv2.filter2D(img, -1, k)
    img = cv2.GaussianBlur(img, (0, 0), p["blur"]) + np.random.normal(0, p["ruido"], img.shape)
    return cv2.imdecode(cv2.imencode(".jpg", np.clip(img, 0, 255).astype(np.uint8), [1, 88])[1], 1), q

def enderezar(img, q, w=CW, h=CH):
    return cv2.warpPerspective(img, cv2.getPerspectiveTransform(np.asarray(q, np.float32), np.array([[0, 0], [w, 0], [w, h], [0, h]], np.float32)), (w, h), flags=cv2.INTER_AREA if w < CW else cv2.INTER_CUBIC)

# ---------- Línea inferior ----------
def leer_linea(card):
    """Lee la esquina inferior izquierda. Devuelve el texto en bruto de dos preparaciones."""
    y0, y1, x0, x1 = int(.922 * CH), int(.992 * CH), int(.035 * CW), int(.47 * CW); out = []
    g = cv2.cvtColor(card[y0:y1, x0:x1], cv2.COLOR_BGR2GRAY); g = cv2.resize(g, None, fx=4, fy=4, interpolation=cv2.INTER_CUBIC)
    if np.median(g) < 128: g = 255 - g
    n = cv2.createCLAHE(3, (4, 4)).apply(g)
    for v in (n, cv2.threshold(cv2.GaussianBlur(g, (0, 0), 2), 0, 255, cv2.THRESH_OTSU)[1]):
        v = cv2.copyMakeBorder(v, 20, 20, 20, 20, cv2.BORDER_REPLICATE); r = subprocess.run(["tesseract", "stdin", "stdout", "--psm", "6", "-l", "eng"], input=cv2.imencode(".png", v)[1].tobytes(), capture_output=True, env={**os.environ, "OMP_THREAD_LIMIT": "1"})
        out.append(r.stdout.decode("utf8", "ignore"))
    return out

MAL = str.maketrans({"O": "0", "Q": "0", "D": "0", "I": "1", "L": "1", "|": "1", "S": "5", "B": "8", "Z": "2", "G": "6"})
def pistas(textos):
    """Números y códigos de edición que se han leído, sin decidir nada."""
    nums, codes = collections.Counter(), collections.Counter()
    for t in textos:
        for line in t.upper().split("\n"):
            for w in re.findall(r"[A-Z0-9|]{1,6}(?:/[A-Z0-9|]{2,4})?", line):
                a = w.split("/")[0]; d = a.translate(MAL)
                if re.fullmatch(r"\d{2,4}", d) and sum(ch.isdigit() for ch in a) >= len(a) / 2: nums[str(int(d))] += 1
                if 3 <= len(a) <= 5: codes[a] += 1
    return nums, codes
def igual_codigo(leido, code): return leido == code or leido.translate(MAL) == code.translate(MAL)
def encaja(nums, codes, code, number):
    n = re.sub(r"\D", "", number); return (n and str(int(n)) in nums) * 1 + any(igual_codigo(c, code.upper()) for c in codes) * 2
