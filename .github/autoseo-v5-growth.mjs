/** Fit Up Growth Engine V5 – read-only local growth audit. Node 22, no dependencies. */
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inspectHtml, markDuplicates } from './autoseo-v4-technical.mjs';
import { rankHistory } from './autoseo-v5-rank.mjs';
import { marketFields, collectMarket, compareMarket } from './autoseo-v5-market.mjs';
import { growthOpportunities } from './growth-opportunities.mjs';
import { buildContentPlan, renderContentBriefs } from './autoseo-v5-planner.mjs';
import { acquisitionFunnel } from './autoseo-v5-funnel.mjs';
import {auditRepository} from './growth-source-audit.mjs';
import { collectRepairPlan } from './autoseo-v5-repair.mjs';

export const SITE = 'https://fitupleiderdorp.nl/';
const clamp = (v, fallback, max) => Number.isInteger(Number(v)) && Number(v) > 0 ? Math.min(Number(v), max) : fallback;
const xmlDecode = v => v.replace(/&(?:amp|lt|gt|quot|apos|#(\d+)|#x([a-f\d]+));/gi, (m,d,h) => {
  if (d || h) { const n = parseInt(d || h, d ? 10 : 16); return n <= 0x10ffff ? String.fromCodePoint(n) : m; }
  return ({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"})[m.toLowerCase()] ?? m;
});
export function safeUrl(value, base) {
  try {
    const u = new URL(value, base);
    if (u.origin !== new URL(base).origin || !/^https?:$/.test(u.protocol) || u.username || u.password) return null;
    u.hash = ''; return u.href;
  } catch { return null; }
}
const pathKey = v => { try { const u = new URL(v, SITE); return u.pathname.replace(/\/index\.html$/,'/').replace(/\/+$/,'') || '/'; } catch { return null; } };
const normalize = v => String(v ?? '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const boundedBody = async (res, max = 4_000_000) => {
  if (!res.body) return '';
  const reader = res.body.getReader(), chunks = []; let size = 0;
  try { for (;;) { const {done,value} = await reader.read(); if (done) break; size += value.byteLength; if (size > max) throw new Error('body_limit'); chunks.push(value); } }
  finally { await reader.cancel().catch(()=>{}); }
  return Buffer.concat(chunks).toString('utf8');
};
async function get(url, { site, fetchImpl, timeout, read = true }) {
  const redirects = []; let current = url;
  try {
    for (let hop=0; hop<=5; hop++) {
      const response = await fetchImpl(current, { redirect:'manual', signal:AbortSignal.timeout(timeout), headers:{'User-Agent':'FitUp-Growth-Audit/5.0'} });
      if ([301,302,303,307,308].includes(response.status)) {
        const location = response.headers.get('location');
        await response.body?.cancel();
        const next = location && safeUrl(location, current);
        if (!next || new URL(next).origin !== new URL(site).origin) return {state:'unavailable',error:'external_or_invalid_redirect',redirects};
        redirects.push({from:current,to:next,status:response.status}); current=next; continue;
      }
      const result = {state:'observed',status:response.status,ok:response.ok,finalUrl:current,redirects,contentType:response.headers.get('content-type')||'',robots:response.headers.get('x-robots-tag')||''};
      if (read) result.body = await boundedBody(response);
      else await response.body?.cancel();
      return result;
    }
    return {state:'unavailable',error:'redirect_limit',redirects};
  } catch (e) { return {state:'unavailable',error:e.message==='body_limit'?'body_limit':/timeout|abort/i.test(e.name)?'timeout':'request_failed',redirects}; }
}
export function parseSitemap(xml, base) {
  const isIndex = /<(?:\w+:)?sitemapindex\b/i.test(xml);
  const isUrlset = /<(?:\w+:)?urlset\b/i.test(xml);
  if (!isIndex && !isUrlset) throw new Error('invalid_sitemap');
  const tag = isIndex ? 'sitemap' : 'url';
  const entries = [...xml.matchAll(new RegExp('<(?:\\w+:)?'+tag+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:\\w+:)?'+tag+'\\s*>','gi'))];
  const urls = [], rejected=[];
  for(const entry of entries) {
    const v = entry[1].match(/<(?:\w+:)?loc\b[^>]*>([\s\S]*?)<\/(?:\w+:)?loc\s*>/i)?.[1];
    if (!v) continue;
    const value=xmlDecode(v.trim().replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/,'$1'));
    const valid=safeUrl(value,base);
    if(valid) urls.push(valid); else rejected.push(value.slice(0,200));
  }
  return {kind:isIndex?'index':'urlset',urls:[...new Set(urls)],rejected};
}
export function extractLinks(html, base) {
  const src = html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  const set=new Set();
  for (const match of src.matchAll(/<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    const raw=xmlDecode(match[1]??match[2]??match[3]??'').trim();
    if (!raw || raw.startsWith('#')) continue;
    const valid=safeUrl(raw,base);
    if (!valid) continue;
    const u=new URL(valid);
    // Check route targets; do not invoke arbitrary query strings or action endpoints.
    if (!u.search && !/\.(?:png|jpe?g|webp|svg|pdf|zip|mp4|woff2?)$/i.test(u.pathname) && !/^\/(?:api|admin|\.netlify|logout|unsubscribe)(?:\/|$)/i.test(u.pathname)) set.add(u.href);
  }
  return [...set];
}
async function pool(items, fn, size=4) {
  const out=new Array(items.length); let cursor=0;
  await Promise.all(Array.from({length:Math.min(size,items.length)},async()=>{while(cursor<items.length){const i=cursor++; out[i]=await fn(items[i]);}}));
  return out;
}
export async function auditSite({site=SITE,fetchImpl=fetch,maxPages=200,maxLinks=150,timeout=12000,concurrency=4}={}) {
  maxPages=clamp(maxPages,200,500); maxLinks=clamp(maxLinks,150,500); timeout=clamp(timeout,12000,30000); concurrency=clamp(concurrency,4,6);
  const options={site,fetchImpl,timeout};
  const queue=[new URL('/sitemap.xml',site).href], seen=new Set(), candidates=new Set(), resources=[];
  let rejected=0;
  while(queue.length && seen.size<20) {
    const url=queue.shift(); if(seen.has(url)) continue; seen.add(url);
    const r=await get(url, options);
    if(!r.ok){resources.push({url,state:r.state,status:r.status??null,error:r.error??'http_error'});continue;}
    try {const p=parseSitemap(r.body,site);rejected+=p.rejected.length;resources.push({url,state:'observed',status:r.status,kind:p.kind,entries:p.urls.length});
      if(p.kind==='index') queue.push(...p.urls.filter(u=>!seen.has(u))); else p.urls.forEach(u=>candidates.add(u));
    } catch {resources.push({url,state:'unavailable',status:r.status,error:'invalid_sitemap'});}
  }
  const sitemapComplete=queue.length===0 && resources.length>0 && resources.every(r=>r.kind);
  const urls=[...candidates].slice(0,maxPages);
  const pages=await pool(urls,async(url)=>{
    const r=await get(url,options);
    if(r.state!=='observed')return {url,path:pathKey(url),technical:{status:'unavailable',issues:[],error:r.error},links:[]};
    const html=r.ok && /(?:text\/html|application\/xhtml\+xml)/i.test(r.contentType);
    const technical=html?inspectHtml(r.body,r.finalUrl,r.robots):{titles:[],descriptions:[],canonicals:[],issues:[]};
    if(!r.ok) technical.issues.push('http_status');
    else if(!html)technical.issues.push('non_html_response');
    if(r.redirects.length)technical.issues.push('sitemap_redirect');
    for(const c of technical.canonicals) if(c && safeUrl(c,r.finalUrl)!==r.finalUrl) technical.issues.push('canonical_mismatch');
    return {url,path:pathKey(url),technical:{...technical,status:'ok',statusCode:r.status,finalUrl:r.finalUrl,redirects:r.redirects,issues:[...new Set(technical.issues)]},marketFields:html?marketFields(r.body,r.finalUrl):null,links:html?extractLinks(r.body,r.finalUrl):[]};
  },concurrency);
  markDuplicates(pages);
  const known=new Map(pages.map(p=>[p.url,{state:p.technical.status==='ok'?'observed':'unavailable',status:p.technical.statusCode??null,redirects:p.technical.redirects??[],error:p.technical.error??null}]));
  const sources=new Map();
  for(const p of pages)for(const link of p.links){if(!sources.has(link))sources.set(link,[]);sources.get(link).push(p.url);}
  const toCheck=[...sources.keys()].filter(u=>!known.has(u));
  const checked=await pool(toCheck.slice(0,maxLinks),async(url)=>{const r=await get(url,{...options,read:false});return [url,{state:r.state,status:r.status??null,redirects:r.redirects,error:r.error??null}];},concurrency);
  for(const [url,r]of checked)known.set(url,r);
  const links=[...sources].map(([url,from])=>({url,from,...(known.get(url)??{state:'not_checked',status:null})}));
  const broken=links.filter(l=>l.state==='observed'&&[404,410].includes(l.status));
  const unavailable=links.filter(l=>l.state==='unavailable'||l.state==='not_checked'||(l.status>=400&&![404,410].includes(l.status)));
  const linked=new Set(links.map(l=>pathKey(l.url)));
  const complete=sitemapComplete&&urls.length===candidates.size;
  const orphanCandidates=complete?pages.filter(p=>p.path!=='/'&&!linked.has(p.path)).map(p=>p.url):[];
  return {source:'public_site_http',measuredAt:new Date().toISOString(),site,scope:{sitemapComplete,sitemapUrls:candidates.size,attempted:pages.length,complete,rejectedExternalOrInvalid:rejected,linkChecksCapped:toCheck.length>maxLinks},resources,pages:pages.map(({links,...p})=>p),links:{total:links.length,broken,unavailable,redirected:links.filter(l=>l.redirects?.length),orphanCandidates},summary:{observedPages:pages.filter(p=>p.technical.status==='ok').length,unavailablePages:pages.filter(p=>p.technical.status!=='ok').length,issuePages:pages.filter(p=>p.technical.issues.length).length,brokenLinks:broken.length}};
}

export const TARGETS = [
 ['fitness','fitness leiderdorp','/fitnessclub-leiderdorp/','core'],
 ['sportschool','sportschool leiderdorp','/sportschool-leiderdorp/','core'],
 ['gym','gym leiderdorp','/sportschool-leiderdorp/','core'],
 ['24/7 fitness','24/7 fitness leiderdorp','/trainingsaanbod/24-7-fitness/','core'],
 ['personal training','personal training leiderdorp','/personal-training-leiderdorp/','core'],
 ['personal trainer','personal trainer leiderdorp','/personal-training-leiderdorp/','core'],
 ['small group','small group personal training leiderdorp','/small-group-personal-training-leiderdorp/','core'],
 ['groepslessen','groepslessen leiderdorp','/trainingsaanbod/groepslessen/','core'],
 ['boksen','boksen leiderdorp','/trainingsaanbod/groepslessen/','growth'],
 ['kickboksen','kickboksen leiderdorp','/jeugdsport-leiderdorp/','growth'],
 ['judo','judo leiderdorp','/jeugdsport-leiderdorp/','growth'],
 ['jeugdsport','jeugdsport leiderdorp','/jeugdsport-leiderdorp/','growth'],
 ['hyrox','hyrox leiderdorp','/hyrox-training-leiderdorp/','growth'],
 ['vrouwen fitness','vrouwen fitness leiderdorp','/vrouwen-fitness-leiderdorp/','growth'],
 ['fitness 40+','fitness 40+ leiderdorp','/fitness-40-plus-leiderdorp/','growth'],
 ['krachttraining','krachttraining leiderdorp','/krachttraining-leiderdorp/','growth'],
 ['voedingscoach','voedingscoach leiderdorp','/voedingscoach-leiderdorp/','growth'],
 ['bedrijfsfitness','bedrijfsfitness leiderdorp','/bedrijfsfitness/','growth'],
].map(([service,query,targetPath,priority])=>({service,query,targetPath,priority}));
export function localBaseline(audit, v4=null, targets=TARGETS) {
  const sourceRows=Array.isArray(v4?.searchConsole?.current)?v4.searchConsole.current:null;
  const matchingSite=v4?.metadata?.siteUrl && new URL(v4.metadata.siteUrl).origin===new URL(audit.site).origin;
  const rows=sourceRows&&matchingSite?sourceRows:null;
  const pages=new Map(audit.pages.map(p=>[p.path,p]));
  return {source:rows?'v4_search_console_query_page_export':'not_connected',period:rows?v4.metadata.dateRanges?.current??null:null,scope:rows?'exact query matches in exported rows; per-page average GSC position, not a local Maps rank':'no live rank or search volume',targets:targets.map(t=>{
    const target=pages.get(pathKey(t.targetPath));
    const matches=rows?.filter(r=>normalize(r.query)===normalize(t.query)&&Number.isFinite(r.impressions)&&r.impressions>0)??[];
    const ordered=matches.slice().sort((a,b)=>b.impressions-a.impressions||String(a.path).localeCompare(String(b.path)));
    const best=ordered[0];
    const targetRow=ordered.find(r=>pathKey(r.path||r.page)===pathKey(t.targetPath));
    const observed=r=>r?{path:pathKey(r.path||r.page),impressions:r.impressions,clicks:r.clicks??null,averagePosition:Number.isFinite(r.position)&&r.position>0?r.position:null}:null;
    const status=!target?(audit.scope.complete?'target_not_in_sitemap':'target_not_verified'):target.technical.status!=='ok'?'target_unavailable':target.technical.statusCode!==200||target.technical.issues.includes('noindex')||target.technical.issues.includes('sitemap_redirect')||target.technical.issues.includes('canonical_mismatch')?'target_review':'target_present';
    return {...t,status,bestObservedPage:observed(best),targetObservedPage:observed(targetRow),otherObservedPaths:[...new Set(ordered.map(r=>pathKey(r.path||r.page)).filter(p=>p!==pathKey(t.targetPath)))],measurementStatus:!rows?'unavailable':matches.length?'observed':'not_in_export',mapsRank:null};
  })};
}
const critical=new Set(['http_status','noindex','non_html_response','sitemap_redirect','canonical_mismatch','missing_canonical']);
export function actionQueue(audit,baseline) {
  const actions=[];
  if(!audit.scope.complete)actions.push({priority:'P0',type:'coverage',target:'/sitemap.xml',reason:'Sitemap/audit onvolledig; ontbrekende pagina’s zijn niet als fouten aangemerkt.'});
  for(const page of audit.pages){
    if(page.technical.status!=='ok')actions.push({priority:'P1',type:'retry',target:page.url,reason:page.technical.error});
    for(const reason of page.technical.issues)actions.push({priority:critical.has(reason)?'P0':reason==='redundant_text'?'P2':'P1',type:'technical',target:page.url,reason});
  }
  for(const link of audit.links.broken)actions.push({priority:'P0',type:'broken_link',target:link.url,reason:'HTTP '+link.status,sourcePages:link.from});
  for(const t of baseline.targets){
    if(t.status==='target_not_in_sitemap'||t.status==='target_review')actions.push({priority:'P1',type:'local_target_review',target:t.targetPath,reason:t.query+' — '+t.status});
    if(t.bestObservedPage&&t.bestObservedPage.path!==pathKey(t.targetPath))actions.push({priority:'P2',type:'query_mapping_review',target:t.targetPath,reason:t.query+' — andere pagina heeft meeste gemeten vertoningen; controleer overlap, geen automatische samenvoeging.'});
    const p=t.targetObservedPage?.averagePosition;
    if(p>=4&&p<=15)actions.push({priority:'P1',type:'near_win',target:t.targetPath,reason:t.query+' — GSC gemiddelde positie '+p.toFixed(1)+'; bekijk zoekintentie en CTR.'});
  }
  return actions.sort((a,b)=>a.priority.localeCompare(b.priority)||a.type.localeCompare(b.type)||a.target.localeCompare(b.target));
}
const esc = v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export function renderDashboard(report) {
  const {audit,baseline,actions}=report;
  const rankRows=(report.rankSeries??[]).map(r=>'<tr><td>'+esc(r.query)+'</td><td>'+esc(r.platform)+'</td><td>'+esc(r.source)+'</td><td>'+esc(r.latest.top1Percent===null?'—':r.latest.top1Percent+'%')+'</td><td>'+esc(r.latest.top3Percent===null?'—':r.latest.top3Percent+'%')+'</td><td>'+esc(r.latest.coveragePercent)+'%</td><td>'+esc(r.latestAt)+'</td></tr>').join('');
  const rankSection=rankRows?'<h2>Geïmporteerde lokale rankmetingen</h2><p class="muted">Top 1 en top 3 berekend over beschikbare meetpunten; bronnen en platforms niet gemengd.</p><div class="scroll"><table><thead><tr><th>Zoekterm</th><th>Platform</th><th>Bron</th><th>Top 1</th><th>Top 3</th><th>Dekking</th><th>Gemeten</th></tr></thead><tbody>'+rankRows+'</tbody></table></div>':'';
  const marketSection=report.market?'<h2>Concurrentie en inhoudelijke kansen</h2><p class="muted">Vergelijking van titels, metateksten en H1–H3. Geen zoekvolumes of rankings. Fit Up-dekking: '+esc(report.market.ownCoverage.observed)+'/'+esc(report.market.ownCoverage.attempted)+'.</p><div class="scroll"><table><thead><tr><th>Onderwerp</th><th>Fit Up</th><th>Andere websites (bron-URL)</th><th>Status</th></tr></thead><tbody>'+report.market.rows.map(r=>'<tr><td>'+esc(r.topic)+'</td><td>'+esc(r.ownHits.length)+' pagina’s</td><td>'+r.competitors.map(c=>esc(c.name)+': '+esc(c.hits.length)+' treffers, '+esc(c.observed)+'/'+esc(c.attempted)+' bekeken'+(c.scopeNote?' · '+esc(c.scopeNote):'')+c.hits.map(h=>'<br><small>'+esc(h.url)+'</small>').join('')).join('<br>')+'</td><td>'+esc(({metadata_gap_candidate:'Kans: controleer inhoud',own_mentioned:'Al genoemd',own_coverage_incomplete:'Onvoldoende dekking',no_peer_evidence:'Geen bewijs in steekproef'})[r.status])+'</td></tr>').join('')+'</tbody></table></div>':'';
  const planSection=report.contentPlan?'<h2>SEO-werkvoorraad</h2><p class="muted">'+esc(report.contentPlan.policy)+' · Uitgebreide opdrachten: content-briefs.md.</p><div class="scroll"><table><thead><tr><th>Prioriteit</th><th>Doelpagina</th><th>Zoektermen</th><th>Status</th><th>Waarom / volgende stap</th></tr></thead><tbody>'+report.contentPlan.items.map(x=>'<tr><td>'+esc(x.priority)+'</td><td>'+esc(x.path)+'</td><td>'+esc(x.queries.join(', '))+'</td><td>'+esc(({blocked:'Geblokkeerd',mapping_review:'Overlap beoordelen',edit_candidate:'Verbeterkandidaat',content_review:'Inhoud controleren',research:'Onderzoek'})[x.status])+(report.contentPlan.weeklyReview.includes(x.id)?'<br><small>Deze week beoordelen</small>':'')+'</td><td>'+esc(x.reason)+'</td></tr>').join('')+'</tbody></table></div>':'';
  const funnelSection=report.funnel?'<h2>Organische leads → lidmaatschappen</h2><p class="muted">Geaggregeerde leadcohorten, geen bezoekersattributie. Ontbrekende kanalen of aantallen blijven onbekend.</p><div class="scroll"><table><thead><tr><th>Periode</th><th>Bron</th><th>Leads</th><th>Intakes geboekt</th><th>Intakes bezocht</th><th>Nieuwe leden</th><th>Lead → lid</th><th>Gemeten t/m</th></tr></thead><tbody>'+report.funnel.rows.map(r=>'<tr><td>'+esc(r.cohortStart)+' – '+esc(r.cohortEnd)+'</td><td>'+esc(r.channel)+'<br><small>'+esc(r.source)+' · '+esc(r.attributionModel)+'</small></td><td>'+esc(r.leads)+'</td><td>'+esc(r.bookedIntakes)+'</td><td>'+esc(r.attendedIntakes)+'</td><td>'+esc(r.newMembers)+'</td><td>'+esc(r.rates.leadToMember===null?'—':r.rates.leadToMember+'%')+'</td><td>'+esc(r.observedThrough)+'</td></tr>').join('')+report.funnel.periods.map(p=>'<tr><td>'+esc(p.cohortStart)+' – '+esc(p.cohortEnd)+'</td><td>Organisch totaal'+(p.organic.missingChannels.length?'<br><small>Ontbreekt: '+esc(p.organic.missingChannels.join(', '))+'</small>':'')+'</td><td>'+esc(p.organic.leads)+'</td><td>'+esc(p.organic.bookedIntakes)+'</td><td>'+esc(p.organic.attendedIntakes)+'</td><td>'+esc(p.organic.newMembers)+'</td><td>'+esc(p.organic.leadToMember===null?'—':p.organic.leadToMember+'%')+'</td><td>'+esc(p.observedThrough)+'</td></tr>').join('')+'</tbody></table></div>':'<h2>Organische leads → lidmaatschappen</h2><p class="muted">Nog geen geaggregeerde acquisitiecohorten geïmporteerd.</p>';
  const cards=[['Sitemap-URL’s',audit.scope.sitemapUrls],['Pagina’s bekeken',audit.summary.observedPages],['Pagina’s met signalen',audit.summary.issuePages],['Kapotte linkdoelen',audit.summary.brokenLinks]];
  return '<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Fit Up Growth Engine</title><style>body{margin:0;background:#111412;color:#f4f4f0;font:15px system-ui}main{max-width:1180px;margin:auto;padding:28px}h1{font-size:clamp(28px,5vw,44px);margin:6px 0}h2{margin-top:32px}.muted{color:#b4beb7}.accent{color:#d4ff00}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}.card{padding:18px;border:1px solid #3e4740;border-radius:10px;background:#1a201b}.card b{display:block;font-size:32px;margin-top:8px}.scroll{overflow:auto}table{border-collapse:collapse;width:100%;min-width:650px}th,td{text-align:left;padding:11px 8px;border-bottom:1px solid #39423b;vertical-align:top}th{color:#d4ff00}small{color:#b4beb7}td{overflow-wrap:anywhere}input{background:#1a201b;color:white;border:1px solid #68766a;border-radius:6px;padding:10px;max-width:90%;width:320px}a{color:#d4ff00}</style><main><strong class="accent">FIT UP / GROWTH ENGINE V5</strong><h1>Lokale groei</h1><p class="muted">Audit: '+esc(audit.measuredAt)+' · '+(audit.scope.complete?'Sitemap volledig doorlopen':'Onvolledige dekking')+' · alleen-lezen</p><div class="grid">'+cards.map(([k,v])=>'<div class="card">'+esc(k)+'<b>'+esc(v)+'</b></div>').join('')+'</div><h2>Zoekwoordmonitor Leiderdorp</h2><p class="muted">'+esc(baseline.scope)+' · Maps-posities staan alleen in het afzonderlijke meetrapport als ze zijn geïmporteerd.</p><div class="scroll"><table><thead><tr><th>Zoekterm</th><th>Doelpagina</th><th>Paginastatus</th><th>GSC positie</th><th>Vertoningen</th></tr></thead><tbody>'+baseline.targets.map(t=>'<tr><td>'+esc(t.query)+'</td><td>'+esc(t.targetPath)+'</td><td>'+esc(t.status)+'</td><td>'+esc(t.targetObservedPage?.averagePosition)+'</td><td>'+esc(t.targetObservedPage?.impressions)+'</td></tr>').join('')+'</tbody></table></div>'+rankSection+marketSection+planSection+funnelSection+'<h2>Actielijst ('+actions.length+')</h2><label for="filter">Filter acties</label> <input id="filter" type="search" placeholder="Bijv. P0 of jeugdsport"><div class="scroll"><table id="actions"><thead><tr><th>Prioriteit</th><th>Type</th><th>URL</th><th>Waarom</th></tr></thead><tbody>'+actions.map(a=>'<tr><td>'+esc(a.priority)+'</td><td>'+esc(a.type)+'</td><td>'+esc(a.target)+'</td><td>'+esc(a.reason)+'</td></tr>').join('')+'</tbody></table></div><p class="muted">Geen gemeten rankings verzonnen. Geen automatische sitewijzigingen. Interne links en HTML zijn statisch gecontroleerd; JavaScript-rendering, volledige indexatie en zoekvolume zijn niet vastgesteld.</p></main><script>document.getElementById("filter").addEventListener("input",e=>{const q=e.target.value.toLowerCase();for(const r of document.querySelectorAll("#actions tbody tr"))r.hidden=!r.textContent.toLowerCase().includes(q)})</script></html>';
}
export async function main(){
  const output=resolve(process.env.GROWTH_OUTPUT_DIR||'artifacts/growth-v5');
  const input=process.env.GROWTH_V4_INPUT; let v4=null;
  if(input) v4=JSON.parse(await readFile(input,'utf8'));
  const audit=await auditSite({maxPages:process.env.GROWTH_MAX_PAGES,maxLinks:process.env.GROWTH_MAX_LINKS});
  const baseline=localBaseline(audit,v4);
  const rankSeries=process.env.GROWTH_RANK_INPUT?rankHistory(JSON.parse(await readFile(process.env.GROWTH_RANK_INPUT,'utf8'))):[];
  const market=process.env.GROWTH_MARKET==='1'?compareMarket(audit,await collectMarket()):null;
  const actions=actionQueue(audit,baseline);
  const contentPlan=buildContentPlan({audit,baseline,market,actions});
  const funnel=process.env.GROWTH_FUNNEL_INPUT?acquisitionFunnel(JSON.parse(await readFile(process.env.GROWTH_FUNNEL_INPUT,'utf8'))):null;
  const repairPlan=await collectRepairPlan(audit);
  const sourceAudit=await auditRepository();
  const report={schemaVersion:'5.4.1',audit,baseline,rankSeries,market,actions,contentPlan,funnel,repairPlan,sourceAudit};
  report.opportunities=growthOpportunities(report);
  await mkdir(output,{recursive:true});
  await writeFile(resolve(output,'growth-report.json'),JSON.stringify(report,null,2));
  await writeFile(resolve(output,'dashboard.html'),renderDashboard(report));
  await writeFile(resolve(output,'content-briefs.md'),renderContentBriefs(contentPlan));
  await writeFile(resolve(output,'repair-plan.json'),JSON.stringify(repairPlan,null,2));
  console.log(JSON.stringify({scope:audit.scope,summary:audit.summary,actions:report.actions.length,searchConsole:baseline.source},null,2));
  if(!audit.scope.complete||audit.summary.unavailablePages)process.exitCode=2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(e=>{console.error('Growth audit failed:',e.message);process.exitCode=1;});

