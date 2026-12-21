# Batch 9: horse trailer and stable (pack 2). Drawn at full size: run dump.py with scale 1.
from helpers import *
PAL={'k':'#222222','b':'#b5652b','m':'#5a2f14','w':'#ffffff','n':'#f5c063'}
FACE=""" kk    kk
kbbkmmkbbk
kbbmmmmbbk
 kbbmmbbk
 kbbwwbbk
 kbkwwkbk
 kbkwwkbk
 kbbwwbbk
 knnnnnnk
 knknnknk
 knnnnnnk
  kkkkkk""".split('\n')

class Canvas:
    def __init__(s,w,h): s.g=[['.']*w for _ in range(h)]
    def rect(s,x0,y0,x1,y1,c):
        for y in range(y0,y1+1):
            for x in range(x0,x1+1): s.g[y][x]=c
    def box(s,x0,y0,x1,y1,line,fill):
        s.rect(x0,y0,x1,y1,line); s.rect(x0+1,y0+1,x1-1,y1-1,fill)
    def disc(s,cx,cy,rad,c):
        for y,row in enumerate(s.g):
            for x in range(len(row)):
                if dist(x,y,cx,cy)<=rad: row[x]=c
    def art(s,x,y,rows):
        for j,r in enumerate(rows):
            for i,c in enumerate(r):
                if c!=' ': s.g[y+j][x+i]=c
    def rows(s): return [''.join(r) for r in s.g]

def trailer():
    """Side view: two horses looking out of the windows, wheels, tow bar on the left."""
    c=Canvas(42,30)
    for y in range(23):
        x0={0:8,1:6,2:5,3:4,4:3}.get(y,2); x1={0:36,1:38}.get(y,39)
        c.rect(x0,y,x1,y,'k')
        if 0<y<22: c.rect(x0+1,y,x1-1,y,'w' if y<3 else 'c')
    c.rect(3,18,38,19,'n')
    for x in (6,22):
        c.box(x,4,x+13,16,'k','s'); c.art(x+2,5,FACE)
    c.rect(0,20,3,21,'k'); c.rect(0,22,1,23,'k')
    for cx in (18,27):
        c.disc(cx,24,4.6,'k'); c.disc(cx,24,2.3,'s'); c.g[24][cx]='w'
    return c.rows()

def stable():
    """Red barn: hay loft on top, a horse above a half door with a cross."""
    c=Canvas(34,38)
    roof=[(15,18),(13,20),(11,22),(9,24),(8,25),(7,26),(6,27),(5,28),(4,29),(3,30),(2,31),(1,32),(1,32)]
    for y,(a,b) in enumerate(roof):
        c.rect(a,y,b,y,'k')
        if y: c.rect(a+1,y,b-1,y,'w')
        if y>2: c.rect(a+3,y,b-3,y,'r')
    c.rect(2,13,31,37,'k'); c.rect(3,13,30,36,'r')
    c.box(12,5,21,11,'k','m'); c.rect(13,9,20,10,'n'); c.rect(14,8,19,8,'n'); c.rect(16,7,17,7,'n')
    c.rect(6,14,27,36,'w'); c.rect(8,15,25,36,'k'); c.rect(9,16,24,26,'d')
    c.art(12,15,FACE)
    c.box(8,27,25,37,'k','w')
    for i in range(16):
        y=28+round(i*8/15)
        for yy in (y,min(36,y+1)): c.g[yy][9+i]=c.g[yy][24-i]='r'
    return c.rows()

add('trailer','Horse trailer','🚚',dict(PAL,c='#2fa8b8',s='#aab6c6'),trailer())
add('stable','Stable','🏠',dict(PAL,r='#d8342c',d='#33406e'),stable())
