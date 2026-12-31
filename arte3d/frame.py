import sys; sys.path.insert(0,'.'); from base import *
reset(1240,1330,10.75,40,cam=(0,-14,0),look=(0,0,0)); studio(); light((3,-7,-5),5,170,(1,.96,.96))
pl=mat('por',(.945,.915,.915),.42,**{'Subsurface Weight':.25,'Subsurface Scale':.1,'Coat Weight':.25}); pk=mat('rim',(.90,.79,.815),.4,**{'Coat Weight':.3}); pe=pearlmat()
A,B=3.62,3.98
def ring(prof,m,n=220,k=36):
    def f(u,v):
        a=2*pi*u; r,y=prof(v,a); return ((A+r)*math.cos(a),y,(B+r)*math.sin(a))
    surf(f,n,k,m,thick=0)
ring(lambda v,a:(-.14+.30*v,-.10-.13*math.sin(pi*v)),pk)
ring(lambda v,a:(.40+.30*v,-.05-.24*math.sin(pi*v)*(1+.12*math.cos(a*90))),pl,n=1100,k=14)
# pérolas
import itertools
def around(r,n):
    pts=[((A+r)*math.cos(2*pi*i/4000),(B+r)*math.sin(2*pi*i/4000)) for i in range(4001)]
    L=[0]
    for p,q in zip(pts,pts[1:]): L.append(L[-1]+math.dist(p,q))
    j=0; res=[]
    for i in range(n):
        d=L[-1]*i/n
        while L[j+1]<d:j+=1
        x,z=pts[j]; nx,nz=x/(A+r)**2,z/(B+r)**2; res.append((x,z,math.atan2(nz,nx)))
    return res
for x,z,_ in around(.27,104): ball((x,-.20,z),.112,pe)
# conchas em volta
for i,(x,z,a) in enumerate(around(.62,44)):
    big=i%2==0; S=.50 if big else .34
    ca,sa=math.cos(a),math.sin(a)
    def f(u,v,S=S,x=x,z=z,ca=ca,sa=sa):
        t=(2*v-1)*1.25; r=u*(1+.05*abs(math.cos(t*5.5))); p=r*math.cos(t)*S; q=r*math.sin(t)*S*.92
        y=-.05-.24*math.sin(pi*min(1,u*.93))*S*1.6-.035*math.cos(t*11)*u
        return (x+p*ca-q*sa,y,z+p*sa+q*ca)
    surf(f,16,40,pl,thick=.02)
    if big: ball((x+S*1.10*ca,-.10,z+S*1.10*sa),.062,pe)
out('frame.png')
