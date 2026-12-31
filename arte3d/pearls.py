import sys; sys.path.insert(0,'.'); from base import *
reset(700,760,6.6,32); studio(); pe=pearlmat()
def strand(x0,x1,z,sag,r,y=0):
    n=4000; pts=[(x0+(x1-x0)*i/n, z-sag*(1-((2*i/n-1)**2))) for i in range(n+1)]; acc=0; last=-9
    for p,q in zip(pts,pts[1:]):
        acc+=math.dist(p,q)
        if acc-last>=r*2.03: ball((q[0],y,q[1]),r,pe); last=acc
strand(-2.5,2.5,2.9,4.4,.105); strand(-2.5,2.5,2.9,5.7,.13,.3)
out('pearls.png')
