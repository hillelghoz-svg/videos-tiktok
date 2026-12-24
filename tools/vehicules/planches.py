from PIL import Image
import glob,os
D='../../public/img/v/';os.makedirs(D,exist_ok=True);tot=0
for n in 'quartier ricochet patron large van colosse epingle tonnerre eclair minuit furie meteore moto scoot'.split():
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
# Vignettes : une ligne de reflets, une ligne de peinture, une colonne par véhicule.
L='quartier ricochet patron large van moto scoot colosse epingle tonnerre eclair minuit furie meteore'.split();o=Image.new('RGBA',(168*14,106*2))
for i,n in enumerate(L):
  for q,p in enumerate('AD'):
    im=Image.open(f'g/{n}-b14-{p}.png').crop((59, 27, 786, 486)).convert('RGBa').resize((168,106),Image.LANCZOS).convert('RGBA'); o.paste(im,(i*168,q*106))
o.save(D+'vignettes.webp',quality=82,alpha_quality=80,method=6); print('vignettes',os.path.getsize(D+'vignettes.webp')//1024)
