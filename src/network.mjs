import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import {lookup} from 'node:dns/promises';
import ipaddr from 'ipaddr.js';

export function parseUrl(raw) {
 if(typeof raw!=='string'||!raw.trim()||raw.length>2048) throw Error('Enter a valid HTTP or HTTPS URL.');
 raw=raw.trim();
 if(/[\s\\]/u.test(raw)) throw Error('Enter a URL without spaces or backslashes.');
 let u;
 try{u=new URL(raw);}catch{throw Error('Enter a valid website URL, such as example.com.');}
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password) throw Error('Only HTTP and HTTPS without credentials are allowed.');
 u.hash=''; return u;
}
// Normalize only user input, never proxy destinations or redirects.
export function normalizeUrl(raw){
 if(typeof raw!=='string'||!raw.trim()||raw.length>2048) throw Error('Enter a valid website URL.');
 const value=raw.trim();
 if(value.startsWith('//'))throw Error('Enter a complete domain or URL.');
 if(/^[a-z][a-z0-9+.-]*:/i.test(value)&&!/^https?:\/\//i.test(value)){
  if(!/^[a-z0-9.-]+:\d+(?:[/?#]|$)/i.test(value))throw Error('Only HTTP and HTTPS URLs are allowed.');
 }
 return parseUrl(/^https?:\/\//i.test(value)?value:'https://'+value);
}
export function isPublic(address) {
 try{
  const ip=ipaddr.parse(address);
  if(ip.range()!=='unicast')return false;
  // Accept only global IPv6 unicast, not transition, mapped, or local ranges.
  return ip.kind()==='ipv4'||ip.match(ipaddr.parse('2000::'),3);
 }catch{return false;}
}
export function externalEnabled(){return process.env.NO_CHROME_SANDBOX!=='1'&&process.env.FIXTURE_ONLY!=='1';}
// A demo worker can reach only its own fixture. External workers never receive that exception.
export function policy(fixtureOrigin=null,{allowPublic=false,resolve=lookup}={}) {
 const fixture=fixtureOrigin?new URL(fixtureOrigin):null;
 return async raw=>{
  const u=parseUrl(raw);
  if(fixture&&u.origin===fixture.origin) return {u,ip:'127.0.0.1'};
  if(!allowPublic)throw Error('Only the built-in sample website is available in fixture mode.');
  if(u.port)throw Error('Only standard HTTP and HTTPS ports (80 and 443) are allowed.');
  const host=u.hostname.replace(/\.$/,'');
  // Public websites must use a DNS hostname; IP literals and local names are not valid targets.
  if(!host.includes('.')||net.isIP(host.replace(/^\[|\]$/g,''))||/(?:^|\.)(?:localhost|local|internal|lan|home|test|invalid|onion)$/i.test(host))throw Error('Enter a public website domain. Local and private addresses are blocked.');
  let timer;
  let records;
  try{
   records=await Promise.race([resolve(host,{all:true}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('DNS lookup timed out. Try again.')),4000);timer.unref();})]);
  }catch(e){throw Error(e.message==='DNS lookup timed out. Try again.'?e.message:'Could not resolve the website domain. Check its spelling and internet connection.');}
  finally{clearTimeout(timer);}
  if(!Array.isArray(records)||!records.length||records.some(r=>!isPublic(r.address))) throw Error('Private, local or reserved network destinations are blocked.');
  // Pin each connection to a checked address; do not allow a second DNS lookup during connect.
  return {u,ip:(records.find(r=>net.isIP(r.address)===4)||records[0]).address};
 };
}
export async function checkLink(raw, validate, max=3) {
 let current=raw; const redirects=[];
 for(let i=0;i<=max;i++){
  try {
   const {u,ip}=await validate(current);
   const result=await new Promise((resolve,reject)=>{
    const req=(u.protocol==='https:'?https:http).request(u,{method:'GET',headers:{'User-Agent':'SiteDoctor/0.1.1','Range':'bytes=0-0'},agent:false,family:net.isIP(ip),lookup:(_h,_o,cb)=>cb(null,ip,net.isIP(ip)),signal:AbortSignal.timeout(5000)},res=>{resolve({status:res.statusCode,location:res.headers.location});res.destroy();});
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
   const headers={...req.headers,host:u.host};delete headers['proxy-authorization'];delete headers['proxy-connection'];delete headers.cookie;delete headers.authorization;delete headers['proxy-authenticate'];delete headers.upgrade;delete headers.connection;delete headers['transfer-encoding'];delete headers['content-length'];
   const upstream=http.request(u,{method:req.method,headers,agent:false,family:net.isIP(ip),lookup:(_h,_o,cb)=>cb(null,ip,net.isIP(ip)),signal:AbortSignal.timeout(15000)},r=>{res.writeHead(r.statusCode,r.headers);r.on('data',c=>count(c,r));r.pipe(res);});
   upstream.on('error',()=>res.destroy());res.on('close',()=>upstream.destroy());upstream.end();
  }catch{res.writeHead(403);res.end('Blocked by audit policy');}
 });
 proxy.on('connect',async(req,client,head)=>{
  track(client);try{
   budget();const {u,ip}=await validate('https://'+req.url);
   if(u.pathname!=='/'||u.search||Number(u.port||443)!==443)throw Error('Invalid tunnel');
   if(client.destroyed)return;
   const server=track(net.connect(443,ip,()=>{client.write('HTTP/1.1 200 Connection Established\r\n\r\n');if(head.length)server.write(head);server.pipe(client);client.pipe(server);}));
   server.on('data',c=>count(c,server));client.on('data',c=>count(c,client));client.on('close',()=>server.destroy());server.on('close',()=>client.destroy());
  }catch{client.end('HTTP/1.1 403 Forbidden\r\n\r\n');}
 });
 proxy.on('connection',track);
 await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
 return {url:'http://127.0.0.1:'+proxy.address().port,close(){for(const s of sockets)s.destroy();proxy.close();}};
}
