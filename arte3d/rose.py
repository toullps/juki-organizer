import sys; sys.path.insert(0,'.'); from base import *
reset(1000,690,6.6,48); studio()
m=mat('petal',(.90,.74,.765),.55,**{'Sheen Weight':.4,'Subsurface Weight':.35,'Subsurface Scale':.15}); w=mat('petal2',(.93,.88,.875),.55,**{'Sheen Weight':.4,'Subsurface Weight':.35,'Subsurface Scale':.15}); g=mat('leaf',(.62,.63,.57),.6)
for a,x in((2.7,(-1.5,.3,.2)),(3.6,(-1.4,.3,-.5)),(.4,(1.5,.3,.2)),(-.5,(1.3,.3,-.5)),(1.9,(-.4,.35,.8)),(1.2,(.6,.35,.7))): leaf(g,x,a,1.5)
rose(w,(-1.35,-.0,-.15),.95,2,(.25,.35)); rose(w,(1.35,0,-.2),.9,3,(.2,-.4)); rose(m,(0,-.45,.05),1.2,1,(.12,.05))
out('rose.png')
