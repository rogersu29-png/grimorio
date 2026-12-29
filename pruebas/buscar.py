# Buscar: una o dos letras, lo tuyo al momento, sin conexión y sin que una respuesta vieja pise a la nueva.
from comun import *
import unicodedata
B='http://localhost:4173/#/'; CLAVE='sb-tqtzesrqrrsszcpwszkg-auth-token'; base=con_once(api19)
plano=lambda t:unicodedata.normalize('NFD',t).encode('ascii','ignore').decode().lower()
with sync_playwright() as pw:
    b=pw.chromium.launch(**NAVEGADOR); mal=[0,0]; M={'v':'ok'}; PED=[]; guardadas=[]
    def ok(n,v,x=''): mal[0 if v else 1]+=1; print('    bien' if v else '    MAL:',n,'' if v else x)
    def red(r):
        p=urlparse(r.request.url).path
        if r.request.method=='OPTIONS': return r.fulfill(status=200,headers=H)
        if M['v']=='off': return r.abort('internetdisconnected')
        if p.endswith('/search_cards') or p.endswith('/search_deck_cards'):
            q=parse_qs(urlparse(r.request.url).query)['q'][0]; PED.append(q)
            if M['v']=='cuelga': guardadas.append(r); return None
        return base(r)
    llenar(12); dos(); sigo(); c=b.new_context(viewport=dict(width=390,height=844),service_workers='block',has_touch=True,timezone_id='Europe/Madrid',locale='es-ES'); g=c.new_page(); c.route('**/*supabase.co/**',red); c.route('**/*.scryfall.io/**',img3); errs=[]; g.on('pageerror',lambda e:errs.append(str(e)[:160]))
    g.goto(B); g.evaluate("([k,s])=>localStorage.setItem(k,JSON.stringify(s))",[CLAVE,sess]); g.reload(); g.wait_for_selector('.movers li'); g.wait_for_timeout(2000)
    ve=lambda:re.sub(r'\s+',' ',g.evaluate("document.body.innerText")).replace('\xa0',' '); filas=lambda:g.locator('.market-row').count(); caja=g.locator('input[type=search], main input').first
    mia=cards[next(i['card_id'] for i in items if len(cards[i['card_id']]['name'])>5)]; dos_letras=plano(mia['name'])[:2]
    print('1. Mercado con pocas letras'); g.goto(B+'mercado'); g.wait_for_selector('main input'); caja=g.locator('main input').first
    caja.fill(dos_letras[0]); g.wait_for_timeout(900); ok('con una letra ya salen cartas',filas()>0,ve()[:200]); ok('explica el límite','Las más jugadas que empiezan por' in ve() and 'Escribe más para verlas todas' in ve(),ve()[:300])
    caja.fill(dos_letras); g.wait_for_timeout(900); ok('con dos, también',filas()>0 and PED[-1]==dos_letras,PED[-3:]); n=[plano(t) for t in g.locator('.market-row .line-clamp-2').all_inner_texts()]; ok('todas tienen una palabra que empieza así (en español o en inglés)',all(any(re.search(r'(^|[^a-z0-9])'+dos_letras,plano(x['name']+' '+(x['name_es'] or ''))) for x in cards.values() if plano(x['name']) in t or plano(x['name_es'] or '~') in t) for t in n),n[:5])
    caja.fill(plano(mia['name'])[:3]); g.wait_for_timeout(900); ok('con tres letras, lo mismo',filas()>0 and 'Las más jugadas que empiezan por' in ve(),ve()[:300])
    caja.fill(next(plano(x['name'])[k:k+3] for x in cards.values() for k in range(1,len(x['name'])-3) if re.fullmatch('[a-z]{3}',plano(x['name'])[k:k+3]) and not any(re.search(r'(^|[^a-z0-9])'+plano(x['name'])[k:k+3],plano(y['name']+' '+(y['name_es'] or ''))) for y in cards.values()))); g.wait_for_timeout(900); ok('si ninguna empieza por esas tres, salen las que las llevan dentro y no se dice otra cosa',filas()>0 and 'Las más jugadas' not in ve() and 'versi' in ve(),ve()[:300])
    caja.fill(mia['name']); g.wait_for_timeout(900); ok('con el nombre entero sale la carta y no el aviso de pocas letras',filas()>0 and 'Las más jugadas' not in ve())
    print('2. Lo tuyo, al momento'); caja.fill(''); g.wait_for_timeout(500); M['v']='cuelga'; t=time.time(); caja.fill(dos_letras); g.wait_for_selector('.market-row',timeout=1000); ok(f'sale antes de que conteste el servidor ({round((time.time()-t)*1000)} ms)',time.time()-t<.6 and 'Buscando ofertas' in ve(),ve()[:300]); ok('y dice cuántas tienes','Tienes' in ve())
    print('3. Escribir deprisa'); g.wait_for_timeout(500); caja.fill(mia['name'][:4]); g.wait_for_timeout(500); M['v']='ok'; caja.fill(mia['name']); g.wait_for_timeout(900); antes=g.locator('.market-row').all_inner_texts()
    for r in guardadas:
        try: base(r)
        except Exception: pass
    g.wait_for_timeout(600); ok('una respuesta vieja que llega tarde no pisa a la nueva',len(antes)>0 and g.locator('.market-row').all_inner_texts()==antes,(len(antes),filas()))
    print('4. Sin conexión'); caja.fill(''); g.wait_for_timeout(500); M['v']='off'; c.set_offline(True); caja.fill(dos_letras); g.wait_for_timeout(1200); ok('se encuentran las tuyas',filas()>0,ve()[:200]); ok('y dice que las ofertas no están','Ofertas no disponibles' in ve(),ve()[:400]); M['v']='ok'; c.set_offline(False); g.wait_for_timeout(1500)
    print('5. Añadir a un mazo'); g.goto(B+'mazos/'+decks[0]['id']); g.wait_for_selector('main button:has-text("Añadir cartas")'); g.click('main button:has-text("Añadir cartas")'); g.wait_for_selector('[role=dialog] input'); g.wait_for_timeout(500); e=g.locator('[role=dialog] input').first; ok('pide el nombre sin exigir tres letras','tres letras' not in g.locator('[role=dialog]').inner_text()); e.fill(dos_letras); g.wait_for_timeout(1200); ok('con dos letras salen cartas y se explica',g.locator('.add-row').count()>0 and 'Las más jugadas que empiezan por' in g.locator('[role=dialog]').inner_text(),g.locator('[role=dialog]').inner_text()[:200])
    ok('sin errores',not errs,errs); print('bien',mal[0],'mal',mal[1])
fin(mal[1])
