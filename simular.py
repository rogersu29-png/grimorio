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



# ---------- Página de nueve ----------
NIVEL["mano"] = dict(persp=.06, giro=10, blur=.9, mov=0, brillo=.15, luz=.2, funda=.04, ruido=5)
def lee_carta(ruta, base):
    im = cv2.imread(ruta, cv2.IMREAD_UNCHANGED)
    if im is None: return None
    im = cv2.resize(im, (CW, CH), interpolation=cv2.INTER_AREA if im.shape[1] > CW else cv2.INTER_CUBIC).astype(np.float32)
    if im.shape[2] == 4: a = im[..., 3:] / 255; im = im[..., :3] * a + base * (1 - a)  # esquinas redondas
    return im
def pagina(rutas, W, H, nivel, cols=3, rows=3, lleno=.92, gap=.05, desv=.02):
    """Página de archivador en la mano. Devuelve la foto y las esquinas de cada carta."""
    p = NIVEL[nivel]; g = int(CW * gap); PW = cols * CW + (cols + 1) * g; PH = rows * CH + (rows + 1) * g; base = np.array([random.randint(20, 120)] * 3, np.float32)
    hoja = np.ones((PH, PW, 3), np.float32) * base + np.random.normal(0, 4, (PH, PW, 1)).astype(np.float32); qs = []
    for k, f in enumerate(rutas):
        im = lee_carta(f, base) if f else None
        if im is None: continue
        r, c = divmod(k, cols); x, y = g + c * (CW + g), g + r * (CH + g); M = cv2.getRotationMatrix2D((CW / 2, CH / 2), random.uniform(-1.5, 1.5), 1)
        hoja[y:y + CH, x:x + CW] = cv2.warpAffine(im, M, (CW, CH), borderMode=cv2.BORDER_REPLICATE); qs.append((k, np.array([[x, y], [x + CW, y], [x + CW, y + CH], [x, y + CH]], np.float32)))
    if p["funda"]: hoja = hoja * (1 - p["funda"]) + 235 * p["funda"]
    if p["brillo"]:
        yy, xx = np.mgrid[0:PH, 0:PW].astype(np.float32); m = 0
        for _ in range(3): m = m + np.exp(-(((xx - random.random() * PW) / (CW * .35)) ** 2 + ((yy - random.random() * PH) / (CW * .35)) ** 2)) * .7
        hoja = hoja + (255 - hoja) * np.clip(m * p["brillo"], 0, .9)[..., None]
    e = min(W / PW, H / PH) * lleno; w, h = PW * e, PH * e; q = np.array([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], np.float32)
    q += np.random.uniform(-p["persp"] / 3, p["persp"] / 3, (4, 2)) * w; a = math.radians(random.uniform(-p["giro"], p["giro"]) / 3)
    q = (q @ np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]], np.float32) + [W / 2 + random.uniform(-desv, desv) * W, H / 2 + random.uniform(-desv, desv) * H]).astype(np.float32)
    M = cv2.getPerspectiveTransform(np.array([[0, 0], [PW, 0], [PW, PH], [0, PH]], np.float32), q); img = fondo(W, H).astype(np.float32); m = cv2.warpPerspective(np.full((PH, PW), 255, np.uint8), M, (W, H), flags=cv2.INTER_AREA)[..., None] / 255.
    s = max(1, int(round(1 / e))); hoja = cv2.blur(hoja, (s, s)) if s > 1 else hoja
    img = img * (1 - m) + cv2.warpPerspective(np.clip(hoja, 0, 255), M, (W, H), flags=cv2.INTER_LINEAR) * m
    # El desenfoque es de la óptica: el mismo en proporción a la foto, sea cual sea su tamaño.
    img = cv2.GaussianBlur(img, (0, 0), max(.3, p["blur"] * W / 1000 * .7)) + np.random.normal(0, p["ruido"], img.shape)
    return np.clip(img, 0, 255).astype(np.uint8), [(k, cv2.perspectiveTransform(x[None], M)[0]) for k, x in qs]
