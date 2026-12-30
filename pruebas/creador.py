# Creador de mazos en pantalla: los tres caminos, guardar, mejorar un mazo propio y qué pasa si algo falla. Las cuentas están en creador.test.ts.
from forja import *
AXE=open(RAIZ+'node_modules/axe-core/axe.min.js').read()
with sync_playwright() as pw:
    b=pw.chromium.launch(**NAVEGADOR); mal=[0]
    def ok(n,v,x=''):
        if not v: mal[0]+=1
        print('    bien' if v else '    MAL:',n,x if not v else '')
    for name,vp in (('movil',(390,844)),('estrecho',(320,700)),('pc',(1360,860))):
        print(name); movil=name!='pc'
        items.clear(); decks.clear(); rows.clear(); ESCRIBE.clear(); LOG.clear(); PIDE.clear(); PRECIOS.update(cambia={},falla=False,veces=0); SINFICHA.clear()
        tengo(propias(700)); tengo(['Krenko, Mob Boss','Sol Ring','Arcane Signet','Goblin Matron'])
        baratas=[f[1] for f in BASE[:9000] if f[5] in (0,8) and not f[10]&1 and 0<=f[12]<300 and f[1]!='Sol Ring']
        K=mazo_forja('Trasgos de siempre','Krenko, Mob Boss',[('Mountain',38),('Sol Ring',1),('Counterspell',1)]+[(n,1) for n in baratas[:59]])
        M=str(uuid.uuid4()); decks.append(dict(id=M,name='Un modern',description='',format='modern',built_at=None,created_at='2026-12-28T10:00:00')); rows.append(dict(id=str(uuid.uuid4()),deck=M,card=ficha('Goblin Matron')['id'],board='main',quantity=4,pinned=False))
        antes=json.dumps(items,sort_keys=True)
        c=b.new_context(viewport=dict(width=vp[0],height=vp[1]),service_workers='block',has_touch=movil,permissions=['clipboard-read','clipboard-write']); g=c.new_page(); g.set_default_timeout(30000); errs=[]; BAJA=[]; CORTA={'v':False}
        g.on('pageerror',lambda e:errs.append(str(e))); g.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'ERR_' not in m.text and '500' not in m.text else None)
        def datos(r):
            BAJA.append(r.request.url.split('/')[-1].split('?')[0]); r.abort() if CORTA['v'] else r.continue_()
        g.route('**/*supabase.co/**',con_once(api_forja)); g.route('**/*.scryfall.io/**',img2); g.route('**/creador/*.dat*',datos)
        B='http://localhost:4173/#/'; txt=lambda s:re.sub(r'\s+',' ',g.locator(s).first.inner_text().replace('\xa0',' ')); n_=lambda s:g.locator(s).count(); ve=lambda s:g.locator(s).locator('visible=true').count()>0
        shot=lambda n:(g.wait_for_timeout(450),g.screenshot(path=f'{name}-F{n}.png'))
        def bien(n):
            """Ni se desborda ni tiene fallos de accesibilidad."""
            w=g.evaluate("()=>[...document.querySelectorAll('main *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&e.getBoundingClientRect().width>0&&!e.closest('.sr-only,[data-sonner-toaster]')).map(e=>e.tagName+'.'+e.className+' '+e.textContent.slice(0,40)).slice(0,3)"); ok('cabe: '+n,not w and not g.evaluate('document.documentElement.scrollWidth>innerWidth'),w)
            g.evaluate(AXE); v=g.evaluate("async()=>(await axe.run(document,{resultTypes:['violations'],runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']})).violations.map(v=>[v.id,v.nodes[0].target.join(' ')])"); ok('accesible: '+n,not v,v); shot(n.replace(' ','-'))
        def ir(h): g.goto(B+h); g.wait_for_timeout(150)
        ocioso=lambda:g.wait_for_function("()=>!document.querySelector('.forge [aria-busy=true],.improve [aria-busy=true]')")
        g.goto(B); g.evaluate("s=>localStorage.setItem('sb-tqtzesrqrrsszcpwszkg-auth-token',JSON.stringify(s))",sess); ir('mazos'); g.reload(); g.wait_for_selector('.deck'); g.wait_for_timeout(600)

        # Se entra desde Nuevo mazo. La primera descarga falla y se reintenta.
        CORTA['v']=True; PRECIOS['falla']=True; g.click('button:has-text("Nuevo mazo")'); g.click('.forge-link'); g.wait_for_selector('.forge button:has-text("Reintentar")'); ok('sin descarga lo dice y deja reintentar',ve('.forge button:has-text("Reintentar")')); CORTA['v']=False; g.click('.forge button:has-text("Reintentar")'); g.wait_for_selector('.forge-form')
        ok('sin los precios de hoy, lo dice','No he podido leer los precios de hoy: uso los del 29 dic 2026' in txt('.forge header'),txt('.forge header')); PRECIOS['falla']=False; g.reload(); g.wait_for_selector('.forge-form'); ok('con ellos, no','No he podido' not in txt('.forge header')); veces=PRECIOS['veces']
        ok('en el menú, Colección',g.locator('nav a[aria-current]:visible').inner_text()=='Colección'); ok('dice hasta cuándo conoce cartas','29 dic 2026' in txt('.forge header')); ok('no trae los textos hasta que hacen falta','textos.dat' not in BAJA,BAJA); bien('pedir')

        # Con mis cartas, sin comandante: propone de los que se tienen.
        ok('sin campo de dinero',n_('text=Para gastar')==0); ok('pide comandantes',txt('.go')=='Ver comandantes'); g.click('.go'); g.wait_for_selector('.leads li'); g.wait_for_timeout(500); L=g.locator('.leads li strong').all_inner_texts(); mias={(cards[i['card_id']]['name_es'] or cards[i['card_id']]['name']) for i in items}; ok('son comandantes propios',0<len(L)<=9 and all(any(x==m or m.startswith(x+' //') for m in mias) for x in L),L); bien('comandantes')
        g.locator('.leads li button').first.click(); g.wait_for_selector('.made'); ocioso(); g.wait_for_timeout(500); quien=txt('.made h2'); ok('el mazo es del comandante elegido',quien==L[0],(quien,L[0]))
        cuenta=lambda s:sum(int(x) for x in g.locator(s+' .group h2 span').all_inner_texts()); ok('cien cartas',cuenta('.made')==100,cuenta('.made')); ok('nada por comprar','Por comprar 0,00 €' in txt('.made') and n_('.shopping')==0,txt('.made')[:200]); bien('mazo')
        ok('en el móvil solo se ve el mazo',ve('.forge-form')!=movil)
        g.locator('.made .group').nth(1).locator('li button').first.click(); g.wait_for_selector('[role=dialog] .does'); ok('dice qué hace y por qué va',len(txt('[role=dialog] .does'))>10 and 'Por qué va' in txt('[role=dialog]')); bien('carta'); cual=txt('[role=dialog] h2'); lista=set(g.locator('.made .piece .font-medium').all_inner_texts())
        g.click('[role=dialog] button:has-text("Cambiarla")'); g.wait_for_selector('[role=dialog]',state='detached'); g.wait_for_timeout(500); ocioso(); nueva=set(g.locator('.made .piece .font-medium').all_inner_texts()); ok('se cambia esa y las demás siguen',cual not in nueva and len(lista-nueva)<=3 and cuenta('.made')==100,(cual,lista-nueva)); ok('sigue en el mazo',g.url.endswith('#/crear/mazo'),g.url)
        g.locator('.made .group').nth(1).locator('li button').first.click(); g.wait_for_selector('[role=dialog] .does'); g.click('[role=dialog] button:has-text("Ver la ficha")'); g.wait_for_timeout(1100); ok('abre la ficha de la carta',ve('[role=dialog]') and 'Cambiarla' not in txt('[role=dialog]')); g.keyboard.press('Escape'); g.wait_for_selector('[role=dialog]',state='detached'); g.wait_for_timeout(300); ok('y se vuelve al mazo',g.url.endswith('#/crear/mazo') and ve('.made'),g.url)
        otra=set(g.locator('.made .piece .font-medium').all_inner_texts()); g.click('.made button:has-text("Otra versión")'); g.wait_for_timeout(200); ocioso(); ok('otra versión, distinta y de cien',set(g.locator('.made .piece .font-medium').all_inner_texts())!=otra and cuenta('.made')==100)
        # Nivel de mesa: siempre se ve; el detalle, si se pide.
        ok('dice el nivel de mesa',re.search(r'Nivel de mesa (\d+) ',txt('.table-level')) is not None and 'En las mesas oficiales le toca el' in txt('.table-level'),txt('.table-level')); ok('el porqué, cerrado',n_('.table-level .why')==0); g.click('.table-level button:has-text("Por qué ese nivel")'); ok('seis partes',n_('.table-level .why ul li')==6); bien('nivel'); g.click('.table-level button:has-text("Por qué ese nivel")')
        g.click('.made button[aria-label="Copiar la lista"]'); T=g.evaluate('navigator.clipboard.readText()'); ok('copia la lista en inglés',T.startswith('Commander\n1 ') and '\n\nDeck\n' in T and sum(int(x.split(' ')[0]) for x in T.split('\n') if re.match(r'\d',x))==100,T[:80])

        # Guardar: cien cartas, con la edición propia, y una sola vez.
        k=len(decks); g.locator('.save').dblclick(); g.wait_for_selector('.improve-link'); g.wait_for_timeout(400); P=[x[1] for x in LOG if x[0]=='create'][-1]; ok('un solo mazo nuevo',len(decks)==k+1,len(decks)-k); d=decks[-1]; ok('nombre, para qué es y de qué va',d['name']==quien and d['plan']=='own' and d['description'].startswith('Hecho con Grimorio. Va de: '),(d['name'],d.get('plan'),d['description']))
        ok('cien cartas guardadas y un comandante',sum(x['quantity'] for x in P)==100 and sum(x['board']=='commander' for x in P)==1); mio={i['card_id'] for i in items}; ok('todas propias menos las básicas',all(x['card'] in mio or cards[x['card']]['type_line'].startswith('Basic') for x in P)); ok('se abre su ficha',txt('main h1')==quien,txt('main h1'))
        g.go_back(); g.wait_for_selector('.made'); ok('al volver sigue ahí y ya no se guarda otra vez',ve('a:has-text("Abrir el mazo guardado")') and n_('.save')==0)
        if movil: g.click('a:has-text("Cambiar lo que pido")')
        ok('recuerda el comandante',quien in txt('.lead') if n_('.forge-form .lead') else False); SINFICHA.add('Sol Ring'); ir('crear/mazo'); g.reload(); g.wait_for_selector('.forge-form'); g.wait_for_timeout(300); ok('al recargar empieza por lo que se pide',g.url.endswith('#/crear'),g.url); ok('y recuerda lo pedido',n_('button[aria-label="Quitar el comandante"]')==1)
        ok('la segunda vez no descarga ni pide precios',BAJA.count('cartas.dat')==2 and PRECIOS['veces']==veces,(BAJA,PRECIOS['veces'],veces))

        # Uno que quiero: escrito con palabras.
        g.click('.modes button:has-text("Uno que quiero")'); g.click('button[aria-label="Quitar el comandante"]'); g.fill('.notes','Zombis, sin contrahechizos, hasta 40 €'); g.wait_for_selector('.understood :text("Hasta 40 €")'); ok('enseña lo que ha entendido','Zombi' in txt('.understood') and 'Sin cartas que anulen' in txt('.understood'),txt('.understood')); bien('lo que quiero')
        q=g.locator('[role=combobox]').first; q.fill('wilhelt'); g.wait_for_selector('[role=option]'); ok('busca comandantes','Wilhelt' in txt('[role=option]')); q.press('ArrowDown'); q.press('ArrowUp'); q.press('Enter'); ok('se elige con el teclado',n_('button[aria-label="Quitar el comandante"]')==1 and txt('.go')=='Crear el mazo'); g.click('.go'); g.wait_for_selector('.made'); ocioso(); g.wait_for_timeout(400)
        falta=float(re.search(r'Por comprar ([\d,]+) €',txt('.made'))[1].replace(',','.')); ok('dentro de lo que se puede gastar',0<falta<=40,falta); ok('el comandante, lo primero que comprar','Wilhelt' in txt('.shopping li'),txt('.shopping li')); ok('diez y las demás aparte',n_('.shopping li')==10); g.click('.shopping button:has-text("Ver las")'); ok('todas',n_('.shopping li')>10); bien('por comprar')
        tema=g.locator('.made button.rounded-full').first; t=tema.inner_text(); tema.click(); g.wait_for_timeout(200); ocioso(); ok('se rehace con otro tema',g.locator(f'.made span.rounded-full:has-text("{t}")').count()==1,t)
        # Elegir el nivel y rehacerlo.
        if movil: g.click('a:has-text("Cambiar lo que pido")')
        g.locator('.level-field select').select_option('3'); g.click('.go'); g.wait_for_selector('.made'); ocioso(); g.wait_for_timeout(300); ok('sale al nivel pedido',txt('.table-level strong')=='3' or 'se queda en el nivel' in txt('.made'),txt('.table-level')[:160])
        # Una carta sin ficha en la base: se guarda sin ella y se dice.
        g.click('.save'); g.wait_for_selector('.improve-link'); d=decks[-1]; ok('se guarda para ir completándolo',d['plan']=='want',d['plan']); ok('la que no se encuentra, se dice',ve('text=No encuentro Sol Ring: el mazo se ha guardado sin ella.') and sum(x['quantity'] for x in rows if x['deck']==d['id'])==99)

        # Mejorar un mazo propio.
        SINFICHA.clear(); ir('mazos/'+M); g.wait_for_selector('h1:has-text("Un modern")'); ok('solo los de Commander se mejoran',n_('.improve-link')==0)
        ir('mazos/'+K); g.wait_for_selector('.improve-link'); fila=lambda:{cards[x['card']]['name']:x['quantity'] for x in rows if x['deck']==K}; era=fila(); g.click('.improve-link'); g.wait_for_selector('.swaps li'); ocioso(); g.wait_for_timeout(500); ok('dice lo que no cumple','otro color' in txt('.faults').lower() or 'color' in txt('.faults').lower(),txt('.faults')); ok('aún no ha tocado nada',fila()==era); N=n_('.swap'); ok('cuenta los cambios',f'Hacer los {N} cambios' in txt('.apply'),(N,txt('.apply'))); bien('mejorar')
        sale=lambda i:g.locator('.swap').nth(i).locator('.piece').first.locator('.font-medium').inner_text(); entra=lambda i:g.locator('.swap').nth(i).locator('.piece').last.locator('.font-medium').inner_text()
        x=sale(2); g.locator('.swap').nth(2).locator('button:has-text("No la quites")').click(); g.wait_for_timeout(200); ocioso(); ok('la que no se quita se queda',all(sale(i)!=x for i in range(n_('.swap'))) and ve(f'button:has-text("Se queda {x}")'),x); g.click(f'button:has-text("Se queda {x}")'); g.wait_for_timeout(200); ocioso(); ok('y se puede deshacer',n_('button:has-text("Se queda")')==0)
        x=entra(1); g.locator('.swap').nth(1).locator('button:has-text("Otra")').click(); g.wait_for_timeout(200); ocioso(); ok('propone otra',all(entra(i)!=x for i in range(n_('.swap'))),x)
        N=n_('.swap'); fuera=entra(3); g.locator('.swap').nth(3).locator('[role=checkbox]').click(); ok('sin marcar no cuenta',f'Hacer los {N-1} cambios' in txt('.apply') and g.locator('.swap').nth(3).locator('[role=checkbox]').get_attribute('aria-checked')=='false')
        g.click('.whole'); ok('se ve entero',cuenta('.improved')==100,cuenta('.improved'))
        g.click('.apply'); g.wait_for_selector('main a:has-text("Mejorar")'); g.wait_for_timeout(1500); ya=fila(); ok('cambia el mazo y no la colección',ya!=era and 'Counterspell' not in ya and sum(ya.values())==sum(era.values())==100 and json.dumps(items,sort_keys=True)==antes,(sum(ya.values()),sum(era.values()))); ok('el cambio sin marcar no se ha hecho',all((cards[x['card']]['name_es'] or cards[x['card']]['name'])!=fuera for x in rows if x['deck']==K),fuera)
        g.click('button:has-text("Deshacer")'); g.wait_for_timeout(1500); ok('deshacer lo deja como estaba',fila()==era,{k:(era.get(k),fila().get(k)) for k in set(era)|set(fila()) if era.get(k)!=fila().get(k)})
        g.click('.improve-link'); g.wait_for_selector('.separate'); ocioso(); k=len(decks); no=(sale(2),entra(2)); g.locator('.swap').nth(2).locator('[role=checkbox]').click(); g.click('.separate'); g.wait_for_selector('h1:has-text("Trasgos de siempre, mejorado")'); otro={cards[x['card']]['name_es'] or cards[x['card']]['name'] for x in rows if x['deck']==decks[-1]['id']}; ok('sin el cambio que no se ha marcado',no[0] in otro and no[1] not in otro,no); ok('en un mazo aparte, sin tocar el primero',len(decks)==k+1 and fila()==era and sum(x['quantity'] for x in rows if x['deck']==decks[-1]['id'])==100)
        ir('mejorar/'+K); g.wait_for_selector('.improved'); ocioso(); g.locator('.level-field select').select_option('6'); g.locator('.improve form input').last.fill('25'); g.click('.go'); g.wait_for_timeout(200); ocioso(); ok('lleva mi mazo a otro nivel',(txt('.table-level strong')=='6' or 'se queda en el nivel' in txt('.improved')) and 'Estaba en el' in txt('.table-level') and fila()==era,txt('.table-level')[:200]); g.locator('.swap [role=checkbox]').first.click(); ok('avisa si hay cambios sin marcar','también los que no has marcado' in txt('.table-level')); bien('mejorar nivel'); g.locator('.level-field select').select_option('')
        g.click('[role=switch]'); g.click('.go'); g.wait_for_timeout(200); ocioso(); ok('solo con cartas propias no cuesta nada','Cuestan 0,00 €' in txt('.improved'),txt('.improved')[:160]); ir('mejorar/nada'); g.wait_for_selector('text=No encuentro ese mazo'); ok('mazo que no existe',True)

        # De tienda.
        ir('crear'); g.wait_for_selector('.forge-form')
        g.click('.modes button:has-text("De tienda")'); g.locator('.forge-form select, .forge-form [role=combobox]').first.wait_for(); bien('de tienda'); g.locator('.level-field select').select_option(''); g.click('.go'); g.wait_for_selector('.improved'); ocioso(); g.wait_for_timeout(400); ok('cambios al mazo de tienda',0<n_('.swap')<=12 and n_('[role=checkbox]')==0); bien('tienda mejorado'); g.click('.save'); g.wait_for_selector('.improve-link'); ok('se guarda con su nombre',decks[-1]['name'].endswith(', mejorado') and sum(x['quantity'] for x in rows if x['deck']==decks[-1]['id'])==100,decks[-1]['name'])
        ok('la colección no se ha tocado',json.dumps(items,sort_keys=True)==antes); ok('sin errores en la consola',not errs,errs[:4]); c.close()
    # Quien empieza: una sola carta y ningún comandante.
    print('sin colección'); items.clear(); decks.clear(); rows.clear(); tengo(['Sol Ring']); PRECIOS['falla']=False
    c=b.new_context(viewport=dict(width=390,height=844),service_workers='block',has_touch=True); g=c.new_page(); g.route('**/*supabase.co/**',con_once(api_forja)); g.route('**/*.scryfall.io/**',img2)
    g.goto('http://localhost:4173/#/'); g.evaluate("s=>localStorage.setItem('sb-tqtzesrqrrsszcpwszkg-auth-token',JSON.stringify(s))",sess); g.goto('http://localhost:4173/#/crear'); g.reload(); g.wait_for_selector('.forge-form'); g.wait_for_timeout(300)
    ok('sin comandantes propios, empieza por «Uno que quiero»',g.locator('.modes [data-state=on]').inner_text()=='Uno que quiero'); g.click('.modes button:has-text("Con mis cartas")'); ok('y «Con mis cartas» explica por qué no puede',g.locator('text=no hay ningún comandante').count()==1 and g.locator('.go').is_disabled()); g.wait_for_timeout(300); g.reload(); g.wait_for_selector('.forge-form'); g.wait_for_timeout(300); ok('después respeta lo que se eligió',g.locator('.modes [data-state=on]').inner_text()=='Con mis cartas'); c.close()
    print('FALLAN' if mal[0] else 'TODO BIEN',mal[0]); sys.exit(1 if mal[0] else 0)
