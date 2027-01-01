"""Escribe el archivo de Actions para entrenar una red entre varias máquinas: cada ronda entrenan por su cuenta y luego se hace la media.
Uso: flujo.py nombre programa máquinas rondas minutos [desde [ejecución ronda]]. «desde»: seguir con lo aprendido, con la velocidad de ese punto del recorrido.
Lo aprendido se toma de la rama datos-temporales o, si se dice, de esa ronda de otra ejecución."""
import sys
NOM, PRO, K, R, MIN = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]; DESDE = sys.argv[6] if len(sys.argv) > 6 else "0"; DE = sys.argv[7:9]
PREP = """      - uses: actions/checkout@v4
        with: { persist-credentials: false }
      - uses: actions/checkout@v4
        with: { persist-credentials: false, ref: escaner-datos, path: indice }
      - uses: actions/setup-python@v5
        with: { python-version: "3.12" }
      - run: pip install -q torch torchvision --index-url https://download.pytorch.org/whl/cpu && pip install -q timm opencv-python-headless numpy onnx onnxruntime
      - uses: actions/cache/restore@v4
        with: { path: datos, key: "cartas-${{ hashFiles('entreno/datos.py') }}", fail-on-cache-miss: true }
"""
s = f"""# Lo escribe entreno/flujo.py
name: Entrenar {NOM} (temporal)
on:
  push:
    branches: [importar-historial]
    paths: [entreno/orden-{NOM}.json]
permissions:
  contents: write
  actions: read
env:
  GITHUB_TOKEN: ${{{{ github.token }}}}
  HILOS: 3
  DESDE: {DESDE}
jobs:
  entrenar:
    strategy:
      fail-fast: false
      matrix: {{ w: {list(range(K))} }}
    runs-on: ubuntu-latest
    timeout-minutes: 350
    steps:
{PREP}"""
if DE: s += f"""      - name: Partir de lo aprendido
        run: python entreno/junta.py {NOM} {DE[1]} {K} {DE[0]}
"""
elif DESDE != "0": s += f"""      - name: Partir de lo aprendido
        run: |
          git clone -q --depth 1 -b datos-temporales "https://x-access-token:${{{{ github.token }}}}@github.com/${{{{ github.repository }}}}.git" antes
          mkdir -p sale && cp antes/{NOM}/media.pt sale/ && rm -rf antes
"""
for r in range(1, R + 1):
    s += f"""      - name: Ronda {r}
        run: python entreno/{PRO}.py entrena {r} {R} {MIN} ${{{{ matrix.w }}}}
      - uses: actions/upload-artifact@v4
        with: {{ name: "{NOM}-{r}-${{{{ matrix.w }}}}", path: sale/peso.pt, retention-days: 1, compression-level: 0 }}
      - name: Juntar {r}
        run: python entreno/junta.py {NOM} {r} {K}
"""
    if r in (1, R // 3, 2 * R // 3, R): s += f"""      - name: Comprobar {r}
        if: matrix.w == 0
        run: python entreno/{PRO}.py prueba
"""
    if r in (R // 3, 2 * R // 3, R): s += f"""      - name: Guardar {r}
        if: matrix.w == 0
        run: |
          python entreno/{PRO}.py exporta
          rm -rf fuera
          git clone -q --depth 1 -b datos-temporales "https://x-access-token:${{{{ github.token }}}}@github.com/${{{{ github.repository }}}}.git" fuera
          mkdir -p fuera/{NOM} && cp sale/*.onnx fuera/{NOM}/
          python -c "import torch; torch.save({{k: ({{a: (b.half() if b.is_floating_point() else b) for a, b in v.items()}} if isinstance(v, dict) else v.half() if torch.is_tensor(v) else v) for k, v in torch.load('sale/media.pt').items()}}, 'fuera/{NOM}/media.pt')"
          cd fuera && git config user.name "github-actions[bot]" && git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add -A && git commit -qm "{NOM}, ronda {r} (temporal)" && (git push -q origin datos-temporales || (git pull -q --rebase origin datos-temporales && git push -q origin datos-temporales))
"""
open(f".github/workflows/{NOM}.yml", "w").write(s)
