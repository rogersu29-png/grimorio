"""El «ojo»: dado el recorte de una carta, da 128 números que la distinguen, dónde están de verdad sus esquinas y si está del derecho.
Uso: ojo.py entrena RONDA RONDAS MINUTOS TRABAJADOR | ojo.py exporta | ojo.py indice"""
import math, os, sys, time, gzip, json, uuid, numpy as np, cv2, torch, torch.nn as nn, torch.nn.functional as F
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vistas import *; from datosred import *
DESDE = float(os.environ.get("DESDE", 0))  # 0: empezar de cero. Otro valor: seguir con lo aprendido, a la velocidad de ese punto del recorrido
DIM = 128; DATOS = os.environ.get("DATOS", "datos"); SAL = os.environ.get("SAL", "sale"); os.makedirs(SAL, exist_ok=True); RED = os.environ.get("RED", "mobilenetv4_conv_small.e2400_r224_in1k"); FUERA = 1200
MEAN, STD = torch.tensor([.485, .456, .406]).view(1, 3, 1, 1), torch.tensor([.229, .224, .225]).view(1, 3, 1, 1)
def di(*a): print(time.strftime("%H:%M:%S"), *a, flush=True)
class Ojo(nn.Module):
    def __init__(s, pre=True):
        super().__init__(); import timm
        s.cuerpo = timm.create_model(RED, pretrained=pre, num_classes=0, global_pool=""); c = s.cuerpo.num_features; s.cuerpo.conv_head = nn.Identity(); s.cuerpo.norm_head = nn.Identity()
        s.cuello = nn.Sequential(nn.Conv2d(c, 128, 1, bias=False), nn.BatchNorm2d(128), nn.ReLU()); n = 128 * (H // 32) * (W // 32)
        s.huella = nn.Sequential(nn.Linear(n, DIM, bias=False), nn.BatchNorm1d(DIM)); s.sitio = nn.Linear(n, 8); s.tipo = nn.Linear(n, 3); s.borde = nn.Linear(n, 3)
        nn.init.zeros_(s.sitio.weight); nn.init.zeros_(s.sitio.bias)
    def forward(s, x):
        x = s.cuello(s.cuerpo.forward_features(x)).flatten(1); return F.normalize(s.huella(x)), s.sitio(x), s.tipo(x), s.borde(x)
class Salida(nn.Module):
    """Para el móvil: entra la imagen en números de 0 a 255 y ya sale todo listo. «esquinas», en tanto por uno del recorte."""
    def __init__(s, o): super().__init__(); s.o = o; s.register_buffer("m", MEAN * 255); s.register_buffer("d", STD * 255); s.register_buffer("q", torch.tensor(SITIO.reshape(-1) / np.tile([W, H], 4), dtype=torch.float32)); s.register_buffer("e", torch.tensor(np.tile([ANCHO / W, ANCHO / H], 4), dtype=torch.float32))
    def forward(s, x): h, q, t, b = s.o((x - s.m) / s.d); return h, s.q + q * .1 * s.e, t, b
def nombre(f): return f[1] + "#arte" if f[9] == "art_series" and f[1] else f[1]
BORDES = {"black": 0, "white": 1}  # lo demás (sin borde, plateado, dorado), 2
def dorso(f): return f[9] == "art_series" and f[11] == 1
def clave(f):
    """Ocho letras que distinguen la ilustración en el índice. Las cartas de arte no se mezclan con la carta de verdad."""
    try: a = uuid.UUID(f[1]).bytes[:8]
    except (ValueError, TypeError, AttributeError): a = uuid.UUID(f[0]).bytes[:7] + bytes([f[11]])
    return a[:7] + bytes([a[7] ^ 255]) if f[9] == "art_series" else a
def clases(c):
    """Número de ilustración de cada imagen. Unas cuantas se apartan para comprobar con cartas que no ha visto nunca."""
    arte = {}; k = np.array([arte.setdefault(nombre(f), len(arte)) for f in c.filas]); r = np.random.default_rng(99); fuera = set(r.choice(len(arte), min(FUERA, len(arte) // 10), replace=False).tolist()); return arte, k, fuera
class Flujo(torch.utils.data.IterableDataset):
    def __init__(s, sem, lote=64): s.sem, s.lote = sem, lote
    def __iter__(s):
        cv2.setNumThreads(1); w = torch.utils.data.get_worker_info(); r = np.random.default_rng([s.sem, w.id if w else 0]); c = Cartas(DATOS); fo = Fondos(DATOS); arte, k, fuera = clases(c); por = {}
        for i in c.vale:
            if k[i] not in fuera and not dorso(c.filas[i]): por.setdefault(int(k[i]), []).append(int(i))
        cl = np.array(list(por)); guarda = [c[int(i)] for i in r.choice(c.vale, 24)]; lenguas = Idiomas(r); grueso = grosor_medio(c)
        while True:
            for a in np.array_split(r.permutation(cl), max(1, len(cl) // s.lote)):
                X, Y, Q, T, B = [], [], [], [], []
                for y in a:
                    l = por[int(y)]; i = l[r.integers(len(l))]; im = c[i]; z = r.random(); guarda[r.integers(24)] = im; otra = guarda[r.integers(24)]; f = c.filas[i]; blanca = f[8] == "white"; b = BORDES.get(f[8], 2)
                    if f[5] == "en" and f[7] in ANTIGUAS and not f[10] and f[9] == "normal":
                        lenguas.guarda(im, f[7] + f[8], int(y))
                        if r.random() < (.3 if f[7] == "2003" else .5): im = lenguas.cambia(im, f[7] + f[8], int(y))
                        if f[2] == "4ed" and r.random() < .3: im = borde_negro(im, grueso); blanca = False; b = 0
                    if z < .05: o, q, t = limpia(im), SITIO, 0
                    elif z < .1: o, q = vista(im, r, otra, True, blanca=blanca); t = 1
                    elif z < .14:  # aquí no hay carta
                        t, q = 2, SITIO; f = fo[int(r.integers(len(fo)))] if r.random() < .6 else otra; o = camara(luz(fondo(r, f).astype(np.float32), r).clip(0, 1.6).astype(np.float32), r)
                    else: o, q = vista(im, r, otra, blanca=blanca); t = 0
                    X.append(o); Y.append(y if t == 0 else -1); Q.append((q - SITIO) / ANCHO * 10); T.append(t); B.append(b)
                yield torch.from_numpy(np.stack(X)), torch.tensor(Y), torch.tensor(np.stack(Q), dtype=torch.float32).flatten(1), torch.tensor(T), torch.tensor(B)
def entra(x): return ((x.permute(0, 3, 1, 2).flip(1).float() / 255 - MEAN) / STD).to(memory_format=torch.channels_last)
def maestros(c, arte):
    """Punto de partida de cada ilustración: la huella que le da el modelo de ahora."""
    P = torch.randn(len(arte), DIM) * .03; f = os.environ.get("INDICE", "indice"); por = {}
    for n in ("cartas.bin", "cartas-es.bin"):
        b = np.fromfile(f"{f}/{n}", np.uint8); m = len(b) // 184; a = b[m * 16:m * 24].reshape(m, 8); v = b[m * 24:].view(np.int8).reshape(m, 160)[:, :DIM].astype(np.float32); v /= np.linalg.norm(v, axis=1, keepdims=True)
        for i in range(m): por.setdefault(a[i].tobytes(), []).append(v[i])
    n = 0
    for a, k in arte.items():
        try: l = por.get(uuid.UUID(a).bytes[:8])
        except ValueError: l = None
        if l: P[k] = F.normalize(torch.from_numpy(np.mean(l, 0)), dim=0); n += 1
    di("punto de partida para", n, "de", len(arte)); return P
@torch.inference_mode()
def huellas(o, ims, lote=128): return torch.cat([o(entra(torch.from_numpy(np.stack(ims[i:i + lote]))))[0] for i in range(0, len(ims), lote)])
def prueba(o, c, k, fuera, n=1000):
    """Aciertos a la primera entre 16.000 cartas, con fotos simuladas cada vez peores. «nuevas»: ilustraciones que no ha visto al entrenar."""
    o.eval(); r = np.random.default_rng(5); vale = np.array([i for i in c.vale if not dorso(c.filas[i])]); ap = [int(i) for i in vale if k[i] in fuera]; r.shuffle(ap); ap = ap[:n]; vi = [int(i) for i in r.choice(vale, n)]; gal = sorted(set(ap) | set(vi) | {int(i) for i in r.choice(vale, min(len(vale), 14000), replace=False)})
    G = huellas(o, [limpia(c[i]) for i in gal]); kg = torch.tensor(k[gal]); s = []
    for nom, l in (("vistas", vi), ("nuevas", ap)):
        for niv in (.35, 1.):
            rr = np.random.default_rng(6); z = [vista(c[i], rr, None, False, niv) for i in l]; x = torch.from_numpy(np.stack([a for a, _ in z])); q = torch.tensor(np.stack([(b - SITIO) / ANCHO for _, b in z]), dtype=torch.float32)
            with torch.inference_mode(): u = [o(entra(x[i:i + 128])) for i in range(0, len(x), 128)]; v = torch.cat([a[0] for a in u]); e = torch.cat([a[1] for a in u]).view(-1, 4, 2) * .1
            S = v @ G.T; y = torch.tensor(k[l]); S2 = S.clone(); S2[kg[None] == y[:, None]] = -1; S[kg[None] != y[:, None]] = -1; b, m = S.max(1)[0], S2.max(1)[0]
            s.append(f"{nom} {niv}: {(b > m).float().mean() * 100:.1f}% (buena {b.mean():.2f}, otra {m.mean():.2f}) esquinas {(q - e).norm(dim=-1).mean() * 100:.2f}% de {q.norm(dim=-1).mean() * 100:.2f}%")
    di(" | ".join(s)); o.train()
def entrena(ronda, rondas, minutos, quien):
    torch.manual_seed(ronda * 100 + quien); c = Cartas(DATOS); arte, k, fuera = clases(c); o = Ojo(ronda == 1 and not DESDE and not os.environ.get("SINRED")); A = f"{SAL}/media.pt"
    if ronda > 1 or DESDE:
        z = torch.load(A); o.load_state_dict(z["red"], strict=False); P = z["P"].float()
        if len(P) != len(arte):  # venía de cuando las cartas de arte iban con la carta de verdad
            antes = {}; ka = np.array([antes.setdefault(f[1], len(antes)) for f in c.filas]); assert len(antes) == len(P); N = torch.zeros(len(arte), DIM); N[torch.tensor(k)] = P[torch.tensor(ka)]; P = N
    else: P = maestros(c, arte)
    P = nn.Parameter(P); o = o.to(memory_format=torch.channels_last).train()
    cab = [p for n, p in o.named_parameters() if not n.startswith("cuerpo")]; cue = [p for n, p in o.named_parameters() if n.startswith("cuerpo")]; MAXL = (1e-3, 2e-3, 2.5e-3)
    op = torch.optim.AdamW([dict(params=cue, weight_decay=.02), dict(params=cab, weight_decay=.02), dict(params=[P], weight_decay=0)], lr=1e-3, betas=(.9, .999)); mem = f"{SAL}/op.pt"
    if ronda > 1 and os.path.exists(mem):
        try: op.load_state_dict(torch.load(mem))
        except Exception as e: di("sin memoria", e)
    L = torch.utils.data.DataLoader(Flujo(ronda * 1000 + quien), batch_size=None, num_workers=int(os.environ.get("HILOS", 3)), prefetch_factor=6); t0 = time.time(); n = 0; M = np.zeros(6); PB = torch.tensor([1., 3., 1.])
    for X, Y, Q, T, B in L:
        p = (time.time() - t0) / (minutos * 60)
        if p >= 1: break
        a = DESDE + (1 - DESDE) * (ronda - 1 + p) / rondas; lr = (.5 + .5 * math.cos(math.pi * a)) * .985 + .015
        if ronda == 1: lr *= min(1, .05 + n / 400)
        for g, m in zip(op.param_groups, MAXL): g["lr"] = m * lr
        h, e, t, b = o(entra(X)); v = Y >= 0; s = 36.; logit = h[v] @ F.normalize(P).T; y = Y[v]; mar = .18 * (1 if DESDE else min(1, (ronda - 1 + p) / 1.5)); logit[torch.arange(len(y)), y] -= mar; id_ = F.cross_entropy(logit * s, y, label_smoothing=.02)
        es = F.smooth_l1_loss(e[T == 0], Q[T == 0], beta=.1); ti = F.cross_entropy(t, T); bo = F.cross_entropy(b[T == 0], B[T == 0], weight=PB); l = id_ + 1.5 * es + .3 * ti + .3 * bo
        op.zero_grad(set_to_none=True); l.backward(); nn.utils.clip_grad_norm_(cue + cab, 5.); op.step(); n += 1; M += [id_.item(), es.item(), ti.item(), (logit.argmax(1) == y).float().mean().item(), (b[T == 0].argmax(1) == B[T == 0]).float().mean().item(), 1]
        if n % 300 == 0: di(f"ronda {ronda} paso {n} {n * len(X) / (time.time() - t0):.0f}/s lr {lr:.3f} identidad {M[0] / M[5]:.3f} acierta {M[3] / M[5] * 100:.1f}% esquinas {M[1] / M[5]:.4f} tipo {M[2] / M[5]:.3f} borde {M[4] / M[5] * 100:.1f}%"); M[:] = 0
    torch.save(dict(red={a: (b.half() if b.is_floating_point() else b) for a, b in o.state_dict().items()}, P=P.data.half(), n=n), f"{SAL}/peso.pt"); torch.save(op.state_dict(), mem); di("ronda", ronda, "pasos", n)
def carga():
    o = Ojo(False); z = torch.load(f"{SAL}/media.pt"); o.load_state_dict(z["red"], strict=False); return o.float().eval()
def exporta():
    o = Salida(carga()).eval(); x = torch.rand(2, 3, H, W) * 255; f = f"{SAL}/ojo.onnx"
    torch.onnx.export(o, (x,), f, input_names=["x"], output_names=["huella", "esquinas", "tipo", "borde"], dynamic_axes={n: {0: "n"} for n in ("x", "huella", "esquinas", "tipo", "borde")}, opset_version=17, dynamo=False)
    import onnxruntime as ort; s = ort.InferenceSession(f); a = s.run(None, {"x": x.numpy()})
    with torch.inference_mode(): b = o(x)
    di("exportado", os.path.getsize(f) / 1e6, "MB; diferencia", [float(np.abs(u - v.numpy()).max()) for u, v in zip(a, b)])
def negras(o, c, ya):
    """La cuarta edición de borde negro: las mismas cartas que la de borde blanco, con el borde cambiado."""
    N = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "negras.json"))); l = [int(i) for i in c.vale if c.filas[i][2] == "4ed" and c.filas[i][5] == "en" and c.filas[i][3] in N and uuid.UUID(N[c.filas[i][3]]).bytes not in ya]; g = grosor_medio(c, 400); di("borde negro", len(l), "grosor", g); R = []
    if l:
        with torch.inference_mode(): v = huellas(o, [limpia(borde_negro(c[i], g)) for i in l]).numpy()
        for i, z in zip(l, v): f = c.filas[i]; R.append((uuid.UUID(N[f[3]]).bytes, clave(f), uuid.UUID(f[12]).bytes[:4], np.clip(np.round(z * 127 / np.abs(z).max()), -127, 127).astype(np.int8).tobytes()))
    return R
def anade_negras():
    """Lo mismo, sobre un índice ya hecho."""
    o = carga(); c = Cartas(DATOS); p = f"{SAL}/indice-en.bin"; b = open(p, "rb").read(); n = len(b) // (28 + DIM); e = open(f"{SAL}/indice-es.bin", "rb").read(); k = len(e) // (28 + DIM); R = negras(o, c, {b[i * 16:i * 16 + 16] for i in range(n)} | {e[i * 16:i * 16 + 16] for i in range(k)}); x = [0, 16 * n, 24 * n, 28 * n, (28 + DIM) * n]
    open(p, "wb").write(b"".join(b[x[j]:x[j + 1]] + b"".join(r[j] for r in R) for j in range(4))); open(f"{SAL}/nuevas.bin", "wb").write(b"".join(b"".join(r[j] for r in R) for j in range(4))); di("índice", n, "+", len(R))
def indice():
    """Una fila por imagen: identificador de la carta (16), ilustración (8), a qué carta corresponde en las reglas (4) y la huella (128). Las españolas, aparte."""
    o = carga(); c = Cartas(DATOS); t = time.time(); R = {"en": [], "es": []}
    with torch.inference_mode():
        vale = np.array([i for i in c.vale if not dorso(c.filas[i])])
        for a in range(0, len(vale), 256):
            l = vale[a:a + 256]; v = huellas(o, [limpia(c[int(i)]) for i in l]).numpy()
            for i, z in zip(l, v):
                f = c.filas[i]; ar = clave(f)
                R["es" if f[5] == "es" else "en"].append((uuid.UUID(f[0]).bytes, ar, uuid.UUID(f[12]).bytes[:4] if f[12] else b"\0" * 4, np.clip(np.round(z * 127 / np.abs(z).max()), -127, 127).astype(np.int8).tobytes()))
            if a % 25600 == 0: di("índice", a, round(time.time() - t), "s")
    R["en"] += negras(o, c, {x[0] for l in R.values() for x in l})
    for n, l in R.items(): open(f"{SAL}/indice-{n}.bin", "wb").write(b"".join(b"".join(x[j] for x in l) for j in range(4))); di(n, len(l))
def otra_mirada(x, e):
    """Lo mismo que hace la app: si las esquinas no estaban bien, se vuelve a recortar con las corregidas."""
    o = []
    for im, d in zip(x, e):
        if np.hypot(*(d * .1).T).max() < .022: o.append(im); continue
        o.append(cv2.warpPerspective(im, cv2.getPerspectiveTransform((SITIO + d * .1 * ANCHO).astype(np.float32), SITIO), (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE))
    return o
@torch.inference_mode()
def mira(o, ims):
    """Huella, tipo y esquinas tras las dos miradas."""
    a = [o(entra(torch.from_numpy(np.stack(ims[i:i + 128])))) for i in range(0, len(ims), 128)]; e = torch.cat([u[1] for u in a]).view(-1, 4, 2).numpy(); z = otra_mirada(ims, e)
    b = [o(entra(torch.from_numpy(np.stack(z[i:i + 128])))) for i in range(0, len(z), 128)]; return torch.cat([u[0] for u in b]), torch.softmax(torch.cat([u[2] for u in b]), 1).numpy(), torch.softmax(torch.cat([u[3] for u in b]), 1).numpy()
def calibra(n=3000):
    """Con el índice entero, el mismo que lleva la app: cuánto se parece la carta buena y cuánto la mejor de las otras, para elegir cuándo fiarse."""
    o = carga(); c = Cartas(DATOS); arte, k, fuera = clases(c); r = np.random.default_rng(8); fo = Fondos(DATOS); A, O, V, I, VV = [], [], [], [], []
    for f in ("indice-en.bin", "indice-es.bin"): b = np.fromfile(f"{SAL}/{f}", np.uint8); m = len(b) // (28 + DIM); I.append(b[:m * 16].reshape(m, 16)); A.append(b[m * 16:m * 24].copy().view(np.uint64)); O.append(b[m * 24:m * 28].copy().view(np.uint32)); V.append(b[m * 28:].view(np.int8).reshape(m, DIM).astype(np.float32))
    A, O, V, I = np.concatenate(A), np.concatenate(O), np.concatenate(V), np.concatenate(I); c.vale = np.array([i for i in c.vale if not dorso(c.filas[i])]); V = torch.from_numpy(V / np.linalg.norm(V, axis=1, keepdims=True)); di("índice", len(A)); R = []
    def bordes(nota, b, l):
        y = np.array([BORDES.get(c.filas[i][8], 2) for i in l]); s = b.max(1) > .9; di(f"{nota}, borde: acierta {(b.argmax(1) == y).mean() * 100:.1f}%; con nota de .9, {s.mean() * 100:.0f}% y falla {(b.argmax(1) != y)[s].mean() * 100:.2f}%; blancas {(b.argmax(1) == y)[y == 1].mean() * 100:.1f}%")
    def puntua(h, l, nota, tipo):
        for a in range(0, len(h), 200):
            S = (h[a:a + 200] @ V.T).numpy()
            for j, s in enumerate(S):
                t = int(s.argmax()); q = float(s[t]); riv = float(np.where(O == O[t], -1, s).max()); i = l[a + j]
                if i < 0: R.append([nota, round(q, 4), round(riv, 4), -1, -1, round(float(1 - tipo[a + j][2]), 3), -1]); continue
                f = c.filas[i]; ar = np.frombuffer(clave(f), np.uint64)[0]; de = np.nonzero(A == ar)[0]; yo = de[(I[de] == np.frombuffer(uuid.UUID(f[0]).bytes, np.uint8)).all(1)]
                # Entre las versiones de la misma ilustración, cuánto más se parece la mejor que la buena. Sirve para saber qué versiones se pueden descartar.
                if len(de) > 1 and len(yo): z = s[de]; b = de[int(z.argmax())]; VV.append([nota, int(i), str(uuid.UUID(bytes=I[b].tobytes())), round(float(z.max() - s[yo].max()), 4), len({I[d].tobytes() for d in de}), round(float(z.max()), 4)])
                R.append([nota, round(q, 4), round(riv, 4), int(A[t] == ar), int(bool(f[12]) and O[t] == np.frombuffer(uuid.UUID(f[12]).bytes[:4], np.uint32)[0]), round(float(1 - tipo[a + j][2]), 3), int(i)])
    for niv in (.35, .7, 1.):
        l = [int(i) for i in r.choice(c.vale, n)]; h, t, b = mira(o, [vista(c[i], r, None, False, niv)[0] for i in l]); puntua(h, l, f"una {niv}", t); bordes(f"una {niv}", b, l)
    l = [int(i) for i in r.choice(c.vale, n // 2)]; z = [mira(o, [vista(c[i], r, None, False, 1.)[0] for i in l]) for _ in range(8)]
    for m in (1, 2, 4, 8): puntua(F.normalize(sum(a[0] for a in z[:m])), l, f"{m} fotogramas", np.mean([a[1] for a in z[:m]], 0))
    x = []
    for _ in range(n // 2): f = fo[int(r.integers(len(fo)))]; x.append(camara(luz(fondo(r, f).astype(np.float32), r).clip(0, 1.6).astype(np.float32), r))
    h, t, b = mira(o, x); puntua(h, [-1] * len(x), "nada", t)
    json.dump(R, gzip.open(f"{SAL}/calibra.json.gz", "wt")); json.dump(VV, gzip.open(f"{SAL}/versiones.json.gz", "wt")); R = np.array([[x[0]] + [str(v) for v in x[1:]] for x in R])
    for g in dict.fromkeys(R[:, 0]):
        z = R[R[:, 0] == g][:, 1:].astype(float); q, riv, ar, orc = z[:, 0], z[:, 1], z[:, 2] > 0, z[:, 3] > 0; s = (q >= .66) | ((q >= .5) & (q - riv >= .13)); di(f"{g}: ilustración {ar.mean() * 100:.1f}%, carta {orc.mean() * 100:.1f}%, parecido {q.mean():.2f}; con la regla de Caja, seguras {s.mean() * 100:.1f}% y mal {(s & ~orc).mean() * 100:.2f}%")
def idiomas(n=int(os.environ.get("CUANTAS", 3000))):
    """Las cartas antiguas, con el texto en otro idioma, contra el índice entero: así son las del álbum de Roger."""
    o = carga(); c = Cartas(DATOS); r = np.random.default_rng(21); fo = Fondos(DATOS); A, O, V, I = [], [], [], []
    for f in ("indice-en.bin", "indice-es.bin"): b = np.fromfile(f"{SAL}/{f}", np.uint8); m = len(b) // (28 + DIM); I.append(b[:m * 16].reshape(m, 16)); A.append(b[m * 16:m * 24].copy().view(np.uint64)); O.append(b[m * 24:m * 28].copy().view(np.uint32)); V.append(b[m * 28:].view(np.int8).reshape(m, DIM).astype(np.float32))
    A, O, V, I = np.concatenate(A), np.concatenate(O), np.concatenate(V), np.concatenate(I); V = torch.from_numpy(V / np.linalg.norm(V, axis=1, keepdims=True)); SETS = set("4ed 5ed 6ed 7ed all apc exo hml ice inv jud lgn mir mmq nem ody ons p02 pcy pls por s00 scg sth tmp tor uds ulg usg vis wth".split())
    vale = np.array([i for i in c.vale if c.filas[i][2] in SETS and c.filas[i][5] == "en" and not c.filas[i][3].endswith("★")]); grueso = grosor_medio(c, 400); di("antiguas", len(vale), "grosor", grueso); fil = Idiomas(r, 3000)
    for i in r.permutation(vale): fil.guarda(c[int(i)], c.filas[i][7] + c.filas[i][8], c.filas[i][1])
    l = [int(i) for i in r.choice(vale, n)]
    for que in ("original", "traducida", "traducida y borde negro"):
        ims = [c[i] for i in l]
        if que != "original": ims = [fil.cambia(im, c.filas[i][7] + c.filas[i][8], c.filas[i][1]) for im, i in zip(ims, l)]
        if "negro" in que: ims = [borde_negro(im, grueso) if c.filas[i][2] == "4ed" else im for im, i in zip(ims, l)]
        for niv in (0, .35, 1.):
            rr = np.random.default_rng(4); h, t, bo = mira(o, [limpia(im) if niv == 0 else vista(im, rr, None, False, niv, blanca=c.filas[i][8] == "white")[0] for im, i in zip(ims, l)]); N = []; y = np.array([0 if "negro" in que and c.filas[i][2] == "4ed" else BORDES.get(c.filas[i][8], 2) for i in l]); sb = bo.max(1) > .9
            for a in range(0, len(h), 200):
                S = (h[a:a + 200] @ V.T).numpy()
                for j, s in enumerate(S):
                    i = l[a + j]; b = int(s.argmax()); q = float(s[b]); riv = float(np.where(O == O[b], -1, s).max()); f = c.filas[i]; de = np.nonzero(A == np.frombuffer(clave(f), np.uint64)[0])[0]; yo = de[(I[de] == np.frombuffer(uuid.UUID(f[0]).bytes, np.uint8)).all(1)]
                    N.append([q, riv, O[b] == np.frombuffer(uuid.UUID(f[12]).bytes[:4], np.uint32)[0], s[de].max() - s[yo].max() if len(yo) else 1])
            N = np.array(N, float); q, riv, ok = N[:, 0], N[:, 1], N[:, 2] > 0; s = (q >= .65) | ((q >= .5) & (q - riv >= .13)); di(f"{que}, nivel {niv}: carta {ok.mean() * 100:.1f}%, parecido {q.mean():.3f} (1%: {np.quantile(q, .01):.2f}), seguras {s.mean() * 100:.1f}%, mal {(s & ~ok).mean() * 100:.2f}%; la versión, a {np.quantile(N[ok, 3], .5):.3f} de la primera, 95% {np.quantile(N[ok, 3], .95):.3f}, 99% {np.quantile(N[ok, 3], .99):.3f}; borde {(bo.argmax(1) == y).mean() * 100:.1f}%, con nota de .9, {sb.mean() * 100:.0f}% y falla {(bo.argmax(1) != y)[sb].mean() * 100:.2f}%")
if __name__ == "__main__":
    q = sys.argv[1]
    if q == "entrena": entrena(int(sys.argv[2]), int(sys.argv[3]), float(sys.argv[4]), int(sys.argv[5]))
    elif q == "prueba": c = Cartas(DATOS); arte, k, fuera = clases(c); prueba(carga(), c, k, fuera)
    elif q == "exporta": exporta()
    elif q == "indice": indice()
    elif q == "calibra": calibra()
    elif q == "idiomas": idiomas()
    elif q == "negras": anade_negras()
