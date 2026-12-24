# Fabrique data/magasins.br à partir d'Overture Maps (places), France et Monaco.
import duckdb,re,unicodedata,collections,brotli,sys,math
plain=lambda s:re.sub(r'[^a-z0-9]+',' ',unicodedata.normalize('NFD',s).encode('ascii','ignore').decode().lower()).strip()
src=open('../../enseignes.js').read(); LIST=re.search(r'LIST = `([^`]*)`',src).group(1).split('|')
c=duckdb.connect('fr.db',read_only=True); R=c.sql("select n,b,c,coalesce(a,''),coalesce(l,''),coalesce(g,''),x,y,d from p where c>=.6").fetchall(); print(len(R))
DEAD=set(map(plain,"Camaïeu|Thomas Cook|Champion|Leader Price|Crédit Lyonnais|Crédit du Nord|Pôle Emploi|Adia|Savelys|Toys R Us|Go Sport|Géant Casino|Kookaï|San Marina|Burton|Shopi|Ed|Marché Plus|Pimkie|Fly|Alinéa|Phone House|The Phone House|Virgin Megastore|Surcouf|Atac|Simply Market|Game|Tati|Casa|Quick Burger|Naf Naf|Cop Copine|Place du Marché|Ada Location|Mr Bricolage Drive|Habitat|Etam Lingerie".split('|')))
BAD=re.compile(r"locker|charging|recharge|photomaton|distributeur|vinted|parcel|relais colis|point relais|cash service|wash me|laverie|yespark|zenpark|loreal|redken|agence postale|sans marque|sans enseigne|mailbox|drive pieton|station de toilettage|^(ecole|mairie|eglise|salle|stade|bibliotheque|mediatheque|cantine|cimetiere|gymnase|complexe|centre|piscine|maison|office|garage|pharmacie|boulangerie|tennis|club|cafe|bar|hotel|restaurant|police|gendarmerie|service|groupe scolaire|college|lycee|cabinet|crous|foyer|residence|espace|association|agence|presbytere|halte|creche|square|parc|place|tresorerie|creperie|pizzeria|coiffure|salon|institut|auto ecole|camping|taxi|ambulance|france|paris|lyon|sncf|ecoles)\b")
GEN=set('pizza|clinique|happy|esprit|station service|le salon|le bistrot|la terrasse|le comptoir|le patio|l annexe|l escale|le royal|le central|l atelier|le balto|la civette|l oasis|la boutique|le marigny|la belle epoque|la parenthese|la dolce vita|le longchamp|mag presse|wash|l entracte|le saint georges|le petit paris|le jardin|l etoile|le terminus|le havane|la cantine|la rotonde|le carre|le khedive|le flash|le narval|l avenue|le gambetta|le jean bart|gite|enedis|electricite de france|engie|la poste mailbox|presse|tabac|tabac presse|fleurs|optique|elan|l endroit|le petit bistrot'.split('|'))
OKG=re.compile('store|shop|gas_station|fueling|automotive|dealer|restaurant|eater|gym|hotel|bank|cinema|theater|rental|service|coffee|cafe|bakery|sport|shopping|repair')
RETAIL=re.compile('store|shopping|gas_station|fueling|automotive|dealer|fast_food|casual_eatery|gym|hotel|cinema|bank|rental|bakery|coffee')
name=collections.defaultdict(collections.Counter); nb=collections.Counter()
for n,b,cf,a,l,g,x,y,d in R:
    k=plain(n)
    if b: nb[plain(b)]+=1; name[plain(b)][b]+=1
    elif RETAIL.search(g): name[k][n]+=1
keep={k for k,v in nb.items() if v>=5}|{k for k,v in name.items() if sum(v.values())>=12}
keep={k for k in keep if len(k)>1 and not BAD.search(k) and k not in GEN and k not in DEAD and not re.fullmatch(r'(le|la|l|les|au|aux|chez) \w+( \w+)?',k)}
show={plain(n):n for n in LIST}; keep|={k for k in show if k not in DEAD}
ALIAS={'total':'totalenergies','leclerc':'e leclerc','mc donald s':'mcdonald s','mc donalds':'mcdonald s','mcdonalds':'mcdonald s','bricodepot':'brico depot','mr bricolage':'mr bricolage','ibis hotel':'ibis','systeme u':'super u','feuvert':'feu vert','esso express':'esso','dominos pizza':'domino s','domino s pizza':'domino s','dominos':'domino s','kentucky fried chicken':'kfc','h m':'h m','marche u':'super u','casino supermarche':'casino','casino supermarches':'casino','basic fit':'basic fit','super u et drive':'super u','hyper u et drive':'hyper u','u express et drive':'u express'}
STRIP=re.compile(r'^(magasin|boutique|station|station service|supermarche|hypermarche|garage|restaurant|agence|hotel|relais|centre auto|le|la|les) ')
def chain(k):
    for t in range(3):
        w=k.split(' ')
        for i in range(min(5,len(w)),0,-1):
            j=' '.join(w[:i]); j2=ALIAS.get(j,j)
            if j2 in DEAD: return None
            if j2 in keep: return j2
        m=STRIP.match(k)
        if not m: return None
        k=k[m.end():]
KIND=[('F',re.compile('gas_station|fueling_station')),('P',re.compile('pharmacy')),('B',re.compile('bakery')),('S',re.compile('supermarket|grocery'))]
MIE=re.compile(r'\b(boulang\w*|fournil|patisserie|maison du pain|aux? pains?)\b'); MANGE=re.compile('casual_eatery|food_and_beverage_store|bakery|restaurant|cafe|coffee|food_and_drink')
PAIN=set(map(plain,"Paul|Marie Blachère|Ange|Boulangerie Ange|La Mie Câline|Banette|Boulangerie Louise|Louise|Brioche Dorée|Feuillette|Firmin".split('|')))
AUTO=set(map(plain,"Carglass|Norauto|Feu Vert|Speedy|Midas|Euromaster|Point S|Mondial Pare-Brise|France Pare-Brise|Roady|Vulco|AD Garage|Renault|Peugeot|Citroën|Dekra|Autovision|Autosur".split('|')))
out=collections.defaultdict(list)
for n,b,cf,a,l,g,x,y,d in R:
    k=plain(n)
    if 'locker' in k or 'charging' in k or 'parcel' in k or g in('atm','ev_charging_station','parking','media_service') or BAD.search(k) and not re.match('(hotel|restaurant|garage|pharmacie|boulangerie|cafe|station|agence|la poste)',k): continue
    kd=next((q for q,r in KIND if r.search(g)),'-')
    if kd=='-' and MIE.search(k) and MANGE.search(g): kd='B' # Overture range les boulangeries avec les cafés
    if kd=='-' and g=='food_and_beverage_store' and 'supermarche' in k: kd='S'
    h=None if kd=='P' and not k.startswith('para') else chain(k)
    if h=='casino' and g not in('food_and_beverage_store','convenience_store','shopping','supermarket','grocery_store') or h=='metro' and g not in('warehouse_club_store','food_and_beverage_store','wholesaler','department_store'): continue # ni jeux, ni stations de métro
    if h in PAIN: kd='B'
    if h in AUTO: kd='-'
    if h is None and kd not in 'FPB': continue
    if h is None and cf<.7: continue
    if h and k==h+' '+plain(l): n=''
    out[h or '='+kd].append((cf,n,a.strip(),l.strip(),x,y,kd,d))
# Même enseigne à moins de 200 m : la même, avec la meilleure adresse.
rows=[]; T=0
for h,v in out.items():
    v.sort(key=lambda r:(-r[0]-(.2 if re.search(r'\d',r[2]) else 0))); cell={}
    for r in v:
        cx,cy=int(r[4]*250),int(r[5]*350); near=.0022 if h[0]!='=' else .0004
        if any(abs(o[4]-r[4])<near*1.4 and abs(o[5]-r[5])<near for i in(-1,0,1) for j in(-1,0,1) for o in cell.get((cx+i,cy+j),())): T+=1; continue
        cell.setdefault((cx,cy),[]).append(r); rows.append((h,r))
print('gardés',len(rows),'doublons',T)
cnt=collections.Counter(h for h,_ in rows); hs=[h for h,n in cnt.most_common() if n>=3 or h in show or h[0]=='=']; ix={h:i for i,h in enumerate(hs)}
def label(h):
    if h in show: return show[h]
    n=name[h].most_common(1)[0][0] if name[h] else h.title(); return n if not (n.isupper() and len(n)>4) else n.title()
clean=lambda s:re.sub(r'[\t\n\r]+',' ',s).strip()[:70]
tidy=lambda s:s.title() if s.isupper() else s
rows=[r for r in rows if r[0] in ix]; rows.sort(key=lambda r:(ix[r[0]],round(r[1][5],1),r[1][4]))
txt='\n'.join((h if h[0]=='=' else label(h)) for h in hs)+'\n\n'+'\n'.join('\t'.join([str(ix[h]),r[6],str(round(r[5]*1e4)),str(round(r[4]*1e4)),clean(r[1]) if h[0]=='=' else '',clean(tidy(r[2])),clean(tidy(r[3]))]) for h,r in rows)
b=brotli.compress(txt.encode(),quality=11,lgwin=24); open('../../data/magasins.br','wb').write(b); print(len(hs),len(rows),len(txt),len(b))
print([(label(h) if h[0]!='=' else h,cnt[h]) for h in hs[:160]]); print([label(h) for h in hs[-150:] if h[0]!='='])
