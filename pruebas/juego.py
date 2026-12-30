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
# Los pasos automáticos pueden cambiar el botón entre mirar y pulsar: se pulsa dentro de la página.
pulsa = lambda g: g.evaluate("()=>{const b=document.querySelector('.m-actions>.m-brass');if(!document.querySelector('.m-veil')&&!b.disabled)b.click()}")
def libre(g, ms=15000):
    g.wait_for_function("()=>document.querySelector('.m-end,.m-lesson,.m-opening')||(!document.querySelector('.m-table.busy')&&(!document.querySelector('.m-actions>.m-brass').disabled||/^Descartar|^Elige objetivo/.test(document.querySelector('.m-actions>.m-brass').innerText)))", timeout=ms)
def cabe(g, que):
    """Nada se sale de la pantalla ni tapa los botones."""
    mide = lambda: g.evaluate("""()=>{const W=innerWidth,H=innerHeight,o=[];for(const e of document.querySelectorAll('.m-box:not(.worn)>.m-slot,.m-stack .m-item,.m-actions button,.m-pile,.m-rival,.m-me,.m-spine')){const r=e.getBoundingClientRect();if(r.left<-1||r.top<-1||r.right>W+1||r.bottom>H+1)o.push(e.className+' '+[r.left,r.top,r.right,r.bottom].map(Math.round))}
      const b=document.querySelector('.m-spine').getBoundingClientRect();for(const e of document.querySelectorAll('.m-box:not(.worn)>.m-slot')){const r=e.getBoundingClientRect();if(r.top<b.bottom-1&&r.bottom>b.top+1)o.push('sobre la frase '+e.ariaLabel)}return o}""")
    fuera = mide()
    # Una carta que recibe un golpe tiembla un momento: se vuelve a mirar cuando se para.
    if fuera: g.wait_for_timeout(450); fuera = mide()
    ok(f"cabe todo ({que})", fuera, [])
def turno(g):
    """Una decisión con lo que ofrece la pantalla. Devuelve False al acabar."""
    libre(g)
    if g.locator(".m-lesson").count(): g.locator(".m-lesson .m-brass").click(); return True
    if g.locator(".m-end").count(): return False
    if g.locator(".m-opening").count(): g.locator(".m-opening .m-brass").click(); return True
    t = boton(g).inner_text(); lista = g.locator(".m-inhand.ready")
    if t == "Elige objetivo": g.evaluate("()=>(document.querySelector('.s1 .m-slot.target,.m-rival.target')||document.querySelector('.target'))?.click()"); return True
    if t.startswith("Descartar"):
        faltan = int(t.split()[-1])
        for i in range(faltan): g.locator(".m-inhand:not(.marked)").first.click(position={"x": 12, "y": 60}, force=True)
        ok("descartar", boton(g).inner_text(), f"Descartar {faltan} de {faltan}")
    elif t == "Terminar turno" and lista.count():
        lista.first.focus(); g.keyboard.press("Enter"); g.wait_for_timeout(60)
        if g.locator(".m-table:not(.busy)").count() and boton(g).inner_text() == "Cancelar":
            # Lo que ayuda va a lo propio; lo demás, al rival.
            g.evaluate("()=>{const q=s=>document.querySelector(s),b=/Brote|Alas/.test(q('.m-inhand.held')?.ariaLabel||'');(b&&q('.s0 .m-slot.target')||q('.s1 .m-slot.target')||q('.m-rival.target')||q('.s0 .m-slot.target')||q('.m-actions>.m-brass')).click()}")
        return True
    elif t == "Terminar turno" and g.locator(".m-use").count() and g.locator(".m-use").first.is_visible():
        g.locator(".m-use").first.click(); g.wait_for_timeout(60)
        if g.locator(".m-menu").count(): g.locator(".m-menu button:enabled").first.click(); g.wait_for_timeout(60)
        if g.locator(".m-table:not(.busy)").count() and boton(g).inner_text() == "Cancelar": g.evaluate("()=>(document.querySelector('.m-rival.target')||document.querySelector('.target')).click()")
        return True
    elif t == "Terminar turno" and g.locator(".m-actions .wide").count(): g.locator(".m-actions .wide").click(); ok("eliges atacantes", boton(g).inner_text().startswith("Atacar con"))
    elif t == "No bloquear" and g.locator(".s0 .m-slot.ready").count():
        g.locator(".s0 .m-slot.ready").first.click(); g.locator(".s1 .m-slot.fighting").first.click(); g.wait_for_timeout(40)
        if g.locator(".m-hint").count() == 0: ok("bloqueo puesto", boton(g).inner_text(), "Confirmar bloqueo")
    pulsa(g); return True
def hasta(g, que, cond, veces=500):
    """Juega hasta que se cumple algo en la pantalla."""
    for _ in range(veces):
        libre(g)
        if g.evaluate(cond): return
        if not turno(g): break
    raise AssertionError(f"no se ha llegado a: {que}")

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
    g.get_by_role("button", name="Historial").click(); ok("queda en el historial", "Juegas Descarga y eliges a tu rival." in g.locator(".m-log").inner_text()); g.locator(".m-panel header button").click()
    g.get_by_role("button", name="Ajustes de la partida").click(); g.get_by_role("switch", name="Partida guiada").click(); ok("se enciende la guía", g.get_by_role("switch", name="Partida guiada").get_attribute("aria-checked"), "true")
    g.get_by_role("button", name="Rendirse").click(); g.locator(".m-end").wait_for(); ok("rendirse", g.locator(".m-end h2").inner_text(), "Ha ganado tu rival")
    g.get_by_role("button", name="Otra partida").click(); libre(g); ok("otra partida", g.locator(".m-opening").count(), 1); ok("sin fallos", g.fallos, []); g.context.close()
    # --- atacar arrastrando, tierras que se van a gastar y deshacer con el teclado
    g = abrir(br, PC, 41, "{deck:'forja',first:'me',guide:false,v:2,autoDraw:true}")
    def ve(e, dx, dy, a=None):
        b = e.bounding_box(); x, y = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2; g.mouse.move(x, y); g.mouse.down(); g.mouse.move(x + dx / 2 + 5, y + dy / 2, steps=4)
        if a: c = a.bounding_box(); g.mouse.move(c["x"] + c["width"] / 2, c["y"] + c["height"] / 2, steps=6)
        else: g.mouse.move(x + dx, y + dy, steps=6)
        g.mouse.up(); g.wait_for_timeout(60)
    hasta(g, "carta de dos de maná que se puede pagar", "()=>document.querySelector('.m-actions>.m-brass').innerText=='Terminar turno'&&document.querySelectorAll('.s0 .m-pack .m-slot:not(.tapped)').length>1&&!!document.querySelector('.m-inhand.ready[aria-label*=Criatura]')&&!document.querySelector('.m-inhand.ready[aria-label*=Tierra]')")
    carta = g.locator(".m-inhand.ready[aria-label*='Criatura']").first; g.mouse.move(5, 5); ok("sin señalar nada no se marca ninguna tierra", g.locator(".paying").count(), 0)
    carta.hover(position={"x": 15, "y": 40}); ok("se ven las tierras que se van a girar", g.locator(".s0 .m-pack .paying").count() > 0)
    g.mouse.move(5, 5); antes, mesa = g.locator(".m-inhand").count(), g.locator(".s0 .m-unit").count(); suelta = g.locator(".s0 .m-pack .m-slot:not(.tapped)").last; cual = suelta.get_attribute("data-card"); suelta.click(); ok("tierra elegida para pagar", g.locator(".prefer").count(), 1)
    ve(carta, -100, -400); libre(g); ok("se juega y gasta la elegida", (g.locator(".m-inhand").count(), "tapped" in g.locator(f"[data-card='{cual}']").get_attribute("class")), (antes - 1, True))
    g.keyboard.press("z"); g.wait_for_timeout(80); ok("Z deshace", (g.locator(".m-inhand").count(), g.locator(".s0 .m-unit").count()), (antes, mesa))
    hasta(g, "criatura que puede atacar", "()=>document.querySelector('.m-actions>.m-brass').innerText=='Terminar turno'&&!document.querySelector('.m-inhand.ready')&&!!document.querySelector('.s0 .m-unit .ready')")
    atacante = g.locator(".s0 .m-unit .m-slot.ready").first; ve(atacante, 0, -160); ok("arrastrar hacia delante ataca", boton(g).inner_text(), "Atacar con 1")
    ve(g.locator(".s0 .m-slot.fighting").first, 0, 120); ok("y hacia atrás se arrepiente", boton(g).inner_text(), "Terminar turno")
    g.keyboard.press("a"); ok("A ataca con todas", boton(g).inner_text().startswith("Atacar con")); g.keyboard.press("Escape"); ok("Esc lo quita", boton(g).inner_text(), "Terminar turno")
    turno_ = g.evaluate("()=>document.querySelector('.m-me li[aria-current]').innerText"); g.keyboard.press("Space"); g.wait_for_timeout(150); ok("Espacio es el botón dorado", boton(g).inner_text() != "Terminar turno"); ok("sin fallos", g.fallos, []); g.context.close()
    # --- bloquear arrastrando, calavera y vidas que se perderían
    g = abrir(br, PC, 52, "{deck:'bosque',first:'foe',guide:true,v:2}")
    hasta(g, "un ataque que se puede bloquear", "()=>document.querySelector('.m-actions>.m-brass').innerText=='No bloquear'&&!!document.querySelector('.s0 .m-slot.ready')")
    ok("dice cuánto se pierde", (g.locator(".s0 , .m-me .m-banner em").last.count() and g.locator(".m-me .m-banner em").count(), "Sin bloquear pierdes" in g.locator(".m-spine b").inner_text()), (1, True)); g.screenshot(path=f"{SAL}/juego-bloqueo.png")
    ve(g.locator(".s0 .m-slot.ready").first, 0, -100, g.locator(".s1 .m-slot.fighting").first)
    if not g.locator(".m-hint").count(): ok("bloqueo arrastrando", (boton(g).inner_text(), g.locator(".m-link").count()), ("Confirmar bloqueo", 1)); g.locator(".s0 .m-slot.paired").first.click(); ok("tocarla lo quita", boton(g).inner_text(), "No bloquear")
    ok("sin fallos", g.fallos, []); g.context.close()
    # --- contestar: anular lo que juega el rival, y pasar todo
    g = abrir(br, PC, 61, "{deck:'marea',first:'foe',guide:true,v:2}")
    def tierra():
        """Solo juega tierras y pasa, para llegar con maná libre al turno del rival."""
        libre(g)
        if g.locator(".m-lesson").count(): g.locator(".m-lesson .m-brass").click(); return
        if g.locator(".m-opening").count(): g.locator(".m-opening .m-brass").click(); return
        t = g.locator(".m-inhand.ready[aria-label*='Tierra']")
        if boton(g).inner_text() == "Terminar turno" and t.count(): t.first.focus(); g.keyboard.press("Enter"); return
        if boton(g).inner_text().startswith("Descartar"): turno(g); return
        pulsa(g)
    for _ in range(300):
        libre(g)
        if g.locator(".m-stack .theirs").count() and g.locator(".m-inhand.ready[aria-label^='Tachar']").count(): break
        tierra()
    g.wait_for_timeout(1500); ok("con algo que contestar, la partida espera", (boton(g).inner_text(), g.locator(".m-stack .m-item").count(), "Puedes contestar" in g.locator(".m-spine").inner_text()), ("Dejar pasar", 1, True)); g.screenshot(path=f"{SAL}/juego-contestar.png")
    nombre = g.locator(".m-stack .theirs .m-name").inner_text().split("\n")[0]; grave = int(g.locator("[data-pile=grave1] b").inner_text())
    ve(g.locator(".m-inhand.ready[aria-label^='Tachar']").first, 0, -100, g.locator(".m-stack .m-item").first); libre(g); g.wait_for_timeout(300)
    ok("anulada", (g.locator(f".s1 .m-slot[aria-label^='{nombre}']").count(), int(g.locator("[data-pile=grave1] b").inner_text())), (0, grave + 1))
    g.get_by_role("button", name="Historial").click(); ok("y contada", f"{nombre} queda anulada." in g.locator(".m-log").inner_text()); g.locator(".m-panel header button").click()
    # --- parar al final del turno del rival y control total
    g.get_by_role("button", name="Final").click(); ok("parada puesta", g.locator(".m-stop").get_attribute("aria-pressed"), "true")
    for _ in range(80):
        libre(g)
        if "acaba su turno" in g.locator(".m-spine b").inner_text(): break
        tierra()
    g.wait_for_timeout(700); ok("para al final del turno del rival", "acaba su turno" in g.locator(".m-spine b").inner_text()); g.locator(".m-stop").click()
    g.keyboard.press("Control"); ok("Ctrl: control total", g.locator(".m-full").count(), 1); g.locator(".m-full").click(); ok("se quita tocándolo", g.locator(".m-full").count(), 0); ok("sin fallos", g.fallos, []); g.context.close()
    # --- habilidad de una carta de la mesa
    g = abrir(br, MOVIL, 71, "{deck:'forja',first:'me',guide:false,v:2}")
    hasta(g, "una habilidad que se puede usar", "()=>!!document.querySelector('.m-use')&&!document.querySelector('.m-inhand.ready')&&document.querySelector('.m-actions>.m-brass').innerText=='Terminar turno'"); g.screenshot(path=f"{SAL}/juego-habilidad.png")
    v = int(g.locator(".m-rival .m-banner b").inner_text()); g.locator(".m-use").first.tap(); g.wait_for_timeout(80)
    if boton(g).inner_text() == "Cancelar" and g.locator(".m-rival.target").count(): g.locator(".m-rival").tap(position={"x": 60, "y": 30}); libre(g); g.wait_for_timeout(400); ok("hace su daño", int(g.locator(".m-rival .m-banner b").inner_text()), v - 1)
    ok("sin fallos", g.fallos, []); g.context.close()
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
    for i, (vp, mazo) in enumerate([(PC, "marea"), (MOVIL, "forja"), (MOVIL, "bosque"), (PC, "forja"), (dict(viewport=dict(width=1024, height=640)), "bosque"), (dict(viewport=dict(width=360, height=640), is_mobile=True, has_touch=True), "marea")]):
        g = abrir(br, vp, 100 + i, f"{{deck:'{mazo}',first:'{'me' if i % 2 else 'foe'}',guide:{'true' if i % 2 else 'false'},mat:'{['bordado', 'pizarra', 'madera', 'pano', 'pergamino', 'bordado'][i]}'}}")
        mas = 0
        for k in range(2500):
            if not turno(g): break
            hay = g.locator(".m-slot").count()
            if k % 4 == 0 and g.locator(".m-table:not(.busy)").count(): cabe(g, f"{vp['viewport']['width']}x{vp['viewport']['height']}, paso {k}")
            if hay > mas: mas = hay; g.screenshot(path=f"{SAL}/juego-{i}.png")
        ok(f"la partida {i} acaba", g.locator(".m-end").count(), 1); ok("sin fallos", g.fallos, []); finales.append(g.locator(".m-end h2").inner_text())
        g.context.close()
    br.close()
print(f"juego: {n} comprobaciones correctas. Finales: {finales}")
