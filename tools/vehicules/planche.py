from PIL import Image
import glob
D='../../public/img/'
for w in ['auto','van','scoot','moto']:
  F=sorted(glob.glob(f'f/{w}-*.png')); assert len(F)==24; o=Image.new('RGBA',(176*6,176*4))
  for i,f in enumerate(F):
    im=Image.open(f).convert('RGBa').resize((176,176),Image.LANCZOS).convert('RGBA'); b=im.getchannel('A').getbbox()
    if b[0]<2 or b[1]<2 or b[2]>174 or b[3]>174: print(w,i,b)
    o.paste(im,((i%6)*176,(i//6)*176))
  o.save(D+f'r-{w}.webp',quality=80,alpha_quality=80,method=6)
