from PIL import Image, ImageDraw
import json, pathlib
import math
def bz(p,n=30):
    out=[]
    for i in range(0,len(p)-1,3):
        a,b,c,d=p[i:i+4]
        for k in range(n):
            t=k/n;u=1-t
            out.append(tuple(u**3*a[j]+3*u*u*t*b[j]+3*u*t*t*c[j]+t**3*d[j] for j in(0,1)))
    return out
def h(c):return tuple(int(c[i:i+2],16) for i in(1,3,5))+(255,)
def bow(pal):
    """laço de cetim com babado; metade esquerda espelhada. pal: linha, claro, medio, sombra"""
    L,A,B,C=map(h,pal);W,H=112,72;im=Image.new('RGBA',(W,H),(0,0,0,0));d=ImageDraw.Draw(im)
    def shape(pts,fill,line=L):d.polygon(pts,fill=fill,outline=line)
    # fitas
    tail=bz([(53,33),(44,40),(40,50),(26,54),(18,56),(8,54),(6,62),(12,58),(14,68),(20,66),(38,66),(50,58),(56,38)])
    shape(tail,A);d.line(bz([(51,38),(44,48),(38,56),(22,60)]),fill=B,width=2);d.line(bz([(52,42),(46,52),(38,60),(26,63)]),fill=C)
    loop=bz([(54,26),(44,12),(28,6),(14,8),(8,16),(8,34),(14,44),(28,46),(44,40),(54,32)])
    # babado
    acc=0;last=loop[0]
    for p in loop:
        acc+=math.dist(p,last);last=p
        if acc>4.6 and p[0]<44:acc=0;d.ellipse([p[0]-3.4,p[1]-3.4,p[0]+3.4,p[1]+3.4],fill=A,outline=L)
    shape(loop,A)
    # dobras
    d.polygon(bz([(53,30),(42,28),(30,30),(20,38),(30,42),(44,38),(53,31)]),fill=B)
    d.polygon(bz([(53,31),(46,32),(40,34),(34,39),(42,38),(48,36),(53,32)]),fill=C)
    d.line(bz([(52,27),(42,20),(34,16),(24,15)]),fill=B,width=2);d.line(bz([(52,28),(42,24),(34,22),(26,23)]),fill=C)
    left=im.crop((0,0,56,H));im.paste(left.transpose(Image.FLIP_LEFT_RIGHT),(56,0))
    d.rounded_rectangle([50,22,61,37],3,fill=A,outline=L);d.line([(53,25),(53,34)],fill=B);d.line([(58,25),(58,34)],fill=C)
    return im.crop(im.getbbox())
SILVER=('#a79ca1','#ffffff','#ece7e9','#d3cacf');BLUSH=('#b79aa4','#fffafb','#fae3e9','#eec7d1')
C={'O':'#a8959c','P':'#f9dbe3','D':'#efbfcb','W':'#ffffff','G':'#cddcc6','Y':'#f6ead0','S':'#e9e3e5'}
def spr(t):
    r=[l for l in t.strip('\n').split('\n')];w=max(map(len,r));im=Image.new('RGBA',(w,len(r)),(0,0,0,0))
    for y,l in enumerate(r):
        for x,c in enumerate(l):
            if c in C:im.putpixel((x,y),h(C[c]))
    return im
S={k:spr(v) for k,v in {
'sol':"""
......OO......
..O..OPPO..O..
.OPO.OPPO.OPO.
..OPOOOOOOPO..
...OYYYYYYO...
.OOYYYYYYYYOO.
OPOYYOYYOYYOPO
OPOYYYYYYYYOPO
.OOYYDYYDYYOO.
...OYYYYYYO...
..OPOOOOOOPO..
.OPO.OPPO.OPO.
..O..OPPO..O..
......OO......""",
'caixa':"""
OOOOOOOOOOOOOO
OPWWWWWWWWWWPO
OWPWWWWWWWWPWO
OWWPWWWWWWPWWO
OWWWPWWWWPWWWO
OWWWWPDDPWWWWO
OWWWPDDDDPWWWO
OWWPWWDDWWPWWO
OWPWWWWWWWWPWO
OPWWWWWWWWWWPO
OOOOOOOOOOOOOO""",
'agenda':"""
..OO......OO..
OOPPOOOOOOPPOO
ODPPDDDDDDPPDO
ODDDDDDDDDDDDO
OOOOOOOOOOOOOO
OWWWWWWWWWWWWO
OWSSWSSWSSWSWO
OWWWWWWWWWWWWO
OWSSWDDWSSWSWO
OWWWWWWWWWWWWO
OWSSWSSWWWWWWO
OOOOOOOOOOOOOO""",
'casa':"""
......OO......
.....OPPO.OO..
....OPPPPOPO..
...OPPPPPPPO..
..OPPPPPPPPPO.
.OPPPPPPPPPPPO
OOOWWWWWWWWOOO
..OWWWWWWWWO..
..OWYYWOOWWO..
..OWYYWODOWO..
..OWWWWODOWO..
..OOOOOOOOOO..""",
'moeda':"""
....OOOOO.....
..OOWWWWWOO...
.OWOOOOOOOWO..
.OPPPOOPPPPO..
OPPPPPPPPPPPO.
OPPPPWWWPPPPO.
OPPPWDDDWPPPO.
OPPPWDDDWPPDO.
OPPPPWWWPPDDO.
.OPPPPPPPDDO..
..OOOOOOOOO...""",
'projetos':"""
..........OO..
.........ODDO.
........OSDDDO
.......OYSSDO.
......OYYYSO..
.....OYYYYO...
....OYYYYO....
...OYYYYO.....
..OYYYYO......
..OWYYO.......
.OOWWO........
.OOOO.........""",
'livro':"""
.OOOOO..OOOOO.
OWWWWWOOWWWWWO
OWSSSWDDWSSSWO
OWWWWWDDWWWWWO
OWSSSWDDWSSSWO
OWWWWWDDWWWWWO
OWSSWWDDWSSWWO
OWWWWWDDWWWWWO
OPPPPPDDPPPPPO
.OOOOOOOOOOOO.""",
'jogo':"""
...OO....OO...
..OPPOOOOPPO..
.OPPPPPPPPPPO.
OPPOPPPPPPDPPO
OPOOOPPPPDPDPO
OPPOPPOOPPDPPO
OPPPPPPPPPPPPO
OPPPOOOOOOPPPO
OPPO......OPPO
.OO........OO.""",
'morango':"""
...GOOG...
..GGGGGG..
.OGDGGDGO.
ODDDGGDDDO
ODWDDDDWDO
ODDDDWDDDO
.ODWDDDDO.
.ODDDDWDO.
..ODDDDO..
...OOOO...""",
'xicara':"""
...S...S......
....S...S.....
...S...S......
OOOOOOOOOO....
OWWWWWWWWOOO..
OWPWWPWWWO.O..
OPDPPDPWWO.O..
OWPWWPWWWOOO..
.OWWWWWWO.....
OOOOOOOOOOO...""",
'mais':"""
OOOO.OOOO.OOOO
OPPO.OWWO.OPPO
OOOO.OOOO.OOOO
..............
OOOO.OOOO.OOOO
OWWO.OPPO.OWWO
OOOO.OOOO.OOOO"""}.items()}
S.update({k:spr(v) for k,v in {
'nota':"""
OOOOOOOOOO...
OWWWWWWWOPO..
OWSSSSSWOPPO.
OWWWWWWWOOOOO
OWSSSSSSSSWWO
OWWWWWWWWWWWO
OWSSSSSSSSWWO
OWWWWWWWWWWWO
OWSSSSSWWDWWO
OWWWWWWWWWWWO
OOOOOOOOOOOOO""",
'habitos':"""
...OOOOOO...
..OWWWWWWO..
.OOOOOOOOOO.
.OPPPPPPPPO.
.OPWPPPPPPO.
.OPWPPPPPPO.
.OPPPPPPDPO.
..OPPPPDPO..
..OPPPPDPO..
..OPPPDDPO..
...OOOOOO...""",
'tarefas':"""
OOOOOOOOOOOO
OWWWWWWWWWWO
OWOOWSSSSSWO
OWDOWWWWWWWO
OWOOWSSSSWWO
OWWWWWWWWWWO
OWOOWSSSSSWO
OWDOWWWWWWWO
OWOOWSSSWWWO
OWWWWWWWWWWO
OOOOOOOOOOOO""",
'ajustes':"""
.....OO.....
.OO.OPPO.OO.
.OPOPPPPOPO.
..OPPPPPPO..
.OPPPOOPPPO.
OPPPOWWOPPPO
OPPPOWWOPPPO
.OPPPOOPPPO.
..OPPPPPPO..
.OPOPPPPOPO.
.OO.OPPO.OO.
.....OO.....""",
'pontos':"""
...OOOOOO...
..OPPPPPPO..
.OPWWPPPPDO.
OPWPPPPPPDDO
OOOOOOOOOOOO
.OPPDPPDPPO.
..OPDPPDPO..
...OPDDPO...
....OPPO....
.....OO.....""",
'busca':"""
..OOOO......
.OWWWWO.....
OWPPWWWO....
OWPWWWWO....
OWWWWWWO....
OWWWWWWO....
.OWWWWO.....
..OOOOOO....
......ODO...
.......ODO..
........OO..""",
'relogio':"""
...OOOOOO...
..OWWWWWWO..
.OWWWOWWWWO.
OWWWWOWWWWWO
OWWWWOWWWWWO
OWWWWOOOWWWO
OWWWWWWWWWWO
OWWWWWWWWWWO
.OWWWWWWWWO.
..OWWWWWWO..
...OOOOOO..."""}.items()})
def paths(im,names):
    W,H=im.size;px=im.load();cols={}
    for y in range(H):
        x=0
        while x<W:
            c=px[x,y];s=x
            while x<W and px[x,y]==c:x+=1
            if c[3]:cols.setdefault(names[c],[]).append(f"M{s} {y}h{x-s}v1h{s-x}z")
    return {"w":W,"h":H,"p":{k:"".join(v) for k,v in cols.items()}}
if __name__=='__main__':
    root=pathlib.Path(__file__).resolve().parent.parent
    icon={h(v):k.lower() for k,v in C.items()}
    tone=lambda pal:{h(c):n for c,n in zip(pal,('line','light','mid','fold'))}
    out={"bow":paths(bow(SILVER),tone(SILVER)),"icons":{k:paths(v,icon) for k,v in S.items()}}
    (root/'src/ui/art.json').write_text(json.dumps(out,separators=(',',':'))+'\n')
    # ícone do app: laço rosado sobre branco
    b=bow(BLUSH)
    for size,name,k in((192,'icon-192',1.5),(512,'icon-512',4),(512,'maskable-512',3),(180,'apple-touch-icon',1.4)):
        im=Image.new('RGBA',(size,size),h('#fdeff3'));big=b.resize((int(b.width*k),int(b.height*k)),Image.NEAREST)
        im.alpha_composite(big,((size-big.width)//2,(size-big.height)//2));im.convert('RGB').save(root/f'public/icons/{name}.png')
