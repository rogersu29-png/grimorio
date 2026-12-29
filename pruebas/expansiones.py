# Expansiones: nombres en español, buscar en los dos idiomas, lista larga por tramos y volver a una grande al momento.
from comun import *
B='http://localhost:4173/#/'; CLAVE='sb-tqtzesrqrrsszcpwszkg-auth-token'; base=con_once(api19); GRANDE=[]; PED=[]
FICHAS=[('Goblin','Token Creature — Goblin'),('Food // Elf Warrior','Token Artifact — Food // Token Creature — Elf Warrior'),('Angelo','Token Legendary Creature — Dog')]
for k in range(2300):
    c=hob[k%len(hob)]; n,t=FICHAS[k] if k<3 else (f"{c['name']} {k}",c['type_line'])
    GRANDE.append({**c,'id':'%08x-0000-4000-8000-000000000000'%(k+1),'set_code':'sld','collector_number':str(k+1),'sort_key':'%06d-'%(k+1),'is_base':True,'name':n,'type_line':t,'name_es':None if k<3 else c['name_es'],'id_es':None,'finishes':['nonfoil'],**({'oracle_id':None} if k<3 else {})})
for s in D['sets']:
    if s['code']=='sld': s['total']=s['total_base']=2300
cards.update({c['id']:c for c in GRANDE})
def red(r):
    q=r.request; p=urlparse(q.url).path; a={k:v[0] for k,v in parse_qs(urlparse(q.url).query).items()}
    if q.method=='GET' and p.endswith('/cards') and a.get('set_code')=='eq.sld':
        o=int(a.get('offset',0)); PED.append((time.time(),o)); return r.fulfill(status=200,headers=H,json=GRANDE[o:o+int(a.get('limit',1000))])
    return base(r)
with sync_playwright() as pw:
    b=pw.chromium.launch(**NAVEGADOR); mal=[0,0]
    def ok(n,v,x=''): mal[0 if v else 1]+=1; print('    bien' if v else '    MAL:',n,'' if v else x)
    llenar(20); dos(); sigo()
    for tam,modo in ((dict(width=390,height=844),'movil'),(dict(width=1280,height=860),'pc')):
        print(modo); PED.clear(); c=b.new_context(viewport=tam,service_workers='block',has_touch=modo=='movil',timezone_id='Europe/Madrid',locale='es-ES'); g=c.new_page(); c.route('**/*supabase.co/**',red); c.route('**/*scryfall.io/**',img3)
        errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); g.set_default_timeout(15000)
        g.goto(B); g.evaluate("([k,s])=>localStorage.setItem(k,JSON.stringify(s))",[CLAVE,sess]); g.reload(); g.wait_for_selector('.movers li')
        FILA='main a[href^="#/expansiones/"]'; filas=lambda:g.locator(FILA).count(); dentro=lambda s='main':re.sub(r'\s+',' ',g.locator(s).first.inner_text()).replace('\xa0',' '); caja=lambda:g.locator('main input').first
        def busca(t): caja().fill(t); g.wait_for_timeout(250); return [x for x in g.locator(FILA+' strong').all_inner_texts() if '%' not in x]
        g.goto(B+'expansiones'); g.wait_for_selector(FILA); g.wait_for_timeout(500)
        ok('los nombres salen en español','El Hobbit' in dentro() and 'Secretos de Strixhaven' in dentro() and 'The Hobbit' not in dentro(),dentro()[:300])
        n=filas(); ok('la lista empieza corta',n<130,n); g.screenshot(path=f'expansiones-{modo}.png')
        g.evaluate("window.scrollTo(0,document.body.scrollHeight)"); g.wait_for_timeout(500); ok('y se alarga al bajar',filas()>n,(n,filas()))
        for _ in range(12): g.evaluate("window.scrollTo(0,document.body.scrollHeight)"); g.wait_for_timeout(180)
        ok('hasta la primera de todas','Edición limitada Alfa' in dentro()); y=g.evaluate('scrollY'); k=filas()
        g.locator(FILA+'[href$="/lea"]').first.click(); g.wait_for_selector('h1:has-text("Edición limitada Alfa")'); g.go_back(); g.wait_for_selector(FILA); g.wait_for_timeout(300); ok('al volver, la misma altura',filas()==k and abs(g.evaluate('scrollY')-y)<60,(k,filas(),y,g.evaluate('scrollY')))
        g.evaluate("window.scrollTo(0,0)"); r=busca('forajidos'); ok('se busca en español',any('Forajidos de Cruce de Truenos'==x for x in r),r); ok('sus fichas también, en español','Fichas de Forajidos de Cruce de Truenos' in r,r)
        r=busca('thunder junction'); ok('y en inglés',any('Forajidos' in x for x in r),r); r=busca('otj'); ok('y por el código',r[:1]==['Forajidos de Cruce de Truenos'],r); r=busca('dinastia'); ok('sin tildes','Kamigawa: Dinastía de neón' in r,r)
        r=busca('horizontes'); ok('sin lo que no toca',r and all('Horizontes' in x for x in r),r[:5]); busca('')
        g.goto(B+'expansiones/sld'); g.wait_for_selector('.card'); g.wait_for_timeout(700); ok('una expansión de 2.300 cartas pide todo a la vez',[o for _,o in PED]==[0,1000,2000] and PED[-1][0]-PED[0][0]<.5,PED)
        ok('las fichas, por su tipo en español','Trasgo' in dentro() and 'Comida // Guerrero elfo' in dentro() and 'Angelo' in dentro(),dentro()[:600]); n=g.locator('.card').count(); ok('no pinta las 2.300 de golpe',n<=200,n); g.screenshot(path=f'dentro-{modo}.png')
        caja().fill('trasgo'); g.wait_for_timeout(300); ok('y se encuentran así',g.locator('.card').count()>=1 and 'Trasgo' in dentro()); g.screenshot(path=f'busca-{modo}.png')
        g.locator('.card:has-text("Trasgo") button, .card:has-text("Trasgo") a').first.click(); g.wait_for_selector('[role=dialog]'); g.wait_for_timeout(400); ok('la ficha dice el tipo en español','Ficha de criatura — Trasgo' in dentro('[role=dialog]') or 'Vigilancia' in dentro('[role=dialog]'),dentro('[role=dialog]')[:300]); g.keyboard.press('Escape'); g.wait_for_timeout(300)
        PED.clear(); g.goto(B+'expansiones'); g.wait_for_selector(FILA); g.goto(B+'expansiones/sld'); t=time.time(); g.wait_for_selector('.card'); ok('al abrirla otra vez no espera al servidor',not PED and time.time()-t<1.5,PED)
        for k,q in enumerate(('¿Qué me falta de El Hobbit?','¿Qué me falta de The Hobbit?','El Hobbit'),1):
            g.goto(B+'archivista'); g.wait_for_selector('textarea, main input'); g.locator('textarea, main input').last.fill(q); g.keyboard.press('Enter'); g.wait_for_timeout(900); r=dentro(); ok(f'el Archivista entiende «{q}»',r.count('cartas de El Hobbit (')==k,r[-300:])
        g.goto(B+'ajustes'); g.wait_for_selector('main select, main [role=combobox]'); s=g.locator('label:has-text("Idioma") select, select:has(option:text("Español cuando exista"))').first
        s.select_option('en'); g.goto(B+'expansiones'); g.wait_for_selector(FILA); g.wait_for_timeout(300); ok('con el idioma en inglés, en inglés','The Hobbit' in dentro() and 'El Hobbit' not in dentro()); r=busca('hobbit'); ok('y se busca igual','The Hobbit' in r,r)
        ok('sin desbordes',g.evaluate('document.documentElement.scrollWidth<=innerWidth')); ok('sin errores',not errs,errs); c.close()
    print('bien',mal[0],'mal',mal[1])
fin(mal[1])
