# Planches d'un ou plusieurs véhicules, puis vignettes (toutes, dans l'ordre de MODELS).  python3 planches.py SORTIE ORDRE modele…
from PIL import Image
import os,sys
D=sys.argv[1].rstrip('/')+'/';ORDRE=sys.argv[2].split(',');os.makedirs(D,exist_ok=True);tot=0
for n in sys.argv[3:]:
  for k,w,h,rows in (('b',420,264,4),('m',176,176,5)):
    o=Image.new('RGBA',(w*6,h*rows*2),(0,0,0,0))
    for q,p in enumerate('AD'):
      for i in range(24 if k=='b' else 25):
        f=f'g/{n}-t-{p}.png' if i==24 else f'g/{n}-{k}{i:02d}-{p}.png'
        im=Image.open(f).convert('RGBa').resize((w,h),Image.LANCZOS).convert('RGBA'); bb=im.getchannel('A').getbbox()
        if p=='A' and (bb[0]<1 or bb[1]<1 or bb[2]>w-1 or bb[3]>h-1): print('coupé',n,k,i,bb)
        o.paste(im,((i%6)*w,(i//6+q*rows)*h))
    f=D+n+('-g' if k=='b' else '')+'.webp'; o.save(f,quality=80,alpha_quality=75,method=6); s=os.path.getsize(f); tot+=s; print(n,k,s//1024,end=' Ko | ')
print('\n',tot//1024)
o=Image.new('RGBA',(168*len(ORDRE),106*2))
for i,n in enumerate(ORDRE):
  for q,p in enumerate('AD'):
    f=f'g/{n}-b14-{p}.png'
    if not os.path.exists(f): print('manque',f); continue
    im=Image.open(f).crop((59, 27, 786, 486)).convert('RGBa').resize((168,106),Image.LANCZOS).convert('RGBA'); o.paste(im,(i*168,q*106))
if '-' not in ORDRE: o.save(D+'vignettes.webp',quality=82,alpha_quality=80,method=6); [o.crop((i*168,0,i*168+168,212)).save(D+m+'-p.webp',quality=82,alpha_quality=80,method=6) for i,m in enumerate(ORDRE)]; print('vignettes',os.path.getsize(D+'vignettes.webp')//1024)
