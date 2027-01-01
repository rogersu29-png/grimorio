"""Junta lo aprendido por varias máquinas en una ronda: la media de sus pesos. Uso: junta.py NOMBRE RONDA CUANTAS [EJECUCIÓN]. Sin la última, la que está en marcha."""
import io, json, os, sys, time, urllib.request, zipfile, torch
NOM, R, K = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); SAL = os.environ.get("SAL", "sale"); os.makedirs(SAL, exist_ok=True); RUN = sys.argv[4] if len(sys.argv) > 4 else os.environ["GITHUB_RUN_ID"]; B = f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}/actions"; H = {"Authorization": "Bearer " + os.environ["GITHUB_TOKEN"], "Accept": "application/vnd.github+json"}
class SinClave(urllib.request.HTTPRedirectHandler):  # la descarga va a otro sitio, que no acepta la clave de GitHub
    def redirect_request(s, *a): r = super().redirect_request(*a); r.headers.pop("Authorization", None); return r
ab = urllib.request.build_opener(SinClave)
def pide(u, n=6):
    for k in range(n):
        try: return ab.open(urllib.request.Request(u, headers=H), timeout=120).read()
        except Exception as e:
            if k == n - 1: raise
            time.sleep(4 * (k + 1))
t = time.time(); ya = 0
while True:
    l = [a for a in json.loads(pide(f"{B}/runs/{RUN}/artifacts?per_page=100&page=1"))["artifacts"]]; n = json.loads(pide(f"{B}/runs/{RUN}/artifacts?per_page=1"))["total_count"]
    for p in range(2, (n - 1) // 100 + 2): l += json.loads(pide(f"{B}/runs/{RUN}/artifacts?per_page=100&page={p}"))["artifacts"]
    l = {a["name"]: a for a in l if a["name"].startswith(f"{NOM}-{R}-")}
    # Si alguna máquina se queda atrás, no se la espera más de cinco minutos.
    if len(l) >= K or (len(l) >= max(1, K - 2) and time.time() - t > 300) or time.time() - t > 900: break
    time.sleep(8)
S = None; P = []
for a in l.values():
    z = torch.load(io.BytesIO(zipfile.ZipFile(io.BytesIO(pide(a["archive_download_url"]))).read("peso.pt"))); P.append(z["n"])
    def suma(x, y): return {k: (suma(x[k], v) if isinstance(v, dict) else x[k] + v.double() if torch.is_tensor(v) else x[k] + v) for k, v in y.items()}
    def doble(y): return {k: (doble(v) if isinstance(v, dict) else v.double() if torch.is_tensor(v) else v) for k, v in y.items()}
    S = doble(z) if S is None else suma(S, z); tipo = z
def media(s, y): return {k: (media(s[k], v) if isinstance(v, dict) else (s[k] / len(P)).to(torch.float32 if v.is_floating_point() else v.dtype) if torch.is_tensor(v) else s[k]) for k, v in y.items()}
torch.save(media(S, tipo), f"{SAL}/media.pt"); print("ronda", R, "juntas", len(P), "pasos", P, round(time.time() - t), "s", flush=True)
