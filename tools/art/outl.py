import sys,json; sys.path.insert(0,'/home/user/lv2'); import helpers
L=json.load(open(sys.argv[1])); ids=sys.argv[3].split(',')
sel=[]
for l in L:
    if l['id'] in ids:
        base=[r[::2] for r in l['rows'][::2]]
        rows=helpers.outline(base,'k'); l['palette'].setdefault('k','#2b2b2b')
        if l['palette']['k']!='#2b2b2b' and l['id']!='x': pass
        l['rows']=helpers.up(rows,2); sel.append(l)
json.dump(sel,open(sys.argv[2],'w'))
for l in sel: print(l['id'],len(l['rows'][0]),len(l['rows']),sum(c!='.' for r in l['rows'] for c in r))
