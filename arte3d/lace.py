# faixa de renda que repete na horizontal: rede, flores e bicos
from PIL import Image, ImageDraw, ImageFilter
import numpy as np, math
T=640; H=430; S=2; W=T*3
im=Image.new('L',(W*S,H*S),0); d=ImageDraw.Draw(im)
def line(p,w,c=255): d.line([(x*S,y*S) for x,y in p],fill=c,width=int(w*S),joint='curve')
def ell(x,y,rx,ry,rot=0,w=0,fill=None,c=255):
    P=[(x+rx*math.cos(t)*math.cos(rot)-ry*math.sin(t)*math.sin(rot),y+rx*math.cos(t)*math.sin(rot)+ry*math.sin(t)*math.cos(rot)) for t in np.linspace(0,2*math.pi,60)]
    if fill: d.polygon([(a*S,b*S) for a,b in P],fill=fill)
    if w: line(P+[P[0],P[1]],w,c)
hx=T/32; edge=lambda x:300+74*abs(math.sin(math.pi*x/(T/4)))**.6
for r in range(26):
    for k in range(-1,int(W/hx)+2):
        x=k*hx+(hx/2 if r%2 else 0); y=14+r*hx*.62
        if y<edge(x)-14 and y>20: ell(x,y,hx*.46,hx*.36,w=2.0,c=165)
for b in range(3):
    o=b*T
    for k in range(4):
        cx=o+T/4*(k+.5)
        for q in range(8): a=q*math.pi/4; ell(cx+34*math.cos(a),225+34*math.sin(a),25,12.5,a,fill=235)
        for q in range(8): a=q*math.pi/4; ell(cx+36*math.cos(a),225+36*math.sin(a),14,4.5,a,fill=150)
        ell(cx,225,12,12,fill=255); ell(cx,225,5,5,fill=40)
        jx=o+T/4*k
        line([(jx+13*math.sin(t*2.2),70+t*46) for t in np.linspace(0,3.9,60)],6)
        for q in range(4):
            for s in(-1,1): ell(jx+13*math.sin(q*2.2+1)+s*17,96+q*42,15,6.5,s*-.55,fill=225)
        for q in range(-2,3): ell(cx+q*26,120-6*abs(q),8,8,w=4.5)
xs=np.linspace(0,W,W*2)
line([(x,edge(x)-6) for x in xs],9); line([(x,edge(x)-24) for x in xs],4,210)
# bicos ao longo da borda
L=0;last=-99;prev=(0,edge(0))
for x in np.linspace(0,W,W*6):
    p=(x,edge(x));L+=math.dist(p,prev);prev=p
    if L-last>=22: ell(p[0],p[1]+7,8,8,w=5);last=L
line([(0,10),(W,10)],8); line([(0,44),(W,44)],5)
for k in range(int(W/16)+1): ell(k*16,27,5.5,10,w=4)
a=np.asarray(im.resize((W,H),Image.LANCZOS)).astype(float)/255
X,Y=np.meshgrid(np.arange(W),np.arange(H)); rng=np.random.default_rng(1)
thread=.5+.5*np.sin((X*.9+Y*1.25)); h=np.asarray(Image.fromarray((a*255).astype('uint8')).filter(ImageFilter.GaussianBlur(2))).astype(float)/255*5+thread*a*.55
gy,gx=np.gradient(h); n=np.dstack([-gx,-gy,np.ones_like(gx)]);n/=np.linalg.norm(n,axis=2,keepdims=True)
l=np.array([-.45,-.6,.66]);l/=np.linalg.norm(l); sh=np.clip((n@l),0,1); sh=.60+.46*sh
col=np.dstack([np.clip(c*sh,0,255) for c in(255,248,248)]); al=np.clip(a*1.12,0,1)
Image.fromarray(np.dstack([col,al*255]).astype('uint8'),'RGBA').crop((T,0,2*T,H)).save('lace.png')
