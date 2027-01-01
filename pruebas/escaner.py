# Escáner en vivo: la carta se apunta sola, sin foto. La cámara es la simulada de Chrome y el hilo que reconoce está sustituido:
# aquí se le dice qué ve en cada momento. Los modelos de verdad se miden aparte.
from comun import *
AXE=open(RAIZ+'node_modules/axe-core/axe.min.js').read()
HILO='''let ve=null;const uno=new Uint8Array([255,216,255,217]);new BroadcastChannel("prueba").onmessage=e=>{ve=e.data};
const sitio=(w,h)=>[[w*.3,h*.2],[w*.7,h*.2],[w*.7,h*.75],[w*.3,h*.75]].map(p=>ve&&ve.ancho?[w/2+(p[0]-w/2)*ve.ancho,p[1]]:p),carta=quad=>({quad,arts:ve.arts,real:1,crop:new Blob([uno],{type:"image/jpeg"})});
onmessage=({data:d})=>{const id=d.id,f=d.live??d.find;if(d.load)return postMessage({id,ready:1});
 if(d.print){const v=ve||{pie:["",""]};d.print.close();return setTimeout(()=>postMessage({id,lines:[...v.pie,...(d.search&&v.tiras||[])].map(text=>({text,sure:.9}))}),60)}
 if(d.kind){d.kind.close();return setTimeout(()=>postMessage({id,lines:[{text:ve&&ve.tipo||"",sure:.9}]}),60)}
 if(d.quads)return setTimeout(()=>postMessage({id,cards:d.quads.map(carta)}),60);
 const q=sitio(f.width,f.height),l=ve?[{quad:q,score:.9}]:[];
 setTimeout(()=>postMessage(d.live?{id,spots:l,seen:ve?carta(q):null,photo:f}:{id,found:l,photo:f},[f]),60)}'''
U=lambda k:'%08d-0000-4000-8000-000000000000'%k
base=next(c for c in D['cards'] if c['set_code']=='hob')
NUEVA,VIEJA=[next(s['code'] for s in D['sets'] if f(s['released_at'] or '')) for f in (lambda d:'2015'<d<'2026',lambda d:'1990'<d<'2010')]
def ficha(k,name,code,num): return {**base,'id':U(k),'oracle_id':U(900+k),'name':name,'name_es':None,'id_es':None,'set_code':code,'collector_number':num,'finishes':['nonfoil','foil'],'type_line':'Artifact'}
F={c['id']:c for c in (ficha(1,'Carta única',NUEVA,'10'),ficha(2,'Dos ediciones',NUEVA,'20'),ficha(3,'Dos ediciones','hob','30'),ficha(4,'Antigua',VIEJA,'40'),ficha(5,'Antigua',VIEJA,'41'),ficha(6,'Desviada',NUEVA,'60'),ficha(7,'Desviada','hob','70'),ficha(8,'Con sello','hob','80'),ficha(9,'Con sello','phob','80p'),{**ficha(10,'Española vieja',VIEJA,'50'),'id_es':U(50),'es_image':False},{**ficha(11,'Otra vieja',VIEJA,'51'),'id_es':U(51),'es_image':False},{**ficha(12,'Inglesa vieja',VIEJA,'52'),'id_es':U(52),'es_image':False})}
MAL={'v':False}; ENV=[]
def ap(r):
    q=r.request; u=urlparse(q.url); a={k:v[0] for k,v in parse_qs(u.query).items()}
    if q.method=='GET' and u.path.endswith('/cards') and (a.get('id','').startswith('in.') or 'collector_number' in a):
        if MAL['v']: return r.abort()
        l=[F[i] for i in a['id'][4:-1].split(',') if i in F] if 'id' in a else [c for c in F.values() if c['set_code'] in a['set_code'][4:-1].split(',') and c['collector_number'] in re.sub('["()]','',a['collector_number'][3:]).split(',')]
        return r.fulfill(status=200,headers=H,json=l)
    if u.path.endswith('/add_scanned') and q.method=='POST': ENV.append(q.post_data_json['p_lines']); return r.fulfill(status=200,headers=H,json=sum(x['quantity'] for x in ENV[-1]))
    return api3(r)
def datos(r):
    n=urlparse(r.request.url).path.split('/')[-1]
    if n=='lista.json': return r.fulfill(status=200,json=dict(cards=5,files=[dict(name=x,bytes=2,hash='0') for x in ('motor.dat','texto.onnx','busca.onnx','indice-en.bin')]+[dict(name='ediciones-es.json',bytes=2,hash='0')]))
    return r.fulfill(status=200,body='[]')
arte=lambda ids,sim=.85,**x:dict(arts=[dict(sim=sim,es=False,ids=[U(i) for i in ids]),dict(sim=.35,es=False,ids=[U(99)])],pie=['',''],**x)
with sync_playwright() as pw:
    b=pw.chromium.launch(**NAVEGADOR,args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']); mal=[0,0]
    def ok(n,v,x=''):
        mal[0 if v else 1]+=1; print('    bien:' if v else '    MAL:',n,'' if v else x)
    for name,vp in (('movil',(390,844)),('pequeno',(320,568)),('pc',(1360,860))):
        print(name); MAL['v']=False; ENV.clear()
        c=b.new_context(viewport=dict(width=vp[0],height=vp[1]),service_workers='block',has_touch=name!='pc',timezone_id='Europe/Madrid',locale='es-ES',permissions=['camera']); g=c.new_page(); errs=[]
        g.on('pageerror',lambda e:errs.append(str(e))); g.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'ERR_' not in m.text else None)
        g.route('**/*supabase.co/**',con_once(ap)); g.route('**/*.scryfall.io/**',img); g.route('**/escaner/**',datos); g.route('**/assets/worker-*.js',lambda r:r.fulfill(status=200,content_type='text/javascript',body=HILO))
        B='http://localhost:4173/#/'; E='.scan-camera [role=status]'; txt=lambda s:re.sub(r'\s+',' ',g.locator(s).first.inner_text()).replace('\xa0',' ')
        ver=lambda v:g.evaluate("v=>{(window.canal??=new BroadcastChannel('prueba')).postMessage(v)}",v)
        def dice(t,ms=6000):
            try: g.wait_for_function("([s,t])=>document.querySelector(s)?.innerText.replace(/\\s+/g,' ').includes(t)",arg=[E,t],timeout=ms); return True
            except Exception: return False
        lista=lambda:g.evaluate("()=>JSON.parse(localStorage.getItem('grimorio_escaner_u1')??'{}').scans?.map(s=>[s.state,s.card?.id.slice(0,8)*1||0,s.quantity])??[]")
        desb=lambda n:ok('sin desbordes: '+n,g.evaluate("document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.scan-camera button,.scan-camera a')].every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})"))
        g.goto(B.replace('#/','')); g.evaluate("s=>localStorage.setItem('sb-tqtzesrqrrsszcpwszkg-auth-token',JSON.stringify(s))",sess); g.reload(); g.goto(B+'escanear')
        g.wait_for_selector('.scan-download,.scan-camera'); g.locator('.scan-download button').count() and g.click('.scan-download button')
        ok('empieza sola',dice('Se detecta sola'),txt('main')); ok('sin botón de foto',g.locator('button[aria-label="Escanear"],.shutter').count()==0); ok('con marco',g.locator('.scan-guide').count()==1); desb('sin carta')
        ver(arte([1])); ok('se apunta sin tocar nada',dice('Carta única') and dice('En la lista'),txt(E)); ok('borde dorado',g.locator('.quad polygon').get_attribute('stroke')=='var(--primary)'); desb('con carta')
        g.wait_for_timeout(2500); ok('quieta delante no se repite',lista()==[['ready',1,1]],lista())
        g.click('button[aria-label^="Otra copia"]'); g.wait_for_timeout(200); ok('otra copia, a mano',lista()==[['ready',1,2]] and dice('2 copias'),lista())
        ver(None); g.wait_for_timeout(1500); ver(arte([1])); g.wait_for_timeout(1500); ok('si vuelve la misma, tampoco se repite sola',lista()==[['ready',1,2]],lista())
        ver(arte([2,3])); ok('varias ediciones: lee y, si no puede, lo deja para elegir',dice('La ilustración sale en 2 versiones') and lista()[0]==['pick',0,1],lista())
        ver({**arte([2,3]),'pie':['020/280 R',NUEVA.upper()+' • EN']}); g.wait_for_timeout(2500); ok('si luego se lee la edición, se completa sola',lista()[0]==['ready',2,1] and len(lista())==2,lista())
        ver({**arte([2,3]),'pie':['030/280 R','HOB • EN']}); g.wait_for_timeout(3000); ok('misma ilustración, otra edición: entra aparte',lista()[0]==['ready',3,1] and len(lista())==3,lista())
        ver({**arte([6,7]),'tiras':['nto. Roba una carta.','','070/280 R','HOBOEN','HOB • EN ANA']}); ok('edición fuera de su sitio: insiste y la encuentra',dice('Desviada') and lista()[0]==['ready',7,1],lista())
        ver(arte([4,5])); ok('antigua: no espera a leer lo que no lleva',dice('Antigua') and lista()[0][0]=='pick',lista())
        if name=='movil':
            ver(arte([9,8])); ok('igual salvo por un sello: entra la normal',dice('Con sello') and lista()[0]==['ready',8,1],lista())
            g.goto(B+'escanear/revisar'); g.wait_for_selector('.scan-review'); ok('y avisa del sello',txt('.scan-review').count('¿Lleva un sello?')==1,txt('.scan-review')); g.click('.scan-review a:has-text("Con sello")'); g.wait_for_selector('.scan-pick'); ok('se puede elegir la del sello',g.locator('.scan-pick [role=radio]').count()==2 and 'Hay otra igual con un sello' in txt('.scan-pick'),txt('.scan-pick'))
            g.click('.scan-pick [role=radio][aria-checked=false]'); g.click('.scan-pick button:has-text("Guardar")'); g.wait_for_selector('.scan-review'); g.wait_for_timeout(200); ok('elegida a mano, ya no avisa',lista()[0]==['ready',9,1] and '¿Lleva un sello?' not in txt('.scan-review'),lista())
            g.click('.scan-review li:has-text("Con sello") button[aria-label^="Quitar una copia"]'); g.goto(B+'escanear'); g.wait_for_selector('.scan-camera')
            idioma=lambda:g.evaluate("()=>JSON.parse(localStorage.getItem('grimorio_escaner_u1')).scans[0].language")
            def antigua(i,**x): a=arte([i],**x); a['arts'][0]['lead']=1.85; ver(a)
            antigua(10,tipo='Criatura - Elfo'); ok('antigua: lee que está en español',dice('Española vieja') and idioma()=='es',(txt(E),idioma()))
            antigua(12,tipo='Creature - Elf'); ok('antigua: lee que está en inglés',dice('Inglesa vieja') and idioma()=='en',(txt(E),idioma()))
            antigua(11); ok('si no se lee, el idioma de la app',dice('Otra vieja') and idioma()=='es',(txt(E),idioma()))
            for _ in range(3): g.evaluate("()=>{const k='grimorio_escaner_u1',d=JSON.parse(localStorage.getItem(k));d.scans.shift();localStorage.setItem(k,JSON.stringify(d))}")
            g.reload(); g.wait_for_selector('.scan-camera')
        ver(arte([1],.41)); ok('borrosa: aconseja',dice('No la veo bien'),txt(E)); ok('y ofrece buscarla',dice('Buscar por nombre'),txt(E)); desb('con consejo'); ok('borrosa: no apunta nada',len(lista())==5,lista())
        ver(arte([1],.41,ancho=2.4)); ok('demasiado cerca',dice('Aleja un poco'),txt(E)); ver(arte([1],.41,ancho=.3)); ok('demasiado lejos',dice('Acerca un poco'),txt(E))
        if name=='movil':
            ver(None); ok('sin ver nada un rato, avisa',dice('¿Hay una carta delante?',12000),txt(E)); g.evaluate(AXE); ver(arte([1],.41)); dice('Buscar por nombre',9000)
            v=g.evaluate("async()=>(await axe.run('.scan-camera',{resultTypes:['violations'],runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']})).violations.map(v=>[v.id,v.nodes[0].target.join(' ')])"); ok('accesible',not v,v)
        g.click('button:has-text("Buscar por nombre")'); g.wait_for_timeout(700); ok('buscar a mano abre la elección','#/escanear/elegir-' in g.url,g.url); g.goto(B+'escanear'); ver(None)
        g.wait_for_selector('.scan-camera'); ok('la cámara vuelve',g.locator('.scan-camera video').count()==1); g.wait_for_timeout(800); MAL['v']=True; ver(arte([2])); ok('sin conexión se guarda para luego',dice('Sin conexión',8000),(txt(E),lista())); MAL['v']=False
        g.click('a:has-text("Revisar")'); g.wait_for_selector('.scan-review'); ok('revisar',g.locator('.scan-review .ready li').count()>=3,txt('.scan-review')); ok('nada ha entrado todavía',ENV==[],ENV)
        g.click('.scan-review button:has-text("a mi álbum")'); g.wait_for_timeout(900); ok('se añade lo que está listo',len(ENV)==1 and dict(card=U(1),finish='nonfoil',language='en',quantity=2) in ENV[0],ENV)
        ok('sin errores',not errs,errs[:4]); c.close()
    # Sin cámara: se puede elegir una foto y se ve lo que sale.
    print('sin camara'); b.close(); b=pw.chromium.launch(**NAVEGADOR); c=b.new_context(viewport=dict(width=390,height=844),service_workers='block',locale='es-ES'); g=c.new_page(); g.route('**/*supabase.co/**',con_once(ap)); g.route('**/*.scryfall.io/**',img); g.route('**/escaner/**',datos); g.route('**/assets/worker-*.js',lambda r:r.fulfill(status=200,content_type='text/javascript',body=HILO))
    g.goto(B.replace('#/','')); g.evaluate("s=>localStorage.setItem('sb-tqtzesrqrrsszcpwszkg-auth-token',JSON.stringify(s))",sess); g.reload(); g.goto(B+'escanear'); g.wait_for_selector('.scan-download button').click() if g.locator('.scan-camera').count()==0 else None
    g.wait_for_selector('.scan-camera [role=alert]'); ok('lo dice','elegir una foto' in txt('.scan-camera [role=alert]') or 'elige una foto' in txt('.scan-camera [role=alert]'),txt('.scan-camera')); g.wait_for_selector('button[aria-label="Elegir una foto"]:not([disabled])'); ver(arte([1])); g.wait_for_timeout(200)
    g.set_input_files('input[type=file]',dibujo('Carta',488,680,1)); ok('con una foto se ve el resultado',dice('Carta única'),txt('.scan-camera'))
    b.close(); print('FALLAN' if mal[1] else 'TODO BIEN',mal[1]); sys.exit(1 if mal[1] else 0)
