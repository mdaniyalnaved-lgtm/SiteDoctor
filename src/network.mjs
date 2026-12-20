import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import {lookup} from 'node:dns/promises';
import ipaddr from 'ipaddr.js';

export function parseUrl(raw) {
 if(typeof raw!=='string'||raw.length>2048) throw Error('Enter a valid HTTP or HTTPS URL.');
 const u=new URL(raw);
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password) throw Error('Only HTTP and HTTPS without credentials are allowed.');
 u.hash=''; return u;
}
export function isPublic(address) {
 try{return ipaddr.process(address).range()==='unicast';}catch{return false;}
}
// Explicit operator allowlist. The only local exception is the server-owned fixture.
export function policy(fixtureOrigin, allowedHosts=[]) {
 const fixture=new URL(fixtureOrigin);
 const hosts=new Set(allowedHosts.map(s=>s.trim().toLowerCase()).filter(Boolean));
 return async raw=>{
  const u=parseUrl(raw);
  if(u.origin===fixture.origin) return {u,ip:'127.0.0.1'};
  if(!hosts.has(u.hostname)||u.port) throw Error('Host is not on the operator allowlist or uses a nonstandard port.');
  const records=await Promise.race([lookup(u.hostname,{all:true}),new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('DNS timeout')),4000);t.unref();})]);
  if(!records.length||records.some(r=>!isPublic(r.address))) throw Error('Non-public destination blocked.');
  return {u,ip:records[0].address};
 };
}
export async function checkLink(raw, validate, max=3) {
 let current=raw; const redirects=[];
 for(let i=0;i<=max;i++){
  try {
   const {u,ip}=await validate(current);
   const result=await new Promise((resolve,reject)=>{
    const req=(u.protocol==='https:'?https:http).request(u,{method:'GET',headers:{'User-Agent':'SiteDoctor/0.1','Range':'bytes=0-0'},family:net.isIP(ip),lookup:(_h,_o,cb)=>cb(null,ip,net.isIP(ip)),signal:AbortSignal.timeout(5000)},res=>{resolve({status:res.statusCode,location:res.headers.location});res.destroy();});
    req.on('error',reject);req.end();
   });
   if(result.status>=300&&result.status<400&&result.location){current=new URL(result.location,u).href;redirects.push(current);continue;}
   return {url:raw,finalUrl:current,status:result.status,redirects,state:result.status>=400?(result.status===401||result.status===403||result.status===429?'restricted':'broken'):'ok'};
  }catch(e){return {url:raw,state:'unverified',redirects,error:e.message};}
 }
 return {url:raw,state:'unverified',redirects,error:'Redirect limit reached'};
}
export async function createProxy(validate) {
 const sockets=new Set();let requests=0;let bytes=0;
 const track=s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));s.on('error',()=>s.destroy());s.setTimeout(20000,()=>s.destroy());return s;};
 const budget=()=>{if(++requests>220||bytes>35*1024*1024)throw Error('Request budget exceeded');};
 const count=(chunk,s)=>{bytes+=chunk.length;if(bytes>35*1024*1024)s.destroy();};
 const proxy=http.createServer(async(req,res)=>{
  try{
   budget();if(!['GET','HEAD'].includes(req.method))throw Error('Read-only requests');
   const {u,ip}=await validate(req.url);
   if(u.protocol!=='http:') throw Error('Expected HTTP');
   const headers={...req.headers,host:u.host};delete headers['proxy-authorization'];delete headers['proxy-connection'];delete headers.cookie;delete headers.authorization;
   const upstream=http.request(u,{method:req.method,headers,family:net.isIP(ip),lookup:(_h,_o,cb)=>cb(null,ip,net.isIP(ip)),signal:AbortSignal.timeout(15000)},r=>{res.writeHead(r.statusCode,r.headers);r.on('data',c=>count(c,r));r.pipe(res);});
   upstream.on('error',()=>res.destroy());upstream.end();
  }catch{res.writeHead(403);res.end('Blocked by audit policy');}
 });
 proxy.on('connect',async(req,client,head)=>{
  track(client);try{
   budget();const {u,ip}=await validate('https://'+req.url);
   if(u.pathname!=='/'||u.search||Number(u.port||443)!==443)throw Error('Invalid tunnel');
   const server=track(net.connect(443,ip,()=>{client.write('HTTP/1.1 200 Connection Established\r\n\r\n');if(head.length)server.write(head);server.pipe(client);client.pipe(server);}));
   server.on('data',c=>count(c,server));client.on('data',c=>count(c,client));client.on('close',()=>server.destroy());server.on('close',()=>client.destroy());
  }catch{client.end('HTTP/1.1 403 Forbidden\r\n\r\n');}
 });
 proxy.on('connection',track);
 await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
 return {url:'http://127.0.0.1:'+proxy.address().port,close(){for(const s of sockets)s.destroy();proxy.close();}};
}
