import json,gzip,collections,sys,math
Z=json.load(gzip.open(sys.argv[1] if len(sys.argv)>1 else 'salida/caja.json.gz','rt')); C=Z['C']; T=collections.OrderedDict(); MAL=[]
cen=lambda q:(sum(p[0] for p in q)/4,sum(p[1] for p in q)/4); an=lambda q:math.dist(q[0],q[1])
for p in Z['R']:
    k=(p['g'],p['foto']); t=T.setdefault(k,collections.Counter()); us=set()
    for g in p['gt']:
        t['n']+=1; tr=C[g['id']]; m=[r for r in p['r'] if math.dist(cen(r['q']),cen(g['q']))<an(g['q'])*.5]
        if not m: t['no vista']+=1; continue
        r=m[0]; us.add(id(r)); ora=lambda i:C.get(i,[0]*4)[3]
        if r['s']=='sure':
            if r['c']==g['id']: t['exacta']+=1
            elif ora(r['c'])==tr[3]: t['otra edición']+=1; MAL.append(('edición',k,tr[:3],C[r['c']][:3],r['p'],[a[1] for a in r['a'][:3]]))
            else: t['MAL']+=1; MAL.append(('CARTA',k,tr[:3],C[r['c']][:3],r['p'],[a[1] for a in r['a'][:3]]))
        elif r['s']=='pick':
            if ora(r['o'][0])==tr[3]: t['elegir']+=1; t['elegir sin la buena']+=g['id'] not in r['o']
            else: t['MAL']+=1; MAL.append(('CARTA',k,tr[:3],C[r['o'][0]][:3],r['p'],[a[1] for a in r['a'][:3]]))
        elif r['s']=='ask': t['pregunta']+=1; t['pregunta con la buena']+=any(ora(i)==tr[3] for i in r['o'])
        else: t[r['s']]+=1
    t['de más']+=sum(id(r) not in us for r in p['r']); t['fotos']+=1; t['s']+=p['t']
for k,t in T.items(): print(f"{k[0]:13}{k[1]:14}",' | '.join(f'{x} {t[x]}' for x in ('n','exacta','elegir','elegir sin la buena','pregunta','pregunta con la buena','none','no vista','otra edición','MAL','de más') if t[x]),f"| {t['s']/t['fotos']:.0f} s")
for m in MAL[:60]: print(m)
