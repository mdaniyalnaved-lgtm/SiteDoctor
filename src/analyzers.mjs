export function issue(category,id,title,severity,evidence,fix,why='May make the page harder to discover, navigate or use.',reference=''){
 return {category,id,title,severity,evidence,fix,why,reference};
}
export function seo(data){
 const checks=[
 ['title','Missing page title',!!data.title,'Add a descriptive, unique <title>.','high',data.title||'No title'],
 ['description','Missing meta description',!!data.description,'Add a concise page-specific meta description.','medium',data.description||'No description'],
 ['h1','Unexpected H1 count',data.h1===1,'Use one clear primary heading as a practical convention.','medium',data.h1+' H1 elements'],
 ['headings','Skipped heading level',!data.skips.length,'Use heading levels in a logical order.','medium',data.skips.join(', ')],
 ['canonical','Missing canonical URL',!!data.canonical,'Set a canonical URL if duplicate versions are possible.','low','No canonical link'],
 ['alt','Images missing alternative text',!data.missingAlt.length,'Add meaningful alt text; use alt="" for decorative images.','high',data.missingAlt.join(', ')],
 ['og','Missing Open Graph tags',data.og,'Add og:title and og:description for share previews.','low','Open Graph title or description missing'],
 ['viewport','Missing viewport declaration',data.viewport,'Add <meta name="viewport" content="width=device-width, initial-scale=1">.','high','No viewport meta'],
 ['robots','Indexing discouraged',!data.noindex,'Review noindex; remove it only if this page should be indexed.','medium',data.robots],
 ['structured','No JSON-LD found',data.structured,'Consider relevant structured data where appropriate.','low','No JSON-LD script']
 ];
 return {score:Math.round(100*checks.filter(c=>c[2]).length/checks.length),checks:checks.map(c=>({id:c[0],passed:c[2]})),issues:checks.filter(c=>!c[2]).map(c=>issue('SEO',c[0],c[1],c[4],c[5],c[3]))};
}
export function inspectPage(){
 const meta=n=>document.querySelector('meta[name="'+n+'"]')?.content||'';
 const headings=[...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(e=>Number(e.tagName[1]));
 const skips=headings.flatMap((n,i)=>i&&n>headings[i-1]+1?['H'+headings[i-1]+' → H'+n]:[]);
 return {title:document.title,description:meta('description'),h1:headings.filter(n=>n===1).length,skips,canonical:document.querySelector('link[rel=canonical]')?.href||'',missingAlt:[...document.querySelectorAll('img:not([alt])')].slice(0,30).map(e=>e.getAttribute('src')),og:!!document.querySelector('meta[property="og:title"]')&&!!document.querySelector('meta[property="og:description"]'),viewport:!!meta('viewport'),robots:meta('robots'),noindex:/noindex/i.test(meta('robots')),structured:!!document.querySelector('script[type="application/ld+json"]'),links:[...new Set([...document.querySelectorAll('a[href]')].map(a=>a.href))].filter(a=>/^https?:/i.test(a)).slice(0,20)};
}
