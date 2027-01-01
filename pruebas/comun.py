# Simulacro de los datos de Grimorio para las pruebas de pantalla. Nada de aquí habla con la base de datos real.
import collections,datetime,math,os,subprocess
from PIL import Image,ImageDraw
AQUI=os.path.dirname(os.path.abspath(__file__))+'/'; RAIZ=os.path.dirname(AQUI[:-1])+'/'
# El Chrome del equipo si lo hay; si no, el que instala Playwright.
NAVEGADOR=dict(executable_path='/usr/bin/google-chrome') if os.path.exists('/usr/bin/google-chrome') else {}
import json,time,uuid,re,sys
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
D=json.load(open(AQUI+'datos.json'))
for n,x in enumerate(D['sets']):
    x['cover_id']=('3b087bd4-0' if x['code']=='hob' else '%08x-x'%n) if n%9 else None; x['cover_artist']='Kekai Kotaki'
    if x['total']==0: x['total']=x['total_base']=200+n; x['cards_synced_at']='x'
IDX={c['id']:k for k,c in enumerate(D['cards'])}; cards={c['id']:c for c in D['cards']}; items=[]; decks=[]; rows=[]
import datetime
cmc=lambda m: sum(int(x) if x.isdigit() else 0 if x=='X' else 1 for x in re.findall(r'\{([^}]+)\}',(m or '').split(' // ')[0]))
MINI=lambda c:{**c,'cmc':cmc(c['mana_cost'])}
sess={"access_token":"x.eyJzdWIiOiJ1In0.x","token_type":"bearer","expires_in":360000,"expires_at":int(time.time())+360000,"refresh_token":"r","user":{"id":"u1","email":"prueba@example.test","aud":"authenticated","app_metadata":{},"user_metadata":{},"created_at":"2026-01-01"}}
H={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"}
SIN=set(); SET={}; CH={}; BAN={'v':False}
LOG=[]; FAIL={'decks':False}
import math
HOY=lambda n=0:(datetime.date.today()-datetime.timedelta(days=n)).isoformat()
# Lo que estaba por salir cuando se tomaron los datos sigue por salir: sus fechas se cuentan desde hoy y los torneos son del año que viene.
for x in D['sets']:
    if (x['released_at'] or '')>'2027-01-31': x['released_at']=HOY((datetime.date(2026,12,29)-datetime.date.fromisoformat(x['released_at'])).days)
SIG=datetime.date.today().year+1
PD=lambda:HOY(1)
VALOR=lambda: sum(i['quantity']*((cards[i['card_id']]['eur'] if i['finish']=='nonfoil' else cards[i['card_id']]['eur_foil']) or 0) for i in items)
DIAS=[0]
def VAL():
    # Serie que acaba en el valor de hoy. A mitad entran 20 euros en cartas.
    t=VALOR(); n=DIAS[0]; out=[]; v=t
    if not items: return []
    for k in range(n+1):
        flow=20 if k==12 and n>12 else 0; r=1+0.004*math.sin(k*1.3)+0.0008
        prev=(v-flow)/r; out.append(dict(day=HOY(k),total_eur=round(v,2),copies=5,unpriced=0,price_change=round(v-flow-prev,2) if k<n else None,moved=flow if k<n else None,price_day=HOY(k))); v=prev
    return out[::-1]
def HIST(id):
    c=cards[id]; out=[]
    if c['eur_min'] is None: return []
    for k in range(1,91):
        if k%11==5 or 40<k<47: continue
        if k>35 and k%7: continue
        g=1+0.25*math.sin(k/9)*min(1,k/6)
        out.append(dict(day=HOY(k),eur=c['eur'] and round(c['eur']*g,2),foil=c['eur_foil'] and round(c['eur_foil']*g,2),weekly=k>35,source=1 if k<3 else 3))
    return out[::-1]
for x_ in D['cards']: x_['cmc']=sum(int(y) if y.isdigit() else 0 if y=='X' else 1 for y in re.findall(r'\{([^}]+)\}',(x_['mana_cost'] or '').split(' // ')[0]))
# Las que no tienen texto oficial llevan una traducción propia. Con None, una que tampoco la tiene; con «//», una carta de arte, sin texto.
PROPIO={}
def ORA(a):
    n=next((c for c in D['cards'] if 'eq.'+str(c['oracle_id'])==a.get('oracle_id')),D['cards'][0])
    es=len(n['name'])%3!=0
    o={"power":"4" if "Creature" in (n["type_line"] or "") else None,"toughness":"5" if "Creature" in (n["type_line"] or "") else None,"oracle_text":"Vigilance\n{2}{W}, {T}: Put a +1/+1 counter on target creature you control.\n{G/W}{W/P}: This creature gains trample. Add {C} or {S}.\nCycling {X}{2/U}","text_es":"Vigilancia.\n{2}{W}, {T}: Pon un contador +1/+1 sobre la criatura objetivo que controles.\n{G/W}{W/P}: Esta criatura gana la habilidad de arrollar. Agrega {C} o {S}.\nCiclo {X}{2/U}" if es else None,"type_es":"Criatura legendaria — Mediano ciudadano" if es else None,"es_set":"hob" if es else None,"own_es":None if es else PROPIO.get(n["name"],"Vigilancia.\n{2}{W}, {T}: Pon un contador +1/+1 sobre la criatura objetivo que controlas."),"legalities":{"modern":"legal","vintage":"restricted"}}
    if PROPIO.get(n["name"])=='//': o.update(oracle_text='\n//\n',text_es=None,own_es=None)
    return o
def dibujo(texto,w,h,n=0):
    """Las imágenes son inventadas: en el repositorio no hay ilustraciones de cartas."""
    p=f'dibujos/{w}x{h}-{n%12}-{re.sub("[^A-Za-z0-9]","",texto)[:24]}.png'
    if not os.path.exists(p):
        os.makedirs('dibujos',exist_ok=True); c=[int(127+90*math.sin(n*1.7+k*2.1)) for k in range(3)]; im=Image.new('RGB',(w,h),tuple(c)); d=ImageDraw.Draw(im)
        for k in range(6): d.ellipse((w*(k*37%100)/100-40,h*(k*53%100)/100-40,w*(k*37%100)/100+60,h*(k*53%100)/100+60),fill=tuple(int(x*.7) for x in c))
        d.text((12,12),texto[:26],fill=(255,255,255)); im.save(p)
    return p
def img(r):
    u=r.request.url; n=sum(map(ord,u.split('/')[-1]))
    if u.endswith('.svg') or 'svgs' in u or 'card-symbols' in u: return r.fulfill(status=200,headers={**H,'content-type':'image/svg+xml'},body='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="#cbb26a"/></svg>')
    return r.fulfill(path=dibujo('',626,457,n) if 'art_crop' in u else dibujo('Carta',488,680,n))
def api(r):
    q=r.request; u=urlparse(q.url); p=u.path; a={k:v[0] for k,v in parse_qs(u.query).items()}
    if q.method=='OPTIONS': return r.fulfill(status=200,headers=H)
    J=lambda x:r.fulfill(status=200,headers=H,json=x)
    page=lambda l:J(l[int(a.get('offset',0)):][:int(a.get('limit',1000))])
    if p.endswith('/token'): return J(sess)
    if p.endswith('/sets'): return page(D['sets'])
    if p.endswith('/cards') and 'set_code' in a: return page([c for c in D['cards'] if a['set_code']=='eq.'+c['set_code']])
    if p.endswith('/collection_items'):
        l=[{**i,'card':cards[i['card_id']]} for i in items if 'card_id' not in a or a['card_id']=='eq.'+i['card_id']]
        if q.method=='PATCH':
            for i in items:
                if a['id']=='eq.'+i['id']: i.update(q.post_data_json)
            return r.fulfill(status=204,headers=H)
        return page(l)
    if p.endswith('/my_decks'):
        if FAIL['decks']: return r.fulfill(status=500,headers=H,json={'message':'fallo simulado'})
        out=[]
        for d in decks[::-1]:
            if a.get('p_deck') and a['p_deck']!=d['id']: continue
            cs=[]
            for x in rows:
                if x['deck']!=d['id']: continue
                c=cards[x['card']]; same=[k for k in cards.values() if k['oracle_id']==c['oracle_id'] and k['eur_min'] is not None]
                cs.append(dict(id=x['id'],board=x['board'],quantity=x['quantity'],pinned=x['pinned'],legal=None if d['format']=='libre' or c['name'] in SIN else ('not_legal' if c['name'].startswith('Troop') else 'legal'),identity=c['colors'],copies=0 if c['type_line'].startswith('Basic') else None,low=c['eur_min'] if x['pinned'] else min([k['eur_min'] for k in same],default=None),card=MINI(c)))
            out.append({**d,'cards':sorted(cs,key=lambda z:(z['card']['cmc'],z['card']['name']))})
        return J(out)
    if p.endswith('/set_deck_card'):
        b=q.post_data_json; LOG.append(('set',b['p_delta'])); o=cards[b['p_card']]['oracle_id']
        m=[x for x in rows if x['deck']==b['p_deck'] and x['board']==b['p_board'] and (x['card']==b['p_card'] or (not x['pinned'] and cards[x['card']]['oracle_id']==o))]
        if m:
            m[0]['quantity']+=b['p_delta']
            if m[0]['quantity']<=0: rows.remove(m[0])
        elif b['p_delta']>0: rows.append(dict(id=str(uuid.uuid4()),deck=b['p_deck'],card=b['p_card'],board=b['p_board'],quantity=b['p_delta'],pinned=False))
        return J(1)
    if p.endswith('/edit_deck_card'):
        b=q.post_data_json; x=next(x for x in rows if x['id']==b['p_row'])
        if b['p_board']: x['board']=b['p_board']
        if b['p_card']: x['card']=b['p_card']
        if b['p_pinned'] is not None: x['pinned']=b['p_pinned']
        return r.fulfill(status=204,headers=H)
    if p.endswith('/match_cards'):
        out=[]; LOG.append(('match',len(q.post_data_json['p'])))
        for x in q.post_data_json['p']:
            k=x['name'].lower().replace('’',"'"); l=[c for c in D['cards'] if k in (c['name'].lower(),c['name'].lower().split(' // ')[0],(c['name_es'] or '-').lower())]
            e=[c for c in l if c['set_code']==(x.get('set') or '').lower() and c['collector_number']==x.get('num')]
            if l: out.append(dict(i=x['i'],exact=bool(e),card=MINI((e or l)[0])))
        return J(out)
    if p.endswith('/create_deck'):
        b=q.post_data_json; d=dict(id=str(uuid.uuid4()),name=b['p_name'],description=b.get('p_about') or '',plan=b.get('p_plan') or 'want',format=b['p_format'],built_at=None,created_at=datetime.datetime.now().isoformat()); decks.append(d)
        for x in b['p_cards']: rows.append(dict(id=str(uuid.uuid4()),deck=d['id'],card=x['card'],board=x['board'],quantity=x['quantity'],pinned=x['pinned']))
        LOG.append(('create',b['p_cards'])); return J(d['id'])
    if p.endswith('/copy_deck'):
        o=next(d for d in decks if d['id']==q.post_data_json['p_deck']); n={**o,'id':str(uuid.uuid4()),'name':'Copia de '+o['name'],'built_at':None}; decks.append(n)
        rows.extend([{**x,'id':str(uuid.uuid4()),'deck':n['id']} for x in rows if x['deck']==o['id']]); return J(n['id'])
    if p.endswith('/search_deck_cards'):
        seen={}
        for c in D['cards']:
            if a['q'].lower() in c['name'].lower(): seen.setdefault(c['oracle_id'],c)
        return J([MINI(c) for c in list(seen.values())[:40]])
    if p.endswith('/decks'):
        if q.method=='POST':
            b=q.post_data_json; d=dict(id=str(uuid.uuid4()),name=b['name'],description='',format=b['format'],built_at=None,created_at=datetime.datetime.now().isoformat()); decks.append(d); return r.fulfill(status=201,headers=H,json=d)
        d=next(d for d in decks if a['id']=='eq.'+d['id'])
        if q.method=='PATCH': d.update({k:v for k,v in q.post_data_json.items() if k!='updated_at'})
        if q.method=='DELETE': decks.remove(d); rows[:]=[x for x in rows if x['deck']!=d['id']]
        return r.fulfill(status=204,headers=H)
    if p.endswith('/cards') and 'oracle_id' in a: return J([MINI(c) for c in D['cards'] if a['oracle_id']=='eq.'+c['oracle_id']])
    if p.endswith('/price_changes'):
        out=[]
        for n,k in enumerate(dict.fromkeys(i['card_id'] for i in items)):
            c=cards[k]; f=[1/1.1,1/.9,1][n%3]
            if n%7!=6 and int(a.get('p_days',1))<100: out.append(dict(card_id=k,day=time.strftime('%Y-%m-%d'),prev_day=HOY(1+int(a.get('p_days',1))),prev_eur=c['eur'] and c['eur']*f,prev_eur_foil=c['eur_foil'] and c['eur_foil']*f,prev_eur_etched=None))
        return page(out)
    if p.endswith('/change_item'):
        b=q.post_data_json
        for i in list(items):
            if i['id']==b['p_item']:
                i['quantity']+=b['p_delta']
                if i['quantity']<=0: items.remove(i)
        return J(1)
    if p.endswith('/edit_copies'):
        b=q.post_data_json; o=next(i for i in items if i['id']==b['p_item']); k=b['p_count'] or o['quantity']; n={**o,**b['p_patch'],'quantity':k,'id':str(uuid.uuid4())}
        o['quantity']-=k
        if o['quantity']<=0: items.remove(o)
        items.append(n); return r.fulfill(status=204,headers=H)
    if p.endswith('/change_quantity'):
        b=q.post_data_json; k=[i for i in items if (i['card_id'],i['finish'],i['language'],i['condition'])==(b['p_card'],b['p_finish'],b['p_language'],b['p_condition'])]
        if k:
            k[0]['quantity']+=b['p_delta']
            if k[0]['quantity']<=0: items.remove(k[0])
        elif b['p_delta']>0: items.append(dict(id=str(uuid.uuid4()),card_id=b['p_card'],quantity=b['p_delta'],finish=b['p_finish'],language=b['p_language'],condition=b['p_condition'],purchase_price=None,location=None,notes=None,created_at='2026-12-28T20:00:%02d'%len(items)))
        return J(1)
    if p.endswith('/search_cards'): return J([c for c in D['cards'] if a['q'].lower() in c['name'].lower()][:120])
    if p.endswith('/my_valuation'): return page(VAL())
    if p.endswith('/card_history'): return page(HIST(a['p_card']))
    if p.endswith('/sync_state'): return J({"sets_synced_at":"2026-12-28T19:05:00Z","prices_day":PD(),"db_mb":273,"last_run_at":"2026-12-28T19:05:00Z","last_error":None})
    if p.endswith('/valuation_snapshots'): return page([dict(day='2026-12-%02d'%d,total_eur=100+d*3%17,copies=5,unique_cards=5) for d in range(10,28)])
    if p.endswith('/price_history'): return page([])
    if p.endswith('/price_readings'): return J([{'file_at':HOY(1)+'T01:41:32+00:00' if 'HOY' in globals() else '2026-12-28T01:41:32+00:00'}])
    if p.endswith('/oracles') and a.get('oracle_id','').startswith('in.'):
        ids=a['oracle_id'][4:-1].split(','); return J([dict(oracle_id=c['oracle_id'],legalities={'modern':'banned' if c['name']=='Attercop' and BAN['v'] else 'legal','commander':'not_legal' if c['name']==BAN.get('cmd') else 'legal'},color_identity=c['colors'],edhrec_rank=n) for n,c in enumerate({c['oracle_id']:c for c in D['cards'] if c['oracle_id'] in ids}.values())])
    if p.endswith('/oracles'): return J([ORA(a)])
    if p.endswith('/archivist_settings'):
        if q.method=='POST': SET.clear(); SET.update(q.post_data_json); return r.fulfill(status=201,headers=H)
        return J([{k:v for k,v in SET.items() if k not in ('user_id','updated_at')}] if SET else [])
    if p.endswith('/archivist_changes'): return J(sorted(CH.values(),key=lambda c:c['created_at'],reverse=True))
    if '/archivist_' in p:
        b=q.post_data_json; ahora=datetime.datetime.now().astimezone().isoformat(); err=lambda m:r.fulfill(status=400,headers=H,json={'message':m})
        plain=lambda o:next((i for i in items if (i['card_id'],i['finish'],i['language'],i['condition'])==(o['card'],o['finish'],o['language'],o['condition']) and i['purchase_price'] is None and not i['location'] and not i['notes']),None)
        row=lambda c,o:next((x for x in rows if x['deck']==c['deck_id'] and x['card']==o['card'] and x['board']==o['board']),None)
        cur=lambda c,o:((plain(o) if c['area']=='collection' else row(c,o)) or {'quantity':0})['quantity']
        def put(c,k):
            for o in c['ops']:
                x=plain(o) if c['area']=='collection' else row(c,o); l=items if c['area']=='collection' else rows
                if o[k]==0: l.remove(x)
                elif x: x['quantity']=o[k]
                elif c['area']=='collection': items.append(dict(id=str(uuid.uuid4()),card_id=o['card'],quantity=o[k],finish=o['finish'],language=o['language'],condition=o['condition'],purchase_price=None,location=None,notes=None,created_at='2026-12-28T21:00:%02d'%(len(items)%60)))
                else: rows.append(dict(id=str(uuid.uuid4()),deck=c['deck_id'],card=o['card'],board=o['board'],quantity=o[k],pinned=False))
        if p.endswith('_propose'):
            if SET and not SET['propose_collection' if b['p_area']=='collection' else 'propose_decks']: return err('Falta el permiso de proponer cambios.')
            d=next((d for d in decks if d['id']==b['p_deck']),None); c=dict(id=str(uuid.uuid4()),area=b['p_area'],deck_id=b['p_deck'],deck_name=(d or b['p_ops'][0]).get('name'),ops=[],status='pending',result=None,created_at=ahora,closed_at=None)
            c['ops']=b['p_ops'] if b['p_area']=='new_deck' else [{**o,'name':cards[o['card']]['name'],'before':cur(c,o)} for o in b['p_ops'] if cur(c,o)!=o['after']]
            CH[c['id']]=c; return J(c)
        c=CH[b['p_id']]; c['closed_at']=ahora
        if p.endswith('_discard'): c['status']='discarded'; return J(c)
        k='before' if p.endswith('_apply') else 'after'
        if c['area']=='new_deck':
            if k=='before': d=dict(id=str(uuid.uuid4()),name=c['ops'][0]['name'],description='',format=c['ops'][0]['format'],built_at=None,created_at=ahora); decks.append(d); c['deck_id']=d['id']; rows.extend(dict(id=str(uuid.uuid4()),deck=d['id'],**{**x}) for x in c['ops'][0]['cards'])
            else: decks[:]=[d for d in decks if d['id']!=c['deck_id']]
        else:
            m=next((o for o in c['ops'] if cur(c,o)!=o[k]),None)
            if m and k=='before': c['status']='stale'; c['result']=f"{m['name']}: había {m[k]} y ahora hay {cur(c,m)}."; return J(c)
            if m: return err(f"No se puede deshacer. {m['name']}: había {m[k]} y ahora hay {cur(c,m)}.")
            put(c,'after' if k=='before' else 'before')
        c['status']='applied' if k=='before' else 'undone'; return J(c)
    print('SIN MOCK',q.method,q.url); J([])


def HIST(id):
    c=cards[id]; out=[]; h=int(id[:6],16) if re.match('[0-9a-f]{6}',id) else 7
    f=lambda k:1+0.16*math.sin(k/13+h%7)-0.16*math.sin(1/13+h%7)+0.012*math.sin(k*2.1+h)-0.012*math.sin(2.1+h)
    for k in range(1,91):
        if k>35 and k%7: continue
        out.append(dict(day=HOY(k),eur=c['eur'] and round(c['eur']*f(k),2),foil=c['eur_foil'] and round(c['eur_foil']*f(k),2),weekly=k>35,source=1 if k<3 else 3))
    return out[::-1]
def api2(r):
    if urlparse(r.request.url).path.endswith('/price_changes'):
        out=[]
        for k in {x['card']['id'] for x in FO}|{i['card_id'] for i in items}:
            h=HIST(k); out.append(dict(card_id=k,day=h[-1]['day'],prev_day=h[-2]['day'],prev_eur=h[-2]['eur'],prev_eur_foil=h[-2]['foil'],prev_eur_etched=None))
        return r.fulfill(status=200,headers=H,content_type='application/json',body=json.dumps(out))
    return api(r)

# ---- Mercado: ofertas, seguimiento y buscador simulados, con las mismas reglas que la base de datos ----
hob=[x for x in D['cards'] if x['set_code']=='hob']; by={}
for x in hob: by.setdefault(x['name'].split(' // ')[0],[]).append(x)
FOL=[]; REQ=[]; FAILF={'v':False}
def Q(c):
    k=int(re.sub(r'\D','',c['collector_number']) or 0); r=[.66,.74,.81,.58,.7][k%5]; a=[.98,1.03,.95,1.01][k%4]; z=lambda v,m:None if v is None else round(v*m*100)
    q=dict(low=z(c['eur'],r),low_foil=z(c['eur_foil'],r),avg30=z(c['eur'],a),avg30_foil=z(c['eur_foil'],a))
    if c['id']==RARA: q['low_foil']=2299999; q['avg30_foil']=1010000
    return q
RARA=next(x['id'] for x in by['Smaug the Magnificent'] if x['collector_number']=='249')
def prc(f): c=cards[f['card_id']]; return None if (c.get('eur_missing') if f['finish']=='nonfoil' else c.get('foil_missing')) else c['eur'] if f['finish']=='nonfoil' else c['eur_foil']
def met(f): p=prc(f); return f['target'] is not None and p is not None and (p<=f['target'] if f['direction']=='down' else p>=f['target'])
def setf(f): m=met(f); f.update(hit_day=HOY(1) if m else None,hit_price=prc(f) if m else None,seen=True); return f
FV=lambda f:{**{k:v for k,v in f.items()},'card':MINI(cards[f['card_id']])}
def api3(r):
    q=r.request; u=urlparse(q.url); p=u.path; a={k:v[0] for k,v in parse_qs(u.query).items()}; J=lambda d,s=200:r.fulfill(status=s,headers={**H,'content-type':'application/json'},body=json.dumps(d))
    if q.method=='OPTIONS': return r.fulfill(status=200,headers=H)
    if p.endswith('/price_changes'):
        out=[]
        for k in {f['card_id'] for f in FOL}|{i['card_id'] for i in items}:
            h=HIST(k)
            if len(h)>1: out.append(dict(card_id=k,day=h[-1]['day'],prev_day=h[-2]['day'],prev_eur=h[-2]['eur'],prev_eur_foil=h[-2]['foil'],prev_eur_etched=None))
        return J(out)
    if p.endswith('/search_cards'):
        w=a['q'].strip().lower(); assert 'quote:card_quotes' in a['select'] and a['max_rows']=='250',a
        NOM=lambda c:(c['name']+' '+(c['name_es'] or '')).lower()
        if len(w)<3:
            # Como en la base de datos: una versión de cada carta que empieza así, sesenta como mucho.
            uno={}; [uno.setdefault(c['oracle_id'],c) for c in D['cards'] if re.search(r'(^|[^a-z0-9])'+re.escape(w),NOM(c))]; l=list(uno.values())[:60]
        else: l=[c for c in D['cards'] if w in NOM(c)]
        return J([{**MINI(c),'quote':Q(c)} for c in l][:250])
    if p.endswith('/card_quotes'):
        if a['card_id'].startswith('in.'): return J([dict(card_id=k,**Q(cards[k])) for k in a['card_id'][4:-1].split(',') if k in cards])
        c=cards[a['card_id'][3:]]; return J([Q(c)])
    if p.endswith('/sync_state'): return J(dict(prices_day=HOY(1),quotes_day=HOY(1),db_mb=326,last_run_at=HOY(0)+'T06:00:00Z',last_error=None))
    if p.endswith('/price_follows'):
        REQ.append((q.method,a,q.post_data))
        if FAILF['v'] and q.method!='GET': return J({'message':'Fallo de prueba','code':'X'},400)
        if q.method=='GET': return J([FV(f) for f in FOL])
        if q.method=='POST':
            b=json.loads(q.post_data); assert set(b)=={'card_id','finish','direction','target'},b
            f=setf(dict(id=str(uuid.uuid4()),created_at=HOY(0)+'T08:00:%02dZ'%len(FOL),**b)); FOL.insert(0,f); return J(FV(f),201)
        ids=a['id'][3:].split(',') if a['id'].startswith('eq.') else a['id'][4:-1].split(',')
        if q.method=='DELETE': FOL[:]=[f for f in FOL if f['id'] not in ids]; return J([],200)
        b=json.loads(q.post_data)
        for f in FOL:
            if f['id'] in ids: f.update(b); 'seen' in b or setf(f)
        l=[FV(f) for f in FOL if f['id'] in ids]; return J(l[0] if 'vnd.pgrst.object' in q.headers.get('accept','') else l)
    return api(r)


# ---------- Mazos ----------
hob=[c for c in D['cards'] if c['set_code']=='hob']; by={c['collector_number']:c for c in hob}
def img2(r):
    u=r.request.url
    if 'svgs' in u or 'art_crop' in u or 'symbols' in u: return img(r)
    id=u.split('/')[-1][:-4]; c=cards.get(id) or next((c for c in hob if c.get('id_es')==id),None)
    return r.fulfill(path=dibujo(c['name'],488,680,sum(map(ord,c['name'])))) if c else img(r)
ESCRIBE=[]
def api17(r):
    q=r.request; u=urlparse(q.url); p=u.path; a={k:v[0] for k,v in parse_qs(u.query).items()}
    if q.method not in('GET','OPTIONS') and '/rest/' in p: ESCRIBE.append((q.method,p))
    if p.endswith('/oracles') and a.get('oracle_id','').startswith('in.') and 'oracle_text' in a.get('select',''):
        T={'Plains':'({T}: Add {W}.)','Mountain':'({T}: Add {R}.)','Forest':'({T}: Add {G}.)','Elven Passage':'{T}: Add {C}.\n{T}, Pay 1 life: Add one mana of any color.'}
        w=a['oracle_id'][4:-1].split(','); return r.fulfill(status=200,headers=H,json=[dict(oracle_id=o,oracle_text=T.get(n,'')) for o,n in {c['oracle_id']:c['name'] for c in D['cards']}.items() if o in w])
    return api3(r)
def mazo(n,name,fmt,cs,board={}):
    i=f'00000000-0000-4000-8000-00000000000{n}'; decks.append(dict(id=i,name=name,description='',format=fmt,built_at=None,created_at=f'2026-12-29T10:00:0{n}'))
    for num_,k in cs: rows.append(dict(id=str(uuid.uuid4()),deck=i,card=by[num_]['id'],board=board.get(num_,'main'),quantity=k,pinned=False))
    return i
spells=[c['collector_number'] for c in hob[:8]]; ROJA=next(c['collector_number'] for c in hob if '{R}{R}' in (c['mana_cost'] or ''))

# ---------- Cambios que no se repiten ----------
# apply_once: traduce al simulacro de cada cambio y no aplica dos veces la misma clave, como la base de datos.
import json as _j
HECHO={}; DE=[]
NOMBRES={'change_quantity':dict(card='p_card',delta='p_delta',finish='p_finish',language='p_language',condition='p_condition'),'change_item':dict(item='p_item',delta='p_delta'),'edit_copies':dict(item='p_item',patch='p_patch',count='p_count'),'set_deck_card':dict(deck='p_deck',card='p_card',board='p_board',delta='p_delta'),'create_deck':dict(name='p_name',format='p_format',cards='p_cards',plan='p_plan',about='p_about'),'copy_deck':dict(deck='p_deck')}
class Pide:
    def __init__(s,q,op,b): s.method='POST'; s.url=q.url.replace('/apply_once','/'+op); s.headers=q.headers; s.post_data_json=b; s.post_data=_j.dumps(b)
class Ruta:
    def __init__(s,q): s.request=q; s.out=None; s.cortada=False
    def fulfill(s,**k): s.out=k
    def abort(s,*a): s.cortada=True
def con_once(api):
    def f(r):
        q=r.request
        if q.method!='POST' or not q.url.split('?')[0].endswith('/apply_once'): return api(r)
        b=q.post_data_json; k=b['p_key']; DE.append(b['p'].get('user'))
        if k not in HECHO:
            m=NOMBRES[b['p_op']]; falsa=Ruta(Pide(q,b['p_op'],{m[n]:v for n,v in b['p'].items() if n!='user'}))
            if b['p_op']=='create_deck' and not b['p'].get('cards'): falsa.request.url=q.url.split('/rpc/')[0]+'/decks?select=id'; falsa.request.post_data_json=dict(name=b['p']['name'],format=b['p']['format']); falsa.request.post_data=_j.dumps(falsa.request.post_data_json)
            api(falsa)
            if falsa.cortada: return r.abort('internetdisconnected')
            if falsa.out.get('status',200)>=300: return r.fulfill(**falsa.out)
            v=falsa.out.get('json'); v=_j.loads(falsa.out['body']) if v is None and falsa.out.get('body') else v; v=v['id'] if isinstance(v,dict) and 'id' in v else v; HECHO[k]=None if v is None else str(v) if not isinstance(v,(list,dict)) else _j.dumps(v)
        return r.fulfill(status=200,headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','content-type':'application/json'},body=_j.dumps(HECHO[k]))
    return f

# ---------- Portal ----------
# Datos del Portal para las pruebas. Se carga después de t17 (usa hob, cards, IDX, items, FOL…).
import subprocess
def carta(id,name,es,setn,num_,eur_,foil=None):
    c={**hob[0],'id':id,'name':name,'name_es':es,'id_es':None,'set_code':setn,'collector_number':num_,'eur':eur_,'eur_foil':foil,'eur_min':eur_,'rarity':'rare','oracle_id':str(uuid.uuid4()),'finishes':['nonfoil','foil']}; cards[id]=c; IDX[id]=0; return c
MOV=[]; 
for k,p,v,id,n,es,s,num_ in json.load(open(AQUI+'movimientos.json')): MOV.append(dict(kind=k,price=p,prev=v,day='2026-12-29',prev_day='2026-12-22',card=carta(id,n,es,s,num_,p)))
MOV.append({**MOV[-1],'kind':'up','day':'2026-12-20','prev_day':'2026-12-13','price':999})
N=lambda i,s,t,d,r=False:dict(id=i,source=s,title=t,url=f'https://{"godcards.es" if s=="godcards" else "www.mtggoldfish.com"}/{i}',rumor=r,published_at=d)
NEWS=[N(1,'mtggoldfish','Podcast 620: Grading Magic in 2026','2026-12-28T20:13:57+00:00'),N(2,'godcards','Arena Direct de Avatar: The Last Airbender en MTG Arena del 5 al 11 de enero, con cajas de sobres de premio','2026-12-28T20:00:00+00:00'),N(3,'mtggoldfish','Channel Fireball (1995) vs. Mono-Black Necro (1996) | Best Standard Deck Ever Top 32','2026-12-28T16:00:01+00:00'),N(4,'mtggoldfish','Weekly Update (Dec 27): Ranking All Commander Decks from 2026','2026-12-28T04:00:02+00:00'),N(5,'godcards','Arena Direct de Powered Cube en MTG Arena del 25 al 27 de diciembre, con cajas de Star Trek de premio','2026-12-21T20:01:00+00:00'),N(6,'godcards','World of Warcraft podría ser una de las colecciones de Universes Beyond de Magic en 2027','2026-12-20T09:05:00+00:00',True),N(7,'mtggoldfish','Vintage 101: A Look Back at 2026','2026-12-16T16:00:01+00:00'),N(8,'godcards','Feldon\'s Candy Cane es la carta promocional navideña de Magic de 2026','2026-12-15T15:00:00+00:00'),N(9,'godcards','Commander desprohíbe Griselbrand y Sylvan Primordial y rehace los brackets con 10 Game Changers nuevos','2026-12-14T20:00:00+00:00')]
V=lambda i,n,f,c,p,a,z,t,u:dict(id=i,name=n,format=f,city=c,place=p,starts=a,ends=z,note=t,url=u)
EVE=[V(9,'Torneo pasado','Modern','Madrid',None,'2026-12-01','2026-12-02',None,'https://pasado.es/'),V(1,'Regional Championship Bilbao','Standard','Bilbao','Bilbao Exhibition Centre',f'{SIG}-02-12',f'{SIG}-02-14','Hay que clasificarse para el torneo principal. Los paralelos son aparte.','https://www.fanfinity.gg/bilbao'),V(2,'Magic Spotlight: Zhalfir','Pioneer','Valencia','Feria Valencia',f'{SIG}-10-15',f'{SIG}-10-17','Se juega con entrada.','https://www.fanfinity.gg/zhalfir'),V(3,'CommandFest Valencia','Commander','Valencia','Feria Valencia',f'{SIG}-10-15',f'{SIG}-10-17','Un fin de semana de partidas de Commander.','https://www.fanfinity.gg/commandfest'),V(4,'Spanish Legacy Nationals','Legacy','Toda España',None,None,None,'Ligas locales que clasifican para el nacional de Legacy.','https://slnreporter.vercel.app/'),V(5,'Circuito cEDH España','Commander','Toda España',None,None,None,'Commander competitivo: torneos que puntúan para una final por invitación.','https://cedhspain.github.io/')]
COPIA={'v':[dict(checked_at=datetime.datetime.now(datetime.timezone.utc).isoformat())]}; MALP=set()
# ---------- Catálogo de mazos: de tienda y de torneo. Todo inventado menos los nombres de los tipos ----------
TIPOS=[('Commander Deck','2026-06-13'),('Theme Deck','1998-03-02'),('Jumpstart','2024-11-15'),('Duel Deck','2012-09-07'),('World Championship Deck','2003-08-10'),('Arena Starter Deck','2025-02-01'),('Tipo Nuevo','2026-11-01')]
# De qué expansión es cada mazo: dos con sus mazos de Commander aparte, dos con pocos y unos que no salieron con ninguna.
DE_SET=lambda i:'sos' if i%12==4 else ['hob','hoc','trk','trc','msh','q01'][i%6]
def CAT():
    """Listas de números como las de la base de datos, y sus cartas."""
    if CATALOGO: return CATALOGO
    B=[c for c in hob if 'Basic' in (c['type_line'] or '')]; X=[c for c in hob if 'Basic' not in (c['type_line'] or '') and 'Land' not in (c['type_line'] or '')]; N=len(X)
    def bits(l): return sum(b for k,b in zip('WUBRG',(1,2,4,8,16)) if any(k in (c['colors'] or []) for c in l))
    def fila(id,name,typ,sc,day,cs,ev,place,player,lost=0):
        lead,mate=cs[0][0],cs[1][0]; CARTAS[id]=dict(cs=cs,name=name,typ=typ,set=sc,day=day,ev=ev,place=place,player=player,lost=lost)
        return [id,name,typ,sc,day,bits([c for c,_,b in cs]),sum(n for _,n,_ in cs),round(sum(n*(c['eur_min'] or 0) for c,n,_ in cs if 'Basic' not in c['type_line'])*100),0,0,lead['id'],lead['name'],lead['name_es'],'Kekai Kotaki',ev,place,player,None if name or cs[0][2]=='commander' else mate['name'],None if name or cs[0][2]=='commander' else mate['name_es'],0,0]
    tienda=[]; k=0
    for i in range(84):
        t,day=TIPOS[i%7]; cs=[(X[(i*7+j*3)%N],1 if t=='Commander Deck' else 2,'commander' if t=='Commander Deck' and j==0 else 'main') for j in range(12)]
        cs=[c for m,c in enumerate(cs) if c[0]['id'] not in [y[0]['id'] for y in cs[:m]]]; cs.append((B[i%len(B)],24,'main')); tienda.append(fila(1000+i,f'Mazo de prueba {i+1}',t,DE_SET(i),day,cs,None,None,None,3 if i==1 else 0))
    eventos=[[1,'World Championship 32 in Atlanta, USA','Standard','2026-11-13',127,3],[2,'Regional Championship - SCG CON Los Angeles - Season 5 - Round 1 - Saturday - 9:00 am','Modern','2026-10-10',1228,3]]+[[3+i,f'{["Modern","Legacy","Pauper"][i%3]} Challenge 32',['Modern','Legacy','Pauper'][i%3],f'2026-12-{27-i:02d}',32,1] for i in range(20)]+[[30,'cEDH $5K Commander Celebration','Commander','2026-10-09',76,2]]
    torneo=[]
    for e in eventos:
        # Del regional falta el mazo del campeón: la fuente solo trae el de draft y no se guarda.
        for p in range(2 if e[0]==2 else 1,5):
            k+=1; four=e[2]=='Commander'; cs=[(X[(e[0]*11+p*5+j*4)%N],1 if four else 4,'commander' if four and j==0 else 'side' if j==9 and not four else 'main') for j in range(10)]
            cs=[c for m,c in enumerate(cs) if c[0]['id'] not in [y[0]['id'] for y in cs[:m]]]; cs.append((B[k%len(B)],20,'main')); torneo.append(fila(5000+k,None,None,None,None,cs,e[0],p,f'Jugadora {p}'))
    torneo.sort(key=lambda d:next(e[3] for e in eventos if e[0]==d[14]),reverse=True)
    CATALOGO.update(shop=dict(decks=tienda,events=[]),event=dict(decks=torneo,events=sorted(eventos,key=lambda e:e[3],reverse=True))); return CATALOGO
CATALOGO={}; CARTAS={}; MALC={'v':False}
def estante(kind,basicas):
    """Como la función «shelf»: cuenta las que se tienen de cada mazo y lo que valen, y aparte las básicas que se dan por hechas."""
    o=collections.Counter()
    for i in items: o[cards[i['card_id']]['oracle_id']]+=i['quantity']
    out=[]
    for d in CAT()[kind]['decks']:
        cs=CARTAS[d[0]]['cs']; libre=sum(n for c,n,_ in cs if 'Basic' in c['type_line']) if basicas else 0
        mias=[(c,min(n,o[c['oracle_id']])) for c,n,_ in cs if not(basicas and 'Basic' in c['type_line'])]
        out.append(d[:9]+[libre+sum(n for _,n in mias)]+d[10:19]+[libre,round(sum(n*(c['eur_min'] or 0) for c,n in mias if 'Basic' not in c['type_line'])*100)])
    return dict(decks=out,events=CAT()[kind]['events'])
def uno_del_estante(id):
    CAT(); d=CARTAS.get(id)
    if not d: return None
    e=next((dict(name=x[1],format=x[2],held=x[3],players=x[4],level=x[5],url='https://melee.gg/Tournament/View/1') for x in CAT()['event']['events'] if x[0]==d['ev']),None); a,b=d['cs'][0][0],d['cs'][1][0]
    return dict(id=id,name=d['name'],type=d['typ'],set_code=d['set'],released=d['day'],lost=d['lost'],place=d['place'],player=d['player'],url=f'https://melee.gg/Decklist/View/{id}' if e else None,lead=a['name'],lead_es=a['name_es'],mate=None if d['name'] or d['cs'][0][2]=='commander' else b['name'],mate_es=None if d['name'] or d['cs'][0][2]=='commander' else b['name_es'],lead_id=a['id'],event=e,
        format=e['format'].lower() if e else 'commander' if d['typ']=='Commander Deck' else 'libre',cards=[dict(id=f"{b}-{c['id']}",board=b,quantity=n,pinned=False,legal='legal',identity=c['colors'] or [],copies=0 if 'Basic' in c['type_line'] else None,low=c['eur_min'],card=MINI(c)) for c,n,b in d['cs']])
def api19(r):
    q=r.request; p=urlparse(q.url).path.split('/')[-1]
    if q.method=='GET' and p in ('shelf','shelf_deck'):
        a={k:v[0] for k,v in parse_qs(urlparse(q.url).query).items()}
        if MALC['v']: return r.fulfill(status=500,headers=H,json={'message':'fallo simulado'})
        return r.fulfill(status=200,headers=H,json=estante(a['p_kind'],a.get('p_basics','true')=='true') if p=='shelf' else uno_del_estante(int(a['p_id'])))
    T={'market_movers':MOV,'news':NEWS,'events':EVE}
    if q.method=='GET' and p in T:
        if p in MALP: return r.fulfill(status=500,headers=H,json={'message':'fallo simulado'})
        return r.fulfill(status=200,headers=H,json=[{**m,'card':MINI(m['card'])} for m in MOV] if p=='market_movers' else T[p])
    if q.method=='GET' and p=='backups' and 'kind=eq.daily' in q.url: return r.fulfill(status=200,headers=H,json=COPIA['v'])
    if q.method=='GET' and p=='backups': return r.fulfill(status=200,headers=H,json=[dict(id='1',kind='daily',copies=60,decks=2,made_at=COPIA['v'][0]['checked_at'],checked_at=COPIA['v'][0]['checked_at'])] if COPIA['v'] else [])
    return api17(r)
img3=img2
def sigo():
    FOL.clear()
    for i,(id,n,es,s,k,p) in enumerate([('470ca3f4-29aa-4c4c-8ff2-8cdd70c69943','Field of the Dead','Cañón de los muertos','m20','247',29.98),('c8505bc8-218f-4b56-be78-ebde535ebaa0','Vampiric Tutor','Tutor vampírico','6ed','161',43.76),('a9407b60-8921-4531-bdbe-9a82aaa38d28','Lord of Atlantis','Señor de la Atlántida','tsb','24',7.17)]):
        carta(id,n,es,s,k,p); FOL.append(setf(dict(id=str(uuid.uuid4()),card_id=id,finish='nonfoil',direction='down',target=[20,45,None][i],created_at=f'2026-12-2{i}T08:00:00Z')))
def llenar(k=30):
    items.clear()
    for n,c in enumerate(hob[:k]): items.append(dict(id=str(uuid.uuid4()),card_id=c['id'],quantity=1+n%3,finish=c['finishes'][0],language='es' if n%2 else 'en',condition='NM',purchase_price=None,location=None,notes=None,created_at='2026-12-28T19:00:00Z'))
def dos():
    decks.clear(); rows.clear()
    mazo(1,'Compañía de Thorin','modern',[(s,4) for s in spells]+[(ROJA,4),('189',14),('192',10)]); mazo(2,'Dáin, señor de las Colinas de Hierro','commander',[(spells[7],1),('189',30),('3',1)],{spells[7]:'commander'})

def fin(mal):
    print('TODO CORRECTO' if not mal else f'FALLAN {mal}'); sys.exit(1 if mal else 0)
