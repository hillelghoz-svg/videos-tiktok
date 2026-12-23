// Dessine le logo de Rallypote : node tools/logo.cjs racing-sans-one-latin-400-normal.woff2
// Police : Racing Sans One (OFL), paquet npm @fontsource/racing-sans-one. Demande playwright.
const fs=require('fs'),path=require('path'),{chromium}=require('playwright');
const N='#0d1022',cream='#fff3df',cy='#56ccff',sun='#ffc94d',R0=path.join(__dirname,'..');
let u=0;
const palm=(x,y,h,lean,c,s=1)=>{const tx=x+lean,ty=y-h;let r=`<path d="M${x-9*s} ${y}Q${x+lean*.15} ${y-h*.55} ${tx-4*s} ${ty}H${tx+4*s}Q${x+lean*.4} ${y-h*.5} ${x+11*s} ${y}Z" fill="${c}"/>`;
 for(const [a,l] of [[-172,82],[-145,92],[-112,78],[-72,80],[-38,94],[-8,84],[22,62],[158,60]]){const A=a*Math.PI/180,L=l*s,ex=tx+Math.cos(A)*L,ey=ty+Math.sin(A)*L*.72+L*.36,mx=tx+Math.cos(A)*L*.55,my=ty+Math.sin(A)*L*.8-L*.12;r+=`<path d="M${tx} ${ty}Q${mx} ${my-9*s} ${ex} ${ey}Q${mx-2} ${my+17*s} ${tx} ${ty+5*s}Z" fill="${c}"/>`}return r};
const text=(t,f,x,y,z,o='')=>`<text x="${x}" y="${y}" font-family="${f}" font-size="${z}" text-anchor="middle" ${o}>${t}</text>`;
const clip=(d,b)=>{const i='k'+(++u);return `<clipPath id="${i}">${d}</clipPath><g clip-path="url(#${i})">${b}</g>`};
const arr=(x,y,r,s,c)=>`<path transform="translate(${x} ${y}) rotate(${r}) scale(${s})" d="M0-40 32 34 0 18-32 34Z" fill="${c}" stroke="${N}" stroke-width="11" stroke-linejoin="round" paint-order="stroke"/>`;
const star=(x,y,r,rot,c=sun,w=13)=>{let p='';for(let i=0;i<10;i++){const R=i%2?r*.5:r,t=(i*36-90)*Math.PI/180;p+=(i?'L':'M')+(R*Math.cos(t)).toFixed(1)+' '+(R*Math.sin(t)).toFixed(1)}return `<path transform="translate(${x} ${y}) rotate(${rot})" d="${p}Z" fill="${c}" stroke="${N}" stroke-width="${w}" stroke-linejoin="round" paint-order="stroke"/>`};
const map=`<rect width="512" height="512" fill="#2a1c5c"/><path d="M-20 440Q120 330 60 60M250 560Q210 420 360 330T540 200M60 210Q200 250 290 140T330-20M330 340 560 400" stroke="#4b3a8c" stroke-width="28" fill="none"/>`;
const bigR=(x,y,z,o)=>text('R','racing-sans-one',x,y,z,o);
const sky=`<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a1a63"/><stop offset=".24" stop-color="#c22f6e"/><stop offset=".44" stop-color="#ff6a3a"/><stop offset=".64" stop-color="#ff9a2e"/></linearGradient><linearGradient id="su" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0a8"/><stop offset="1" stop-color="#ffb03d"/></linearGradient><linearGradient id="mot" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff5f7c"/><stop offset="1" stop-color="#ffa04f"/></linearGradient></defs>`;
const stars=(y,r,gap)=>[-2,-1,0,1,2].map(i=>star(256+i*gap,y,r,0)).join('');
const lettre=`${bigR(250,424,360,`fill="${N}" stroke="${N}" stroke-width="56" stroke-linejoin="round"`)}${bigR(250,424,360,`fill="${cream}" stroke="${cream}" stroke-width="22" stroke-linejoin="round"`)}${clip(bigR(250,424,360,''),map+'<path d="M190 440C190 330 330 330 300 160" stroke="#ff7a2f" stroke-width="26" fill="none"/>')}${arr(205,362,18,.9,'#fff')}${arr(300,232,-4,.9,cy)}`;
const fond=y=>`${sky}<rect width="512" height="512" fill="url(#sky)"/><circle cx="256" cy="${y}" r="150" fill="url(#su)"/><path d="M0 330Q130 290 256 322T512 300V512H0Z" fill="#2a1450"/>${palm(48,520,300,22,'#120c28',1.3)}${palm(470,520,260,-20,'#120c28',1.15)}`;
const svg=(b,w=512,h=512)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${b}</svg>`;
const etoiles=svg(fond(250)+lettre+stars(80,43,85));
// Android coupe l'image en rond : tout ce qui compte tient dans le cercle central.
const rond=svg(fond(250)+`<g transform="translate(256 256) scale(.84) translate(-256 -262)">${lettre}${stars(108,36,72)}</g>`);
const sans=svg(fond(239)+`<g transform="translate(0 -22)">${lettre}</g>`); // Play Store : pas d'étoiles, elles pourraient passer pour une note
const nom=svg(`${sky}<g transform="translate(174 0) scale(.92)">${stars(40,30,64)}</g>${text('Rallypote','racing-sans-one',404,190,150,`fill="${N}" stroke="${N}" stroke-width="30" stroke-linejoin="round"`)}${text('Rallypote','racing-sans-one',404,190,150,`fill="url(#mot)"`)}`,808,250);
(async()=>{const b=await chromium.launch(),f=fs.readFileSync(process.argv[2]).toString('base64');
const out=async(s,w,h,k,file)=>{const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:k});await p.setContent(`<!doctype html><style>@font-face{font-family:racing-sans-one;src:url(data:font/woff2;base64,${f})}body{margin:0}svg{display:block}</style>${s}`);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(150);await p.screenshot({path:path.join(R0,file),omitBackground:true});await p.close()};
await out(etoiles,512,512,1,'public/img/app-512.png');await out(etoiles,512,512,.375,'public/img/app-192.png');await out(rond,512,512,1,'public/img/app-mask.png');await out(sans,512,512,1,'store/icone-512.png');await out(nom,808,250,1,'public/img/nom.png');await b.close()})();
