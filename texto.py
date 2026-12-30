"""¿Por qué no se lee lo impreso abajo? Compara maneras de afinar las esquinas y de buscar las dos líneas. Temporal. Solo guarda el texto leído."""
import gzip, multiprocessing as mp
from prueba import *
D = APP + "/public/escaner/"; LINEAS = [[26 / 745, 962 / 1040, 298 / 745, 995.3 / 1040], [26 / 745, 992 / 1040, 298 / 745, 1029 / 1040]]
def prepara():
    global SB, ST, LET; import onnxruntime as ort; o = ort.SessionOptions(); o.intra_op_num_threads = 1
    SB = ort.InferenceSession(D + "bordes.onnx", o); ST = ort.InferenceSession(D + "texto.onnx", o); LET = [""] + json.load(open(D + "letras.json")) + [" "]
def orden(p):
    c = p.mean(0); q = p[np.argsort(np.arctan2(p[:, 1] - c[1], p[:, 0] - c[0]))]; d = lambda a, b: np.hypot(*(a - b))
    if d(q[1], q[0]) + d(q[3], q[2]) > d(q[2], q[1]) + d(q[0], q[3]): q = np.roll(q, -1, 0)
    return q if q[0][1] + q[1][1] <= q[2][1] + q[3][1] else np.roll(q, -2, 0)
def esquinas(img):
    H, W = img.shape[:2]; R = 16 / 9; w = max(W, H / R); h = max(H, W * R); ox = (w - W) / 2; oy = (h - H) / 2; c = np.full((640, 640, 3), 114, np.uint8)
    x0, y0, x1, y1 = [round(z) for z in (ox / w * 640, oy / h * 640, (ox + W) / w * 640, (oy + H) / h * 640)]; c[y0:y1, x0:x1] = cv2.resize(img, (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA)
    r = dict(zip([z.name for z in SB.get_outputs()], SB.run(None, {"image": c[:, :, ::-1].astype(np.float32).transpose(2, 0, 1)[None] / 255}))); s = r["scores"].reshape(-1); j = int(s.argmax()); p = r["keypoints"].reshape(-1, 4, 2)[j] * [w, h] - [ox, oy]; return orden(p), float(s[j])
def mira(img, cx, cy, w, h):
    H, W = img.shape[:2]; x, y = int(round(cx - w / 2)), int(round(cy - h / 2)); w, h = int(round(w)), int(round(h)); X0, Y0, X1, Y1 = max(0, x), max(0, y), min(W, x + w), min(H, y + h); c = np.zeros((h, w, 3), np.uint8); c[Y0 - y:Y1 - y, X0 - x:X1 - x] = img[Y0:Y1, X0:X1]
    k = min(1, 900 / max(w, h)); c = cv2.resize(c, None, fx=k, fy=k, interpolation=cv2.INTER_AREA) if k < 1 else c; q, s = esquinas(c); return q / k + [x, y], s
med = lambda q: ((np.hypot(*(q[1] - q[0])) + np.hypot(*(q[2] - q[3]))) / 2, (np.hypot(*(q[3] - q[0])) + np.hypot(*(q[2] - q[1]))) / 2)
def lee(img, q, regs):
    H = 48; rat = [((r[2] - r[0]) * 745) / ((r[3] - r[1]) * 1040) for r in regs]; W = int(H * max(rat)); x = np.zeros((len(regs), 3, H, W), np.float32); x[:] = 0
    M0 = cv2.getPerspectiveTransform(np.array([[0, 0], [1, 0], [1, 1], [0, 1]], np.float32), np.asarray(q, np.float32))
    for k, r in enumerate(regs):
        w = min(W, math.ceil(H * rat[k])); A = np.array([[(r[2] - r[0]) / w, 0, r[0]], [0, (r[3] - r[1]) / H, r[1]], [0, 0, 1]]); t = cv2.warpPerspective(img, M0 @ A, (w, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP); x[k, :, :, :w] = t.astype(np.float32).transpose(2, 0, 1) / 127.5 - 1
    p = ST.run(None, {ST.get_inputs()[0].name: x})[0]; out = []
    for k in range(len(regs)):
        a = p[k].argmax(1); m = p[k].max(1); s = ""; l = 0; c = []
        for i, j in enumerate(a):
            if j and j != l: s += LET[j]; c.append(m[i])
            l = j
        out.append([s, round(float(np.mean(c)), 3) if c else 0])
    return out
PASOS = [round(-.045 + .009 * k, 4) for k in range(11)]
def uno(z):
    f, foto_, pares = z; W, H, niv = FOTOS[foto_]; random.seed(f + 1000 * N.get("semilla", 7)); np.random.seed(f + 1000 * N.get("semilla", 7)); img, gt = pagina([p for _, p in pares], W, H, niv); img = cv2.imdecode(cv2.imencode(".jpg", img, [1, 92])[1], 1); out = []
    for k, q in gt:
        w, h = med(q); c = q.mean(0); q0, s0 = mira(img, *c, w * 1.45, h * 1.45); w0, h0 = med(q0); r = dict(id=pares[k][0], foto=foto_, an=round(w)); e = lambda a: [[round(float(v), 4) for v in d] for d in (a - q) / w]
        if s0 < -1.5: out.append(r); continue
        q1, s1 = mira(img, *q0.mean(0), w0 * 1.12, h0 * 1.12); q2, s2 = mira(img, *q1.mean(0), med(q1)[0] * 1.25, med(q1)[1] * 1.25); q3 = (q0 + q1 + q2) / 3
        r["e"] = {n: e(a) for n, a in dict(q0=q0, q1=q1, q2=q2, q3=q3).items()}; r["s"] = [round(s, 2) for s in (s0, s1, s2)]
        r["t"] = {n: lee(img, a, LINEAS) for n, a in dict(gt=q, q0=q0, q1=q1, q2=q2, q3=q3).items()}
        # Barrido: ventanas de una línea de alto, corridas hacia arriba y hacia abajo. Anchas y estrechas, justas y con aire.
        for n, (u, m) in dict(b0=(.43, .016), e0=(.28, .016), m0=(.34, .016), a0=(.28, .019)).items(): r["t"][n] = lee(img, q0, [[.01, .942 + d - m, u, .942 + d + m] for d in PASOS])
        # Lo que contrasta cada fila: ¿se puede saber dónde está el texto sin leer?
        z = cv2.warpPerspective(img, cv2.getPerspectiveTransform(np.asarray(q0, np.float32), np.array([[-10, -870], [735, -870], [735, 170], [-10, 170]], np.float32)), (200, 190), flags=cv2.INTER_AREA); r["fila"] = np.abs(np.diff(cv2.cvtColor(z, cv2.COLOR_BGR2GRAY).astype(np.float32), axis=1)).mean(1).round(1).tolist()
        out.append(r)
    return out
if __name__ == "__main__":
    C, X, G, sets = catalogo(); random.seed(N.get("semilla", 7)); T = []; n = 0; NOM = {}
    for g in ("moderna en", "especial en", "moderna es"):
        for foto_ in ("foto grande", "vídeo"):
            for _ in range(N["texto"]):
                with cf.ThreadPoolExecutor(6) as ex: pares = [z for z in ex.map(baja, random.sample(G[g], 9)) if z[1]]
                NOM.update({i: g for i, _ in pares}); T.append((n, foto_, pares)); n += 1
    di("fotos", len(T))
    with mp.get_context("spawn").Pool(4, prepara) as pool: R = [x for l in pool.imap(uno, T) for x in l]
    json.dump(dict(R=R, C={i: [C[i]["set_code"], C[i]["collector_number"], C[i]["name"], X[i]["d"], g] for i, g in NOM.items()}), gzip.open(f"{OUT}/texto.json.gz", "wt"), ensure_ascii=False); di("FIN", len(R))
