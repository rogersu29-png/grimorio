"""El «buscador»: encuentra de una vez todas las cartas de una foto y sus cuatro esquinas, empezando por la de arriba a la izquierda de la carta.
Uso: busca.py entrena RONDA RONDAS MINUTOS TRABAJADOR | busca.py prueba | busca.py exporta"""
import math, os, sys, time, numpy as np, cv2, torch, torch.nn as nn, torch.nn.functional as F
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from escenas import *; from datosred import *
DESDE = float(os.environ.get("DESDE", 0)); DATOS = os.environ.get("DATOS", "datos"); SAL = os.environ.get("SAL", "sale"); os.makedirs(SAL, exist_ok=True); RED = os.environ.get("RED", "mobilenetv4_conv_small.e2400_r224_in1k"); C = 96; PASO = 8
MEAN, STD = torch.tensor([.485, .456, .406]).view(1, 3, 1, 1), torch.tensor([.229, .224, .225]).view(1, 3, 1, 1)
TAM = [(384, 512)] * 4 + [(512, 384), (288, 384), (320, 448), (448, 448)]
def di(*a): print(time.strftime("%H:%M:%S"), *a, flush=True)
def sep(c, k=5): return nn.Sequential(nn.Conv2d(c, c, k, padding=k // 2, groups=c, bias=False), nn.BatchNorm2d(c), nn.Conv2d(c, c, 1, bias=False), nn.BatchNorm2d(c), nn.ReLU())
class Busca(nn.Module):
    def __init__(s, pre=True):
        super().__init__(); import timm
        s.cuerpo = timm.create_model(RED, pretrained=pre, features_only=True, out_indices=(2, 3, 4)); a, b, c = s.cuerpo.feature_info.channels()
        s.l = nn.ModuleList(nn.Sequential(nn.Conv2d(x, C, 1, bias=False), nn.BatchNorm2d(C)) for x in (a, b, c)); s.m = nn.ModuleList([sep(C), sep(C), sep(C)]); s.fin = sep(C); s.calor = nn.Conv2d(C, 1, 1); s.esq = nn.Conv2d(C, 8, 1); nn.init.constant_(s.calor.bias, -4); nn.init.normal_(s.calor.weight, 0, .01); nn.init.normal_(s.esq.weight, 0, .01)
    def forward(s, x):
        a, b, c = [l(f) for l, f in zip(s.l, s.cuerpo(x))]; c = s.m[2](F.relu(c)); b = s.m[1](F.relu(b + F.interpolate(c, scale_factor=2., mode="nearest"))); a = s.fin(s.m[0](F.relu(a + F.interpolate(b, scale_factor=2., mode="nearest")))); return s.calor(a), s.esq(a)
class Salida(nn.Module):
    """Para el móvil: números de 0 a 255; sale la nota de cada casilla (solo los picos) y sus esquinas en puntos de la imagen."""
    def __init__(s, o): super().__init__(); s.o = o; s.register_buffer("m", MEAN * 255); s.register_buffer("d", STD * 255)
    def forward(s, x):
        c, e = s.o((x - s.m) / s.d); c = torch.sigmoid(c); pico = (F.max_pool2d(c, 3, 1, 1) == c).float(); return c * pico, e * 32.
def blanco(qs, casi, w, h):
    """Mapas que tiene que aprender: dónde está el centro de cada carta, y desde ahí, las esquinas."""
    W, H = w // PASO, h // PASO; Y, X = np.mgrid[0:H, 0:W].astype(np.float32); cx, cy = (X + .5) * PASO, (Y + .5) * PASO; cal = np.zeros((H, W), np.float32); E = np.zeros((8, H, W), np.float32); P = np.zeros((H, W), np.float32); mejor = np.zeros((H, W), np.float32); ig = np.ones((H, W), np.float32)
    for q in casi:
        c = q.mean(0); r = max(1., np.hypot(*(q[1] - q[0])) / PASO * .3); ig[((X + .5) - c[0] / PASO) ** 2 + ((Y + .5) - c[1] / PASO) ** 2 < r * r] = 0
    for q in qs:
        c = centro(q); i, j = int(c[1] // PASO), int(c[0] // PASO)
        if not (0 <= i < H and 0 <= j < W): continue
        an = min(np.hypot(*(q[1] - q[0])), np.hypot(*(q[2] - q[1]))); s = max(.7, an / PASO * .11); g = np.exp(-((X - j) ** 2 + (Y - i) ** 2) / (2 * s * s)); cal = np.maximum(cal, g); z = (g > .45) & (g > mejor); mejor[z] = g[z]; ig[i, j] = 1
        for k in range(4): E[2 * k][z] = (q[k][0] - cx[z]) / 32; E[2 * k + 1][z] = (q[k][1] - cy[z]) / 32
        P[z] = g[z] * 32 / an
    return cal, E, P, ig
def centro(q):
    """Donde se cruzan las diagonales: el centro de verdad aunque se mire torcida."""
    a, b, c, d = q; r, s = c - a, d - b; k = r[0] * s[1] - r[1] * s[0]; t = ((b[0] - a[0]) * s[1] - (b[1] - a[1]) * s[0]) / k if abs(k) > 1e-6 else .5; return a + r * t
class Flujo(torch.utils.data.IterableDataset):
    def __init__(s, sem, lote=12): s.sem, s.lote = sem, lote
    def __iter__(s):
        cv2.setNumThreads(1); wi = torch.utils.data.get_worker_info(); r = np.random.default_rng([s.sem, 77, wi.id if wi else 0]); c = Cartas(DATOS, True); fo = Fondos(DATOS); foto = lambda: fo[int(r.integers(len(fo)))]
        # Las que llevan el dibujo por toda la carta o se leen tumbadas confunden más: salen más a menudo.
        raras = np.array([j for j, i in enumerate(c.gk) if c.filas[i][10] or c.filas[i][8] == "borderless" or c.filas[i][9] in ("split", "planar", "scheme", "art_series") or c.filas[i][4].startswith("Invasion of")], int); batallas = np.array([j for j, i in enumerate(c.gk) if c.filas[i][9] == "split" or c.filas[i][4].startswith("Invasion of")], int)
        def carta(): k = r.random(); l = batallas if k < .05 else raras if k < .3 else (); return c.grande(int(l[r.integers(len(l))] if len(l) else r.integers(len(c.gt))))
        claras = np.array([j for j, i in enumerate(c.gk) if c.filas[i][8] == "white"], int); blanca = (lambda: c.grande(int(claras[r.integers(len(claras))]))) if len(claras) else None
        while True:
            w, h = TAM[r.integers(len(TAM))]; L = []
            for _ in range(max(4, int(s.lote * 384 * 512 / w / h))):
                try: im, q, k = escena(r, w, h, carta, foto, blanca)
                except Exception: continue
                L.append((im, *blanco(q, k, w, h)))
            yield [torch.from_numpy(np.stack(x)) for x in zip(*L)]
def entra(x): return ((x.permute(0, 3, 1, 2).flip(1).float() / 255 - MEAN) / STD).to(memory_format=torch.channels_last)
def solapa(a, b):
    ar = cv2.contourArea(a) + cv2.contourArea(b); i, _ = cv2.intersectConvexConvex(a, b); return i / (ar - i + 1e-6)
def halla(c, e, um=.3, sol=.45):
    """De los mapas a la lista de cartas: [(nota, esquinas)]."""
    c = c[0]; pico = cv2.dilate(c, np.ones((3, 3))) == c; L = []
    for i, j in zip(*np.nonzero(pico & (c > um))): L.append((float(c[i, j]), (e[:, i, j].reshape(4, 2) * 32 + [(j + .5) * PASO, (i + .5) * PASO]).astype(np.float32)))
    L.sort(key=lambda x: -x[0]); o = []
    for n, q in L:
        if all(solapa(cv2.convexHull(q)[:, 0], cv2.convexHull(z)[:, 0]) < sol for _, z in o): o.append((n, q))
    return o
def prueba(o):
    o.eval(); c = Cartas(DATOS, True); fo = Fondos(DATOS); r = np.random.default_rng(12345); carta = lambda: c.grande(int(r.integers(len(c.gt)))); foto = lambda: fo[int(r.integers(len(fo)))]; T = np.zeros(6)
    for _ in range(300):
        im, q, k = escena(r, 384, 512, carta, foto)
        with torch.inference_mode(): a, e = o(entra(torch.from_numpy(im[None])))
        L = halla(torch.sigmoid(a)[0].numpy(), e[0].numpy()); T[0] += len(q); us = set()
        for z in q:
            m = [(min(np.hypot(*(z - p).T).mean(), np.hypot(*(z - np.roll(p, 2, 0)).T).mean()) / np.hypot(*(z[1] - z[0])), i) for i, (_, p) in enumerate(L)]
            if m and min(m)[0] < .15: T[1] += 1; T[2] += min(m)[0]; us.add(min(m)[1])
        de = [i for i in range(len(L)) if i not in us and not any(np.hypot(*(L[i][1].mean(0) - z.mean(0))) < np.hypot(*(z[1] - z[0])) * .5 for z in k)]; T[3] += len(de); T[4] += len(L)
    di(f"cartas {T[0]:.0f}: encontradas {T[1] / T[0] * 100:.1f}%, esquinas a {T[2] / max(1, T[1]) * 100:.2f}% del ancho, de más {T[3] / max(1, T[4]) * 100:.1f}%"); o.train()
def entrena(ronda, rondas, minutos, quien):
    torch.manual_seed(ronda * 100 + quien); o = Busca(ronda == 1 and not DESDE and not os.environ.get("SINRED"))
    if ronda > 1 or DESDE: o.load_state_dict(torch.load(f"{SAL}/media.pt")["red"])
    o = o.to(memory_format=torch.channels_last).train(); cue = [p for n, p in o.named_parameters() if n.startswith("cuerpo")]; cab = [p for n, p in o.named_parameters() if not n.startswith("cuerpo")]; MAXL = (1e-3, 2e-3)
    op = torch.optim.AdamW([dict(params=cue), dict(params=cab)], lr=1e-3, weight_decay=.02); mem = f"{SAL}/op.pt"
    if ronda > 1 and os.path.exists(mem):
        try: op.load_state_dict(torch.load(mem))
        except Exception as e: di("sin memoria", e)
    L = torch.utils.data.DataLoader(Flujo(ronda * 1000 + quien), batch_size=None, num_workers=int(os.environ.get("HILOS", 3)), prefetch_factor=8); t0 = time.time(); n = 0; M = np.zeros(4); ims = 0
    for X, Y, E, P, I in L:
        p = (time.time() - t0) / (minutos * 60)
        if p >= 1: break
        lr = (.5 + .5 * math.cos(math.pi * (DESDE + (1 - DESDE) * (ronda - 1 + p) / rondas))) * .985 + .015
        if ronda == 1: lr *= min(1, .05 + n / 300)
        for g, m in zip(op.param_groups, MAXL): g["lr"] = m * lr
        c, e = o(entra(X)); c = c[:, 0]; pr = torch.sigmoid(c).clamp(1e-5, 1 - 1e-5); pos = (Y > .999).float(); nc = max(1., pos.sum().item())
        lc = -(pos * (1 - pr) ** 2 * torch.log(pr) + (1 - pos) * (1 - Y) ** 4 * pr ** 2 * torch.log(1 - pr) * I).sum() / nc
        # Cuál es el lado de arriba lo decide después el ojo. Aquí vale empezar por cualquiera de los dos: si no, en las que se parecen del derecho y del revés saldría la media, que no es ninguna.
        le = torch.minimum((e - E).abs().sum(1), (e - E[:, [4, 5, 6, 7, 0, 1, 2, 3]]).abs().sum(1)); le = (le * P).sum() / P.sum().clamp(min=1e-3) * P[P > 0].mean().nan_to_num(0) * 1.; l = lc + 2.5 * le
        op.zero_grad(set_to_none=True); l.backward(); nn.utils.clip_grad_norm_(o.parameters(), 5.); op.step(); n += 1; ims += len(X); M += [lc.item(), le.item(), 0, 1]
        if n % 200 == 0: di(f"ronda {ronda} paso {n} {ims / (time.time() - t0):.0f}/s lr {lr:.3f} centros {M[0] / M[3]:.3f} esquinas {M[1] / M[3]:.4f}"); M[:] = 0
    torch.save(dict(red={a: (b.half() if b.is_floating_point() else b) for a, b in o.state_dict().items()}, n=n), f"{SAL}/peso.pt"); torch.save(op.state_dict(), mem); di("ronda", ronda, "pasos", n)
def carga(): o = Busca(False); o.load_state_dict(torch.load(f"{SAL}/media.pt")["red"]); return o.float().eval()
def exporta():
    o = Salida(carga()).eval(); x = torch.rand(1, 3, 512, 384) * 255; f = f"{SAL}/busca.onnx"
    torch.onnx.export(o, (x,), f, input_names=["x"], output_names=["nota", "esquinas"], dynamic_axes={"x": {0: "n", 2: "h", 3: "w"}, "nota": {0: "n", 2: "b", 3: "a"}, "esquinas": {0: "n", 2: "b", 3: "a"}}, opset_version=17, dynamo=False)
    import onnxruntime as ort; s = ort.InferenceSession(f); y = torch.rand(1, 3, 384, 288) * 255; a = s.run(None, {"x": y.numpy()})
    with torch.inference_mode(): b = o(y)
    di("exportado", os.path.getsize(f) / 1e6, "MB; diferencia", [float(np.abs(u - v.numpy()).max()) for u, v in zip(a, b)])
if __name__ == "__main__":
    q = sys.argv[1]
    if q == "entrena": entrena(int(sys.argv[2]), int(sys.argv[3]), float(sys.argv[4]), int(sys.argv[5]))
    elif q == "prueba": prueba(carga())
    elif q == "exporta": exporta()
