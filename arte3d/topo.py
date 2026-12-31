import sys; sys.path.insert(0,'.'); from base import *
which=sys.argv[-1]
W,H=(1500,620)
reset(W,H,1,40); s=bpy.context.scene; s.render.film_transparent=False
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
turn(made(lambda:bow(rib,tail=4.6,seed=2)),(3.4,.1,.75),-pi/2+.12,.25,.95)
for l,sc,rz in(((6.6,1.6,.5),1.15,.3),((7.7,-.6,.45),.95,1.2),((5.6,3.0,.4),.85,2)):
    turn(made(lambda:rose(petal,(0,0,0),1,int(sc*100))),l,-pi/2+.25,rz,sc)
pearls(spiral(.6,-1.0,2.0,.9,1.2,7.6),.11)
cam((1.6,-11.5,10.2),(1.6,.1,.3),1.3)
out('foto-banner.png')
