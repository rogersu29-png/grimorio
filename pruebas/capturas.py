# Capturas para revisar el diseño, con datos e ilustraciones inventados. Uso: npx vite preview --port 4180 & y luego python3 pruebas/capturas.py CARPETA
from comun import *
import sys
B='http://localhost:4180/#/'; CLAVE='sb-tqtzesrqrrsszcpwszkg-auth-token'; D_=sys.argv[1]; os.makedirs(D_,exist_ok=True)
llenar(24); dos(); sigo(); DIAS[0]=40
P=[('portal','portal','.movers li'),('coleccion','coleccion','.started'),('cartas','coleccion/cartas','.card,.copies'),('mazos','coleccion/mazos','.deck'),('mercado','mercado/siguiendo','.market-row'),('ajustes','ajustes','.sync')]
with sync_playwright() as pw:
    b=pw.chromium.launch(**NAVEGADOR)
    for tema in ('pizarra','claro'):
        for n,w,h in (('movil',390,844),('pc',1440,900)):
            c=b.new_context(viewport=dict(width=w,height=h),service_workers='block',device_scale_factor=2 if n=='movil' else 1,has_touch=n=='movil',timezone_id='Europe/Madrid',locale='es-ES'); g=c.new_page(); g.route('**/*supabase.co/**',con_once(api19)); g.route('**/*.scryfall.io/**',img3)
            g.goto(B); g.evaluate("([k,s,t])=>{localStorage.setItem(k,JSON.stringify(s)); if(t!=='pizarra') localStorage.setItem('grimorio_ui_prefs_v2',JSON.stringify({theme:t}))}",[CLAVE,sess,tema]); g.reload(); g.wait_for_selector('.movers li'); g.wait_for_timeout(2500)
            for k,p,s in P: g.goto(B+p); g.wait_for_selector(s); g.wait_for_timeout(800); g.screenshot(path=f'{D_}/{tema}-{n}-{k}.jpg',type='jpeg',quality=82)
            g.goto(B+'coleccion/cartas'); g.wait_for_selector('main button[aria-label^="Añadir una copia"]'); c.set_offline(True)
            for i in range(3): g.locator('main button[aria-label^="Añadir una copia"]').nth(i).click()
            g.wait_for_timeout(700); g.screenshot(path=f'{D_}/{tema}-{n}-sin-conexion.jpg',type='jpeg',quality=82); c.close()
