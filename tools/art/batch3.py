from helpers import *
# rainbow with cloud ends (nested arcs)
def f(x,y):
    d=dist(x,y,8,9)
    if y>9: 
        pass
    cl = dist(x,y,2,9.6)<2.3 or dist(x,y,14,9.6)<2.3 or (y>=9 and (x<=4 or x>=12) and y<=11)
    if cl and y>=7: return 'w'
    if y>9: return None
    for r,c in [(3.1,None),(4.1,'v'),(5.1,'b'),(6.1,'g'),(7.1,'y'),(8.1,'o'),(9.1,'r')]:
        if d<=r: return c
    return None
add('rainbow','Rainbow','🌈',{'r':'#e53935','o':'#ff8f1a','y':'#ffd400','g':'#43a047','b':'#1e88e5','v':'#8e44ad','w':'#ffffff'},grid(17,12,f))

add('burger','Burger','🍔',{'t':'#e0a050','s':'#fff3c4','l':'#5fc444','r':'#e0262f','y':'#ffc61a','m':'#6b3a1e','k':'#3a2412'},sym("""
....kkk
..kkttt
.kttsts
.kttttt
ktttstt
ktttttt
kllllll
lrrrlrr
kyyyyyy
kmmmmmm
kmmmmmm
kllllll
.kttttt
..kkkkk"""))

add('avocado','Avocado','🥑',{'d':'#2f5a1e','g':'#8bc34a','l':'#d6ec8a','b':'#8a5a2b','k':'#5a3412'},sym("""
...ddd
..dggg
.dggll
.dglll
dgglll
dgllll
dglllb
dgllbb
dgllbk
dgllbk
dglllb
.dglll
.dgggg
..dddd"""))

add('sushi','Sushi roll','🍣',{'k':'#1d2b22','w':'#ffffff','o':'#ff7f50','g':'#5fc444','y':'#ffd84a'},sym("""
...kkk
.kkkkk
.kwwww
kwwwww
kwwwoo
kwwogy
kwwoyg
kwwogg
kwwwoo
kwwwww
.kwwww
.kkkkk
...kkk"""))

add('lollipop','Lollipop','🍭',{'p':'#ff4fa3','w':'#ffffff','y':'#ffd400','b':'#6fd3ff','s':'#d9d9d9'},[
".....pppppp.....",
"...ppwwwwwwpp...",
"..pwwyyyyyywwp..",
".pwyybbbbbbyywp.",
".pwybbppppbbywp.",
"pwybppwwwwppbywp",
"pwybpwyyyywpbywp",
"pwybpwybbywpbywp",
"pwybpwybbywpbywp",
"pwybpwyyyywpbywp",
"pwybppwwwwppbywp",
".pwybbppppbbywp.",
".pwyybbbbbbyywp.",
"..pwwyyyyyywwp..",
"...ppwwwwwwpp...",
".....ppssspp....",
".......ss.......",
".......ss.......",
".......ss.......",
])

add('cake','Birthday cake','🎂',{'y':'#ffd400','r':'#e0262f','p':'#ff9cc2','w':'#ffffff','c':'#7a4116','b':'#6fd3ff'},sym("""
...y..y
...r..r
...r..r
.wwwwww
wwpwwwp
wpppppp
ccccccc
cbcccbc
ccccccc
ppppppp
wwwwwww
ccccccc
ccbcccb
ccccccc"""))

add('gift','Present','🎁',{'r':'#e0262f','d':'#a3141c','y':'#ffd400','o':'#f0a800','g':'#43a047'},sym("""
..yyy..
.yoooy.
..yyoyy
rrrrryy
rdrrryo
rrrrryo
yyyyyyo
ggggggo
ggggggo
gggggyo
gggggyo
ggggggo
ggggggo
gggggyo"""))

add('crown','Crown','👑',{'y':'#ffd400','o':'#e0a800','r':'#e0262f','b':'#1e88e5','g':'#43a047'},sym("""
y.....y.
yo...ooo
yyo.oyyy
yyyoyyyy
yyyyyyyy
oooooooo
yryybyyg
yrryybgg
yryybyyg
oooooooo"""))
