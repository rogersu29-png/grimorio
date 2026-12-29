# Juega partidas de verdad en la pantalla, en PC y en móvil. Antes: npx vite build -c vite.juego.config.ts
import os, sys
from playwright.sync_api import sync_playwright
URL = "file://" + os.path.abspath("dist-juego/index.html")
SAL = "pruebas/salida"; os.makedirs(SAL, exist_ok=True)
n = 0
def ok(que, a, b=True):
    global n; n += 1
    assert a == b, f"{que}: {a!r} en vez de {b!r}"
def abrir(br, vp, semilla, opciones="{}", **k):
    c = br.new_context(reduced_motion="reduce", **vp, **k); g = c.new_page(); g.fallos = []
    g.on("pageerror", lambda e: g.fallos.append(str(e))); g.on("console", lambda m: g.fallos.append(m.text) if m.type == "error" else None)
    g.add_init_script(f"localStorage.setItem('grimorio_partida', JSON.stringify({opciones}))")
    g.goto(f"{URL}#semilla={semilla}"); g.get_by_role("button", name="Empezar partida").click(); return g
boton = lambda g: g.locator(".m-actions>.m-brass")
def libre(g, ms=15000):
    g.wait_for_function("()=>document.querySelector('.m-end,.m-lesson,.m-opening')||(!document.querySelector('.m-table.busy')&&(!document.querySelector('.m-actions>.m-brass').disabled||/^Descartar/.test(document.querySelector('.m-actions>.m-brass').innerText)))", timeout=ms)
def cabe(g, que):
    """Nada se sale de la pantalla ni tapa los botones."""
    fuera = g.evaluate("""()=>{const W=innerWidth,H=innerHeight,o=[];for(const e of document.querySelectorAll('.m-slot,.m-actions button,.m-pile,.m-rival,.m-me,.m-spine')){const r=e.getBoundingClientRect();if(r.left<-1||r.top<-1||r.right>W+1||r.bottom>H+1)o.push(e.className+' '+[r.left,r.top,r.right,r.bottom].map(Math.round))}
      const b=document.querySelector('.m-spine').getBoundingClientRect();for(const e of document.querySelectorAll('.m-slot')){const r=e.getBoundingClientRect();if(r.top<b.bottom-1&&r.bottom>b.top+1)o.push('sobre la frase '+e.ariaLabel)}return o}""")
    ok(f"cabe todo ({que})", fuera, [])
def turno(g):
    """Una decisión con lo que ofrece la pantalla. Devuelve False al acabar."""
    libre(g)
    if g.locator(".m-lesson").count(): g.locator(".m-lesson .m-brass").click(); return True
    if g.locator(".m-end").count(): return False
    if g.locator(".m-opening").count(): g.locator(".m-opening .m-brass").click(); return True
    t = boton(g).inner_text(); lista = g.locator(".m-inhand.ready")
    if t.startswith("Descartar"):
        faltan = int(t.split()[-1])
        for i in range(faltan): g.locator(".m-inhand:not(.marked)").first.click(position={"x": 12, "y": 60}, force=True)
        ok("descartar", boton(g).inner_text(), f"Descartar {faltan} de {faltan}")
    elif t == "Terminar turno" and lista.count():
        lista.first.focus(); g.keyboard.press("Enter"); g.wait_for_timeout(60)
        if g.locator(".m-table:not(.busy)").count() and boton(g).inner_text() == "Cancelar":
            meta = g.locator(".s1 .m-slot.target"); (meta.first if meta.count() else g.locator(".m-rival.target, .s0 .m-slot.target").first).click()
        return True
    elif t == "Terminar turno" and g.locator(".m-actions .wide").count(): g.locator(".m-actions .wide").click(); ok("eliges atacantes", boton(g).inner_text().startswith("Atacar con"))
    elif t == "No bloquear" and g.locator(".s0 .m-slot.ready").count():
        g.locator(".s0 .m-slot.ready").first.click(); g.locator(".s1 .m-slot.fighting").first.click(); g.wait_for_timeout(40)
        if g.locator(".m-hint").count() == 0: ok("bloqueo puesto", boton(g).inner_text(), "Confirmar bloqueo")
    boton(g).click(); return True

PC, MOVIL = dict(viewport=dict(width=1440, height=900)), dict(viewport=dict(width=390, height=844), device_scale_factor=2, is_mobile=True, has_touch=True)
with sync_playwright() as p:
    br = p.chromium.launch()
    # --- arrastrar, deshacer y flecha
    g = abrir(br, PC, 11, "{deck:'forja',first:'me',guide:false,autoDraw:true}")
    libre(g); g.locator(".m-opening .m-brass").click(); libre(g)
    ok("siete cartas", g.locator(".m-inhand").count(), 7)
    def arrastra(sel, x, y, suelta=True):
        b = g.locator(sel).first.bounding_box(); g.mouse.move(b["x"] + 20, b["y"] + 60); g.mouse.down(); g.mouse.move(b["x"] + 40, b["y"] - 40, steps=4); g.mouse.move(x, y, steps=8)
        if suelta: g.mouse.up(); g.wait_for_timeout(80)
    arrastra(".m-inhand[aria-label^='Montaña']", 500, 850); ok("soltarla en la mano no la juega", g.locator(".m-inhand").count(), 7)
    arrastra(".m-inhand[aria-label^='Montaña']", 500, 520); libre(g)
    ok("la tierra baja a la mesa", (g.locator(".s0 .m-slot.low").count(), g.locator(".m-inhand").count()), (1, 6))
    g.get_by_role("button", name="Deshacer").click(); ok("deshacer", (g.locator(".s0 .m-slot").count(), g.locator(".m-inhand").count()), (0, 7))
    arrastra(".m-inhand[aria-label^='Montaña']", 500, 520); libre(g)
    arrastra(".m-inhand[aria-label^='Montaña']", 500, 520); ok("una tierra por turno", (g.locator(".s0 .m-slot.low").count(), "una tierra" in g.locator(".m-hint").inner_text()), (1, True))
    for _ in range(60):
        if g.locator(".m-inhand.ready[aria-label^='Descarga']").count() and boton(g).inner_text() == "Terminar turno": break
        libre(g)
        if g.locator(".m-inhand.ready[aria-label*='Tierra']").count(): arrastra(".m-inhand.ready[aria-label*='Tierra']", 500, 520)
        else: boton(g).click()
        g.wait_for_timeout(80)
    antes = int(g.locator(".m-rival .m-banner b").inner_text()); r = g.locator(".m-rival").bounding_box()
    arrastra(".m-inhand.ready[aria-label^='Descarga']", r["x"] + 80, r["y"] + 40, False)
    ok("sale la flecha", (g.locator(".m-arrow").get_attribute("d") or "").startswith("M")); ok("brilla el rival", g.locator(".m-rival.target").count(), 1); g.screenshot(path=f"{SAL}/juego-flecha.png")
    g.mouse.up(); libre(g); ok("tres de daño", int(g.locator(".m-rival .m-banner b").inner_text()), antes - 3)
    g.get_by_role("button", name="Historial").click(); ok("queda en el historial", "Juegas Descarga contra tu rival." in g.locator(".m-log").inner_text()); g.locator(".m-panel header button").click()
    g.get_by_role("button", name="Ajustes de la partida").click(); g.get_by_role("switch", name="Partida guiada").click(); ok("se enciende la guía", g.get_by_role("switch", name="Partida guiada").get_attribute("aria-checked"), "true")
    g.get_by_role("button", name="Rendirse").click(); g.locator(".m-end").wait_for(); ok("rendirse", g.locator(".m-end h2").inner_text(), "Ha ganado tu rival")
    g.get_by_role("button", name="Otra partida").click(); libre(g); ok("otra partida", g.locator(".m-opening").count(), 1); ok("sin fallos", g.fallos, []); g.context.close()
    # --- apagar la guía desde la explicación
    g = abrir(br, PC, 5, "{deck:'forja',first:'me',guide:true,autoDraw:true}")
    for _ in range(300):
        libre(g)
        if g.locator(".m-lesson").count(): break
        turno(g)
    ok("explica el combate", g.locator(".m-lesson p").count() > 0); g.wait_for_timeout(300); g.screenshot(path=f"{SAL}/juego-explica.png")
    g.get_by_role("button", name="No explicar más").click(); libre(g); ok("se apaga y se recuerda", g.evaluate("JSON.parse(localStorage.getItem('grimorio_partida')).guide"), False); g.context.close()
    # --- con los ajustes a mano abiertos, el rival sigue jugando
    g = abrir(br, PC, 12, "{deck:'bosque',first:'me',guide:false,autoDraw:true}"); libre(g); g.locator(".m-opening .m-brass").click(); libre(g)
    g.get_by_role("button", name="Ajustar a mano").click(); g.locator(".m-hands").wait_for(); boton(g).click(); g.wait_for_timeout(300)
    g.wait_for_function("()=>document.querySelectorAll('.m-table:not(.busy) .m-hands').length>0", timeout=20000); g.get_by_role("button", name="Historial").click(); ok("el rival ha jugado", "Tu rival juega" in g.locator(".m-log").inner_text()); g.locator(".m-panel header button").click()
    g.locator(".m-hands header button").click(); ok("se cierra", g.locator(".m-hands").count(), 0); ok("sin fallos", g.fallos, []); g.context.close()
    # --- partidas enteras
    finales = []
    for i, (vp, mazo) in enumerate([(PC, "bosque"), (MOVIL, "forja"), (MOVIL, "bosque"), (PC, "forja"), (dict(viewport=dict(width=1024, height=640)), "bosque"), (dict(viewport=dict(width=360, height=640), is_mobile=True, has_touch=True), "forja")]):
        g = abrir(br, vp, 100 + i, f"{{deck:'{mazo}',first:'{'me' if i % 2 else 'foe'}',guide:{'true' if i % 2 else 'false'},mat:'{['bordado', 'pizarra', 'madera', 'pano', 'pergamino', 'bordado'][i]}'}}")
        mas = 0
        for k in range(1500):
            if not turno(g): break
            hay = g.locator(".m-slot").count()
            if k % 4 == 0 and g.locator(".m-table:not(.busy)").count(): cabe(g, f"{vp['viewport']['width']}x{vp['viewport']['height']}, paso {k}")
            if hay > mas: mas = hay; g.screenshot(path=f"{SAL}/juego-{i}.png")
        ok(f"la partida {i} acaba", g.locator(".m-end").count(), 1); ok("sin fallos", g.fallos, []); finales.append(g.locator(".m-end h2").inner_text())
        g.context.close()
    br.close()
print(f"juego: {n} comprobaciones correctas. Finales: {finales}")
