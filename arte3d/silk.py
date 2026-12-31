import sys; sys.path.insert(0,'.'); from base import *
reset(1600,800,10,32,cam=(0,-12,0)); light((-7,-4,7),3,600,(1,.98,.97)); light((6,-6,-2),5,120,(1,.95,.96))
m=satin((.95,.885,.895))
def f(u,v):
    x=(u-.5)*11; z=(v-.5)*6; k=x*.55+z*.9+noise.noise((x*.22,z*.22,1))*2.6
    y=.34*math.sin(k*1.9+noise.noise((x*.3,z*.3,5))*2.2)*(.45+.75*abs(noise.noise((x*.2,z*.25,9))*2))+.10*math.sin(k*4.6+x*.4)
    return (x,y,z)
surf(f,320,180,m,thick=0); out('silk.png')
