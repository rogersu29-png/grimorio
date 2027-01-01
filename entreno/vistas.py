"""Cómo se ve una carta en una foto de móvil: desenfoque, reflejos, sombras, fundas, dedos y esquinas mal puestas. Sirve para entrenar."""
import cv2, math, numpy as np
W, H = 160, 224; MX = .06 * W; MY = (H - (W - 2 * MX) * 88 / 63) / 2
SITIO = np.array([[MX, MY], [W - MX, MY], [W - MX, H - MY], [MX, H - MY]], np.float32)  # donde cae la carta en el recorte
ANCHO = W - 2 * MX
XX, YY = np.meshgrid(np.linspace(-1, 1, W, dtype=np.float32), np.linspace(-1, 1, H, dtype=np.float32))
def esquinas_redondas(w, h, r=.046):
    m = np.zeros((h, w), np.uint8); r = max(1, int(round(w * r))); cv2.rectangle(m, (r, 0), (w - r - 1, h - 1), 255, -1); cv2.rectangle(m, (0, r), (w - 1, h - r - 1), 255, -1)
    for x, y in ((r, r), (w - r - 1, r), (r, h - r - 1), (w - r - 1, h - r - 1)): cv2.circle(m, (x, y), r, 255, -1, cv2.LINE_AA)
    return m
_M = {}
def mascara(w, h):
    if (w, h) not in _M: _M[w, h] = esquinas_redondas(w, h)
    return _M[w, h]
def limpia(im):
    """Como se guarda en el índice: recta, sin nada alrededor."""
    w, h = round(ANCHO), round(ANCHO * 88 / 63); x, y = round(MX), round(MY); o = np.full((H, W, 3), 110, np.uint8); c = cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)
    m = mascara(w, h)[..., None].astype(np.float32) / 255; o[y:y + h, x:x + w] = (c * m + o[y:y + h, x:x + w] * (1 - m)).astype(np.uint8); return o
def liso(r, a=3):
    """Mancha suave de valores entre -1 y 1."""
    return cv2.resize(r.uniform(-1, 1, (r.integers(2, 2 + a), r.integers(2, 2 + a))).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)
def fondo(r, otra):
    k = r.random()
    if k < .45 and otra is not None:  # un tapete o una mesa: un trozo ampliado de otra imagen
        h, w = otra.shape[:2]; e = r.uniform(.25, 1); a, b = max(8, int(w * e)), max(8, int(h * e)); x, y = r.integers(0, w - a + 1), r.integers(0, h - b + 1)
        return cv2.resize(otra[y:y + b, x:x + a], (W, H), interpolation=cv2.INTER_LINEAR).astype(np.float32) / 255
    base = r.uniform(0, 1, 3) if r.random() < .5 else np.full(3, r.uniform(0, 1)); f = np.empty((H, W, 3), np.float32); f[:] = base
    if k < .8: f += liso(r, 20)[..., None] * r.uniform(.02, .2)
    if r.random() < .5: f += r.normal(0, r.uniform(.01, .08), (H, W, 1)).astype(np.float32)
    return f
def borde(r, ang, d, blando): return 1 / (1 + np.exp(np.clip(((XX * math.cos(ang) + YY * math.sin(ang)) - d) / blando, -30, 30)))
def desenfoca(im, r, fuerza):
    """fuerza 0-1. Desenfoque de lente o de movimiento, o los dos."""
    k = r.random()
    if k < .62: im = cv2.GaussianBlur(im, (0, 0), .25 + 3.4 * fuerza)
    elif k < .8:
        d = max(1, int(round(1 + 9 * fuerza))); n = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (d, d)).astype(np.float32); im = cv2.filter2D(im, -1, n / n.sum(), borderType=cv2.BORDER_REPLICATE)
    if k > .74:
        l = 1 + 15 * fuerza; n = np.zeros((19, 19), np.float32); a = r.uniform(0, math.pi); cv2.line(n, *[(int(round(9 + s * l / 2 * math.cos(a))), int(round(9 + s * l / 2 * math.sin(a)))) for s in (-1, 1)], 1, 1, cv2.LINE_AA); im = cv2.filter2D(im, -1, n / n.sum(), borderType=cv2.BORDER_REPLICATE)
    return im
def error(r):
    """Cuánto se equivoca quien busca las esquinas, en anchos de carta."""
    k = r.random(); s = .006 if k < .35 else .018 if k < .7 else .04 if k < .92 else .07; c = SITIO.mean(0); q = (SITIO - c) * (1 + r.normal(0, s)) ; a = r.normal(0, s); q = q @ np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]])
    return ((q + c + r.normal(0, s * .8, 2) * ANCHO + r.normal(0, s * .7, (4, 2)) * ANCHO)).astype(np.float32)
def luz(f, r, nivel=1.0):
    """Luz, sombras, reflejos y color, sobre una imagen de 0 a 1."""
    if r.random() < .75: f *= np.exp((XX * r.normal(0, .28) + YY * r.normal(0, .28)) * nivel)[..., None]
    if r.random() < .32:
        for _ in range(r.integers(1, 3)): f *= (1 - borde(r, r.uniform(0, 6.28), r.uniform(-.8, .6), r.uniform(.01, .25)) * r.uniform(.15, .78) * nivel)[..., None]
    if r.random() < .1: f *= (1 + np.clip(liso(r, 4), -1, 1) * r.uniform(.1, .5))[..., None]
    if r.random() < .14:  # foil
        a, b = r.normal(0, 3, 2); t = XX * a + YY * b + liso(r, 4) * r.uniform(0, 2); v = r.uniform(.04, .28); f += np.stack([np.sin(t + p) for p in (0, 2.1, 4.2)], -1) * v * (.35 + f)
    if r.random() < .42:
        g = np.zeros((H, W), np.float32)
        for _ in range(r.integers(1, 4)):
            a = r.uniform(0, 3.14); u = (XX - r.uniform(-1, 1)) * math.cos(a) + (YY - r.uniform(-1, 1)) * math.sin(a) * 1.4; v = -(XX - r.uniform(-1, 1)) * math.sin(a) + (YY - r.uniform(-1, 1)) * math.cos(a) * 1.4; g += np.exp(-(u / r.uniform(.05, .5)) ** 2 - (v / r.uniform(.1, 2.5)) ** 2) * r.uniform(.2, 1.3)
        f += (1 - np.minimum(f, 1)) * np.clip(g * nivel, 0, 1)[..., None] * np.array([1, r.uniform(.9, 1), r.uniform(.8, 1)], np.float32)[::r.choice([-1, 1])]
    if r.random() < .5: h = r.uniform(0, .42) ** 1.3 * nivel; f += (r.uniform(.5, 1) - f) * h  # funda o velo
    return f
def camara(f, r, nivel=1.0):
    """Lo que hace el móvil: enfoque, resolución, ruido, balance de color y compresión. Devuelve la imagen en 8 bits."""
    fuerza = 0 if r.random() < .12 else r.beta(1.15, 2.1) * nivel
    f = desenfoca(f, r, fuerza)
    if r.random() < .45:
        k = r.uniform(.28, .95); f = cv2.resize(cv2.resize(f, None, fx=k, fy=k, interpolation=cv2.INTER_AREA), (W, H), interpolation=int(r.choice([1, 1, 2])))
    if r.random() < .6:
        n = r.normal(0, r.uniform(.005, .065), (H, W, 3 if r.random() < .5 else 1)).astype(np.float32)
        if r.random() < .5: n = cv2.GaussianBlur(n, (0, 0), r.uniform(.5, 1.2)).reshape(H, W, -1) * 1.8
        f = f + n
    if r.random() < .8: f = f * np.exp(r.normal(0, .13, 3)).astype(np.float32) * math.exp(r.normal(0, .3))
    if r.random() < .5: g = f.mean(-1, keepdims=True); f = g + (f - g) * r.uniform(.25, 1.35)
    if r.random() < .5: f = (f - .5) * r.uniform(.55, 1.4) + .5
    f = np.clip(f, 0, 1)
    if r.random() < .5: f = f ** math.exp(r.normal(0, .33))
    if r.random() < .25: f = np.clip(f + (f - cv2.GaussianBlur(f, (0, 0), r.uniform(.7, 1.6))) * r.uniform(.4, 1.8), 0, 1)
    o = (f * 255).astype(np.uint8)
    return cv2.imdecode(cv2.imencode(".jpg", o, [1, int(r.integers(28, 96))])[1], 1) if r.random() < .55 else o
def dedos(f, r):
    for _ in range(r.integers(1, 3)):
        q = r.integers(0, 4); x, y = [(r.uniform(0, W), H), (r.uniform(0, W), 0), (0, r.uniform(0, H)), (W, r.uniform(0, H))][q]; a = r.uniform(-30, 30) + (90 if q < 2 else 0); m = np.zeros((H, W), np.float32)
        cv2.ellipse(m, (int(x), int(y)), (int(r.uniform(18, 62)), int(r.uniform(10, 19))), a, 0, 360, 1, -1, cv2.LINE_AA); m = cv2.GaussianBlur(m, (0, 0), r.uniform(.6, 2))[..., None]; c = np.array([.45, .58, .82]) * r.uniform(.35, 1.15) * np.exp(r.normal(0, .08, 3)); f = f * (1 - m) + (c.astype(np.float32) * (.8 + .2 * np.clip(liso(r), -1, 1))[..., None]) * m
    return f
COLORES = np.array([[250, 250, 250]] * 4 + [[60, 230, 250], [0, 165, 255], [40, 255, 200], [180, 105, 255], [60, 60, 230], [230, 200, 120], [120, 200, 120]], np.float32)
def pegatina(im, r):
    """Etiquetas con el precio o puntos de color, como las que ponen en las tiendas encima de la funda."""
    im = im.copy(); h, w = im.shape[:2]
    for _ in range(1 if r.random() < .8 else 2):
        c = COLORES[r.integers(len(COLORES))] * r.uniform(.8, 1); x, y = (r.uniform(.12, .88) * w, r.choice([r.uniform(.03, .2), r.uniform(.05, .95), r.uniform(.8, .97)]) * h); m = np.zeros((h, w), np.uint8)
        if r.random() < .22: cv2.circle(m, (int(x), int(y)), int(r.uniform(.05, .12) * w), 255, -1, cv2.LINE_AA); t = None
        else:
            a, b = r.uniform(.2, .48) * w, r.uniform(.1, .24) * w; g = r.normal(0, 9) + (90 if r.random() < .08 else 0); q = cv2.boxPoints(((x, y), (a, b), g)); cv2.fillConvexPoly(m, (q * 16).astype(np.int32), 255, cv2.LINE_AA, 4)
            t = np.zeros((h, w), np.uint8); e = b / 30 * r.uniform(.6, 1.1); n = f"{r.integers(0, 90)}{r.choice([',', '.'])}{r.integers(0, 100):02d}"[:int(r.integers(2, 6))] + r.choice(["", "", " E", "$"]); cv2.putText(t, n, (int(x - a * .42), int(y + b * .3)), int(r.integers(0, 8)), e, 255, max(1, int(round(e * r.uniform(1, 2.4)))), cv2.LINE_AA); t = cv2.warpAffine(t, cv2.getRotationMatrix2D((x, y), -g, 1), (w, h))
        k = m.astype(np.float32)[..., None] / 255 * r.uniform(.85, 1); f = im.astype(np.float32) * (1 - k) + c * k
        if t is not None: z = np.minimum(t, m).astype(np.float32)[..., None] / 255; f = f * (1 - z) + np.array([r.uniform(0, 90)] * 3 if r.random() < .8 else [30, 30, 200], np.float32) * z
        im = f.astype(np.uint8)
    return im
def gasta(im, r):
    """Cantos blanqueados y roces de una carta vieja o muy usada."""
    h, w = im.shape[:2]; d = np.minimum(np.minimum.outer(np.arange(h), np.full(w, h)), np.minimum.outer(np.arange(h)[::-1], np.full(w, h))).astype(np.float32); d = np.minimum(d, np.minimum(np.arange(w), np.arange(w)[::-1])[None].astype(np.float32)); an = r.uniform(1, 5)
    n = cv2.resize(r.uniform(0, 1, (r.integers(20, 70), r.integers(15, 50))).astype(np.float32), (w, h), interpolation=cv2.INTER_LINEAR); k = (np.clip(1 - d / an, 0, 1) * (n > r.uniform(.3, .75)) * r.uniform(.4, 1)).astype(np.float32)
    for _ in range(r.integers(0, 5)): x, y = r.uniform(0, w), r.uniform(0, h); a = r.uniform(0, 3.14); l = r.uniform(.05, .5) * w; z = np.zeros((h, w), np.float32); cv2.line(z, (int(x), int(y)), (int(x + l * math.cos(a)), int(y + l * math.sin(a))), float(r.uniform(.1, .5)), 1, cv2.LINE_AA); k = np.maximum(k, z)
    k = k[..., None]; return (im.astype(np.float32) * (1 - k) + np.array([215, 225, 230], np.float32) * k).astype(np.uint8)
ZONAS = ((.07, .72, .036, .098), (.07, .8, .553, .606), (.085, .915, .617, .902))  # título sin el coste, tipo sin el símbolo y texto
ANTIGUAS = ("1993", "1997", "2003")
def tono(im):
    """Color del marco y de la caja de texto: para encontrar otra carta que se le parezca por fuera."""
    h, w = im.shape[:2]; return np.concatenate([im[int(.62 * h):int(.88 * h), int(.045 * w):int(.075 * w)].mean((0, 1)), im[int(.64 * h):int(.88 * h), int(.1 * w):int(.9 * w)].mean((0, 1)) * .5])
def traduce(im, d):
    """La misma carta en otro idioma: con el título, el tipo y el texto de otra del mismo marco y color."""
    h, w = im.shape[:2]; d = d if d.shape == im.shape else cv2.resize(d, (w, h), interpolation=cv2.INTER_AREA); m = np.zeros((h, w), np.float32)
    for a, b, c, e in ZONAS: m[int(c * h):int(e * h), int(a * w):int(b * w)] = 1
    m = cv2.GaussianBlur(m, (0, 0), .8)[..., None]; return (im * (1 - m) + d * m).astype(np.uint8)
class Idiomas:
    """Cartas antiguas vistas hace poco, para «traducir» otras. De esas no hay imágenes en español."""
    def __init__(s, r, n=300): s.r, s.n, s.l = r, n, {}
    def guarda(s, im, marco, quien):
        l = s.l.setdefault(marco, []); e = (im, tono(im), quien)
        if len(l) < s.n: l.append(e)
        else: l[s.r.integers(s.n)] = e
    def cambia(s, im, marco, quien):
        l = s.l.get(marco, ())
        if len(l) < 60: return im
        c = tono(im); k = [j for j in s.r.choice(len(l), 50, replace=False) if l[j][2] != quien]; return traduce(im, l[min(k, key=lambda j: np.abs(l[j][1] - c).sum())][0])
def grosor(im):
    """Cuánto mide el borde blanco por cada lado (izquierda, derecha, arriba, abajo), en anchos de carta: donde la claridad cae más de golpe."""
    h, w = im.shape[:2]; g = im.min(-1).astype(np.float32); x = np.median(g[int(.3 * h):int(.7 * h)], 0); y = np.median(g[:, int(.3 * w):int(.7 * w)], 1); a, b = int(.025 * w), int(.085 * w)
    return [(a + 1 + int(np.argmax(p[a:b] - p[a + 2:b + 2]))) / w for p in (x, x[::-1], y, y[::-1])]
def grosor_medio(c, n=80):
    """Lo que mide en la cuarta edición: la mitad de sus cartas dan más y la otra mitad, menos."""
    l = [i for i in c.vale if c.filas[i][2] == "4ed"]; return np.median([grosor(c[int(i)]) for i in l[::max(1, len(l) // n)]], 0) if l else None
def borde_negro(im, g):
    """Una carta de borde blanco, con el borde negro: así es la cuarta edición en español de 1995, de la que tampoco hay imágenes."""
    h, w = im.shape[:2]; i, d, a, b = [int(round(x * w)) for x in g]; m = np.ones((h, w), np.float32); m[a:h - b, i:w - d] = 0; m = cv2.GaussianBlur(m, (0, 0), .6)[..., None]; return (im * (1 - m) + np.array([20, 18, 18], np.float32) * m).astype(np.uint8)
def vista(im, r, otra=None, vuelta=False, nivel=1.0, blanca=False):
    """Recorte de la carta tal como lo daría la cámara. Devuelve la imagen y dónde han quedado sus esquinas de verdad."""
    if nivel == 1 and r.random() < .07: im = gasta(im, r)
    if nivel == 1 and r.random() < .1: im = pegatina(im, r)
    h, w = im.shape[:2]; q = error(r); src = np.array([[0, 0], [w, 0], [w, h], [0, h]], np.float32); dst = np.roll(q, 2, 0) if vuelta else q; f = fondo(r, otra)
    if blanca and r.random() < .3: f = np.full((H, W, 3), r.uniform(.72, 1), np.float32) * np.exp(r.normal(0, .03, 3)).astype(np.float32) + liso(r, 20)[..., None] * r.uniform(0, .05)  # borde blanco sobre una mesa clara
    if r.random() < .35:  # funda de color alrededor
        c = q.mean(0); g = (q - c) * (1 + r.uniform(.03, .12)) + c; m = cv2.fillConvexPoly(np.zeros((H, W), np.uint8), (g * 16).astype(np.int32), 255, cv2.LINE_AA, 4).astype(np.float32)[..., None] / 255; f = f * (1 - m) + (r.uniform(0, 1, 3) * r.uniform(.1, 1)).astype(np.float32) * m
    P = cv2.getPerspectiveTransform(src, dst.astype(np.float32)); ms = mascara(w, h); m = cv2.warpPerspective(ms, P, (W, H), flags=cv2.INTER_LINEAR).astype(np.float32)[..., None] / 255
    if r.random() < .6: im = cv2.blur(im, (2, 2))
    f = f * (1 - m) + cv2.warpPerspective(im, P, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(np.float32) / 255 * m
    f = luz(f.astype(np.float32), r, nivel)
    if r.random() < .13: f = dedos(f, r)
    return camara(np.clip(f, 0, 1.6).astype(np.float32), r, nivel), q
