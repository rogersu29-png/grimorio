# Datos para probar el creador de mazos: las cartas de verdad que lleva la app, con fichas y precios inventados a partir de ellas.
from comun import *
import gzip,base64,struct,random
BASE=json.loads(gzip.open(RAIZ+'public/creador/cartas.dat').read()); FICHA={f[1]:f for f in BASE}; NUM={f[1]:k for k,f in enumerate(BASE)}
for f in BASE: FICHA.setdefault(f[1].split(' // ')[0],f)
CLAVES=gzip.open(RAIZ+'public/creador/claves.dat').read() if open(RAIZ+'public/creador/claves.dat','rb').read(2)==b'\x1f\x8b' else open(RAIZ+'public/creador/claves.dat','rb').read()
def ficha(n):
    """La carta con ese nombre en inglés, como la da la base de datos."""
    f=FICHA.get(n)
    if not f: return None
    k='forja-'+str(NUM[f[1]])
    if k not in cards: cards[k]={**hob[0],'id':k,'oracle_id':'o'+k,'name':f[1],'name_es':f[2] or None,'id_es':None,'collector_number':str(NUM[f[1]]),'mana_cost':f[3],'type_line':f[6],'colors':[c for i,c in enumerate('WUBRG') if f[5]>>i&1],'finishes':['nonfoil'],'eur':f[12]/100 if f[12]>=0 else None,'eur_min':f[12]/100 if f[12]>=0 else None,'eur_foil':None}; IDX[k]=0
    return cards[k]
def tengo(names,q=1):
    for n in names: items.append(dict(id=str(uuid.uuid4()),card_id=ficha(n)['id'],quantity=q,finish='nonfoil',language='es',condition='NM',purchase_price=None,location=None,notes=None,created_at='2026-12-28T19:00:00Z'))
def propias(k,semilla=5):
    """Una colección creíble: cartas baratas y conocidas de todos los colores, y dos comandantes."""
    r=random.Random(semilla); l=[f[1] for f in BASE[:6000] if 0<=f[12]<=200 and not f[10]&32]; return r.sample(l,k)
def mazo_forja(name,lead,main):
    i=str(uuid.uuid4()); decks.append(dict(id=i,name=name,description='',format='commander',built_at=None,created_at='2026-12-29T10:00:00'))
    for n,q,b in [(lead,1,'commander')]+[(n,q,'main') for n,q in main]: rows.append(dict(id=str(uuid.uuid4()),deck=i,card=ficha(n)['id'],board=b,quantity=q,pinned=False))
    return i
PRECIOS={'cambia':{},'falla':False,'veces':0}; PIDE=[]
def precios():
    out=b''
    for k,f in enumerate(BASE): out+=CLAVES[k*6:k*6+6]+struct.pack('>i',PRECIOS['cambia'].get(f[1],f[12]))
    return base64.b64encode(out).decode()
SINFICHA=set()
def api_forja(r):
    q=r.request; p=urlparse(q.url).path
    if q.method=='OPTIONS': return r.fulfill(status=200,headers=H)
    if p.endswith('/staple_prices'):
        PRECIOS['veces']+=1
        return r.fulfill(status=500,headers=H,json={'message':'fallo simulado'}) if PRECIOS['falla'] else r.fulfill(status=200,headers=H,json=precios())
    if p.endswith('/match_cards'):
        PIDE.append(len(q.post_data_json['p'])); out=[]
        for x in q.post_data_json['p']:
            c=None if x['name'] in SINFICHA else ficha(x['name'])
            if c: out.append(dict(i=x['i'],exact=False,card=MINI(c)))
        return r.fulfill(status=200,headers=H,json=out)
    return api17(r)
