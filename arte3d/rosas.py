import sys; sys.path.insert(0,'.'); from base import *
which=sys.argv[-1]
W,H=((1000,760) if which=='mesa' else (620,800))
reset(W,H,1,64); s=bpy.context.scene; s.render.film_transparent=False
c=s.camera; c.data.type='PERSP'; c.data.lens=70
def cam(loc,look,f=2.0):
    c.location=loc; c.rotation_euler=(Vector(look)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); c.data.dof.use_dof=True; c.data.dof.focus_distance=(Vector(look)-Vector(loc)).length; c.data.dof.aperture_fstop=f
light((-6,3,7),2.2,900,(1,.99,.98)); light((5,-3,5),5,130)
s.world.node_tree.nodes['Background'].inputs[1].default_value=.32
cloth=satin((.86,.84,.84)); white=mat('w',(.9,.885,.88),.7,**{'Sheen Weight':.4}); rib=satin((.83,.785,.79)); pe=pearlmat()
petal=mat('petal',(.90,.86,.86),.6,**{'Sheen Weight':.4,'Subsurface Weight':.35,'Subsurface Scale':.15})
def hgt(x,y):
    k=x*.5+y*.8+noise.noise((x*.25,y*.25,2))*2.4
    return .20*math.sin(k*1.7+noise.noise((x*.35,y*.35,5))*2)*(.35+abs(noise.noise((x*.25,y*.25,9)))*1.6)+.07*math.sin(k*4+x)*max(0,noise.noise((x*.4,y*.4,3))+.2)
surf(lambda u,v:((u-.5)*26,(v-.5)*26,hgt((u-.5)*26,(v-.5)*26)),340,340,cloth,thick=0)
def turn(objs,loc,rx,rz,sc=1):
    e=bpy.data.objects.new('e',None); s.collection.objects.link(e)
    for o in objs:o.parent=e
    e.location=loc; e.rotation_euler=(rx,0,rz); e.scale=(sc,)*3
def made(fn):
    a=set(s.collection.objects); fn(); return [o for o in s.collection.objects if o not in a]
def pearls(pts,r):
    acc=0;last=-9
    for p,q in zip(pts,pts[1:]):
        acc+=math.dist(p,q)
        if acc-last>=r*2.02: ball((q[0],q[1],hgt(*q)+r+.04),r,pe); last=acc
def spiral(cx,cy,a,b,t0,t1,wob=1): return [(cx+(a+.05*t)*math.cos(t)+.25*wob*math.sin(t*2.3),cy+(b+.05*t)*math.sin(t)+.2*wob*math.cos(t*1.7)) for t in [t0+(t1-t0)*i/3000 for i in range(3001)]]
if which=='mesa':
    turn(made(lambda:bow(rib,tail=4.6,seed=2)),(-.3,.2,.75),-pi/2+.12,.30,.92)
    for m,l,sc,rz in((petal,(3.3,1.9,.55),1.15,.3),(petal,(4.6,.5,.45),.85,1.2),(petal,(2.6,3.4,.45),.8,2)):
        turn(made(lambda:rose(m,(0,0,0),1,int(sc*100))),l,-pi/2+.25,rz,sc)
    pearls(spiral(-3.4,-.9,1.5,1.0,0,9.5),.115); pearls(spiral(2.6,-1.6,1.9,.8,2.6,7.4),.10)
    cam((.6,-10.5,9.6),(.2,-.1,.4),1.1)
else:
    for l,sc,sd,rz in(((0,.4,.7),1.7,1,.4),((-1.9,-1.4,.5),1.15,5,1),((1.8,-1.7,.45),1.0,8,2),((1.9,2.4,.5),1.2,4,.1),((-1.9,2.7,.4),1.0,6,3)):
        turn(made(lambda:rose(petal,(0,0,0),1,sd)),l,-pi/2+.15,rz,sc)
    pearls(spiral(.2,-2.7,2.2,.7,3.1,7.2),.12); pearls(spiral(.2,-3.4,2.8,.8,3.1,7.0),.12)
    cam((0,-8.4,12),(0,-.15,.5),1.2)
out('foto-%s.png'%which)
