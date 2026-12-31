import bpy, math, random
from mathutils import Vector, noise
pi=math.pi
def reset(w,h,scale,samples=48,cam=(0,-12,0.6),look=(0,0,0)):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=samples; s.cycles.use_denoising=True; s.cycles.device='CPU'
    s.render.film_transparent=True; s.render.resolution_x=w; s.render.resolution_y=h
    s.render.image_settings.color_mode='RGBA'; s.view_settings.view_transform='Standard'; s.cycles.max_bounces=8
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=scale; o=bpy.data.objects.new('c',c); s.collection.objects.link(o)
    o.location=cam; o.rotation_euler=(Vector(look)-Vector(cam)).to_track_quat('-Z','Y').to_euler(); s.camera=o
    wd=bpy.data.worlds.new('w'); s.world=wd; wd.use_nodes=True; bg=wd.node_tree.nodes.get('Background') or wd.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value=(1,.97,.975,1); bg.inputs[1].default_value=.42
def light(loc,size,power,color=(1,1,1),look=(0,0,0)):
    l=bpy.data.lights.new('l','AREA'); l.size=size; l.energy=power; l.color=color; o=bpy.data.objects.new('l',l); bpy.context.scene.collection.objects.link(o)
    o.location=loc; o.rotation_euler=(Vector(look)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
def studio():
    light((-5,-6,6),3,520,(1,.98,.97)); light((6,-5,2),4,170,(1,.93,.95)); light((0,3,7),4,240); light((-1,-7,-4),4,60,(1,.95,.96))
def mat(name,color,rough=.35,**k):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*color,1); b.inputs['Roughness'].default_value=rough
    for a,v in k.items(): b.inputs[a].default_value=v
    return m
def satin(color=(.88,.70,.735)):
    m=mat('satin',color,.31,**{'Sheen Weight':.3,'Sheen Roughness':.4,'Anisotropic':.75,'Specular IOR Level':.7,'Subsurface Weight':.18,'Subsurface Scale':.12})
    n=m.node_tree.nodes; l=m.node_tree.links
    tc=n.new('ShaderNodeTexCoord'); mp=n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(6,6,130); w=n.new('ShaderNodeTexNoise'); w.inputs['Scale'].default_value=1.6; w.inputs['Detail'].default_value=4
    l.new(tc.outputs['Object'],mp.inputs[0]); l.new(mp.outputs[0],w.inputs['Vector'])
    c=n.new('ShaderNodeTexNoise'); c.inputs['Scale'].default_value=2.6; c.inputs['Detail'].default_value=2; l.new(tc.outputs['Object'],c.inputs['Vector'])
    b=n.new('ShaderNodeBump'); b.inputs['Strength'].default_value=.06; b.inputs['Distance'].default_value=.03; l.new(w.outputs[0],b.inputs['Height'])
    b2=n.new('ShaderNodeBump'); b2.inputs['Strength'].default_value=.07; b2.inputs['Distance'].default_value=.35; l.new(c.outputs[0],b2.inputs['Height']); l.new(b.outputs[0],b2.inputs['Normal'])
    l.new(b2.outputs[0],n['Principled BSDF'].inputs['Normal']); return m
def pearlmat():
    return mat('pearl',(.93,.875,.865),.17,**{'Coat Weight':.8,'Coat Roughness':.05,'Subsurface Weight':.3,'Subsurface Scale':.1,'Sheen Weight':.2,'Thin Film Thickness':330,'Thin Film IOR':1.35})
def surf(f,nu,nv,m,thick=.03,wrap=False,sub=1):
    vs=[f(i/(nu),j/(nv)) for i in range(nu+1) for j in range(nv+1)]
    fs=[(i*(nv+1)+j,(i+1)*(nv+1)+j,(i+1)*(nv+1)+j+1,i*(nv+1)+j+1) for i in range(nu) for j in range(nv)]
    me=bpy.data.meshes.new('s'); me.from_pydata(vs,[],fs); me.materials.append(m)
    for p in me.polygons:p.use_smooth=True
    o=bpy.data.objects.new('s',me); bpy.context.scene.collection.objects.link(o)
    if thick: a=o.modifiers.new('t','SOLIDIFY'); a.thickness=thick; a.offset=0
    if sub: a=o.modifiers.new('u','SUBSURF'); a.levels=sub; a.render_levels=sub
    return o
def ball(p,r,m):
    if 'b' not in bpy.data.meshes or bpy.data.meshes['b'].materials[0]!=m:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=1); o=bpy.context.object; o.data.name='b'; o.data.materials.append(m); [setattr(q,'use_smooth',True) for q in o.data.polygons]
    else: o=bpy.data.objects.new('b',bpy.data.meshes['b']); bpy.context.scene.collection.objects.link(o)
    o.location=p; o.scale=(r,)*3; return o
def out(path): bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True)
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(max(0,min(1,(x-a)/(b-a))))

def bow(m,tail=3.4,seed=1,tails=True,sc=1,at=(0,0,0)):
    ox,oy,oz=at
    P=lambda x,y,z:(ox+x*sc,oy+y*sc,oz+z*sc)
    for side in (-1,1):
        rs=seed*7+side*3
        def loop(u,v,side=side,rs=rs):
            a=pi*u; t=2*v-1; out_=math.sin(a)**.75 if 0<u<1 else 0
            x=2.35*out_*(1-.13*t**4-.05*t*t); d=-.62*math.cos(a)*(math.sin(a)**.35 if 0<u<1 else 0)
            w=.24+1.02*math.sin(a)**.85 if 0<u<1 else .24
            pinch=(1-sm(.15,1.0,out_))
            fold=(math.sin(t*7.5+rs)*.15+math.sin(t*15+rs*2)*.085+math.sin(t*24+rs)*.03)*sm(0,.25,out_)*(pinch*.85+.15)
            back=u>.5
            z=t*w+(.33*out_**1.2)+(.16*out_ if back else 0)-.18*out_**3
            wob=noise.noise((x*.9+rs,t*1.1,u*3))*.26*out_
            # curva suave no rosto da alça
            belly=-.30*math.sin(pi*min(1,out_))*(1-t*t) if not back else .1*(1-t*t)
            return P(side*x,d+fold+wob+belly-.05,z+noise.noise((x*1.3,rs,t))*.09*out_)
        surf(loop,110,60,m,thick=.014)
        if tails:
            def tl(u,v,side=side,rs=rs):
                t=2*v-1; w=.17+.40*sm(0,.45,u)
                L=tail*(1 if side<0 else .9)
                cut=(1-abs(t))*.34*sm(.86,1,u)
                uu=u-cut/L
                x=.12+1.15*uu**.9+.20*math.sin(uu*6.2+rs)*uu
                z=-.1-L*uu
                ang=.42*math.cos(uu*5+rs)*sm(.1,.5,uu)+.28
                tw=math.sin(uu*7.5+rs)*.85*sm(.08,.6,uu)
                y=.05-.25*math.sin(uu*6.8+rs)*sm(0,.4,uu)+t*w*math.sin(tw)+math.sin(t*6+rs)*.09*(1-sm(0,.5,uu))
                return P(side*(x+t*w*math.cos(tw)*math.cos(ang)),y,z+t*w*math.sin(ang)*.8)
            surf(tl,110,24,m,thick=.014)
    def knot(u,v):
        a=2*pi*u+pi; t=2*v-1
        r=1+.045*math.sin(t*11+.6)+.03*math.sin(t*19)
        x=t*(.36+.05*math.cos(a)); prof=(1-.42*abs(t)**3.0)
        return P(x*(1+.07*math.sin(a)),-.02-.48*math.cos(a)*r*prof,.46*math.sin(a)*r*(1-.12*(1-t*t)))
    surf(knot,48,40,m,thick=.02)

def rose(m,at,r=1,seed=0,tilt=(0,0)):
    from mathutils import Euler
    random.seed(seed); E=Euler((tilt[0],0,tilt[1])).to_matrix(); N=26
    for k in range(N):
        q=k/(N-1); az=k*2.39996+random.uniform(-.2,.2); R=.10+.88*q**1.05; H=.62*(1-q**1.5)+.05; W=1.25-.35*q if q>.15 else 2.6; open_=q**1.3
        s0=random.random()*9
        def f(u,v,R=R,H=H,W=W,az=az,open_=open_,s0=s0):
            t=2*u-1; a=az+t*W*(.45+.55*math.sin(pi*min(1,.15+v*.75))); e=1-.20*t*t-.12*t**4
            hh=v*e; rr=R*(.22+.78*hh**.75)+.16*open_*sm(.72,1,hh)+.04*math.sin(t*5+s0)*hh
            up=H*.95*hh+.10-.30*open_*sm(.62,1,hh)*open_ + noise.noise((t*1.5+s0,hh*2,s0))*.07*hh
            p=E@Vector((rr*math.cos(a),-up,rr*math.sin(a))); return (at[0]+p.x*r,at[1]+p.y*r,at[2]+p.z*r)
        surf(f,18,14,m,thick=.012*r)
def leaf(m,at,ang,L=1,seed=0):
    ca,sa=math.cos(ang),math.sin(ang)
    def f(u,v):
        t=2*v-1; w=.27*math.sin(pi*u**.8)**.9*(1+.06*math.sin(u*40)); x=u; z=t*w; y=-.18*math.sin(pi*u)+.16*abs(t)*w*-1.8+.02*math.sin(u*30-abs(t)*6)
        return (at[0]+L*(x*ca-z*sa),at[1]+L*y,at[2]+L*(x*sa+z*ca))
    surf(f,40,12,m,thick=.012*L)
