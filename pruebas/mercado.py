# Mercado: buscador, seguimiento, avisos y ficha de precio.
from comun import *
# Aquí las cartas se buscan por nombre.
hob=[x for x in D['cards'] if x['set_code']=='hob']; by={}
for x in hob: by.setdefault(x['name'].split(' // ')[0],[]).append(x)
with sync_playwright() as pw:
    b=pw.chromium.launch(**NAVEGADOR); E=lambda v:f"{v:,.2f}".replace(',','_').replace('.',',').replace('_','.')+' €'
    mal=globals().setdefault('MAL',[0]); ok=lambda n,v:(mal.__setitem__(0,mal[0]+(not v)),print('    bien' if v else '    MAL:',n))
    for name,vp in (('pc',(1360,860)),('movil',(390,844))):
        items.clear(); decks.clear(); rows.clear(); FOL.clear(); FAILF['v']=False
        c=b.new_context(viewport=dict(width=vp[0],height=vp[1]),service_workers='block',device_scale_factor=2 if name=='movil' else 1.5); g=c.new_page(); errs=[]
        g.on('pageerror',lambda e:errs.append(str(e))); g.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'ERR_' not in m.text and '400' not in m.text else None); g.route('**/*supabase.co/**',con_once(api3)); g.route('**/*.scryfall.io/**',img)
        shot=lambda n:(g.mouse.move(2,2),g.wait_for_timeout(600),g.screenshot(path=f'{name}-K{n}.png'),print(name,n,'desborda' if g.evaluate('document.documentElement.scrollWidth>innerWidth') else 'ok'))
        def own(n_,k,fin='nonfoil',num=0): items.append(dict(id=str(uuid.uuid4()),card_id=by[n_][num]['id'],quantity=k,finish=fin,language='en',condition='NM',purchase_price=None,location=None,notes=None,created_at='2026-12-28T19:00:%02d'%len(items)))
        own('Smaug the Magnificent',2); own('Smaug the Magnificent',1,'foil'); own('Belladonna Took',1); own('Old Thrush',4)
        B='http://localhost:4173/#/'; txt=lambda s:re.sub(r'\s+',' ',g.locator(s).first.inner_text()).replace('\xa0',' ')
        g.goto(B); g.evaluate("s=>localStorage.setItem('sb-tqtzesrqrrsszcpwszkg-auth-token',JSON.stringify(s))",sess); g.goto(B+'mercado'); g.reload(); g.wait_for_selector('h1:has-text("Mercado")')
        ok('vacío: invita a buscar','Busca cualquier carta' in txt('main')); ok('sin punto en el menú',g.locator('.nav-dot').count()==0)
        nav=[x.strip() for x in g.locator('nav[aria-label=Principal]:visible a').all_inner_texts()]; print('    menú',nav); ok('Mercado en el menú, y no Buscar','Mercado' in nav and 'Buscar' not in nav)
        busca=lambda t:(g.fill('main input[aria-label="Nombre de la carta"]',t),g.wait_for_timeout(900))
        ROW=lambda:[re.sub(r'\s+',' ',x).replace('\xa0',' ') for x in g.locator('.market-row').all_inner_texts()]
        P=lambda c,f='nonfoil':c['eur'] if f=='nonfoil' else c['eur_foil']
        # buscador
        busca('smaug'); sm=[x for x in hob if 'smaug' in x['name'].lower()]; n=sorted([x for x in sm if 'nonfoil' in x['finishes']],key=lambda x:(P(x) is None,P(x) or 0)); R=ROW()
        ok(f'solo las normales ({len(R)})',len(R)==len(n) and all(', normal' in x for x in R)); ok('más baratas primero',[re.match(r'(\S+) - ',x).group(1) for x in R]==[x['collector_number'] for x in n]); ok('precio y desde de cada una',all(E(P(x)) in y and 'Desde '+E(Q(x)['low']/100) in y for x,y in zip(n,R) if P(x)))
        s110=next(y for y in R if y.startswith('110 -')); ok('mis copias de ese acabado','Tienes 2' in s110); shot('1buscar')
        g.click('[aria-label="Acabado"] button:has-text("Foil")'); g.wait_for_timeout(300); R=ROW(); fo=[x for x in sm if 'foil' in x['finishes']]; ok(f'al pasar a foil, solo foil ({len(R)})',len(R)==len(fo) and all(', foil' in x for x in R)); ok('las copias foil van aparte','Tienes 1' in next(y for y in R if y.startswith('110 -')))
        g.select_option('select[aria-label="Ordenar por"]','dear'); g.wait_for_timeout(200); ok('más caras primero',ROW()[0].startswith(max(fo,key=lambda x:P(x,'foil') or 0)['collector_number']+' -'))
        busca('smaug the magnificent'); g.select_option('select[aria-label="Ordenar por"]','cheap'); g.click('[aria-label="Acabado"] button:has-text("Normal")'); g.wait_for_timeout(300); ok('nombre exacto sin separador',g.locator('.results h2').count()==0)
        busca('goblin-town'); HH=g.locator('.results h2'); ok('las que se llaman justo así, delante y separadas',HH.count()==1 and 'Otras cartas con «goblin-town»' in HH.inner_text().replace('\xa0',' ') and re.search(r'- Goblin-town( //| El)',ROW()[0]) is not None); shot('Dexacto'); busca('smaug'); 
        g.click('button[aria-label^="Filtros"]'); g.wait_for_selector('[role=dialog]'); g.wait_for_timeout(500); shot('2filtros'); g.click('[role=dialog] label:has-text("Solo las que tengo")'); g.wait_for_timeout(200); ok('el botón dice cuántas','Ver 1 versión' in txt('[role=dialog]')); g.click('[role=dialog] button:has-text("Ver 1 versión")'); g.wait_for_timeout(600); ok('solo las que tengo',len(ROW())==1)
        g.click('button[aria-label^="Filtros"]'); g.wait_for_timeout(500); g.click('[role=dialog] button:has-text("Quitar filtros")'); g.click('[role=dialog] button:has-text("Imágenes")'); g.wait_for_timeout(200); g.click('[role=dialog] button:has-text("Ver ")'); g.wait_for_timeout(700); ok('como imágenes, igual que antes en Buscar',g.locator('article.card').count()==len(n) and g.locator('.counter').count()>=len(n)); shot('3imagenes')
        g.locator('article.card').nth(0).locator('[aria-label^="Añadir una copia"]').click(); g.wait_for_timeout(500); ok('se añaden copias desde ahí, del acabado que se ve',any(i['card_id']==n[0]['id'] and i['finish']=='nonfoil' for i in items))
        g.click('button[aria-label^="Filtros"]'); g.wait_for_timeout(500); g.click('[role=dialog] button:has-text("Lista")'); g.click('[role=dialog] button:has-text("Ver ")'); g.wait_for_timeout(700)
        if name=='pc': ok('en PC se suma y resta desde la fila',g.locator('.market-row .counter').first.is_visible())
        # seguir desde la fila
        m=lambda t:g.locator('.market-row',has_text=t).locator('button[aria-label^="Seguir el precio"]'); m('110 - ').click(); g.wait_for_timeout(500); ok('seguir desde la fila',len(FOL)==1 and FOL[0]['finish']=='nonfoil' and FOL[0]['target'] is None and m('110 - ').get_attribute('aria-pressed')=='true')
        m('110 - ').click(); g.wait_for_timeout(400); ok('dejar de seguir',len(FOL)==0); g.click('button:has-text("Deshacer")'); g.wait_for_timeout(500); ok('y deshacer',len(FOL)==1)
        # ficha
        g.locator('.market-row',has_text='110 - ').locator('button').first.click(); g.wait_for_selector('.market'); g.wait_for_timeout(900); x110=next(x for x in sm if x['collector_number']=='110'); t=txt('.market'); shot('4ficha')
        ok('tendencia, desde y media',all(v in t for v in (E(P(x110)),E(Q(x110)['low']/100),E(Q(x110)['avg30']/100)))); ok('valor de mis copias normales','Tienes 2 copias '+E(2*P(x110)) in t and 'No es lo que te pagarían' in t); ok('sin aviso de duda',g.locator('.doubt').count()==0)
        ok('enlace a esa versión',g.locator('a:has-text("Ver ofertas en Cardmarket")').get_attribute('href').endswith(f"idProduct={x110['cardmarket_id']}"))
        I=g.locator('.follow input'); I.scroll_into_view_if_needed(); ok('siguiendo sin aviso','Sin precio no hay aviso' in txt('.follow')); I.fill('abc'); I.press('Enter'); g.wait_for_timeout(200); ok('precio mal escrito','Escribe un precio, por ejemplo' in txt('.follow') and FOL[0]['target'] is None)
        I.fill('18'); I.press('Enter'); g.wait_for_timeout(500); ok('guarda 18',FOL[0]['target']==18 and I.input_value()=='18,00' and 'cuando baje a 18,00 €' in txt('.follow')); g.locator('.market').evaluate('e=>e.scrollIntoView({block:"start"})'); shot('5precio')
        g.click('.follow button:has-text("Suba a")'); g.wait_for_timeout(500); ok('al cambiar a «suba», ya cumple',FOL[0]['direction']=='up' and 'Ya está en ese precio' in txt('.follow') and FOL[0]['hit_day'])
        I.fill('30,5'); I.press('Tab'); g.wait_for_timeout(500); ok('guarda al salir del campo',FOL[0]['target']==30.5 and FOL[0]['hit_day'] is None)
        FAILF['v']=True; I.fill('40'); I.press('Enter'); g.wait_for_timeout(600); ok('si falla, vuelve a lo guardado',I.input_value()=='30,50' and FOL[0]['target']==30.5); FAILF['v']=False
        g.locator('.market h3:has-text("Evolución")').evaluate('e=>e.scrollIntoView({block:"start"})'); shot('6evolucion')
        # otra versión sin cerrar la ficha
        g.click('[role=tab]:has-text("Versiones")'); g.wait_for_selector('.version:nth-of-type(2)'); g.wait_for_timeout(400); O=[re.sub(r'\s+',' ',x).replace('\xa0',' ') for x in g.locator('.version').all_inner_texts()]; print('    versiones',O); g.locator('.version button',has_text='249, foil').click(); g.wait_for_timeout(400); g.click('[role=tab]:has-text("Precio")'); g.wait_for_timeout(900); ok('pasa a la 249 en foil','249 - Smaug' in txt('[role=dialog] h2') and g.locator('.doubt').count()==1 and '22.999,99 €' in txt('.market') and 'Tienes' not in txt('.market dl')); g.locator('.market').evaluate('e=>e.scrollIntoView({block:"start"})'); shot('7dudosa')
        g.go_back(); g.wait_for_timeout(700); ok('atrás cierra la ficha',g.locator('[role=dialog]').count()==0 and 'mercado' in g.url)
        # avisos
        FOL.clear(); A=lambda n_,fin,dr,tg,**k:FOL.append({**setf(dict(id=str(uuid.uuid4()),card_id=by[n_][0]['id'],finish=fin,direction=dr,target=tg,created_at=HOY(0)+'T08:00:00Z')),**k})
        A('The Queen of Dale','nonfoil','down',21,hit_day=HOY(1),hit_price=20.83,seen=False); A('Gleaming Splendor','nonfoil','down',25,hit_day=HOY(4),hit_price=24.6,seen=True); A('Smaug the Magnificent','nonfoil','up',30); A('Bilbo, Thief in the Night','foil','down',8); A('Belladonna Took','nonfoil','down',None)
        g.goto(B+'coleccion'); g.reload(); g.wait_for_selector('.nav-dot:visible'); ok('punto en Mercado',True); shot('8punto')
        g.click('nav[aria-label=Principal]:visible a:has-text("Mercado")'); g.wait_for_timeout(500); ok('buscando no se da por visto',g.locator('.nav-dot:visible').count()==1); g.click('[aria-label="Apartado"] button:has-text("Siguiendo")'); g.wait_for_timeout(700); t=txt('main'); R=ROW(); print('    ',*R,sep='\n      ')
        ok('llegadas arriba','Bajó a tu precio, 21,00 €' in R[0] and 'Llegó a 24,60 €' in R[1] and 'Tu precio: 25,00 €' in R[1]); ok('las demás esperan','Avisa si sube a 30,00 €' in t and 'Avisa si baja a 8,00 €' in t and 'Sin aviso' in t); ok('visto: se va el punto y queda en la fila',g.locator('.nav-dot').count()==0 and FOL[0]['seen'] and g.locator('.hits [aria-label="Nuevo"]').count()==1); shot('9siguiendo')
        ok('con pocas no hay filtro',g.locator('label:has-text("Solo las que tengo")').count()==0); A('Old Thrush','nonfoil','down',None); g.reload(); g.wait_for_selector('.market-row'); g.click('label:has-text("Solo las que tengo")'); g.wait_for_timeout(300); ok('solo las que tengo',len(ROW())==3); g.reload(); g.wait_for_selector('.market-row'); ok('al volver ya no es nueva',g.locator('[aria-label="Nuevo"]').count()==0)
        # precio antiguo, sin precio y sin conexión con la base
        o=by['Gleaming Splendor'][0]; o['eur_missing']=HOY(3); g.reload(); g.wait_for_selector('.market-row'); g.locator('.market-row',has_text='Gleaming').locator('button').first.click(); g.wait_for_selector('.market'); g.wait_for_timeout(700); ok('precio antiguo avisado','Último precio conocido' in txt('.market dl')); o['eur_missing']=None; g.go_back(); g.wait_for_timeout(600)
        FOL.clear(); g.reload(); g.wait_for_timeout(1200); ok('sin seguir nada','Todavía no sigues ninguna carta' in txt('main')); shot('Avacio')
        g.goto(B+'buscar'); g.wait_for_timeout(500); ok('el enlace antiguo sigue valiendo',txt('h1')=='Mercado')
        # claro
        A('The Queen of Dale','nonfoil','down',21,hit_day=HOY(1),hit_price=20.83,seen=False); A('Smaug the Magnificent','nonfoil','up',30)
        g.goto(B+'ajustes'); g.click('a.appearance'); g.wait_for_selector('.palettes'); g.click('.palettes label:has-text("Claro")'); g.goto(B+'mercado/siguiendo'); g.reload(); g.wait_for_selector('.hits'); g.wait_for_timeout(1500); shot('Bclaro'); g.locator('.market-row').nth(1).locator('button').first.click(); g.wait_for_selector('.market'); g.wait_for_timeout(700); g.locator('.market').evaluate('e=>e.scrollIntoView({block:"start"})'); shot('Cclaro')
        print(name,'errores',errs[:6]); c.close()
    b.close()
fin(MAL[0])
