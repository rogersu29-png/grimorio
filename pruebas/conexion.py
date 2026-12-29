# Conexión mala o sin conexión: abrir con lo guardado, renovar por detrás y no duplicar cambios.
from comun import *
B='http://localhost:4173/#/'; CLAVE='sb-tqtzesrqrrsszcpwszkg-auth-token'; base=con_once(api19)
with sync_playwright() as pw:
    b=pw.chromium.launch(**NAVEGADOR); mal=[0,0]
    def ok(n,v,x=''): mal[0 if v else 1]+=1; print('    bien' if v else '    MAL:',n,'' if v else x)
    M={'v':'ok','n':0}; TOK=[]; colgadas=[]
    def red(r):
        q=r.request; p=urlparse(q.url).path; m=M['v']
        if q.method=='OPTIONS': return r.fulfill(status=200,headers=H)
        if m.startswith('rompe:') and m[6:] in p: return r.fulfill(status=500,headers=H,json={'message':'canceling statement due to statement timeout'})
        if m=='off': return r.abort('internetdisconnected')
        if m=='colgada': colgadas.append(r); return None
        if '/auth/v1/token' in p:
            TOK.append('renueva')
            if m=='revocada': return r.fulfill(status=400,headers=H,json={'code':'refresh_token_not_found','error_code':'refresh_token_not_found','message':'Invalid Refresh Token: Refresh Token Not Found'})
            return r.fulfill(status=200,headers=H,json={**sess,'access_token':'NUEVA','expires_in':3600,'expires_at':int(time.time())+3600})
        if '/rest/' in p: TOK.append(q.headers.get('authorization','')[-12:])
        if m.startswith('pierde') and p.endswith('/apply_once'):
            # El cambio llega a la base, pero la respuesta no vuelve. «pierde:n» pierde las n primeras.
            falsa=Ruta(q); base(falsa); M['n']+=1
            if M['n']<=int(m[7:]): return r.abort('connectionreset')
            return r.fulfill(**falsa.out)
        if m=='sinleer' and q.method=='GET' and 'collection_items' in p: return r.abort('connectionreset')
        if m=='nollega' and p.endswith('/apply_once'): return r.abort('internetdisconnected')
        return base(r)
    def nueva(sw='allow',s=sess,entra=True):
        c=b.new_context(viewport=dict(width=390,height=844),service_workers=sw,has_touch=True,timezone_id='Europe/Madrid',locale='es-ES'); g=c.new_page(); c.route('**/*supabase.co/**',red); c.route('**/*.scryfall.io/**',img3); errs=[]; g.on('pageerror',lambda e:errs.append(str(e)[:160]))
        M.update(v='ok',n=0); g.goto(B); 
        if entra: g.evaluate("([k,s])=>localStorage.setItem(k,JSON.stringify(s))",[CLAVE,s]); g.reload(); g.wait_for_selector('.movers li'); g.wait_for_timeout(2600)
        return c,g,errs
    ve=lambda g:re.sub(r'\s+',' ',g.evaluate("document.body.innerText")).replace('\xa0',' ')
    def espera(g,js,ms): 
        t=time.time()
        try: g.wait_for_function(js,timeout=ms); return time.time()-t
        except Exception: return None
    caduca="k=>{const s=JSON.parse(localStorage.getItem(k));s.expires_at=Math.floor(Date.now()/1000)-60;localStorage.setItem(k,JSON.stringify(s))}"
    def reinicia(): llenar(12); dos(); sigo(); HECHO.clear(); TOK.clear()
    reinicia(); TOT=None
    print('1. Sin red, con la sesión vigente'); c,g,e=nueva(); g.reload(); g.wait_for_selector('.movers li'); g.goto(B+'expansiones/hob'); g.wait_for_selector('.card'); g.goto(B+'portal'); g.wait_for_timeout(800); g.reload(); g.wait_for_selector('.mine'); g.wait_for_timeout(2500); TOT=g.locator('.mine strong').first.inner_text()
    g.goto(B+'expansiones/hob'); g.wait_for_selector('.card'); g.wait_for_timeout(500)
    M['v']='off'; c.set_offline(True)
    for p,sel,t in (('portal','.mine',TOT),('coleccion','.started','The Hobbit'),('coleccion/cartas','.copies,.card','Colección'),('mazos','.deck','Thorin'),('simulacion','.simulation li','Thorin'),('expansiones/hob','.card','The Hobbit'),('mercado/siguiendo','.market-row','Tutor')):
        g.goto(B+p); g.reload(); s=espera(g,f"document.querySelector('{sel}')",6000); ok(f'{p} se ve ({s and round(s,1)} s)',s is not None and t.replace('\xa0',' ') in ve(g),ve(g)[:200])
    ok('avisa de que es lo guardado','Sin conexión. Ves lo guardado hoy a las' in ve(g),ve(g)[:200]); 
    print('2. Sin red y con la sesión caducada'); g.evaluate(caduca,CLAVE); g.goto(B+'portal'); g.reload(); s=espera(g,"document.querySelector('.mine') && !document.querySelector('#apertura')",8000); ok(f'abre en {s and round(s,1)} s y no pide la contraseña',s is not None and s<3 and g.locator('.login-card').count()==0,ve(g)[:200]); g.goto(B+'expansiones/hob'); s=espera(g,"document.querySelector('.card')",6000); ok(f'una expansión ya vista también ({s and round(s,1)} s)',s is not None and s<3); g.wait_for_timeout(33000); ok('a los 35 segundos sigue dentro',g.locator('.login-card').count()==0 and g.locator('.card').count()>0); ok('conserva la sesión',g.evaluate("k=>!!localStorage.getItem(k)",CLAVE))
    a=copy_=[dict(i) for i in items]; g.locator('main button[aria-label^="Añadir una copia"]').first.click(); g.wait_for_timeout(600); ok('añadir sin conexión lo dice y no lo da por hecho','Sin conexión' in ' '.join(g.locator('[data-sonner-toast]').all_inner_texts()) and items==a,g.locator('[data-sonner-toast]').all_inner_texts())
    print('3. Vuelve la red'); TOK.clear(); M['v']='ok'; items[0]['quantity']+=5; c.set_offline(False); s=espera(g,"!document.querySelector('.net')",15000); ok(f'se actualiza sola en {s and round(s,1)} s',s is not None); ok('renueva la sesión y pide con la nueva',TOK[:1]==['renueva'] or 'renueva' in TOK and any(t.endswith('NUEVA') for t in TOK),TOK[:5]); g.goto(B+'portal'); g.wait_for_timeout(500); ok('y enseña lo cambiado en otro dispositivo',g.locator('.mine strong').first.inner_text()!=TOT); ok('sin errores',not e,e); c.close()
    print('4. Red que no contesta'); reinicia(); c,g,e=nueva(); g.reload(); g.wait_for_timeout(2500); M['v']='colgada'; g.reload(); s=espera(g,"document.querySelector('.mine') && !document.querySelector('#apertura')",12000); ok(f'enseña lo guardado en {s and round(s,1)} s',s is not None and s<3); s=espera(g,"document.querySelector('.net')",8000); ok('y avisa de que va lenta','La conexión va lenta. Ves lo guardado' in ve(g),ve(g)[:160]); M['v']='ok'; items[0]['quantity']+=4; s=espera(g,"!document.querySelector('.net')",45000); ok(f'cuando contesta, se actualiza sola ({s and round(s)} s)',s is not None); c.close(); colgadas.clear()
    print('5. Primera vez con la red colgada'); c,g,e=nueva(entra=False); M['v']='colgada'; g.evaluate("([k,s])=>localStorage.setItem(k,JSON.stringify(s))",[CLAVE,sess]); g.reload(); s=espera(g,"!document.querySelector('#apertura')",9000); ok(f'no se queda en la portada ({s and round(s,1)} s)',s is not None and 'La conexión va lenta. Sigo intentándolo' in ve(g),ve(g)[:200]); c.close(); colgadas.clear()
    print('6. Se guarda y se pierde la respuesta'); reinicia(); c,g,e=nueva('block'); g.goto(B+'coleccion/cartas'); g.wait_for_selector('main button[aria-label^="Añadir una copia"]'); suma=lambda:sum(i['quantity'] for i in items); quien=g.locator('main button[aria-label^="Añadir una copia"]').first.get_attribute('aria-label').replace('Añadir una copia','').strip(); mas=g.locator(f'main button[aria-label$="{quien}"][aria-label^="Añadir"]').first; menos=g.locator(f'main button[aria-label$="{quien}"][aria-label^="Quitar"]').first; avisos=lambda:' '.join(g.locator('[data-sonner-toast]').all_inner_texts()); num=lambda:mas.evaluate("e=>+e.parentElement.innerText.replace(/\\D/g,'')")
    A,n0=suma(),num(); M.update(v='pierde:1',n=0); mas.click(); g.wait_for_timeout(2600); ok('una respuesta perdida: suma una, no dos',suma()==A+1 and num()==n0+1,(A,suma(),n0,num())); ok('sin asustar con un error',avisos()=='',avisos())
    M.update(v='pierde:2',n=0); menos.click(); g.wait_for_timeout(5000); ok('restar con dos perdidas: quita una',suma()==A and num()==n0,(A,suma(),num())); g.wait_for_timeout(1500)
    M.update(v='pierde:99',n=0); mas.click(); g.wait_for_timeout(2900); T1=avisos(); s=espera(g,"[...document.querySelectorAll('[data-sonner-toast]')].some(t=>t.innerText.includes('comprobaré'))",9000); ok('avisa de que va lenta y luego de que no lo sabe','conexión va lenta' in T1 and s is not None,(T1,avisos())); M['v']='ok'; g.wait_for_timeout(2500); ok('y al releer enseña lo que hay de verdad',suma()==A+1 and num()==n0+1,(A,suma(),num()))
    g.wait_for_timeout(4500); M['v']='sinleer'; mas.click(); s=espera(g,"[...document.querySelectorAll('[data-sonner-toast]')].some(t=>t.innerText.includes('Guardado. Lo verás'))",15000); ok('guardado sin poder releer: lo dice',s is not None,avisos()); M['v']='ok'; g.wait_for_timeout(17000); ok('y se pone al día sola',num()==n0+2 and suma()==A+2,(A,suma(),num()))
    g.wait_for_timeout(4500); M['v']='nollega'; mas.click(); g.wait_for_timeout(5200); M['v']='ok'; g.wait_for_timeout(2500); ok('si no llega a enviarse, no se inventa la copia',suma()==A+2 and num()==n0+2,(suma(),num()))
    for _ in range(6): mas.click()
    g.wait_for_timeout(2500); ok('seis toques seguidos son seis',suma()==A+8 and num()==n0+8,(suma(),num()))
    print('7. Mazos'); g.goto(B+'mazos'); g.wait_for_selector('.deck'); M.update(v='pierde:1',n=0); g.click('main button:has-text("Nuevo mazo")'); g.wait_for_selector('[role=dialog] input'); g.wait_for_timeout(400); g.fill('[role=dialog] input','Con mala red'); g.click('[role=dialog] button:has-text("Crear mazo")'); g.wait_for_selector('h1:has-text("Con mala red")',timeout=8000); ok('crear un mazo con la respuesta perdida crea uno',sum(d['name']=='Con mala red' for d in decks)==1,len(decks)); M['v']='ok'
    ok('sin errores',not e,e); c.close()
    print('8. Salir'); reinicia(); c,g,e=nueva(); g.reload(); g.wait_for_selector('.mine'); g.wait_for_timeout(2500); ok('hay datos guardados',g.evaluate("caches.open('guardado').then(c=>c.keys()).then(k=>k.length)")>=4); g.goto(B+'ajustes'); g.click('button:has-text("Cerrar sesión")'); g.wait_for_selector('.login-card'); g.wait_for_timeout(1800); ok('al cerrar sesión no queda nada en el dispositivo',g.evaluate("caches.has('guardado')")==False and g.evaluate("caches.has('datos')")==False and not g.evaluate("k=>localStorage.getItem(k)",CLAVE)); c.close()
    print('9. Sesión anulada de verdad'); c,g,e=nueva('block'); g.evaluate(caduca,CLAVE); M['v']='revocada'; g.reload(); s=espera(g,"document.querySelector('.login-card')",12000); ok(f'pide entrar ({s and round(s,1)} s)',s is not None); c.close()
    print('10. Averías del servidor'); reinicia()
    for m,p,t in (('sync_state','coleccion','The Hobbit'),('price_changes','portal','Tu colección'),('my_valuation','coleccion','The Hobbit'),('price_follows','portal','Tu colección'),('my_decks','portal','Tu colección')):
        c,g,e=nueva('block'); M['v']='rompe:'+m; g.goto(B+p); g.reload(); g.wait_for_timeout(1800); ok(f'si falla {m}, lo demás se ve',t in ve(g) and 'canceling' not in ve(g),ve(g)[:200]); c.close()
    print('bien',mal[0],'mal',mal[1])
fin(mal[1])
