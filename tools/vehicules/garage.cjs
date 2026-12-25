const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
// node garage.cjs essai|tout modele…
(async()=>{const [mode,...L]=process.argv.slice(2),T={'.js':'text/javascript','.html':'text/html'};const sv=http.createServer((q,a)=>{const f=path.join(__dirname,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,b)=>e?a.writeHead(404).end():a.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'}).end(b))}).listen(0);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),p=await b.newPage();p.on('pageerror',e=>console.log(e.message));await p.goto(`http://localhost:${sv.address().port}/garage.html`);await p.waitForFunction('window.ok');for(const f of ['iso.js','garage.js'])await p.addScriptTag({path:f});
const put=(n,u)=>fs.writeFileSync('g/'+n+'.png',Buffer.from(u.split(',')[1],'base64'));
for(const n of L){console.log(n,JSON.stringify(await p.evaluate(n=>setup(n),n)));
 const two=n==='moto'||n==='scoot'||await p.evaluate(n=>!!M[n].two,n),bs=n==='moto'?3.9:two?3:5.5,ms=two?3.2:6.4,ts=two?2.8:5.6;const V=mode==='essai'?[['b0',420,264,bs,215,13,.8],['b1',420,264,bs,35,13,.8],['m0',176,176,ms,0,36,.62],['t',176,176,ts,0,90,.5]]:[...Array.from({length:24},(_,i)=>['b'+String(i).padStart(2,'0'),420,264,bs,i*15,13,.8]),...Array.from({length:24},(_,i)=>['m'+String(i).padStart(2,'0'),176,176,ms,i*15,36,.62]),['t',176,176,ts,0,90,.5]];
 for(const [k,...v] of V)for(const pass of 'AD')put(`${n}-${k}-${pass}`,await p.evaluate(([v,q])=>view(...v,q),[v,pass]))}
await b.close();sv.close()})()
