import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../src/store.mjs';
import {parseUrl,isPublic,policy,checkLink,createProxy} from '../src/network.mjs';
import {startFixture} from '../src/fixture.mjs';
import {seo} from '../src/analyzers.mjs';
import {csvCell,printable} from '../src/export.mjs';
import {start} from '../src/server.mjs';
test('URL policy rejects protocols, credentials and private or reserved IPs',async()=>{
 for(const raw of ['file:///etc/passwd','http://a:b@example.com','ftp://example.com'])assert.throws(()=>parseUrl(raw));
 for(const addr of ['127.0.0.1','10.0.0.1','192.168.1.1','169.254.169.254','::1','::ffff:127.0.0.1','100.64.0.1','0.0.0.0'])assert.equal(isPublic(addr),false,addr);
 const validate=policy('http://127.0.0.1:34567',['127.0.0.1']);
 await assert.rejects(validate('http://127.0.0.1'));await assert.rejects(validate('http://example.com'));await assert.rejects(validate('http://127.0.0.1:34568'));
 assert.equal((await validate('http://127.0.0.1:34567/')).ip,'127.0.0.1');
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
test('API validates permission, disables external audits, supports cancellation and delete',async t=>{
 const a=await start({port:0,dbPath:':memory:',worker:false});t.after(()=>a.close());const base='http://127.0.0.1:'+a.port;
 const post=(path,data)=>fetch(base+'/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
 assert.equal((await post('audits',{demo:true})).status,400);
 assert.equal((await post('audits',{url:'https://example.com',authorized:true})).status,403);
 const r=await post('audits',{demo:true,authorized:true});assert.equal(r.status,201);const j=await r.json();
 assert.equal((await post('audits/'+j.id+'/cancel',{})).status,200);
 assert.equal((await (await fetch(base+'/api/audits/'+j.id)).json()).status,'cancelled');
 assert.equal((await fetch(base+'/api/audits/'+j.id,{method:'DELETE'})).status,200);
});
