import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../src/store.mjs';
import {parseUrl,normalizeUrl,isPublic,policy,checkLink,createProxy} from '../src/network.mjs';
import {startFixture} from '../src/fixture.mjs';
import {seo} from '../src/analyzers.mjs';
import {csvCell,printable} from '../src/export.mjs';
import {start} from '../src/server.mjs';
test('Bare domains become HTTPS; unsafe and malformed input is rejected',()=>{
 assert.equal(normalizeUrl('  example.com/path?q=1#fragment  ').href,'https://example.com/path?q=1');
 assert.equal(normalizeUrl('http://example.com/').href,'http://example.com/');
 assert.equal(normalizeUrl('example.com:443').href,'https://example.com/');
 for(const raw of ['file:///etc/passwd','http://a:b@example.com','ftp://example.com','javascript:alert(1)','//example.com','exa mple.com','https://',''])assert.throws(()=>normalizeUrl(raw),undefined,raw);
 assert.throws(()=>parseUrl('example.com')); // Proxy and redirect parsing remains strict.
});
test('Public DNS policy rejects IP literals, ports, local names and non-public answers',async()=>{
 for(const addr of ['127.0.0.1','10.0.0.1','192.168.1.1','169.254.169.254','::1','::ffff:127.0.0.1','::ffff:8.8.8.8','100.64.0.1','0.0.0.0','2001:db8::1','2002::1','64:ff9b::1','fc00::1'])assert.equal(isPublic(addr),false,addr);
 assert.equal(isPublic('93.184.216.34'),true);
 const fixture='http://127.0.0.1:34567';
 const demo=policy(fixture);await assert.rejects(demo('https://example.com'));assert.equal((await demo(fixture+'/')).ip,'127.0.0.1');
 let calls=0;
 const publicPolicy=policy(null,{allowPublic:true,resolve:async host=>{calls++;return host==='mixed.example.com'?[{address:'93.184.216.34',family:4},{address:'127.0.0.1',family:4}]:[{address:'93.184.216.34',family:4}];}});
 for(const raw of ['http://127.0.0.1','http://2130706433','http://0x7f000001','http://[::1]','http://localhost','http://router.local','http://example.com:8080',fixture])await assert.rejects(publicPolicy(raw),undefined,raw);
 assert.equal(calls,0);
 assert.equal((await publicPolicy('https://example.com')).ip,'93.184.216.34');
 assert.equal((await publicPolicy('https://other.example.com')).u.hostname,'other.example.com');
 await assert.rejects(publicPolicy('https://mixed.example.com'),/blocked/);
 let round=0;const changing=policy(null,{allowPublic:true,resolve:async()=>[{address:round++?'127.0.0.1':'93.184.216.34',family:4}]});
 assert.equal((await changing('https://example.com')).ip,'93.184.216.34');await assert.rejects(changing('https://example.com'),/blocked/);
});
test('Public mode proxy refuses private HTTP and CONNECT destinations',async t=>{
 const validate=policy(null,{allowPublic:true,resolve:async()=>[{address:'192.168.1.1',family:4}]});
 const p=await createProxy(validate);t.after(()=>p.close());
 const {request}=await import('node:http');
 const result=await new Promise((resolve,reject)=>{request(p.url,{path:'http://private.example.com/'},r=>{r.resume();resolve(r.statusCode)}).on('error',reject).end();});assert.equal(result,403);
 const tunnel=await new Promise((resolve,reject)=>{const req=request(p.url,{method:'CONNECT',path:'private.example.com:443'});req.on('connect',(r,socket)=>{socket.destroy();resolve(r.statusCode);});req.on('error',reject);req.end();});assert.equal(tunnel,403);
});
test('fixture links and redirects are checked, including blocked redirects',async t=>{
 const f=await startFixture();t.after(()=>f.close());const validate=policy(f.origin);
 assert.equal((await checkLink(f.origin+'/broken',validate)).status,404);
 const ok=await checkLink(f.origin+'/redirect',validate);assert.equal(ok.state,'ok');assert.equal(ok.redirects.length,1);
 assert.equal((await checkLink(f.origin+'/forbidden-redirect',validate)).state,'unverified');
 const p=await createProxy(validate);t.after(()=>p.close());
 const {request}=await import('node:http');const result=await new Promise((resolve,reject)=>{request(p.url,{path:'http://169.254.169.254/'},r=>{r.resume();resolve(r.statusCode)}).on('error',reject).end();});assert.equal(result,403);
});
test('SQLite persists and terminal states are immutable',()=>{
 const dir=mkdtempSync(join(tmpdir(),'sd-'));try{const path=join(dir,'db');let s=openStore(path);let j=s.add('fixture://demo');s.update(j.id,'cancelled','Cancelled');s.update(j.id,'completed','Finished',{scores:{}});s.db.close();s=openStore(path);assert.equal(s.get(j.id).status,'cancelled');assert.equal(s.remove(j.id),1);s.db.close();}finally{rmSync(dir,{recursive:true,force:true});}
});
test('SEO pass rate and evidence come from actual inputs',()=>{
 const r=seo({title:'',description:'',h1:1,skips:[],canonical:'',missingAlt:['hero.png'],og:false,viewport:false,noindex:false,robots:'',structured:false});
 assert.equal(r.score,30);assert(r.issues.some(i=>i.id==='alt'&&i.evidence==='hero.png'));
});
test('exports escape markup and protect spreadsheet cells',()=>{
 assert.equal(csvCell('=1+1'),'"\'=1+1"');
 const r=printable({url:'<script>alert(1)</script>',scores:{},metrics:{},issues:[],screenshots:[],limitations:[]});
 assert(r.includes('&lt;script&gt;'));assert(!r.includes('<script>alert'));
});
test('API requires authorization, accepts normalized public domains without an allowlist, blocks local targets and supports cancellation',async t=>{
 const old=process.env.NO_CHROME_SANDBOX,fixtureOnly=process.env.FIXTURE_ONLY;delete process.env.NO_CHROME_SANDBOX;delete process.env.FIXTURE_ONLY;
 t.after(()=>{if(old===undefined)delete process.env.NO_CHROME_SANDBOX;else process.env.NO_CHROME_SANDBOX=old;if(fixtureOnly===undefined)delete process.env.FIXTURE_ONLY;else process.env.FIXTURE_ONLY=fixtureOnly;});
 // No outbound traffic: DNS is injected and the worker is disabled.
 const a=await start({port:0,dbPath:':memory:',worker:false,resolve:async()=>[{address:'93.184.216.34',family:4}]});t.after(()=>a.close());const base='http://127.0.0.1:'+a.port;
 const post=(path,data)=>fetch(base+'/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
 assert.equal((await (await fetch(base+'/api/config')).json()).external,true);
 assert.equal((await post('audits',{url:'example.com'})).status,400);
 assert.equal((await post('audits',{url:'http://127.0.0.1',authorized:true})).status,400);
 const r=await post('audits',{url:'example.com/path',authorized:true});assert.equal(r.status,201);const j=await r.json();assert.equal(j.url,'https://example.com/path');
 assert.equal((await post('audits/'+j.id+'/cancel',{})).status,200);
 assert.equal((await (await fetch(base+'/api/audits/'+j.id)).json()).status,'cancelled');
 assert.equal((await fetch(base+'/api/audits/'+j.id,{method:'DELETE'})).status,200);
});
test('No-sandbox mode never enables external audits',async t=>{
 const old=process.env.NO_CHROME_SANDBOX;process.env.NO_CHROME_SANDBOX='1';t.after(()=>{if(old===undefined)delete process.env.NO_CHROME_SANDBOX;else process.env.NO_CHROME_SANDBOX=old;});
 const a=await start({port:0,dbPath:':memory:',worker:false});t.after(()=>a.close());const base='http://127.0.0.1:'+a.port;
 assert.equal((await (await fetch(base+'/api/config')).json()).external,false);
 const r=await fetch(base+'/api/audits',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:'example.com',authorized:true})});assert.equal(r.status,403);
});
