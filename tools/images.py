"""Fabrique les images 3D de public/img : personnages, vehicules, icones, decor.
Modele : FLUX.2 klein 4B (Black Forest Labs, Apache 2.0), sur processeur (environ une minute par image, 15 Go de memoire).
    pip install torch diffusers transformers accelerate pillow scipy
    python tools/images.py dessine <dossier du modele> [noms]   # ecrit dans ./o, saute ce qui existe
    python tools/images.py decoupe public/img                    # detourage et webp
Apres un changement, augmenter le ?v= des images dans public/."""
import os, sys
P="Premium AAA video game character portrait, bust shot centered with headroom, facing camera, "
Q=". Highly detailed realistic 3D render, lifelike skin with subsurface scattering, strong volume and depth, cinematic key light from upper left, crisp rim light, shallow depth of field, Unreal Engine 5 character art, smooth {} studio gradient background, no text, no frame"
A=[("a0","confident man in his thirties with slicked back brown hair, light stubble, gold aviator sunglasses, brown leather flight jacket with shearling collar","coral pink"),
("a1","joyful young Black woman with a big voluminous afro, large gold hoop earrings, yellow satin bomber jacket, warm smile","turquoise"),
("a2","motorcycle racer wearing a glossy white and red full face helmet with an iridescent reflective visor, red racing suit","golden yellow"),
("a3","friendly bearded man with an orange knitted beanie, purple mountain jacket, kind eyes, slight smile","sky blue"),
("a4","sporty young woman with a high blonde ponytail, light freckles, teal racing jacket, confident smile","lavender violet"),
("a5","cool brown skinned man with a red paisley bandana tied over his head, short goatee, black denim jacket, smirk","fresh green"),
("a6","elegant East Asian woman with a sleek black bob haircut with fringe, pink leather jacket zipped up over a black turtleneck, red lipstick, calm look","warm orange"),
("a7","young Black man wearing a pink baseball cap, blue hoodie, gold chain necklace, big smile","lime green"),
("a8","punk woman with a bright magenta mohawk, shaved sides, silver earrings, black studded leather jacket over a plain white t-shirt, daring look","cyan"),
("a9","smiling young woman wearing an elegant emerald green hijab, cream trench coat, soft makeup","soft pink"),
("a10","charming white and orange humanoid robot with glowing cyan eyes, polished metal and ceramic plates, visible joints","steel grey blue"),
("a11","anthropomorphic tiger with realistic detailed fur, amber eyes, wearing a yellow racing jacket, confident look","royal blue"),
("a12","grandfather with a silver beard and round glasses, tweed flat cap, brown leather driving jacket, mischievous smile","burgundy red"),
("a13","anthropomorphic red fox with realistic detailed fur, green aviator goggles on forehead, green scarf","mint green"),
("a14","astronaut woman in a white space suit with open helmet, curly brown hair, golden visor raised","deep violet"),
("a15","anthropomorphic panda with realistic fluffy fur, big black headphones, red hoodie","peach")]
J=[(n,P+d+Q.format(c),640,640,s) for s,(n,d,c) in enumerate(A,21)]
W=", centered, whole object visible with wide margins, clean matte white paint, dark tinted windows, realistic 3D render, soft studio light, on a plain flat solid pure green chroma key background, no shadow, no text"
J+=[("v-auto","modern sporty compact car, generic original design without logo, front three quarter view"+W,640,512,3),("v-van","modern camper van with a plain smooth front, absolutely no badge, no emblem, no license plate, generic original design, front three quarter view"+W,640,512,4),("v-moto","modern sport motorcycle without rider, generic original design without logo, side three quarter view, white fairings, black wheels"+W,640,512,5),("v-scoot","modern retro city scooter without rider, generic original design without logo, side three quarter view, white body, black seat and wheels"+W,640,512,6)]
T=", viewed exactly from directly above, orthographic top-down bird's eye view, front of the vehicle pointing up"
J+=[("t-auto","modern sporty compact car"+T+W,512,640,7),("t-van","modern camper van with a flat roof"+T+W,512,640,8),("t-moto","sport motorcycle without rider, white fairings, black tires"+T+W,512,640,9),("t-scoot","classic city moped scooter with two wheels, wide handlebars with two round mirrors, flat footboard, black seat, white body, without rider"+T+W,512,640,10)]
I="single glossy 3D icon of {}, premium mobile game interface icon, smooth rounded shapes, rich saturated colors, soft highlights, strong volume, soft studio light from upper left, isolated and centered with margins on a plain flat solid pure {} chroma key background, no shadow on the ground, no text, no letters"
G="green";M="magenta"
J+=[(n,I.format(d,b),512,512,i) for i,(n,d,b) in enumerate([
("i-lieux","a golden yellow star with softly rounded points",G),("i-convoi","two small cute cars driving together, one coral red in front, one sky blue behind",G),("i-carte","an unfolded paper road map with zigzag accordion folds, printed with green parks, blue river and yellow roads, and a big coral red location pin standing on it",G),("i-amis","two simple friendly rounded person busts side by side, one orange and one blue, no facial features",G),("i-menu","a chunky violet gear wheel",G),
("i-parler","a classic silver and coral microphone",G),("i-copilote","a glowing glass orb with swirling cyan and violet light inside, small sparkles",G),("i-signaler","a yellow warning triangle with a dark exclamation mark",G),("i-message","a rounded blue speech bubble with three white dots",G),
("i-controle","a blue shield with a white star badge",G),("i-accident","a red car with a dented front bumper and a small orange impact burst",G),("i-objet","a cardboard box lying on its side",G),("i-bouchon","three cars in a tight queue, red, yellow and blue",G),("i-travaux","an orange and white striped traffic cone",G),
("i-essence","a red fuel pump with a black hose",G),("i-cafe","a takeaway coffee cup with a brown sleeve and a steam swirl",G),("i-manger","a burger with lettuce, tomato and cheese",M),("i-toilettes","a white toilet paper roll",G),
("i-maison","a cozy small house with an orange roof and lit window",G),("i-travail","a brown leather briefcase with gold clasps",G),("i-trophee","a shiny gold trophy cup",G),("i-pause","a wooden bench under a round green tree",M),("i-attendez","a red and white hourglass with golden sand",G),("i-devant","a bold blue arrow pointing to the right",G),("i-merci","a glossy red heart",G),("i-ok","a bold emerald check mark on a white round disc",M),("i-sos","a red emergency siren beacon light glowing",G),("i-drapeau","a black and white checkered racing flag on a pole",G)],40)]
J+=[("decor","Cinematic key art for a premium road trip video game: a convoy of three modern cars and one motorcycle seen from behind, driving along a winding Mediterranean coastal cliff road at golden sunset, sparkling sea, palm trees, warm glowing tail lights, wet asphalt reflections, distant seaside town with lights, dramatic pink and orange clouds, volumetric light, photorealistic 3D render, Unreal Engine 5, ultra detailed, vertical composition, no text, no logo",768,1152,77)]

J+=[("app","App icon artwork for a group driving game: a glossy white three dimensional navigation arrow pointing up, with two smaller coral and sky blue navigation arrows behind it in formation, driving on a dark blue road at sunset, vibrant coral to violet gradient sky, premium 3D render, strong depth, centered, full bleed square, no text, no border",768,768,5)]

def dessine(model, names):
    import torch
    from diffusers import Flux2KleinPipeline
    jobs = [x for x in J if (not names or x[0] in names) and not os.path.exists(f'o/{x[0]}.png')]; os.makedirs('o', exist_ok=True)
    # Le texte d'abord, l'image ensuite : les deux ensemble ne tiennent pas en memoire.
    p = Flux2KleinPipeline.from_pretrained(model, transformer=None, vae=None, torch_dtype=torch.bfloat16)
    with torch.no_grad(): e = {n: p.encode_prompt(prompt=t, device='cpu', num_images_per_prompt=1)[0].clone() for n, t, *_ in jobs}
    del p
    p = Flux2KleinPipeline.from_pretrained(model, text_encoder=None, tokenizer=None, torch_dtype=torch.bfloat16)
    for n, _, w, h, s in jobs: p(prompt_embeds=e[n], width=w, height=h, num_inference_steps=4, guidance_scale=1.0, generator=torch.Generator().manual_seed(s)).images[0].save(f'o/{n}.png')

def decoupe(out):
    import numpy as np
    from PIL import Image
    from scipy import ndimage as nd
    from pathlib import Path
    out=Path(out); out.mkdir(exist_ok=True)
    for f in sorted(Path('o').glob('*.png')):
        n=f.stem; im=Image.open(f).convert('RGB')
        if n[:2]=='t-' and n!='t-scoot': im=im.rotate(180) # le modele dessine l'avant vers le bas
        if n[0]=='a' and n[1:].isdigit(): im.resize((384,384),Image.LANCZOS).save(out/f'{n}.webp',quality=82,method=6); continue
        if n=='decor': im.save(out/'decor.webp',quality=80,method=6); continue
        if n=='app': im.save(out/'app.png'); continue
        a=np.asarray(im).astype(float); b=np.concatenate([a[:6].reshape(-1,3),a[-6:].reshape(-1,3),a[:,:6].reshape(-1,3),a[:,-6:].reshape(-1,3)]); k=np.median(b,0)
        d=np.sqrt(((a-k)**2).sum(2)); g=k[1]>k[0]
        key=(a[...,1]-np.maximum(a[...,0],a[...,2])) if g else (np.minimum(a[...,0],a[...,2])-a[...,1])
        ref=(k[1]-max(k[0],k[2])) if g else (min(k[0],k[2])-k[1])
        al=np.clip(1-(key-ref*.12)/(ref*.5),0,1); 
        lab,m=nd.label(al<.5); edge=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}
        # le vert à l'intérieur de l'objet (feuilles, coche) est gardé, sauf s'il a exactement la couleur du fond
        bg=np.isin(lab,list(edge))|(d<45); near=nd.binary_dilation(bg,iterations=3); al=np.where(near,al,1); al=np.where(bg&(al<.5),al,al)
        c=(a-(1-al[...,None])*k)/np.maximum(al[...,None],.05); c=np.clip(c,0,255)
        rim=nd.binary_dilation(bg,iterations=6)
        if g: c[...,1]=np.where(rim,np.minimum(c[...,1],np.maximum(c[...,0],c[...,2])),c[...,1])
        else: c[...,0]=np.where(rim,np.minimum(c[...,0],np.maximum(c[...,1],c[...,2])),c[...,0])
        lab,m=nd.label(al>.3); 
        if m>1: sz=nd.sum(al>.3,lab,range(1,m+1)); keep=np.isin(lab,[i+1 for i,s in enumerate(sz) if s>max(sz)*.01]); al=np.where(keep|(nd.binary_dilation(keep,iterations=2)),al,0)
        if g and n not in('i-ok','i-carte'): c[...,1]=np.minimum(c[...,1],np.maximum(c[...,0],c[...,2])+4) # reflets verts du fond
        if n[:2] in('v-','t-'): # peinture blanche neutre : la teinte vient ensuite de la couleur choisie
            l=c.mean(2,keepdims=True); sat=c.max(2)-c.min(2); c=np.where((sat<40)[...,None],l,c); 
            c=np.clip(c*(245/np.percentile(l[al>.9],92)),0,255)
        r=Image.fromarray(np.dstack([c,al*255]).astype('uint8'),'RGBA'); bx=Image.fromarray(((al>.1)*255).astype('uint8')).getbbox(); r=r.crop(bx)
        big=max(r.size); size=300 if n[0]=='v' else 220 if n[0]=='t' else 192; w=round(big*1.04); q=Image.new('RGBA',(w,w) if n[0]!='v' else (r.width+8,r.height+8)); q.paste(r,((q.width-r.width)//2,(q.height-r.height)//2)); q.thumbnail((size,size),Image.LANCZOS); q.save(out/f'{n}.webp',quality=86,method=6)
    m=Image.open('o/app.png').convert('RGB'); (out/'app.png').unlink(missing_ok=True)
    for s,n in [(192,'app-192'),(512,'app-512'),(512,'app-mask')]: m.resize((s,s),Image.LANCZOS).quantize(256).save(out/f'{n}.png',optimize=True)

if __name__ == '__main__': dessine(sys.argv[2], sys.argv[3:]) if sys.argv[1] == 'dessine' else decoupe(sys.argv[2])
