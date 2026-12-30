import sys
p=sys.argv[1]+"/src/views/BoxView.tsx"; s=open(p).read(); a="  useEffect(() => { if (!step) session.box = { cards, shot }; }, [cards, shot, step]);"
assert s.count(a)==1; open(p,"w").write(s.replace(a,a+"\n  useEffect(() => { (window as unknown as { caja: unknown }).caja = { cards, shot, step }; });"))
