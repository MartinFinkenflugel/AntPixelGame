# Batch 7: 19 horse pictures (pack 2). Drawn at 1x, facing left; dump.py scales them with up(rows, 2).
from helpers import *
K='#222222'
def pad(s):
    rows=s.strip('\n').split('\n'); w=max(map(len,rows))
    return [r.ljust(w,'.') for r in rows]
def flip(rows): return [r[::-1] for r in rows]
def horse(id,name,emoji,pal,rows): add(id,name,emoji,dict(pal,k=pal.get('k',K)),outline(rows,'k'))

# --- faces and heads ---
horse('horseface','Horse','🐴',{'b':'#b5652b','m':'#5a2f14','p':'#ff9fb5','w':'#ffffff','n':'#f0c08a'},sym("""
.b.....
.bb..mm
.bpb.mm
.bpbmmm
.bbbbmm
..bbbmw
..bbbww
..bkbww
..bkbww
..bbbww
...bbww
...bbww
...nnnn
..nnnnn
..nknnn
..nnnnn
...nnnn"""))
horse('pony','Shaggy pony','🐎',{'b':'#7b4a2a','m':'#ffd76a','o':'#f0a020','s':'#f3d3a8','p':'#ff7f9f'},sym("""
.bb....
.bpb.mm
.bpbmmm
..bmmom
.mmommo
mmmmmom
mmbmmmo
mobbmmm
mbkbbmm
mbkbbbm
mbbbbbb
o.sssss
..sksss
..sssss
...sspp"""))
horse('bridle','Horse with bridle','🏇',{'b':'#8a4b22','l':'#c98146','m':'#2f3f8f','r':'#e0262f','y':'#ffd400','w':'#ffffff'},pad("""
.......b..b
......bbbbm
.....bbbbbmm
...bbbbrrrrmm
..bbbbbbbbrmmm
.bbbrbwkbbrbmm
bbbbrbbbbbrbmmm
bbbbrllllbrbbmm
bbbryrrrryrbbmmm
bkbbrlllbbbbbbmm
bbbbrbblbbbbbbmmm
.bbb....blbbbbbmm
.........llbbbbmm
.........lllbbbbmm
........llllbbbbmm"""))
horse('unicorn','Unicorn','🦄',{'w':'#ffffff','y':'#ffd400','p':'#ff7fb8','u':'#9b5fe0','c':'#5fd0ff','k':'#3a2a5a'},flip(pad("""
...y
...yy
....yy..w
....yyywwpp
.....wwwpppu
....wwwwwppuu
...wwwwwwwpuuc
..wwwwkwwwwpucc
.wwwwwkwwwwppuc
wwwwwwwwwwwwpuuc
wwwwwppwwwwwpuucc
wkwwwppwwwwwwpucc
wwwww..wwwwwwppuc
.www....wwwwwwpuuc
.........wwwwwwpucc
.........wwwwwwppuc""")))

# --- whole horses ---
horse('chestnut','Brown horse','🐎',{'b':'#c0692e','m':'#5a2f14','w':'#ffffff','r':'#e0262f','y':'#ffd400'},pad("""
...b
..bbm
.bwbbm
bbwkbbm
bbbbbbmm
bb.bbbbmm
....bbbbrrrrbbb
....bbbbryyrbbbbmm
....bbbbryyrbbbbbmm
....bbbbrrrrbbbbbmm
....bbbbbbbbbbbbbmm
.....bbbbbbbbbbb.mm
.....bb.mm.mm.bb..m
.....bb.mm.mm.bb
.....bb.mm.mm.bb
.....ww.ww.ww.ww"""))
horse('friesian','Friesian horse','🏇',{'b':'#4a5578','l':'#8f9cc4','o':'#ff8c1a','w':'#ffffff','k':'#16161f'},flip(pad("""
...b
..bbk
.bobkk
bbowbkk
bbobbkkk
bo.bbbkk
...bbbbkk.....kk
....bbbbkooobbbkkk
.bbbbbbbbowobbbbkk
bb.bbbbbbooobbbb.k
b..bbllllllbbbbb.k
w..bbb.....bbbbb.k
...bb.......bb.bb
...bb.......bb..bb
..www......www..ww""")))
horse('foal','Little foal','🐴',{'b':'#d98f4a','m':'#7a4322','w':'#fff3dc','p':'#ff7fb0','g':'#4caf3b'},pad("""
...b..b
...bbbbm
..bbwbbm
.bbbwbbbm
.bkbwbkbm
.bbbwbbbmbbb
.wwwwbbbmbbwbbb
.wkwwbbbbbbbbwbm
..wwbbbbwbbwbbbbm
....bbwbbbbbwbbbm
...bbbbbbwbbbbbbm
gpwwbbwwbbbggbwwg
gggggggpgggggpggg
ggpgggggggggggggg"""))
horse('spotty','Spotted horse','🐎',{'w':'#ffffff','s':'#a05a2c','m':'#e8a23a','n':'#ffb3c1'},flip(pad("""
...m
..wwm
.wwwwm
wwkwwmm
wwwwwwm
nw.wwwwm
...wswwwwwwwww
...wwwsswwwsswmm
...wswsswswsswwm
...wwwwwwwwwwsmm
...wswwswwswww.m
....ww......ww
....ww......ww
....ww......ww
....ss......ss""")))
horse('pegasus','Flying horse','🦄',{'w':'#ffffff','c':'#5fc8ff','l':'#c4ecff','m':'#ff8ac2','y':'#ffc400','k':'#2a3a6a'},pad("""
.........ccc
........cllc.c
...w...cllccllc
..wwm..clcclllc
.wwwwm.clllllc
wwkwwm.clclcc
wwwwwwmclllc
ww.wwwmmccc....mm
...wwwwmwwwwwwmmm
.wwwwwwwwwwwwwmm
ww..wwwwwwwwww.m
yy..ww.....wwww.m
....ww......w.ww
...yy.......yy.yy"""))

# --- toys ---
horse('rockinghorse','Rocking horse','🐴',{'t':'#e0a45a','m':'#7a4322','r':'#e0262f','y':'#ffd400','b':'#1e88e5'},pad("""
...t
..ttm
.ttttm
ttkttm
tttttmm
tt.tttmbbb....m
....tttbybttt.mm
....tttbybttttmm
....tttbbbtttt.m
....tttttttttt
...ttt.....tttt
...tt.......ttt
rr.tt........tt.rr
rrrrrrrrrrrrrrrrrr
.rryyrrryyrrryyrr
...rrrrrrrrrrrr"""))
horse('carousel','Carousel horse','🎠',{'r':'#e0262f','w':'#ffffff','y':'#ffc400','u':'#a06be0','c':'#35b8c8'},pad("""
.......y
.....rwwwr
...rwwrrrwwr
..rwwrrwrrwwr
yyyyyyyyyyyyyyy
...w...y
..wwu..y
.wwwwu.y
wwkwwuuy......u
ww.wwwcycwwww.uu
...wwwcycwwwwwuu
.wwwwwcycwwwww.u
ww.wwwwywwwwww
yy.ww..y..ww.ww
...yy..y..yy.yy
......yyy"""))
horse('hobbyhorse','Hobby horse','🐴',{'b':'#3a8de0','y':'#ffd400','w':'#ffffff','r':'#e0262f','t':'#c98a4a'},pad("""
.....b..b
....bbbbyy
..bbbbbbbyy
.bbrbwwbbbyy
bbbrbwkbbbyy
bbbrrbbbbbbyy
bwbrbrrrrbbyy
bbbr..bbbrbyy
.bb...bbbbryyy
......bbbbbbyy
.....rrrrrrrr
......rwwwwr
........tt
........tt
........tt
........tt
.......rrrr
......rrwwrr
......rwyywr
......rrwwrr
.......rrrr"""))
horse('chessknight','Chess knight','♞',{'t':'#efc98f','l':'#fff0d0','d':'#b9783a','g':'#3f9e3a','k':'#3a2a12'},pad("""
....t..t
...ttttdd
..tlltttdd
.tlttttttdd
tltkttttdtd
tltttttttdtd
tkttttdttdtd
tttdd.tttdtd
.tt..ttttddd
....tltttdd
...tlttttd
...tltttttd
..dddddddddd
...tltttttd
..tlttttttdd
.dddddddddddd
.gggggggggggg"""))

# --- tack and stable ---
def shoe(x,y):
    d=dist(x,y,8,8) if y<8 else abs(x-8)
    if 4.4<=d<=8.4:
        if (x,y) in ((2,6),(14,6),(5,2),(11,2),(2,9),(14,9),(2,12),(14,12)): return 'k'
        return 'd' if d<5.4 else 'l' if d>7.4 else 's'
rows=grid(17,14,shoe)
rows=stamp(rows,[(7,6),(9,6),(6,7),(7,7),(9,7),(10,7),(6,9),(7,9),(9,9),(10,9),(7,10),(9,10),(8,11)],'g')
rows=stamp(rows,[(8,7),(7,8),(8,8),(9,8),(8,9)],'y')
horse('horseshoe','Lucky horseshoe','🍀',{'s':'#9aa7b8','l':'#dfe8f2','d':'#5f6f86','g':'#3fae49','y':'#ffd400'},rows)
horse('saddle','Saddle','🏇',{'b':'#a85a28','d':'#6b3416','l':'#e09a58','r':'#d8232a','w':'#ffffff','s':'#aab6c6'},pad("""
.bb
.bbb.......bbb
..blbb...bbbbb
..bblbbbbbllb
...blllllllb
.rrbbbbbbbbbrr
.rwdbbbbbbbdwr
.rwdblllllbdwr
.rwdblbbblbdwr
.rwrdblllbdrwr
.rwwrdbbbdrwwr
.rrwwwdddwwwrr
..rrrrrdrrrrr
.......d
......sss
.....s...s
.....sssss"""))
def ros(x,y):
    d=dist(x,y,6,6)
    if d<=3.7: return 'c'
    if d<=4.6: return 'y'
    if d<=6.5: return 'r' if int((ang(x,y,6,6)+15)//30)%2 else 'o'
rows=grid(13,13,ros)
rows=stamp(rows,[(5,4),(6,4),(7,4),(4,5),(8,5),(4,6),(8,6),(4,7),(8,7),(4,8),(5,8),(7,8),(8,8)],'w')
rows+=['..rrr...rrr..','.rrr.....rrr.','.r.r.....r.r.']
horse('rosette','Horse show ribbon','🏅',{'r':'#d8232a','o':'#ff8c1a','y':'#ffd84a','w':'#ffffff','c':'#1e88e5'},rows)
horse('stable','Stable','🏠',{'r':'#d8332a','w':'#ffffff','b':'#b5652b','m':'#5a2f14','y':'#ffd04a','n':'#34406b'},sym("""
......rr
.....rrw
....rrwy
...rrrwy
..rrrrrw
.rrwwwww
.rrwnnnn
.rrwbnmm
.rrwbbbw
.rrwbkbw
.rrwnbbw
.rrwwwww
.rrwryyy
.rrwyyrr
.rrwwwww"""))
horse('trailer','Horse trailer','🚚',{'c':'#2fa8b8','w':'#ffffff','b':'#b5652b','m':'#5a2f14','y':'#ffd400','s':'#aab6c6'},pad("""
...wwwwwwwwwwww
..wwwwwwwwwwwwww
.ccccccccccccccc
.ccyyybycyyybyc
.ccybkbmcybkbmc
.ccbbbbmcbbbbmc
.ccbyybmcbyybmc
.ccccccccccccccc
swwwwwwwwwwwwwww
ssccccssscsssccc
......sws.sws
......sss.sss"""))
horse('ridingboot','Riding boot','👢',{'b':'#7a3f1c','l':'#c57a3e','d':'#4a2410','y':'#ffd400','r':'#e0262f'},pad("""
.....rrrrrrr
.....ryyyyyr
.....rrrrrrr
.....bbllbbb
.....bbllbbb
.....bbllbbb
.....bbllbbb
.....bbllbbb
.....bbllbbb
....bbbllbbbyy
....yyyyyyyyy.y
...bbbbllbbbyy
.bbbbbbbbbbb
bblllbbbbbbb
bbbbbbbbbbbb
dddddddddddd
ddddd...dddd"""))
