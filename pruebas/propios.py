# Partida con los mazos de la persona: leerlos, jugar cartas con imagen y resolver a mano. No cambia ni mazos ni colección.
from comun import *
def textos(r):
    u=urlparse(r.request.url); a={k:v[0] for k,v in parse_qs(u.query).items()}
    if u.path.endswith('/oracles') and 'power' in a.get('select',''):
        out=[]
        for c in {c['oracle_id']:c for c in D['cards'] if c['oracle_id'] in a['oracle_id'][4:-1].split(',')}.values():
            t=c['type_line'] or ''; k=sum(map(ord,c['name']))%3; cr='Creature' in t
            tx='' if 'Land' in t else ['Vigilance','When this creature enters, draw a card.','Trample'][k] if cr else 'Do something strange.'
            out.append(dict(oracle_id=c['oracle_id'],oracle_text=tx,text_es=('Cuando esta criatura entre, roba una carta.' if cr and k==1 else 'Haz algo raro.' if tx=='Do something strange.' else tx),type_es=None,power='2' if cr else None,toughness='3' if cr else None))
        return r.fulfill(status=200,headers=H,json=out)
    return api17(r)
with sync_playwright() as pw:
    b=pw.chromium.launch(**NAVEGADOR); mal=[0]
    def ok(n,v,x=''):
        if not v: mal[0]+=1
        print('    bien' if v else '    MAL:',n,x if not v else '')
    for name,vp in (('movil',(390,844)),('pc',(1360,860))):
        items.clear(); decks.clear(); rows.clear(); ESCRIBE.clear()
        G=mazo(1,'Compañía de Thorin','modern',[(s,4) for s in spells]+[(ROJA,4),('189',14),('192',10),('10',3)],{'10':'side'}); P=mazo(3,'Muy pequeño','libre',[(spells[0],2),('193',2)])
        antes=json.dumps([decks,rows,items],sort_keys=True)
        c=b.new_context(viewport=dict(width=vp[0],height=vp[1]),service_workers='block',reduced_motion='reduce',has_touch=name=='movil'); g=c.new_page(); errs=[]
        g.on('pageerror',lambda e:errs.append(str(e))); g.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'ERR_' not in m.text else None); g.route('**/*supabase.co/**',con_once(textos)); g.route('**/*.scryfall.io/**',img2)
        B='http://localhost:4173/?semilla='+('7' if name=='movil' else '9')+'#/'; g.goto(B); g.evaluate("s=>localStorage.setItem('sb-tqtzesrqrrsszcpwszkg-auth-token',JSON.stringify(s))",sess); g.goto(B+'simulacion'); g.reload(); g.click('.play-app'); g.wait_for_selector('.m-lobby'); ok('se abre desde Simulación','#/partida' in g.url,g.url); g.click('.m-lobby button:has-text("Salir")'); g.wait_for_selector('.simulation'); ok('y al salir se vuelve a Simulación',g.url.endswith('#/simulacion'),g.url); g.goto(B+'partida/'+G); g.reload(); g.wait_for_selector('.m-cover')
        foto=lambda n:(g.wait_for_timeout(250),g.screenshot(path=f'{name}-P{n}.png'))
        D1=g.locator('.m-deck',has_text='Compañía de Thorin'); ok('el mazo pedido sale elegido',D1.get_attribute('aria-pressed')=='true'); t=D1.inner_text(); print('   ',re.sub(r'\s+',' ',t)); nn=[int(x) for x in re.findall(r'\d+',t)]; ok('la suma de cartas es 60',sum(nn[:3])==60,nn)
        ok('el pequeño no se puede jugar',g.locator('.m-deck',has_text='Muy pequeño').is_disabled() and 'Hacen falta 40' in g.locator('.m-deck',has_text='Muy pequeño').inner_text()); foto('0elegir')
        g.get_by_role('button',name='Yo',exact=True).click(); g.get_by_role('button',name='Empezar partida').click(); g.wait_for_selector('.m-opening'); g.wait_for_timeout(500); ok('siete cartas con imagen',g.locator('.m-inhand .m-face.pic img').count()==7); foto('1mano'); g.locator('.m-opening .m-brass').click()
        main=g.locator('.m-actions>.m-brass'); resuelto=0; hechas=set()
        def libre(): g.wait_for_function("()=>document.querySelector('.m-end,.m-lesson,.m-hands')||(!document.querySelector('.m-table.busy')&&(!document.querySelector('.m-actions>.m-brass').disabled||/^Descartar/.test(document.querySelector('.m-actions>.m-brass').innerText)))",timeout=20000); g.wait_for_timeout(30)
        vida=lambda s:int(g.locator(f'.m-banner.s{s} b').text_content())
        for paso in range(260):
            libre()
            if g.locator('.m-end').count() or (resuelto>=2 and len(hechas)>=5): break
            if g.locator('.m-lesson').count(): g.locator('.m-lesson .m-brass').click(); continue
            if g.locator('.m-hands').count():
                resuelto+=1; ok('dice qué carta se resuelve',g.locator('.m-hands h2').inner_text().startswith('Resuelve ')) if resuelto==1 else None
                bt=lambda n:g.locator('.m-hands .m-tools button',has_text=re.compile('^'+re.escape(n)+'$')); espera=lambda:(g.wait_for_timeout(120),g.wait_for_function("()=>!document.querySelector('.m-table.busy')"))
                if 'roba' not in hechas:
                    n=g.locator('.m-inhand').count(); foto('2resolver'); bt('Robas 1').click(); espera(); ok('robar a mano',g.locator('.m-inhand').count()==n+1); hechas.add('roba')
                    v=vida(1); g.get_by_role('button',name='Más',exact=True).click(); bt('Rival pierde 2').click(); espera(); ok('quitar vidas',vida(1)==v-2,(v,vida(1))); hechas.add('vida')
                    k=g.locator('.s0 .m-slot.big').count(); bt('Ficha 2/2').click(); espera(); ok('crear una ficha',g.locator('.s0 .m-slot.big').count()==k+1); hechas.add('ficha')
                    f=g.locator('.s0 .m-slot[aria-label^="Ficha"]').first; f.click(); bt('+2/+2 este turno').click(); espera(); ok('refuerzo a mano','4/4' in g.locator('.s0 .m-slot[aria-label^="Ficha"]').first.get_attribute('aria-label')); foto('3ficha'); bt('Al cementerio').click(); espera(); ok('la ficha desaparece del todo',g.locator('.s0 .m-slot[aria-label^="Ficha"]').count()==0 and 'Ficha' not in (g.locator('.m-pile[data-pile=grave0]').inner_text())); hechas.add('mueve')
                    bt('Buscar en tu mazo').click(); q=g.locator('.m-panel .m-pick'); ok('enseña el mazo para buscar',q.count()>30); n=g.locator('.m-inhand').count(); q.first.click(); bt('A la mano').click(); espera(); ok('buscar una carta',g.locator('.m-inhand').count()==n+1); bt('Barajar').click(); espera(); hechas.add('busca')
                g.locator('.m-hands header .m-brass').click(); g.wait_for_timeout(100); continue
            t=main.inner_text(); r=g.locator('.m-inhand.ready')
            if t=='Terminar turno' and r.count(): r.first.focus(); g.keyboard.press('Enter'); g.wait_for_timeout(60); continue
            if t.startswith('Descartar'):
                for _ in range(int(t.split()[-1])): g.locator('.m-inhand:not(.marked)').first.click(position={'x':10,'y':50},force=True)
            main.click()
        ok('se ha parado a resolver a mano',resuelto>=1,resuelto); ok('se han probado los botones',len(hechas)==5,hechas)
        libre()
        while g.locator('.m-hands,.m-lesson').count(): g.locator('.m-hands header .m-brass,.m-lesson .m-brass').first.click(); g.wait_for_timeout(150); libre()
        foto('4mesa'); ok('las cartas de la mesa llevan su imagen',g.locator('.s0 .m-slot .m-face.pic').count()>0)
        g.get_by_role('button',name='Historial').click(); ok('queda registrado','Efecto resuelto' in g.locator('.m-log').inner_text()); g.locator('.m-panel header button').click()
        ok('no se toca ni mazo ni colección',json.dumps([decks,rows,items],sort_keys=True)==antes); ok('sin errores',not errs,errs[:3]); c.close()
    print('FALLAN' if mal[0] else 'TODO BIEN',mal[0]); b.close(); sys.exit(1 if mal[0] else 0)
