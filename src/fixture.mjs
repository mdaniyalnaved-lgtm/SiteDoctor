import http from 'node:http';
export async function startFixture(){
 const server=http.createServer((req,res)=>{
 if(req.url==='/broken'){res.writeHead(404);return res.end('Missing');}
 if(req.url==='/redirect'){res.writeHead(302,{Location:'/good'});return res.end();}
 if(req.url==='/forbidden-redirect'){res.writeHead(302,{Location:'http://169.254.169.254/'});return res.end();}
 if(req.url==='/sitemap.xml'){res.writeHead(404);return res.end();}
 if(req.url==='/robots.txt'){res.writeHead(200,{'Content-Type':'text/plain'});return res.end('User-agent: *\nAllow: /');}
 if(req.url==='/good'){res.writeHead(200,{'Content-Type':'text/html'});return res.end('<!doctype html><html lang="en"><title>Good page</title><h1>Good page</h1>');}
 if(req.url==='/hero.svg'){res.writeHead(200,{'Content-Type':'image/svg+xml'});return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="80"><rect width="160" height="80" fill="#345"/></svg>');}
 if(req.url!=='/'){res.writeHead(404);return res.end();}
 res.writeHead(200,{'Content-Type':'text/html'});
 res.end('<!doctype html><html><head><style>body{font:16px Arial;margin:40px;color:#aaa;background:#fff}.oversized{width:1100px;background:#eee;padding:20px}a{margin-right:12px}</style><script src="/missing.js"></script></head><body><h1>Northstar Studio</h1><h3>Selected work</h3><img src="/hero.svg"><p>Building useful things for the web.</p><input placeholder="Email"><button></button><div class="oversized">A fixed-width portfolio section</div><p><a href="/good">Good link</a><a href="/broken">Broken link</a><a href="/redirect">Redirect</a><a href="/forbidden-redirect">Restricted redirect</a></p></body></html>');
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 return {origin:'http://127.0.0.1:'+server.address().port,close:()=>server.close()};
}
