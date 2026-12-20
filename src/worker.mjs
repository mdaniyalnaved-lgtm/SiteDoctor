import {chromium} from 'playwright';
import lighthouse from 'lighthouse';
import {launch} from 'chrome-launcher';
import {createRequire} from 'node:module';
import {policy,createProxy,checkLink,externalEnabled} from './network.mjs';
import {issue,inspectPage,seo} from './analyzers.mjs';
import {executable,flags} from './browser.mjs';
const require=createRequire(import.meta.url);
const [url,fixtureOrigin]=process.argv.slice(2);
const actual=url==='fixture://demo'?fixtureOrigin+'/':url;
const isDemo=url==='fixture://demo';
const validate=policy(isDemo?fixtureOrigin:null,{allowPublic:!isDemo&&externalEnabled()});
const report={url,measuredUrl:actual,startedAt:new Date().toISOString(),durationMs:null,sections:{},scores:{performance:null,seo:null,accessibility:null,links:null},metrics:{},issues:[],links:[],screenshots:[],limitations:['One page; maximum 20 HTTP links.','Lighthouse scores are laboratory measurements, not field data.','Automated accessibility checks do not prove compliance.','Responsive findings are heuristics.','Unverified links are not counted as broken.']};
let browser,chrome,proxy;
async function runSection(name,fn){
 const start=Date.now();process.send?.({stage:name,sections:report.sections});
 try{await fn();report.sections[name]={status:'completed',durationMs:Date.now()-start};}
 catch(e){report.sections[name]={status:'failed',durationMs:Date.now()-start,error:String(e.message).slice(0,500)};}
}
async function cleanup(){if(browser)await browser.close().catch(()=>{});if(chrome)try{await chrome.kill();}catch{}proxy?.close();}
process.on('SIGTERM',()=>{cleanup().finally(()=>process.exit(143));});
try{
 await validate(actual);
 proxy=await createProxy(validate);
 const path=await executable();
 let page,data;
 await runSection('Page inspection',async()=>{
  browser=await chromium.launch({executablePath:path,headless:true,chromiumSandbox:process.env.NO_CHROME_SANDBOX!=='1',args:flags(proxy.url)});
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',acceptDownloads:false});
  let intercepted=0;
  await context.route('**/*',async route=>{
   try{const req=route.request();if(++intercepted>220||!['GET','HEAD'].includes(req.method()))return route.abort();await validate(req.url());await route.continue();}catch{await route.abort();}
  });
  page=await context.newPage();page.setDefaultTimeout(12000);
  const failures=[];
  page.on('requestfailed',r=>{if(failures.length<15)failures.push(r.url()+' — '+r.failure()?.errorText);});
  page.on('response',r=>{if(r.status()>=400&&failures.length<15)failures.push(r.url()+' — HTTP '+r.status());});
  const response=await page.goto(actual,{waitUntil:'domcontentloaded',timeout:20000});
  if(!response||response.status()>=400)throw Error('Page returned '+response?.status());
  await validate(page.url());await page.waitForTimeout(500);
  data=await page.evaluate(inspectPage);
  report.page={title:data.title,finalUrl:page.url()};
  if(failures.length)report.issues.push(issue('Performance','failed-resources','Resources failed to load','medium',failures.join('\n'),'Check paths and network responses for failed resources.'));
 });
 await runSection('SEO',async()=>{
  if(!data)throw Error('Page inspection unavailable');
  const result=seo(data);report.scores.seo=result.score;report.issues.push(...result.issues);report.seoChecks=result.checks;
  const sitemap=await checkLink(new URL('/sitemap.xml',page.url()).href,validate);
  report.sitemap=sitemap;
  if(sitemap.state==='broken')report.issues.push(issue('SEO','sitemap','Sitemap not found','low','HTTP '+sitemap.status,'Publish a sitemap if useful for this site.'));
 });
 await runSection('Accessibility',async()=>{
  if(!data)throw Error('Page inspection unavailable');
  await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  const result=await page.evaluate(async()=>await window.axe.run());
  const total=result.passes.length+result.violations.length;
  report.scores.accessibility=total?Math.round(100*result.passes.length/total):null;
  for(const v of result.violations){report.issues.push(issue('Accessibility',v.id,v.help,v.impact==='critical'||v.impact==='serious'?'high':v.impact==='moderate'?'medium':'low',v.nodes.slice(0,15).map(n=>n.target.join(' ')+' — '+n.failureSummary).join('\n'),v.description,v.help,v.helpUrl));}
 });
 await runSection('Link health',async()=>{
  if(!data)throw Error('Page inspection unavailable');
  for(let i=0;i<data.links.length;i+=3)report.links.push(...await Promise.all(data.links.slice(i,i+3).map(u=>checkLink(u,validate))));
  const checked=report.links.filter(l=>['ok','broken'].includes(l.state));
  report.scores.links=checked.length?Math.round(100*checked.filter(l=>l.state==='ok').length/checked.length):null;
  for(const l of report.links){if(l.state==='broken')report.issues.push(issue('Links','broken-link','Broken link','high',l.url+' — HTTP '+l.status,'Update the destination or remove the link.'));else if(l.redirects.length)report.issues.push(issue('Links','redirect','Link redirects','low',l.url+' → '+l.redirects.join(' → '),'Link directly to the final authorized destination where possible.'));}
 });
 await runSection('Responsive layout',async()=>{
  if(!data)throw Error('Page inspection unavailable');
  for(const [label,width,height] of [['Desktop',1440,900],['Tablet',768,1024],['Mobile',390,844]]){
   await page.setViewportSize({width,height});await page.waitForTimeout(200);
   const layout=await page.evaluate(()=>({viewport:innerWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+2).slice(0,10).map(e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:''))}));
   const image=await page.screenshot({type:'jpeg',quality:65,timeout:10000});
   report.screenshots.push({label,width,height,image:image.toString('base64'),layout});
   if(layout.scroll>layout.viewport+2)report.issues.push(issue('Responsive','overflow-'+label,'Horizontal overflow on '+label,'medium','Viewport '+layout.viewport+'px; content '+layout.scroll+'px; '+layout.overflow.join(', '),'Replace fixed widths with responsive constraints and test small screens.'));
  }
 });
 await browser?.close();browser=null;
 await runSection('Performance',async()=>{
  chrome=await launch({chromePath:path,chromeFlags:['--headless',...flags(proxy.url)]});
  const {lhr}=await lighthouse(actual,{port:chrome.port,output:'json',logLevel:'error',onlyCategories:['performance'],maxWaitForLoad:25000});
  if(lhr.runtimeError)throw Error(lhr.runtimeError.message);
  report.scores.performance=lhr.categories.performance.score===null?null:Math.round(lhr.categories.performance.score*100);
  for(const [id,label] of Object.entries({'first-contentful-paint':'FCP','largest-contentful-paint':'LCP','cumulative-layout-shift':'CLS','total-blocking-time':'TBT','speed-index':'Speed Index'})){
   const a=lhr.audits[id];report.metrics[label]=a&&Number.isFinite(a.numericValue)?{value:a.numericValue,display:a.displayValue}:null;
  }
  for(const a of Object.values(lhr.audits).filter(a=>a.score!==null&&a.score<0.9&&a.details?.items?.length&&a.scoreDisplayMode!=='informative').slice(0,15)){
   report.issues.push(issue('Performance',a.id,a.title,a.score<.5?'high':'medium',[a.displayValue,...a.details.items.slice(0,5).map(i=>i.url||i.source?.url||i.node?.selector||i.label||'').filter(Boolean)].filter(Boolean).join('\n'),a.description.replace(/\[([^\]]+)\]\([^\)]+\)/g,'$1')));
  }
 });
}catch(e){report.sections.Setup={status:'failed',error:e.message};}
finally{
 await cleanup();
 report.durationMs=Date.now()-Date.parse(report.startedAt);
 const completed=Object.values(report.sections).filter(s=>s.status==='completed').length;
 const status=completed===Object.keys(report.sections).length?'completed':completed?'partial':'failed';
 if(process.send)process.send({done:true,status,report},()=>process.exit(0));else console.log(JSON.stringify(report));
}
