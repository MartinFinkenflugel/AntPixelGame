import math
L=[]
def add(id,name,emoji,pal,rows):
    if isinstance(rows,str): rows=rows.strip('\n').split('\n')
    L.append(dict(id=id,name=name,emoji=emoji,palette=pal,rows=rows))
def grid(w,h,f):
    return [''.join(f(x,y) or '.' for x in range(w)) for y in range(h)]
def dist(x,y,cx,cy): return math.hypot(x-cx,y-cy)
def ang(x,y,cx,cy): return (math.degrees(math.atan2(y-cy,x-cx))+360)%360
def sym(half):
    """half rows include centre column last (odd width)."""
    rows=half.strip('\n').split('\n')
    return [r+r[-2::-1] for r in rows]
def symeven(half):
    rows=half.strip('\n').split('\n')
    return [r+r[::-1] for r in rows]
def stamp(rows, pts, ch):
    rows=[list(r) for r in rows]
    for x,y in pts: rows[y][x]=ch
    return [''.join(r) for r in rows]
def up(rows,k=2):
    return [''.join(c*k for c in r) for r in rows for _ in range(k)]
def outline(rows, ch):
    h=len(rows); w=len(rows[0]); g=[['.']*(w+2) for _ in range(h+2)]
    for y,r in enumerate(rows):
        for x,c in enumerate(r): g[y+1][x+1]=c
    out=[row[:] for row in g]
    for y in range(h+2):
        for x in range(w+2):
            if g[y][x]=='.' and any(0<=y+dy<h+2 and 0<=x+dx<w+2 and g[y+dy][x+dx] not in '.' for dy,dx in ((0,1),(1,0),(0,-1),(-1,0))):
                out[y][x]=ch
    return [''.join(r) for r in out]
