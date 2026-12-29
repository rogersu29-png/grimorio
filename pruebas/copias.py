# Copias de seguridad: la pantalla de verdad contra las funciones de verdad, en un Postgres local (base copias_ui).
from comun import *
env=dict(os.environ); YO='00000000-0000-0000-0000-0000000000a1'
def sql(q,uid=None):
    pre="select set_config('request.uid','%s',false) \\g /dev/null\nset role authenticated;\n"%uid if uid else ''
    r=subprocess.run(['psql','-qAtX','-v','ON_ERROR_STOP=1','-d','copias_ui'],input=pre+q,capture_output=True,text=True,env=env)
    if r.returncode: raise RuntimeError(re.sub(r'^.*ERROR:\s+','',r.stderr.strip().split('\n')[0]))
    return r.stdout.strip()
J_=lambda x:"$json$"+json.dumps(x)+"$json$::jsonb"
sql("delete from auth.users; delete from public.backups; insert into auth.users values ('%s');"%YO)
if sql("select count(*) from public.cards")=='0':
    codes={c['set_code'] for c in D['cards']}
    sql("insert into public.sets (code,name,set_type,released_at) select x->>'code',x->>'name',x->>'set_type',(x->>'released_at')::date from jsonb_array_elements(%s) x on conflict do nothing;"%J_([s for s in D['sets'] if s['code'] in codes]))
    sql("insert into public.oracles (oracle_id,name) select distinct on (x->>'oracle_id') (x->>'oracle_id')::uuid, x->>'name' from jsonb_array_elements(%s) x where x->>'oracle_id' is not null;"%J_([dict(oracle_id=c['oracle_id'],name=c['name']) for c in D['cards']]))
    cols=['id','oracle_id','set_code','collector_number','sort_key','lang','name','name_es','rarity','mana_cost','type_line','colors','finishes','cardmarket_id','eur','eur_foil']
    sql("insert into public.cards (%s) select %s from jsonb_populate_recordset(null::public.cards, %s);"%(','.join(cols),','.join(cols),J_([{k:c.get(k) for k in cols} for c in D['cards']])))
def push():
    sql("delete from public.collection_items; delete from public.decks; delete from public.price_follows;"
        "insert into public.collection_items (id,user_id,card_id,quantity,finish,language,condition,purchase_price,location,notes,created_at) select id,'%s',card_id,quantity,finish,language,condition,purchase_price,location,notes,created_at from jsonb_populate_recordset(null::public.collection_items,%s);"%(YO,J_(items))+
        "insert into public.decks (id,user_id,name,description,format,built_at,created_at) select id,'%s',name,description,format,built_at,created_at from jsonb_populate_recordset(null::public.decks,%s);"%(YO,J_(decks))+
        "insert into public.deck_cards (id,deck_id,user_id,card_id,board,quantity,pinned) select id,deck_id,'%s',card_id,board,quantity,pinned from jsonb_populate_recordset(null::public.deck_cards,%s);"%(YO,J_([dict(id=x['id'],deck_id=x['deck'],card_id=x['card'],board=x['board'],quantity=x['quantity'],pinned=x['pinned']) for x in rows]))+
        "insert into public.price_follows (user_id,card_id,finish,direction,target,created_at) select '%s',card_id,finish,direction,target,created_at from jsonb_populate_recordset(null::public.price_follows,%s);"%(YO,J_([{k:f[k] for k in ('card_id','finish','direction','target','created_at')} for f in FOL])))
def pull():
    items[:]=json.loads(sql("select coalesce(json_agg(to_jsonb(i)-'user_id'-'updated_at' order by i.created_at,i.id),'[]') from public.collection_items i"))
    decks[:]=json.loads(sql("select coalesce(json_agg(to_jsonb(i)-'user_id'-'updated_at' order by i.created_at),'[]') from public.decks i"))
    rows[:]=json.loads(sql("select coalesce(json_agg(json_build_object('id',id,'deck',deck_id,'card',card_id,'board',board,'quantity',quantity,'pinned',pinned)),'[]') from public.deck_cards"))
    l=json.loads(sql("select coalesce(json_agg(json_build_object('id',id,'card_id',card_id,'finish',finish,'direction',direction,'target',target,'created_at',created_at)),'[]') from public.price_follows")); FOL[:]=[setf(f) for f in l]
LLAMA=[]; ROTO={'v':None}
def api18(r):
    q=r.request; p=urlparse(q.url).path
    if q.method!='OPTIONS' and (p.endswith('/backups') or p.endswith('/backup_data') or p.endswith('/restore_data')):
        n=p.split('/')[-1]; b=q.post_data_json if q.method=='POST' else None; LLAMA.append((n,b and b.get('p_apply')))
        if ROTO['v']=='off': return r.abort('internetdisconnected')
        if ROTO['v']==n: return r.fulfill(status=500,headers=H,json={'message':'fallo simulado'})
        try:
            push()
            if n=='backups': o=json.loads(sql("select coalesce(json_agg(x),'[]') from (select id,kind,copies,decks,made_at,checked_at from public.backups order by made_at desc limit 100) x",YO))
            elif n=='backup_data': o=json.loads(sql("select public.backup_data()",YO))
            else:
                o=json.loads(sql("select public.restore_data(%s,%s,%s)"%(J_(b['p_content']) if b['p_content'] else 'null',"'%s'"%b['p_backup'] if b['p_backup'] else 'null',str(b['p_apply']).lower()),YO))
                if b['p_apply']:
                    pull()
                    if ROTO['v']=='perdida': return r.abort('connectionreset')
        except RuntimeError as e: return r.fulfill(status=400,headers=H,json={'message':str(e),'code':'P0001'})
        return r.fulfill(status=200,headers=H,json=o)
    return api17(r)
def llena():
    items.clear(); decks.clear(); rows.clear(); FOL.clear()
    for n,(num_,k,fin,extra) in enumerate([('2',2,'nonfoil',{}),('3',1,'foil',dict(purchase_price=2.5,location='Caja 1',notes='Con «comillas» y\nsalto')),('5',3,'nonfoil',{}),('7',1,'nonfoil',dict(location='Carpeta'))]):
        items.append({**dict(id=str(uuid.uuid4()),card_id=by[num_]['id'],quantity=k,finish=fin,language='es',condition='NM',purchase_price=None,location=None,notes=None,created_at=f'2026-12-2{n}T19:00:00.123456+00:00'),**extra})
    G=mazo(1,'Compañía de Thorin','modern',[(s,4) for s in spells]+[('189',14)]); mazo(2,'Dáin, señor de las Colinas de Hierro','commander',[('10',1),('189',30)],{'10':'commander'})
    FOL.append(setf(dict(id=str(uuid.uuid4()),card_id=by['5']['id'],finish='foil',direction='down',target=1.5,created_at='2026-12-28T08:00:00Z'))); return G
foto=lambda:sql("select md5(public.backup_data()::text)",YO)
with sync_playwright() as pw:
    b=pw.chromium.launch(**NAVEGADOR); mal=[0]; os.makedirs('bajadas',exist_ok=True)
    def ok(n,v,x=''):
        if not v: mal[0]+=1
        print('    bien' if v else '    MAL:',n,x if not v else '')
    for name,vp in (('movil',(390,844)),('pc',(1360,860))):
        sql("delete from public.backups"); llena(); push(); G=decks[0]['id']; F0=foto()
        c=b.new_context(viewport=dict(width=vp[0],height=vp[1]),service_workers='block',device_scale_factor=2 if name=='movil' else 1.5,has_touch=name=='movil',timezone_id='Europe/Madrid',locale='es-ES',accept_downloads=True); g=c.new_page(); errs=[]
        g.on('pageerror',lambda e:errs.append(str(e))); g.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'ERR_' not in m.text and 'status of' not in m.text else None); g.route('**/*supabase.co/**',con_once(api18)); g.route('**/*.scryfall.io/**',img2)
        B='http://localhost:4173/#/'; txt=lambda s:re.sub(r'\s+',' ',g.locator(s).last.inner_text().replace('\xa0',' ')); shot=lambda n:(g.wait_for_timeout(450),g.screenshot(path=f'{name}-R{n}.png'),print(name,n,'DESBORDA' if g.evaluate('document.documentElement.scrollWidth>innerWidth') else 'ok'))
        bt=lambda n:g.get_by_role('button',name=n,exact=True).locator('visible=true').last; aviso=lambda:' | '.join(g.locator('[data-sonner-toast]').all_inner_texts())
        g.goto(B); g.evaluate("s=>localStorage.setItem('sb-tqtzesrqrrsszcpwszkg-auth-token',JSON.stringify(s))",sess); g.goto(B+'ajustes'); g.reload(); g.wait_for_selector('.backup-last'); ok('sin copias todavía','se guarda esta noche' in txt('.backup-last'),txt('.backup-last'))
        push(); sql("select private.take_backups()"); g.reload(); g.wait_for_selector('.backup-last'); T=txt('.backup-last'); ok('fecha de la última y qué lleva',re.search(r'Última copia automática: hoy, \d+:\d\d, con 7 cartas y 2 mazos\.',T),T); g.wait_for_selector('#apertura',state='detached'); g.locator('.backup-last').scroll_into_view_if_needed(); g.evaluate('scrollBy(0,200)'); shot('1ajustes')
        with g.expect_download() as d: bt('Descargar copia').click()
        f=f'bajadas/{name}.json'; d.value.save_as(f); j=json.load(open(f)); ok('nombre con el día',re.fullmatch(r'grimorio-copia-\d{4}-\d\d-\d\d\.json',d.value.suggested_filename),d.value.suggested_filename); ok('el archivo lo lleva todo',len(j['items'])==4 and len(j['decks'])==2 and len(j['follows'])==1 and j['prefs']['theme']=='tinta' and j['items'][0].get('name') and 'made_at' in j); g.wait_for_timeout(300); ok('lo dice',"Copia descargada: 7 cartas y 2 mazos" in aviso().replace('\xa0',' '),aviso())
        # desastre: se borra todo
        items.clear(); decks.clear(); rows.clear(); FOL.clear(); g.reload(); g.wait_for_selector('.backup-last'); bt('Restaurar').click(); g.wait_for_selector('.backups'); shot('2lista'); ok('una copia guardada',g.locator('.backups li').count()==1)
        g.set_input_files('input[type=file]',f); g.wait_for_selector('.restore section'); T=txt('[role=dialog]'); print('   ',T); ok('resumen','Tienes 0, quedarán 7' in T and 'Vuelven 7:' in T and 'Vuelven: Compañía de Thorin, Dáin, señor' in T and 'En Siguiendo cambia 1 carta' in T and 'Ajustes' not in T,T); ok('mirar no cambia nada',items==[] and decks==[]); shot('3resumen')
        bt('Restaurar').click(); g.wait_for_selector('text=Copia restaurada'); g.wait_for_timeout(700); ok('panel cerrado y en Ajustes',g.locator('[role=dialog]').count()==0 and g.locator('h1').inner_text()=='Ajustes'); ok('idéntico a antes del desastre',foto()==F0); shot('4hecho')
        g.goto(B+'coleccion'); g.wait_for_timeout(500); ok('la colección se ve sin recargar','7' in txt('main') and 'The Hobbit' in txt('main')); g.goto(B+'mazos'); g.wait_for_timeout(400); ok('y los mazos',"Compañía de Thorin" in txt('main'))
        # cambios sueltos, copia guardada, y deshacer
        items[2]['quantity']=1; items.append(dict(id=str(uuid.uuid4()),card_id=by['9']['id'],quantity=2,finish='nonfoil',language='en',condition='NM',purchase_price=None,location=None,notes=None,created_at='2026-12-29T10:00:00+00:00')); items[3]['location']='Otra caja'; decks[0]['name']='Cambiado'; decks.append(dict(id=str(uuid.uuid4()),name='Mazo nuevo',description='',format='libre',built_at=None,created_at='2026-12-29T11:00:00+00:00')); push(); F1=foto()
        g.goto(B+'ajustes'); g.reload(); g.wait_for_selector('.backup-last'); bt('Restaurar').click(); g.wait_for_selector('.backups'); ok('y ahora está la de antes de restaurar',g.locator('.backups li').count()==2 and 'Antes de restaurar' in txt('.backups'),txt('.backups')); g.locator('.backups button',has_text='7 cartas').click(); g.wait_for_selector('.restore section'); T=txt('[role=dialog]'); print('   ',T); ok('dice qué vuelve, qué se quita y qué cambia','Vuelven 2:' in T and 'Se quitan 2:' in T and '1 copia cambia el coste, el sitio o las notas' in T and 'Se borra: Mazo nuevo' in T and 'Cambia: Compañía de Thorin' in T,T); shot('5mezcla')
        bt('Elegir otra').click(); g.wait_for_selector('.backups'); g.wait_for_timeout(500); ok('volver a la lista no cierra el panel',g.locator('[role=dialog]').count()==1); g.locator('.backups button',has_text='7 cartas').click(); g.wait_for_selector('.restore section'); bt('Restaurar').click(); g.wait_for_selector('text=Copia restaurada'); g.wait_for_timeout(600); ok('restaurada',foto()==F0); g.locator('[data-sonner-toast] button:has-text("Deshacer")').first.click(); g.wait_for_selector('text=Todo vuelve a estar como antes'); ok('deshecha',foto()==F1)
        # se pierde la respuesta al restaurar
        g.reload(); g.wait_for_selector('.backup-last'); bt('Restaurar').click(); g.wait_for_selector('.backups'); g.set_input_files('input[type=file]',f); g.wait_for_selector('.restore section'); ROTO['v']='perdida'; bt('Restaurar').click(); g.wait_for_selector('text=Copia restaurada'); ROTO['v']=None; ok('si se pierde la respuesta, lo comprueba y acierta',foto()==F0)
        # ajustes en el archivo
        k=json.load(open(f)); k['prefs']={**k['prefs'],'theme':'esmeralda','view':'list','raro':1,'basics':'si'}; json.dump(k,open('bajadas/ajustes.json','w')); g.reload(); g.wait_for_selector('.backup-last'); bt('Restaurar').click(); g.wait_for_selector('.backups'); g.set_input_files('input[type=file]','bajadas/ajustes.json'); g.wait_for_selector('.restore section'); T=txt('[role=dialog]'); ok('solo cambian los ajustes','El color, el idioma y las vistas' in T and 'Cartas' not in T.replace('cartas',''),T); bt('Restaurar').click(); g.wait_for_selector('text=Copia restaurada'); g.wait_for_timeout(300); pr=json.loads(g.evaluate("localStorage.getItem('grimorio_ui_prefs_v2')")); ok('ajustes puestos, sin lo que no vale',pr['theme']=='esmeralda' and pr['view']=='list' and pr['basics'] is True and 'raro' not in pr,pr); g.locator('[data-sonner-toast] button:has-text("Deshacer")').first.click(); g.wait_for_timeout(600); ok('deshacer devuelve los ajustes',g.evaluate('document.documentElement.dataset.theme')=='tinta')
        # igual, dañado, otro archivo, catálogo, fallos
        g.reload(); g.wait_for_selector('.backup-last'); bt('Restaurar').click(); g.wait_for_selector('.backups'); g.set_input_files('input[type=file]',f); g.wait_for_selector('text=Es igual que lo que tienes ahora'); ok('igual: sin botón de restaurar',g.locator('[role=dialog] button:has-text("Restaurar")').count()==0); shot('6igual'); bt('Elegir otra').click(); g.wait_for_selector('.backups')
        open('bajadas/otro.json','w').write('{"hola":1}'); open('bajadas/corto.json','w').write(open(f).read()[:900]); json.dump({**j,'items':[{**j['items'][0],'quantity':'tres'}]},open('bajadas/roto.json','w')); json.dump({**j,'version':9},open('bajadas/nueva.json','w')); json.dump({**j,'items':j['items']+[dict(card=str(uuid.uuid4()),set='zzz',number='1',name='Carta perdida',quantity=2,finish='nonfoil',language='es',condition='NM')]},open('bajadas/perdida.json','w'))
        for a in ('otro','corto'): g.set_input_files('input[type=file]',f'bajadas/{a}.json'); g.wait_for_selector('[role=dialog] [role=alert]'); ok(a,'no es una copia de Grimorio o está incompleto' in txt('[role=dialog]'))
        g.set_input_files('input[type=file]','bajadas/roto.json'); g.wait_for_selector('[role=dialog] [role=alert]:has-text("dañada")'); ok('dañada',True); shot('7danada'); bt('Elegir otra').click(); g.wait_for_timeout(200); g.set_input_files('input[type=file]','bajadas/nueva.json'); g.wait_for_selector('text=es de otra versión de Grimorio'); bt('Elegir otra').click(); g.wait_for_timeout(200)
        g.set_input_files('input[type=file]','bajadas/perdida.json'); g.wait_for_timeout(900); T=txt('[role=dialog]'); ok('carta que ya no existe','2 cartas de la copia ya no están' in T and 'Lo demás es igual' in T,T); print('   ',T); bt('Elegir otra').click(); g.wait_for_timeout(200); ok('nada ha cambiado',foto()==F0)
        items.pop(); ROTO['v']='restore_data'; g.set_input_files('input[type=file]',f); g.wait_for_selector('[role=dialog] [role=alert]'); ok('fallo del servidor: ofrece reintentar',bt('Reintentar').count()==1); ROTO['v']=None; bt('Reintentar').click(); g.wait_for_selector('.restore section'); ROTO['v']='restore_data'; bt('Restaurar').click(); g.wait_for_selector('[role=dialog] [role=alert]'); ok('si falla al restaurar, lo dice y sigue abierto',bt('Restaurar').is_enabled()); ROTO['v']=None; g.keyboard.press('Escape'); g.wait_for_timeout(600)
        ROTO['v']='off'; bt('Descargar copia').click(); g.wait_for_timeout(500); ok('sin conexión, lo dice','no contesta' in aviso(),aviso()); ROTO['v']=None
        g.evaluate(open(RAIZ+'node_modules/axe-core/axe.min.js').read()); bt('Restaurar').click(); g.wait_for_selector('.backups'); g.wait_for_timeout(500); v=g.evaluate("async()=>(await axe.run(document,{resultTypes:['violations']})).violations.map(v=>v.id+' '+v.nodes[0].target)"); ok('accesible',not v,v); print(name,'errores',errs); c.close()
    print('FALLOS',mal[0])
fin(mal[0])
