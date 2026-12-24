const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
(async()=>{const T={'.js':'text/javascript','.html':'text/html'},who=process.argv[2],step=+process.argv[3]||15;const sv=http.createServer((q,a)=>{const f=path.join(__dirname,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,b)=>e?a.writeHead(404).end():a.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'}).end(b))}).listen(0);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),p=await b.newPage();p.on('pageerror',e=>console.log(e.message));await p.goto(`http://localhost:${sv.address().port}/view.html`);await p.waitForFunction('window.ok');await p.addScriptTag({path:'iso.js'});
const [front,span]=await p.evaluate(async who=>{
 await load('/glb/'+{auto:'20f9af',van:'20f9af',scoot:'7ca014',moto:'38404e'}[who]+'.glb');prep();
 const mats=new Set();
 if(who==='auto'||who==='van'){const [,d]=iso(who==='auto'?'Hatchback_Body':'minivan_body');g.traverse(m=>{if(m.isMesh&&m.visible)mats.add(m.material)});
  for(const m of mats){if(/^Body/.test(m.name)){m.metalness=0;m.roughness=.35;m.metalnessMap=m.roughnessMap=null;who==='auto'?white(m,55,32,1.05):white(m,358,22,3.6)}if(/^Glass/.test(m.name)){m.color.set(0x0c1018);m.roughness=.12;m.opacity=1;m.transparent=false}}
  const f=Math.atan2(-d[2],d[0]);shade(f,2,who==='auto'?4.6:5.2);return [f,who==='van'?7.2:6.4]}
 const S=visBox().getSize(new T.Vector3());
 if(who==='moto'){g.traverse(m=>{if(m.isMesh)mats.add(m.material)});for(const m of mats)if(m.map)white(m,188,30,1.08);shade(0,S.x*.45,S.z*.95);return [0,S.z*1.36]}
 let i=0;g.traverse(m=>{if(!m.isMesh)return;const c=new T.Box3().setFromObject(m),q=c.getCenter(new T.Vector3()),z=c.getSize(new T.Vector3());const n=m.name;const tire=['Object_24','Object_25','Object_30','Object_31','Object_26','Object_27'].includes(n);
  const geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();geo.applyMatrix4(m.matrixWorld);const P=geo.attributes.position,C=new Float32Array(P.count*3);
  for(let k=0;k<P.count;k+=3){let x=0,y=0,zz=0;for(let j=0;j<3;j++){x+=P.getX(k+j)/3;y+=P.getY(k+j)/3;zz+=P.getZ(k+j)/3}
   const fw=Math.hypot(y+1.9,zz-3.4),rw=Math.hypot(y+1.95,zz+3),near=Math.abs(x-7)<.42;let v=.93;if(near&&(fw>.72&&fw<1.3||rw>.72&&rw<1.3)&&y<-1)v=.03;if(SEAT(x,y,zz))v=.035;if(Math.abs(x-7)>1.35&&y>1.2&&zz>1)v=.05;for(let j=0;j<9;j++)C[k*3+j]=v}
  geo.setAttribute('color',new T.BufferAttribute(C,3));m.visible=false;const w=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.4}));extra.push(w)});
 extra.forEach(w=>g.add(w));g.updateMatrixWorld(true);shade(0,2.6,8);return [0,S.z*1.36]},who).catch(e=>{console.log(e.message);process.exit(1)});
let i=0;for(let th=0;th<360;th+=step){const u=await p.evaluate(([f,s,t])=>frame(176,s,f,t),[front,span,th]);fs.writeFileSync(`f/${who}-${String(i++).padStart(2,'0')}.png`,Buffer.from(u.split(',')[1],'base64'))}
await b.close();sv.close()})()
