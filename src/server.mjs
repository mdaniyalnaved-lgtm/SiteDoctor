import http from 'node:http';
import {fork} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {openStore} from './store.mjs';
import {startFixture} from './fixture.mjs';
import {policy,normalizeUrl,externalEnabled} from './network.mjs';
import {csv,printable} from './export.mjs';
import {chromium} from 'playwright';
import {executable} from './browser.mjs';
const root=new URL('../',import.meta.url);
export async function start({port=Number(process.env.PORT||3000),dbPath=process.env.DB_PATH||'data/audits.sqlite',worker=true,resolve}={}){
 const store=openStore(dbPath);store.recover();const fixture=await startFixture();
 const external=externalEnabled();
 const validate=policy(null,{allowPublic:external,resolve});let active=null;let last=0;
 function stopChild(){if(!active)return;clearTimeout(active.timer);active.child.kill('SIGTERM');const c=active.child;setTimeout(()=>{if(c.exitCode===null)c.kill('SIGKILL');},3000).unref();}
 function tick(){if(!worker||active)return;const id=store.next();if(!id)return;const job=store.get(id);store.update(id,'running','Starting browser');
  const child=fork(fileURLToPath(new URL('./worker.mjs',import.meta.url)),[job.url,fixture.origin],{execArgv:[],stdio:['ignore','inherit','inherit','ipc']});
  const timer=setTimeout(()=>{store.update(id,'failed','Timed out',null,'Audit exceeded 150 seconds');stopChild();},150000);
  active={id,child,timer};
  child.on('message',m=>{if(m.done)store.update(id,m.status,'Finished',m.report);else if(m.stage)store.update(id,'running',m.stage,{sections:m.sections||{}});});
  child.on('error',e=>store.update(id,'failed','Worker error',null,e.message));
  child.on('exit',()=>{clearTimeout(timer);store.update(id,'failed','Worker stopped',null,'Worker exited without a report');active=null;tick();});
 }
 const server=http.createServer(async(req,res)=>{
  const send=(code,data,type='application/json; charset=utf-8')=>{res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});res.end(type.startsWith('application/json')?JSON.stringify(data):data);};
  try{
   const u=new URL(req.url,'http://localhost');const path=u.pathname;
   if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host||''))return send(403,{error:'Invalid host'});
   if(!['GET','HEAD'].includes(req.method)&&req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)return send(403,{error:'Cross-origin request blocked'});
   if(req.method==='GET'&&path==='/api/config')return send(200,{external});
   if(req.method==='GET'&&path==='/api/audits')return send(200,store.list());
   if(req.method==='POST'&&path==='/api/audits'){
    if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)return send(403,{error:'Cross-origin request blocked'});
    if(!req.headers['content-type']?.startsWith('application/json'))return send(415,{error:'Expected JSON'});
    let body='';for await(const chunk of req){body+=chunk;if(body.length>8192)return send(413,{error:'Request too large'});}
    const input=JSON.parse(body);if(input.authorized!==true)return send(400,{error:'Confirm permission to audit this website.'});
    if(Date.now()-last<1000)return send(429,{error:'Wait a moment before submitting another audit.'});
    if(store.list().filter(a=>['queued','running'].includes(a.status)).length>=5)return send(429,{error:'Queue is full.'});
    let url='fixture://demo';if(input.demo!==true){if(!external)return send(403,{error:'External audits require a sandboxed browser. Start SiteDoctor in normal mode.'});try{url=(await validate(normalizeUrl(input.url).href)).u.href;}catch(e){return send(400,{error:e.message});}}
    // DNS validation awaits I/O: check capacity and rate limits again before inserting.
    if(Date.now()-last<1000)return send(429,{error:'Wait a moment before submitting another audit.'});
    if(store.list().filter(a=>['queued','running'].includes(a.status)).length>=5)return send(429,{error:'Queue is full.'});
    last=Date.now();const job=store.add(url);tick();return send(201,job);
   }
   const match=path.match(/^\/api\/audits\/([a-f0-9-]{36})(?:\/(cancel|json|csv|print|pdf))?$/);
   if(match){const job=store.get(match[1]);if(!job)return send(404,{error:'Audit not found'});
    if(req.method==='POST'&&match[2]==='cancel'){if(!['queued','running'].includes(job.status))return send(409,{error:'Audit is no longer active'});store.update(job.id,'cancelled','Cancelled');if(active?.id===job.id)stopChild();return send(200,store.get(job.id));}
    if(req.method==='DELETE'&&!match[2])return store.remove(job.id)?send(200,{deleted:true}):send(409,{error:'Cancel the audit first'});
    if(req.method==='GET'&&!match[2])return send(200,job);
    if(req.method==='GET'&&job.report){if(match[2]==='json')return send(200,job.report);if(match[2]==='csv')return send(200,csv(job.report),'text/csv; charset=utf-8');if(match[2]==='print')return send(200,printable(job.report),'text/html; charset=utf-8');if(match[2]==='pdf'){const browser=await chromium.launch({executablePath:await executable(),headless:true,chromiumSandbox:process.env.NO_CHROME_SANDBOX!=='1'});try{const page=await browser.newPage();await page.route('**/*',r=>r.abort());await page.setContent(printable(job.report));const pdf=await page.pdf({format:'A4',printBackground:true});res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename=sitedoctor-report.pdf'});return res.end(pdf);}finally{await browser.close();}}}
   }
   const files={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']};
   if(req.method==='GET'&&files[path])return send(200,await readFile(new URL('public/'+files[path][0],root)),files[path][1]+'; charset=utf-8');
   return send(404,{error:'Not found'});
  }catch(e){send(400,{error:e.message||'Request failed'});}
 });
 await new Promise(r=>server.listen(port,'127.0.0.1',r));tick();
 return {store,port:server.address().port,fixture,close(){stopChild();server.close();fixture.close();}};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){const app=await start();console.log('SiteDoctor running at http://127.0.0.1:'+app.port);process.on('SIGINT',()=>{app.close();process.exit(0);});}
