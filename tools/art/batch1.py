from helpers import *

# 1 bullseye target
def f(x,y):
    dx,dy=abs(x-6),abs(y-6); d=max(dx,dy,(dx+dy)*0.75)
    return None if d>6.4 else 'b' if d>5.4 else 'r' if d>4.1 else 'w' if d>2.9 else 'r' if d>1.6 else 'y'
add('target','Target','🎯',{'y':'#ffd400','r':'#e0262f','w':'#ffffff','b':'#3a8de0'},grid(13,13,f))

# 2 fried egg on a pan
def f(x,y):
    d=dist(x,y,7,7)
    if d>7.4: return None
    if d>6.3: return 'k'
    if d>5.4: return 'g'
    # egg white blob
    ew = dist(x,y,6.5,7.5)<4.6 or dist(x,y,8.6,6)<3.4
    if ew:
        dy=dist(x,y,7,7)
        if dy<1.0: return 'w' if (x,y)==(6,6) else 'o'
        if dy<2.4: return 'y'
        return 'w'
    return 'g'
add('egg','Fried egg','🍳',{'k':'#333333','g':'#8a8f98','w':'#ffffff','y':'#ffc61a','o':'#ff9a1a'},grid(15,15,f))

# 3 donut on a plate
def f(x,y):
    d=dist(x,y,7,7)
    if d>7.4: return None
    if d>6.4: return 'b'           # plate rim
    if d>5.6: return 'l'           # plate
    if d<1.6: return 'l'           # plate through hole
    if d<2.4: return 't'           # inner dough
    if d>4.9: return 't'           # outer dough
    a=int(ang(x,y,7,7))
    if (x*3+y*5)%7==0: return 'y'
    if (x*5+y*3)%9==0: return 'c'
    return 'p'
add('donut','Donut','🍩',{'b':'#3a8de0','l':'#cfe8ff','t':'#d99a4e','p':'#ff7fb0','y':'#ffe066','c':'#6fd3ff'},grid(15,15,f))

# 4 watermelon slice (half disc)
def f(x,y):
    d=dist(x,y,7,0)
    if d>7.4: return None
    if d>6.4: return 'g'
    if d>5.6: return 'l'
    if d>4.8: return 'w'
    if (x,y) in [(4,2),(7,3),(10,2),(5,5),(9,5),(7,1),(3,1),(11,1)]: return 'k'
    return 'r'
add('watermelon','Watermelon','🍉',{'g':'#2e7d32','l':'#8bd16b','w':'#f4ffe8','r':'#ef3b4a','k':'#222222'},grid(15,8,f))

# 5 kiwi slice
def f(x,y):
    d=dist(x,y,6,6)
    if d>6.4: return None
    if d>5.5: return 'b'
    if d>4.4: return 'g'
    if d<1.3: return 'w'
    if (x,y) in [(6,3),(9,6),(6,9),(3,6),(4,4),(8,4),(4,8),(8,8)]: return 'k'
    if d<2.3: return 'l'
    return 'm'
add('kiwi','Kiwi','🥝',{'b':'#7a5a2e','g':'#5aa832','m':'#8fd14f','l':'#d8f0a0','k':'#222222','w':'#fffbe8'},grid(13,13,f))

# 6 orange slice
def f(x,y):
    d=dist(x,y,6,6)
    if d>6.4: return None
    if d>5.5: return 'o'
    if d>4.7: return 'w'
    if d<1.0: return 'w'
    a=ang(x,y,6,6)
    if abs(((a+22.5)%45)-22.5)<7 : return 'w'
    return 'j'
add('orange','Orange slice','🍊',{'o':'#f57c00','w':'#fff3d6','j':'#ffb02e'},grid(13,13,f))

# 7 planet with ring
add('planet','Planet','🪐',{'p':'#5a3fa0','u':'#9b7be8','q':'#c9b5ff','r':'#ffb830'},sym("""
......ppp
....ppuuu
...puqqqq
..puuuuuu
rrpuuuuuu
rrrrrrrrr
.rrrrrrrr
..puqqqqq
...puuuuu
....ppuuu
......ppp"""))

# 8 sunflower
add('sunflower','Sunflower','🌻',{'k':'#3b2412','b':'#7a4a22','y':'#ffd400','o':'#f5a300','g':'#2e7d32','l':'#5fb83a'},sym("""
......oo
...oo.oy
...oyyyy
.ooyybbb
.oyybkbk
oyyybkbk
.oyybkbk
.ooyybbb
...oyyyy
...oo.oy
......oo
.......g
..ll...g
...lll.g
.......g"""))
