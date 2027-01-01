"""Fotos inventadas de una o varias cartas: sobre una mesa, un tapete, en la mano o en hojas de archivador. Devuelve la imagen y las esquinas de cada carta."""
import cv2, math, numpy as np
from vistas import mascara, pegatina, gasta
def rot(a): return np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]])
def suave(r, w, h, a=3): return cv2.resize(r.uniform(-1, 1, (r.integers(2, 2 + a), r.integers(2, 2 + a))).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
def recorta(im, r, w, h, emin=.3):
    H, W = im.shape[:2]; e = min(W / w, H / h) * r.uniform(emin, 1); a, b = max(4, int(w * e)), max(4, int(h * e)); x, y = r.integers(0, W - a + 1), r.integers(0, H - b + 1); t = cv2.resize(im[y:y + b, x:x + a], (w, h), interpolation=cv2.INTER_AREA if e > 1 else cv2.INTER_LINEAR)
    return t[:, ::-1] if r.random() < .5 else t
def madera(r, w, h):
    n = r.normal(0, 1, (r.integers(3, 9), r.integers(20, 120))).astype(np.float32); n = cv2.resize(n if r.random() < .5 else n.T, (w, h), interpolation=cv2.INTER_CUBIC); c = np.array([r.uniform(.05, .45), r.uniform(.15, .6), r.uniform(.3, .85)])[None, None]
    return (c * (1 + n[..., None] * r.uniform(.05, .22))).astype(np.float32)
def base(r, w, h, carta, foto):
    k = r.random()
    if k < .42: f = recorta(foto(), r, w, h).astype(np.float32) / 255
    elif k < .66:  # tapete: la ilustración de una carta, muy ampliada
        c = carta(); H, W = c.shape[:2]; f = cv2.GaussianBlur(recorta(c[int(.11 * H):int(.55 * H), int(.08 * W):int(.92 * W)], r, w, h, .5), (0, 0), r.uniform(.3, 2)).astype(np.float32) / 255; f = f * r.uniform(.4, 1.1) + r.uniform(0, .25)
    elif k < .76: f = madera(r, w, h)
    else:
        f = np.empty((h, w, 3), np.float32); f[:] = r.uniform(0, 1, 3) if r.random() < .4 else r.uniform(0, 1); f += suave(r, w, h, r.choice([3, 20, 80]))[..., None] * r.uniform(.01, .15)
    if r.random() < .4: f += r.normal(0, r.uniform(.01, .06), (h, w, 1)).astype(np.float32)
    return f
class Escena:
    def __init__(s, r, w, h, f): s.r, s.w, s.h, s.f = r, w, h, f; s.dueno = np.zeros((h, w), np.uint8); s.q = []; s.area = []
    def pon(s, im, q, funda=None, sombra=0.):
        """Dibuja una carta con las esquinas en «q» (arriba izquierda de la carta, y seguir hacia la derecha)."""
        q = np.asarray(q, np.float32); r = s.r; c = q.mean(0); g = (q - c) * (1 + (funda[1] if funda else 0)) + c; x0, y0 = np.floor(g.min(0) - 2 - 14 * (sombra > 0)).astype(int); x1, y1 = np.ceil(g.max(0) + 3 + 14 * (sombra > 0)).astype(int); x0, y0, x1, y1 = max(0, x0), max(0, y0), min(s.w, x1), min(s.h, y1)
        ar = cv2.contourArea(q)
        if x1 - x0 < 3 or y1 - y0 < 3 or ar < 30: return
        o = np.array([x0, y0], np.float32); W, H = x1 - x0, y1 - y0; t = s.f[y0:y1, x0:x1]
        if sombra:
            m = cv2.fillConvexPoly(np.zeros((H, W), np.uint8), ((g - o + r.uniform(-5, 7, 2)) * 16).astype(np.int32), 255, cv2.LINE_AA, 4); t *= 1 - cv2.GaussianBlur(m, (0, 0), r.uniform(1, 5)).astype(np.float32)[..., None] / 255 * sombra
        if funda:
            m = cv2.fillConvexPoly(np.zeros((H, W), np.uint8), ((g - o) * 16).astype(np.int32), 255, cv2.LINE_AA, 4).astype(np.float32)[..., None] / 255 * funda[2]; t *= 1 - m; t += m * funda[0]
        an = (np.hypot(*(q[1] - q[0])) + np.hypot(*(q[2] - q[3]))) / 2; e = an * 1.15 / im.shape[1]
        if e < .9: im = cv2.resize(im, None, fx=e, fy=e, interpolation=cv2.INTER_AREA)
        h, w = im.shape[:2]; P = cv2.getPerspectiveTransform(np.array([[0, 0], [w, 0], [w, h], [0, h]], np.float32), q - o)
        m = cv2.warpPerspective(mascara(w, h), P, (W, H), flags=cv2.INTER_LINEAR); k = m.astype(np.float32)[..., None] / 255; t *= 1 - k; t += cv2.warpPerspective(im, P, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(np.float32) * (k / 255)
        if funda and funda[3]: t += k * funda[3] * (.9 - t)
        s.q.append(q); s.area.append(ar); s.dueno[y0:y1, x0:x1][m > 127] = len(s.q)
    def tapa(s, poligono, color, blando=1.):
        m = cv2.GaussianBlur(cv2.fillPoly(np.zeros((s.h, s.w), np.uint8), [np.asarray(poligono, np.int32)], 255, cv2.LINE_AA), (0, 0), blando); s.dueno[m > 127] = 255; k = m.astype(np.float32)[..., None] / 255; s.f *= 1 - k; s.f += k * np.asarray(color, np.float32)
    def visible(s): n = np.bincount(s.dueno.ravel(), minlength=256); return np.array([n[i + 1] / a for i, a in enumerate(s.area)])
def cuadro(an, c, a): return (np.array([[-.5, -.5 * 88 / 63], [.5, -.5 * 88 / 63], [.5, .5 * 88 / 63], [-.5, .5 * 88 / 63]]) * an) @ rot(a) + c
def inclina(r, fuerza, w, h):
    """Perspectiva de mirar torcido, igual para todo lo que hay en la mesa."""
    a, b = r.normal(0, fuerza, 2); k = r.uniform(.9, 1.1) if fuerza else 1
    def f(p): p = np.asarray(p, np.float64); u = (p[:, 0] - w / 2) / w; v = (p[:, 1] - h / 2) / w; z = 1 + a * u + b * v; return np.stack([u * (1 - abs(a) * .25) / z * w + w / 2, v * k * (1 - abs(b) * .25) / z * w + h / 2], 1)
    return f
def funda(r, p):
    if r.random() > p: return None
    if r.random() < .12: return np.full(3, r.uniform(.3, 1)), r.uniform(.1, .22), r.uniform(.05, .45), r.uniform(0, .3)  # plástico rígido
    return (r.uniform(0, 1, 3) * r.uniform(.05, 1) if r.random() < .7 else np.full(3, r.uniform(0, 1))), r.uniform(.03, .11), r.uniform(.5, 1), r.uniform(0, .25) if r.random() < .5 else 0
def giro(r, ancho=.14):
    k = r.random(); return r.uniform(-math.pi, math.pi) if k < .12 else (r.normal(0, ancho) + (math.pi if k < .18 else r.choice([-1, 1]) * math.pi / 2 if k < .26 else 0))
def dedos(s, qs):
    r = s.r
    for _ in range(r.integers(1, 4)):
        q = qs[r.integers(len(qs))]; i = r.integers(4); p = q[i] + (q[(i + 1) % 4] - q[i]) * r.uniform(.1, .9); c = q.mean(0); an = np.hypot(*(q[1] - q[0])); d = (p - c) / (np.hypot(*(p - c)) + 1e-6); a = math.degrees(math.atan2(d[1], d[0])) + r.uniform(-35, 35); L, G = an * r.uniform(.2, .6), an * r.uniform(.07, .13); pol = cv2.ellipse2Poly((int(p[0] + d[0] * L * .6), int(p[1] + d[1] * L * .6)), (max(2, int(L)), max(2, int(G))), int(a), 0, 360, 12); s.tapa(pol, np.array([.45, .58, .82]) * r.uniform(.35, 1.15) * np.exp(r.normal(0, .08, 3)), r.uniform(.6, 1.6))
def luz(f, r, sitios):
    h, w = f.shape[:2]; X, Y = np.meshgrid(np.linspace(-1, 1, w, dtype=np.float32), np.linspace(-1, 1, h, dtype=np.float32))
    if r.random() < .75: f *= np.exp(X * r.normal(0, .25) + Y * r.normal(0, .25))[..., None]
    if r.random() < .3:
        for _ in range(r.integers(1, 3)): a = r.uniform(0, 6.28); f *= (1 - r.uniform(.15, .7) / (1 + np.exp(np.clip((X * math.cos(a) + Y * math.sin(a) - r.uniform(-.8, .6)) / r.uniform(.01, .25), -30, 30))))[..., None]
    if r.random() < .45:
        g = np.zeros((h, w), np.float32)
        for _ in range(r.integers(1, 6)):
            a = r.uniform(0, 3.14); x, y = r.uniform(-1, 1, 2); u = (X - x) * math.cos(a) + (Y - y) * math.sin(a); v = -(X - x) * math.sin(a) + (Y - y) * math.cos(a); g += np.exp(-(u / r.uniform(.03, .3)) ** 2 - (v / r.uniform(.05, 1.2)) ** 2) * r.uniform(.2, 1.2)
        f += (1 - np.minimum(f, 1)) * np.clip(g, 0, 1)[..., None]
    if r.random() < .35: f += (r.uniform(.4, 1) - f) * r.uniform(0, .35) ** 1.3
    return f
def camara(f, r):
    h, w = f.shape[:2]; fu = 0 if r.random() < .2 else r.beta(1.1, 2.6); k = r.random(); e = w / 384
    if k < .7: f = cv2.GaussianBlur(f, (0, 0), (.2 + 4. * fu) * e)
    if k > .6:
        l = (1 + 13 * fu) * e; n = np.zeros((25, 25), np.float32); a = r.uniform(0, math.pi); cv2.line(n, *[(int(round(12 + z * l / 2 * math.cos(a))), int(round(12 + z * l / 2 * math.sin(a)))) for z in (-1, 1)], 1, 1, cv2.LINE_AA); f = cv2.filter2D(f, -1, n / n.sum(), borderType=cv2.BORDER_REPLICATE)
    if r.random() < .6: f = f + r.normal(0, r.uniform(.004, .05), (h, w, 1)).astype(np.float32)
    f = f * (np.exp(r.normal(0, .1, 3)) * math.exp(r.normal(0, .28))).astype(np.float32)
    if r.random() < .35: g = f.mean(-1, keepdims=True); f = g + (f - g) * r.uniform(.2, 1.3)
    if r.random() < .4: f = (f - .5) * r.uniform(.6, 1.35) + .5
    o = (np.clip(f, 0, 1) * 255).astype(np.uint8)
    return cv2.imdecode(cv2.imencode(".jpg", o, [1, int(r.integers(35, 96))])[1], 1) if r.random() < .5 else o
def escena(r, w, h, carta, foto, blanca=None):
    """Devuelve la imagen, las esquinas de las cartas que se ven y las de las que se ven a medias (ni sí ni no). «blanca»: da cartas de borde blanco."""
    fondo_ = base(r, w, h, carta, foto)
    if blanca and r.random() < .13:  # cartas de borde blanco sobre algo claro: el borde casi no se distingue
        todas = carta; carta = lambda: blanca() if r.random() < .85 else todas(); fondo_ = np.empty((h, w, 3), np.float32); fondo_[:] = r.uniform(.7, 1) * np.exp(r.normal(0, .03, 3)); fondo_ += suave(r, w, h, r.choice([3, 20]))[..., None] * r.uniform(0, .06)
        if r.random() < .5: fondo_ += r.normal(0, r.uniform(.003, .03), (h, w, 1)).astype(np.float32)
    eti = r.choice([0, 0, 0, 0, 0, 0, 0, 0, 0, .15, .9]); nueva = carta
    def carta():
        c = nueva()
        if r.random() < .05: c = gasta(c, r)
        return pegatina(c, r) if r.random() < eti else c
    k = r.random(); s = Escena(r, w, h, fondo_); m = min(w, h * 63 / 88); p = inclina(r, (.16 if k < .45 else .22 if k > .8 else .12) * (1 if r.random() < .7 else 2), w, h); fp = r.choice([0, 0, .9])
    if k < .42:  # una carta
        if r.random() < .25:
            for _ in range(r.integers(1, 5)): a = r.uniform(.2, .6) * m; s.pon(carta(), p(cuadro(a, r.uniform([0, 0], [w, h]), giro(r, .5))), funda(r, fp), r.uniform(0, .5))
        a = m * (r.uniform(.5, .98) if r.random() < .6 else r.uniform(.2, .6)); e = np.array([max(0, (w - a) / 2), max(0, (h - a * 88 / 63) / 2)]); c = np.array([w / 2, h / 2]) + e * r.uniform(-1.05, 1.05, 2) * (1 if r.random() < .6 else .3); s.pon(carta(), p(cuadro(a, c, giro(r))), funda(r, .3), r.uniform(0, .5) if r.random() < .5 else 0)
        if r.random() < .25: dedos(s, [s.q[-1]] if s.q else [cuadro(a, c, 0)])
    elif k < .8:  # hoja de archivador o cartas en filas
        fi, co = [(3, 3), (3, 3), (3, 3), (3, 3), (2, 2), (3, 4), (4, 3), (2, 3), (3, 2), (4, 4), (1, 3), (1, 2), (2, 1), (5, 4), (4, 6), (5, 8)][r.integers(16)]
        if w > h: fi, co = min(fi, co), max(fi, co)
        gx, gy = r.uniform(.015, .13), r.uniform(.015, .13); g = giro(r, .05) if r.random() < .5 else r.normal(0, .05); alto = 88 / 63; U = co * (1 + gx) + gx; V = fi * (alto + gy) + gy; an = min(w / U, h / V) * (r.uniform(.78, 1.04) if r.random() < .7 else r.uniform(.5, 1.45)); c = np.array([w / 2, h / 2]) + r.normal(0, .05 if an < min(w / U, h / V) else .12, 2) * [w, h]; hoja = r.random() < .7; R = rot(g)
        if hoja:  # el plástico y su borde
            z = np.array([[-U / 2, -V / 2], [U / 2, -V / 2], [U / 2, V / 2], [-U / 2, V / 2]]) * r.uniform(1, 1.06); b = np.full(3, r.choice([r.uniform(0, .15), r.uniform(.6, 1), r.uniform(0, 1)])) * np.exp(r.normal(0, .06, 3)); m_ = cv2.fillConvexPoly(np.zeros((h, w), np.uint8), (p((z * an) @ R + c) * 16).astype(np.int32), 255, cv2.LINE_AA, 4).astype(np.float32)[..., None] / 255 * r.uniform(.75, 1); s.f = s.f * (1 - m_) + b.astype(np.float32) * m_
        f0 = funda(r, .35); L = []
        for i in range(fi):
            for j in range(co):
                if r.random() < (.07 if fi * co > 2 else 0): continue
                u = np.array([-U / 2 + gx + .5 + j * (1 + gx), -V / 2 + gy + alto / 2 + i * (alto + gy)]) + r.normal(0, .012, 2); a = g + r.normal(0, .012) + (math.pi if r.random() < .05 else 0)
                if r.random() < .03: a += math.pi / 2 * r.choice([-1, 1])
                s.pon(carta(), p(cuadro(an * r.uniform(.97, 1) if hoja else an, (u * an) @ R + c, a)), f0, 0 if hoja else r.uniform(0, .4))
        if hoja:
            cv = (r.uniform(0, 1) if r.random() < .5 else 1.); gr = max(1, int(round(w / 384 * r.uniform(.6, 1.8)))); al = r.uniform(0, .5); t = s.f.copy()
            for i in range(fi + 1): y = -V / 2 + gy / 2 + i * (alto + gy); cv2.line(t, *[tuple(int(v) for v in q) for q in p((np.array([[-U / 2, y], [U / 2, y]]) * an) @ R + c)], (cv,) * 3, gr, cv2.LINE_AA)
            for j in range(co + 1): x = -U / 2 + gx / 2 + j * (1 + gx); cv2.line(t, *[tuple(int(v) for v in q) for q in p((np.array([[x, -V / 2], [x, V / 2]]) * an) @ R + c)], (cv,) * 3, gr, cv2.LINE_AA)
            s.f = s.f * (1 - al) + t * al
        if r.random() < .12 and s.q: dedos(s, s.q)
    elif k < .93:  # sueltas
        n = r.integers(2, 15); a = m * r.uniform(.16, .5) if n < 6 else m * r.uniform(.13, .32); pu = []; gi = giro(r, .1) if r.random() < .5 else None; f0 = r.choice([0, .5, 1])
        for _ in range(n):
            for _ in range(12):
                c = r.uniform([a * .3, a * .4], [w - a * .3, h - a * .4])
                if all(np.hypot(*((c - q) * [1, .72])) > a * r.uniform(.75, 1.05) for q in pu): break
            else: continue
            pu.append(c); s.pon(carta(), p(cuadro(a, c, giro(r, .25) if gi is None else gi + r.normal(0, .05))), funda(r, f0), r.uniform(0, .5))
        if r.random() < .15 and s.q: dedos(s, s.q)
    else:  # montón en abanico o en cascada
        n = r.integers(2, 8); a = m * r.uniform(.25, .6); c = np.array([w, h]) * r.uniform(.25, .6, 2); d = r.normal(0, 1, 2); d = d / np.hypot(*d) * a * r.uniform(.12, .9); g = giro(r, .2); dg = r.normal(0, .12); f0 = r.choice([0, 1])
        for i in range(n): s.pon(carta(), p(cuadro(a, c + d * i, g + dg * i)), funda(r, f0), r.uniform(0, .5))
    v = s.visible(); q = np.array(s.q).reshape(-1, 4, 2); an = np.array([min(np.hypot(*(z[1] - z[0])), np.hypot(*(z[2] - z[3]))) for z in q]) if len(q) else np.zeros(0)
    si = (v > .68) & (an > 20 * w / 384); casi = ~si & (v > .12)
    return camara(luz(np.clip(s.f, 0, 1.3).astype(np.float32), r, q), r), q[si], q[casi]
