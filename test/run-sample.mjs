import {start} from '../src/server.mjs';
import {writeFile} from 'node:fs/promises';
const app=await start({port:0,dbPath:'examples/sample.sqlite'});
const base='http://127.0.0.1:'+app.port;
const job=await (await fetch(base+'/api/audits',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({demo:true,authorized:true})})).json();
while(true){
 const j=await (await fetch(base+'/api/audits/'+job.id)).json();console.log(j.status,j.stage);
 if(!['queued','running'].includes(j.status)){await writeFile('examples/sample-report.json',JSON.stringify(j.report,null,2));console.log(j.report?.sections,j.report?.scores);break;}
 await new Promise(r=>setTimeout(r,2000));
}
app.close();
