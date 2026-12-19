import sys,importlib,json
sys.path.insert(0,'/home/user/lv2'); import helpers
k=int(sys.argv[2]); L=[]
for m in sys.argv[3:]:
    helpers.L.clear(); importlib.import_module(m); L+=list(helpers.L)
for l in L: l['rows']=helpers.up(l['rows'],k)
json.dump(L,open(sys.argv[1],'w'))
