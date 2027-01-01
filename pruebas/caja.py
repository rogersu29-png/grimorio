# Caja: fotos a varias cartas, que vuelven con cada una enmarcada: verde si la tiene y rojo si le falta. El hilo que reconoce está
# sustituido por uno que sabe dónde ha puesto la prueba cada carta. Los modelos de verdad se miden aparte.
from comun import *
AXE=open(RAIZ+'node_modules/axe-core/axe.min.js').read()
W,HH=1200,1600
HILO='''let e=null;const uno=new Uint8Array([255,216,255,217]);new BroadcastChannel("caja").onmessage=m=>{e=m.data};
const c=new OffscreenCanvas(8,8),x=c.getContext("2d",{willReadFrequently:true}),W=%d,H=%d;
const donde=(k,w,h)=>{const a=k.w/2,t=a*88/63;return [[k.x-a,k.y-t],[k.x+a,k.y-t],[k.x+a,k.y+t],[k.x-a,k.y+t]].map(([x,y])=>[x*w/W,y*h/H])};
const cerca=(u,v)=>(e?.cartas??[]).map(k=>({k,d:Math.hypot(k.x-u,k.y-v)/k.w})).sort((a,b)=>a.d-b.d)[0],medio=q=>[(q[0][0]+q[2][0])/2,(q[0][1]+q[2][1])/2];
let w=1,h=1;onmessage=({data:d})=>{const id=d.id;if(d.load)return postMessage({id,ready:1});
 if(d.print){x.drawImage(d.print,d.print.width/2-4,d.print.height/2-4,8,8,0,0,8,8);const p=x.getImageData(0,0,8,8).data;let r=0,g=0;for(let i=0;i<256;i+=4){r+=p[i];g+=p[i+1]}d.print.close();
  const k=(e?.cartas??[]).find(k=>Math.abs(k.x-r/64/255*W)<k.w/2&&Math.abs(k.y-g/64/255*H)<k.w*.75);return setTimeout(()=>postMessage({id,lines:(k?.pie??["",""]).map(text=>({text,sure:.9}))}),20)}
 if(d.find){w=d.find.width;h=d.find.height;}const b=d.find;
 if(d.find)return setTimeout(()=>postMessage({id,found:(e?.cartas??[]).map(k=>({quad:donde(k,w,h),score:.9})),photo:b},[b]),e?.lento??5);
 setTimeout(()=>postMessage({id,cards:d.quads.map(q=>{const [u,v]=medio(q),m=cerca(u*W/w,v*H/h);return {quad:q,arts:(d.crop?0:m?.k.vivo)||m?.k.arts||[],real:m?.k.real??1,crop:new Blob([uno],{type:"image/jpeg"})}})}),e?.lento??5)}'''%(W,HH)
def degradado():
    if not os.path.exists('degradado.png'):
        im=Image.new('RGB',(W,HH)); im.putdata([(round(x/W*255),round(y/HH*255),90) for y in range(HH) for x in range(W)]); im.save('degradado.png')
    return 'degradado.png'
U=lambda k:'%08d-0000-4000-8000-000000000000'%k
base=next(c for c in D['cards'] if c['set_code']=='hob'); NUEVA=next(s['code'] for s in D['sets'] if '2015'<(s['released_at'] or '')<'2026'); VIEJAS=[s['code'] for s in D['sets'] if '1990'<(s['released_at'] or '')<'2010'][:2]
def ficha(k,name,code,num,eur,foil=None,o=None): return {**base,'id':U(k),'oracle_id':U(900+(o or k)),'name':name,'name_es':None,'id_es':None,'set_code':code,'collector_number':num,'finishes':['nonfoil'],'type_line':'Artifact','eur':eur,'eur_foil':foil,'eur_min':eur if eur is not None else foil}
F={c['id']:c for c in (ficha(1,'Falta una',NUEVA,'10',3.2,9.5),ficha(2,'Falta dudosa',VIEJAS[0],'20',12),ficha(3,'Falta dudosa',VIEJAS[1],'21',.8,o=2),ficha(4,'La tengo','hob','40',5),ficha(5,'Otra edición',NUEVA,'50',2.5),ficha(6,'Otra edición','hob','51',7,o=5),ficha(7,'Con letra',NUEVA,'70',1.1),ficha(8,'Con letra','hob','71',4.4,o=7),ficha(9,'Parecida',NUEVA,'90',.3),ficha(10,'Parecida dos','hob','91',.4),ficha(11,'Sin precio','hob','92',None))}
MAL={'v':False}; ESC=[]; cards.update(F)
def ap(r):
    q=r.request; u=urlparse(q.url); a={k:v[0] for k,v in parse_qs(u.query).items()}
    if q.method not in('GET','OPTIONS') and '/rest/' in u.path: ESC.append((q.method,u.path))
    if q.method=='GET' and u.path.endswith('/cards') and (a.get('id','').startswith('in.') or 'collector_number' in a):
        if MAL['v']: return r.abort()
        l=[F[i] for i in a['id'][4:-1].split(',') if i in F] if 'id' in a else [c for c in F.values() if c['set_code'] in a['set_code'][4:-1].split(',') and c['collector_number'] in re.sub('["()]','',a['collector_number'][3:]).split(',')]
        return r.fulfill(status=200,headers=H,json=l)
    return api3(r)
def datos(r):
    n=urlparse(r.request.url).path.split('/')[-1]
    return r.fulfill(status=200,json=dict(cards=5,files=[dict(name=x,bytes=2,hash='0') for x in ('motor.dat','texto.onnx','busca.onnx','indice-en.bin','ediciones-es.json')])) if n=='lista.json' else r.fulfill(status=200,body='[]')
O=lambda i:U(900+{3:2,6:5,8:7}.get(i,i))[:8]
A=lambda ids,sim=.85,otra=99:[dict(sim=sim,es=False,ids=[U(i) for i in ids],oracle=O(ids[0])),dict(sim=.35 if otra==99 else sim-.02,es=False,ids=[U(otra)],oracle=O(otra))]
def pagina(arts,w=350,**x): return [dict(x=W/2+(i%3-1)*w*1.05,y=HH/2+(i//3-1)*w*88/63*1.05,w=w,**(a if isinstance(a,dict) else dict(arts=a)),**x) for i,a in enumerate(arts) if a]
def tengo(k,n=1): c=F[U(k)]; cards[c['id']]=c; items.append(dict(id=str(uuid.uuid4()),card_id=c['id'],quantity=n,finish='nonfoil',language='en',condition='NM',purchase_price=None,location=None,notes=None,created_at='2026-12-28T20:00:00'))
def shot(g,n): g.screenshot(path=n+'.png')
with sync_playwright() as pw:
    b=pw.chromium.launch(**NAVEGADOR,args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']); mal=[0,0]
    def ok(n,v,x=''):
        mal[0 if v else 1]+=1; print('    bien:' if v else '    MAL:',n,'' if v else x)
    for name,vp in (('movil',(390,844)),('pequeno',(320,568)),('pc',(1360,860))):
        print(name); MAL['v']=False; ESC.clear(); items.clear(); tengo(4,2); tengo(6,3)
        c=b.new_context(viewport=dict(width=vp[0],height=vp[1]),service_workers='block',has_touch=name!='pc',timezone_id='Europe/Madrid',locale='es-ES',permissions=['camera']); g=c.new_page(); errs=[]
        g.on('pageerror',lambda e:errs.append(str(e))); g.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'ERR_' not in m.text else None)
        g.route('**/*supabase.co/**',con_once(ap)); g.route('**/*.scryfall.io/**',img); g.route('**/escaner/**',datos); g.route('**/assets/worker-*.js',lambda r:r.fulfill(status=200,content_type='text/javascript',body=HILO))
        B='http://localhost:4173/#/'; txt=lambda s:re.sub(r'\s+',' ',g.locator(s).first.inner_text()).replace('\xa0',' '); al=lambda s:[re.sub(r'\s+',' ',x).replace('\xa0',' ') for x in g.locator(s).all_inner_texts()]
        ver=lambda cartas,**x:g.evaluate("v=>{(window.canal??=new BroadcastChannel('caja')).postMessage(v)}",dict(cartas=cartas,**x))
        desb=lambda n:ok('sin desbordes: '+n,g.evaluate("document.documentElement.scrollWidth<=innerWidth"))
        LISTO='.box-camera button[aria-label="Elegir una foto"]:not([disabled])'
        def acaba(): g.wait_for_selector('.shot'); g.wait_for_timeout(150); g.wait_for_function("()=>!document.querySelector('.box-camera .animate-spin')",timeout=30000); g.wait_for_timeout(150)
        def foto(cartas,**x): g.wait_for_selector(LISTO); ver(cartas,**x); g.wait_for_timeout(80); g.set_input_files('.box-camera input[type=file]',degradado()); acaba()
        def lista(): g.click('.box-camera a:has-text("Lista")'); g.wait_for_selector('.box')
        def camara(): g.click('button[aria-label="Otra foto"]'); g.wait_for_selector(LISTO)
        def vaciar(): g.click('.box button:has-text("Vaciar")'); g.wait_for_selector(LISTO)
        marcas=lambda:[x.replace('\xa0',' ') for x in g.eval_on_selector_all('.shot button',"l=>l.map(e=>e.getAttribute('aria-label'))")]
        color=lambda s='.shot':g.eval_on_selector_all(s+' polygon[data-kind]',"l=>l.map(e=>e.dataset.kind)")
        def axe(n):
            g.evaluate(AXE); v=g.evaluate("async()=>(await axe.run(document,{resultTypes:['violations'],runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']})).violations.map(v=>[v.id,v.nodes[0].target.join(' ')])"); ok('accesible: '+n,not v,v)
        g.goto(B.replace('#/','')); g.evaluate("s=>localStorage.setItem('sb-tqtzesrqrrsszcpwszkg-auth-token',JSON.stringify(s))",sess); g.reload(); g.goto(B+'escanear')
        g.wait_for_selector('.scan-download,.scan-camera'); g.locator('.scan-download button').count() and g.click('.scan-download button')
        g.click('.scan-camera a:has-text("Caja")'); g.wait_for_selector(LISTO); ok('el botón Caja abre la cámara de caja',g.url.endswith('#/escanear/caja')); desb('cámara')
        ok('todo cabe',g.evaluate("[...document.querySelectorAll('.box-camera button,.box-camera a')].every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1})"))
        # en directo, antes de hacer la foto
        P=[A([1]),A([2,3]),A([4]),A([5]),dict(arts=A([7,8]),pie=['070/280 R',NUEVA.upper()+' • EN']),A([9],.6,10),A([11]),A([1]),dict(arts=[dict(sim=.36,es=False,ids=[U(98)])])]
        ver(pagina(P)); g.wait_for_function("()=>document.querySelectorAll('.box-camera polygon[data-kind=missing]').length===5&&document.querySelectorAll('.box-camera polygon[data-kind=mine]').length===2",timeout=40000); ok('en directo ya las pinta','Te faltan 5' in txt('.tally') and 'Tienes 2' in txt('.tally'),txt('.box-camera')); axe('cámara')
        ver([]); g.wait_for_function("()=>!document.querySelector('.box-camera polygon')"); g.click('button[aria-label="Hacer la foto"]:not([disabled])'); acaba(); ok('sin cartas lo dice','No se ve ninguna carta' in txt('.box-camera [role=status]'),txt('.box-camera')); ok('la foto se queda en pantalla',g.url.endswith('#/escanear/caja-foto')); camara()
        # la foto sale movida, pero en directo ya se había reconocido ahí mismo; la segunda se parecía a otra cosa y no cuenta
        ver(pagina([dict(arts=A([1],.45,10),vivo=A([1])),dict(arts=A([9],.45,10),vivo=A([4]))])); g.wait_for_function("()=>document.querySelectorAll('.box-camera polygon[data-kind=missing]').length===1&&document.querySelectorAll('.box-camera polygon[data-kind=mine]').length===1",timeout=40000); g.click('button[aria-label="Hacer la foto"]:not([disabled])'); acaba(); ok('lo visto en directo cuenta al hacer la foto',color()==['missing','unknown'] and marcas()[0].startswith('Falta una'),(color(),marcas())); g.click('button[aria-label="Quitar esta foto"]'); g.wait_for_selector(LISTO)
        foto(pagina(P)); M=marcas(); ok('nueve cartas marcadas, por filas',len(M)==9,M); K=color()
        ok('rojo las que faltan, verde las que tiene y blanco las dudosas',K==['missing','missing','mine','mine','missing','unknown','missing','missing','unknown'],K)
        ok('cada una con lo suyo',M[0]=='Falta una: te falta, 3,20 €' and M[1]=='Falta dudosa: te falta, desde 0,80 €' and M[2]=='La tengo: la tienes' and M[3]=='Otra edición: la tienes en otra edición' and M[5].startswith('¿Cuál es?') and M[7]==M[0] and M[8].startswith('No se reconoce'),M)
        ok('lee la edición si solo así se sabe',M[4]=='Con letra: te falta, 1,10 €',M[4])
        R=txt('.tally'); ok('resumen de la foto','Te faltan 5' in R and 'Tienes 2' in R and '2 por elegir' in R and 'desde 5,10 €' in R,R); desb('foto'); axe('foto'); shot(g,'caja-foto-'+name)
        ok('el marco cae sobre la carta',g.evaluate("(()=>{const s=document.querySelector('.shot polygon[data-kind]').getBoundingClientRect(),b=document.querySelector('.shot button').getBoundingClientRect();return Math.abs(s.left-b.left)<6&&Math.abs(s.bottom-b.bottom)<6})()"))
        lista(); R=txt('.metrics'); ok('resumen: faltan y coste','Te faltan 4 de 6 cartas' in R and '5,10 € mínimo' in R and 'Ya las tienes 2' in R,R)
        L=al('.missing li'); ok('faltan, de más cara a menos',[x.split(' ')[0]+' '+x.split(' ')[1] for x in L]==['Falta una','Con letra','Falta dudosa','Sin precio'] and 'Sale 2 veces' in L[0] and 'foil 9,50 €' in L[0] and 'Sin precio' in L[3],L)
        ok('grupos',any('Tienes 3 de otra edición' in x for x in al('.have li')) and any('Tienes 2' in x for x in al('.have li')) and len(al('.unknown li'))==2,(al('.have li'),al('.unknown li'))); desb('lista'); axe('lista'); shot(g,'caja-lista-'+name)
        g.click('.box [role=radio]:has-text("Solo la misma")'); g.wait_for_timeout(150); ok('solo la misma edición: pasa a faltar',any('Otra edición' in x for x in al('.missing li')) and len(al('.have li'))==1,al('.missing li')); g.go_back(); g.wait_for_selector('.shot'); ok('y en la foto se pone en rojo',color()[3]=='missing',color()); lista(); g.click('.box [role=radio]:has-text("cualquier edición")'); g.wait_for_timeout(150)
        # elegir edición
        g.click('.missing li:has-text("Falta dudosa") button'); g.wait_for_selector('[role=dialog]'); g.wait_for_timeout(450); ok('ediciones con su precio',len(al('[role=dialog] [role=radio]'))==2 and '12,00 €' in txt('[role=dialog]') and '0,80 €' in txt('[role=dialog]'),txt('[role=dialog]')); axe('elegir')
        g.click('[role=dialog] [role=radio]:has-text("12,00")'); g.wait_for_timeout(150); ok('al elegir cambia el precio','16,30 €' in txt('.metrics') and '1 sin precio' in txt('.metrics'),txt('.metrics'))
        g.click('[role=dialog] button:has-text("Ver la ficha")'); g.wait_for_timeout(1000); ok('ver la ficha','Falta dudosa' in txt('[role=dialog]') and 'Ver la ficha' not in txt('[role=dialog]'),txt('[role=dialog]')); g.click('[role=dialog] button[aria-label=Cerrar]'); g.wait_for_selector('[role=dialog]',state='detached'); ok('y se vuelve a la lista',g.url.endswith('#/escanear/caja-lista') and g.locator('.box').count()==1,g.url)
        # dudosa entre dos cartas, tocándola en la foto
        g.go_back(); g.wait_for_selector('.shot'); g.click('.shot button[aria-label^="¿Cuál es?"]'); g.wait_for_selector('[role=dialog]'); g.wait_for_timeout(450); ok('una propuesta por carta',len(al('[role=dialog] [role=radio]'))==2,al('[role=dialog] [role=radio]')); g.click('[role=dialog] [role=radio]:has-text("Parecida dos")'); g.wait_for_timeout(450); g.click('[role=dialog] button[aria-label=Cerrar]'); g.wait_for_selector('[role=dialog]',state='detached'); ok('al elegirla se pinta',color()[5]=='missing' and 'Parecida dos' in marcas()[5],(color(),marcas()))
        # por su nombre, y quitar
        lista(); g.click('.unknown li:has-text("No se reconoce") button'); g.wait_for_selector('[role=dialog] input'); g.wait_for_timeout(450); g.fill('[role=dialog] input','smaug'); g.wait_for_selector('[role=dialog] [role=radio]'); ok('buscar por nombre','Smaug' in txt('[role=dialog] [role=radio]')); g.click('[role=dialog] button:has-text("Quitar de la caja")'); g.wait_for_selector('[role=dialog]',state='detached'); g.wait_for_timeout(300); ok('quitar',g.locator('.unknown').count()==0 and g.url.endswith('#/escanear/caja-lista'),g.url)
        # ir y volver, y otra foto
        antes=al('.missing li'); g.goto(B+'portal'); g.wait_for_timeout(500); g.goto(B+'escanear/caja-lista'); g.wait_for_selector('.box li'); ok('se conserva al ir y volver',al('.missing li')==antes)
        # el móvil cierra la app: al volver a abrirla sigue todo
        g.wait_for_timeout(1000); g.reload(); g.goto(B+'escanear/caja-lista'); g.wait_for_selector('.missing li',timeout=8000); ok('sigue ahí si se cierra la app',al('.missing li')==antes,al('.missing li')); g.goto(B+'escanear/caja-foto'); g.reload(); g.wait_for_selector('.strip button',timeout=8000); ok('abierta en una foto, empieza por la cámara',g.url.endswith('#/escanear/caja'),g.url); g.click('.strip button >> nth=-1'); g.wait_for_selector('.shot img'); g.wait_for_timeout(200); ok('con sus fotos y sus marcos',len(marcas())==8 and g.evaluate("document.querySelector('.shot img').naturalWidth>100") and color()[:3]==['missing','missing','mine'],(marcas(),color())); lista()
        g.click('.box button:has-text("Otra foto")'); foto(pagina([A([1]),A([4]),A([9])])); ok('otra foto, con sus cartas',len(marcas())==3 and color()==['missing','mine','missing'],(marcas(),color())); ok('tira con las dos fotos',[x.split(': ')[1] for x in g.eval_on_selector_all('.strip button',"l=>l.map(e=>e.getAttribute('aria-label'))")][-2:]==['te faltan 6','te faltan 2'],g.eval_on_selector_all('.strip button',"l=>l.map(e=>e.getAttribute('aria-label'))"))
        g.click('.strip button >> nth=-2'); g.wait_for_timeout(100); ok('se puede volver a la de antes',len(marcas())==8,marcas()); lista(); ok('suma sin repetir',any(x.startswith('Parecida ') for x in al('.missing li')) and sum('Falta una' in x for x in al('.missing li'))==1 and 'Sale 3 veces' in ' '.join(al('.missing li')),al('.missing li'))
        g.go_back(); g.wait_for_selector('.shot'); g.click('.strip button >> nth=-1'); g.click('button[aria-label="Quitar esta foto"]'); g.wait_for_selector(LISTO); lista(); ok('al quitar una foto se van las que solo salían en ella',not any(x.startswith('Parecida ') and 'dos' not in x for x in al('.missing li')) and 'Sale 2 veces' in ' '.join(al('.missing li')),al('.missing li'))
        vaciar(); ok('vaciar vuelve a la cámara sin nada',g.locator('.box-camera a:has-text("Lista")').count()==0 and g.locator('.strip').count()==0)
        foto(pagina([A([1]) for _ in range(9)],w=100)); ok('si salen pequeñas, pide acercarse','Más de cerca' in txt('.box-camera [role=status]') and len(marcas())==9,(len(marcas()),txt('.box-camera [role=status]'))); lista(); vaciar()
        # un hueco vacío de la página no es una carta
        foto(pagina([A([1]),dict(arts=A([4],.3),real=.1)])); ok('un hueco vacío no se marca',marcas()==['Falta una: te falta, 3,20 €'],marcas()); lista(); vaciar()
        # sin conexión: el color no espera
        MAL['v']=True; foto(pagina([A([5]),A([2,3])])); ok('sin conexión ya se sabe cuáles tiene',color()==['mine','missing'],color()); lista(); ok('y se guarda para luego','Se sabrá cuál es cuando vuelva internet' in txt('.unknown'),txt('.box')); MAL['v']=False; g.evaluate("dispatchEvent(new Event('online'))"); g.wait_for_selector('.have li'); ok('se resuelve al volver','Otra edición' in txt('.have li')); vaciar()
        ver(pagina(P),lento=150); g.wait_for_selector(LISTO); g.set_input_files('.box-camera input[type=file]',degradado()); g.wait_for_selector('.shot'); ok('avisa de por dónde va','Buscando las cartas' in txt('.box-camera [role=status]') or 'Mirando 9 cartas' in txt('.box-camera [role=status]'),txt('.box-camera [role=status]')); g.goto(B+'coleccion'); g.wait_for_timeout(1500); ok('salir a medias no rompe nada',not errs,errs[:3])
        ok('no toca la colección',not [x for x in ESC if 'collection' in x[1] or 'add_' in x[1] or 'change' in x[1] or 'apply' in x[1]],ESC); ok('sin errores',not errs,errs[:4]); c.close()
    b.close(); print('FALLAN' if mal[1] else 'TODO BIEN',mal[1]); sys.exit(1 if mal[1] else 0)
