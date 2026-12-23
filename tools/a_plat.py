# Redresse la perspective des vues de dessus (voiture et van), dessinées comme si l’avant se levait.
from PIL import Image
import numpy as np
I='public/img/'
def flat(n,wide,front,cut=0):
    m=Image.open(f'originaux/{n}.webp').convert('RGBA'); m=m.crop(m.getbbox()); m=m.crop((0,int(m.height*cut),m.width,m.height))
    a=np.asarray(m).astype(float)/255; a[...,:3]*=a[...,3:]; h,w=a.shape[:2]
    H,W=round(h*1.06),round(w*1.15); out=np.zeros((H,W,4))
    if cut>.05: # capot arrondi à la place de la calandre
        yy,xx=np.mgrid[0:h,0:w]; t=np.abs(xx-w/2)/(w*.5*.86); edge=h*.13*np.minimum(t,1.3)**3.2; a*=np.clip(yy-edge+.5,0,1)[...,None]
    ys=np.linspace(0,1,H)
    # l'avant, trop proche, est tassé ; l'arrière, trop loin, est rallongé
    src=ys+front*np.sin(np.pi*ys)*(1-ys)*.5
    for i,(y,s) in enumerate(zip(ys,src)):
        f=min(s,1)*(h-1); j=int(f); u=f-j; row=a[j]*(1-u)+a[min(j+1,h-1)]*u
        k=1+wide*s; x=(np.arange(W)-W/2)/k+w/2
        for c in range(4): out[i,:,c]=np.interp(x,np.arange(w),row[:,c],left=0,right=0)
    al=out[...,3:]; out[...,:3]=np.where(al>0,out[...,:3]/np.maximum(al,1e-6),0)
    r=Image.fromarray((out.clip(0,1)*255).astype('uint8')); r=r.crop(r.getbbox())
    s=212/max(r.size); r=r.resize((round(r.width*s),round(r.height*s)),Image.LANCZOS)
    c=Image.new('RGBA',(220,220)); c.paste(r,((220-r.width)//2,(220-r.height)//2)); c.save(I+n+'.webp',quality=90); return c
flat('t-auto',.32,.12,.105); flat('t-van',.10,.05,.075)
