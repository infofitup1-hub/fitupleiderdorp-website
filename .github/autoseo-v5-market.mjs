/** Public, bounded competitor metadata and heading intelligence. No search-engine scraping. */
import { inspectHtml } from './autoseo-v4-technical.mjs';
const AGENT='FitUp-Growth-Audit';
export const COMPETITORS=[
  {id:'easyactive',name:'EasyActive Leiderdorp',urls:['https://easyactive.nl/locaties/easy-active-leiderdorp/']},
  {id:'personalmotion',name:'Personal Motion',urls:['https://www.personalmotion.nl/','https://www.personalmotion.nl/over-ons/']},
  {id:'vanhoudt',name:'Sportcentrum van Houdt',urls:['https://sportcentrumvanhoudt.nl/','https://sportcentrumvanhoudt.nl/activiteiten/judo/']},
  {id:'bokshuis',name:'Bokshuis',scopeNote:'Homepage bevat meerdere vestigingen; controleer lokale relevantie handmatig.',urls:['https://bokshuis.nl/']}
];
export const TOPICS=[
  ['fitness',['fitness','sportschool','gym']],
  ['24/7 fitness',['24/7','24 uur','24 7']],
  ['personal training',['personal training','personal trainer','1 op 1 training']],
  ['small group training',['small group training','small group personal training','smallgroup training','personal group training']],
  ['groepslessen',['groepsles','groepslessen','group classes']],
  ['boksen',['boksen','bokstraining','bokstechniek','boksfit','zakboksen']],
  ['kickboksen',['kickboksen','kickboxing','kickboksles']],
  ['judo',['judo','judoles','judolessen','judoschool']],
  ['jeugdsport',['jeugdsport','jeugdboksen','kinderjudo','judo voor kinderen','kickboksen voor kinderen','jeugd kickboksen']],
  ['hyrox',['hyrox']],
  ['krachttraining',['krachttraining','kracht trainen']],
  ['voedingscoaching',['voedingscoaching','voedingscoach','voedingsbegeleiding','voedingsadvies']],
  ['online coaching',['online coaching','online personal training','online fitness coaching']],
  ['beginners',['beginners','beginner','starten met fitness']],
  ['proefles / kennismaking',['proefles','gratis intake','kennismaking','proeftraining']],
  ['vrouwen boksen',['damesboksen','vrouwen boksen','boksen voor vrouwen','women only boxing']]
].map(([topic,variants])=>({topic,variants}));
const normalize=s=>String(s??'').toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const decode=s=>s.replace(/&(?:amp|nbsp|lt|gt|quot|apos|#(\d+)|#x([a-f\d]+));/gi,(m,d,h)=>{
  if(d||h){const n=parseInt(d||h,d?10:16);return n<=0x10ffff?String.fromCodePoint(n):m;}
  return ({'&amp;':'&','&nbsp;':' ','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"})[m.toLowerCase()]??m;
});
export function marketFields(html,url) {
  const clean=String(html).replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  const t=inspectHtml(clean,url);
  return {titles:t.titles,descriptions:t.descriptions,headings:[...clean.matchAll(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)].map(m=>decode(m[2].replace(/<[^>]*>/g,' ').replace(/\s+/g,' ')).trim()).filter(Boolean)};
}
// RFC 9309 style matching for ordinary ASCII paths and wildcard rules. Ambiguous
// or malformed rules are blocked instead of guessing. Explicit URL allowlist only.
export function robotsAllows(body,url) {
  if(typeof body!=='string'||/<!doctype|<html\b/i.test(body))return false;
  const groups=[];let g=null, rulesStarted=false;
  for(const raw of body.split(/\r?\n/)){
    const line=raw.split('#')[0].trim();
    if(!line)continue;
    const m=/^([\w-]+)\s*:\s*(.*?)\s*$/.exec(line);if(!m)return false;
    const [,key,value]=m;const k=key.toLowerCase();
    if(k==='user-agent'){
      if(!g||rulesStarted){g={agents:[],rules:[]};groups.push(g);rulesStarted=false;}
      if(!value)return false;g.agents.push(value.toLowerCase());
    }else if(k==='allow'||k==='disallow'){
      if(!g)return false;rulesStarted=true;
      if(value)g.rules.push({allow:k==='allow',pattern:value});
    }else if(k==='crawl-delay'||k==='request-rate'){
      // Do not crawl a site that requests a delay/rate we cannot honor here.
      if(g){rulesStarted=true;g.rateRestricted=true;}
    }
  }
  const exact=groups.filter(g=>g.agents.some(a=>a!=='*'&&AGENT.toLowerCase().includes(a)));
  const selected=exact.length?exact:groups.filter(g=>g.agents.includes('*'));
  if(selected.some(g=>g.rateRestricted))return false;
  const path=new URL(url).pathname+new URL(url).search;
  const matches=[];
  for(const rule of selected.flatMap(g=>g.rules)){
    if(!rule.pattern.startsWith('/')||/[^\x20-\x7e]|%/.test(rule.pattern)||/%/.test(path))return false;
    const end=rule.pattern.endsWith('$'), core=end?rule.pattern.slice(0,-1):rule.pattern;
    const expr=core.split('*').map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('.*');
    if(new RegExp('^'+expr+(end?'$':'')).test(path))matches.push({...rule,length:core.replace(/\*/g,'').length});
  }
  matches.sort((a,b)=>b.length-a.length||Number(b.allow)-Number(a.allow));
  return matches[0]?.allow??true;
}
async function request(url,fetchImpl,limit,timeout) {
  try{
    const r=await fetchImpl(url,{redirect:'manual',signal:AbortSignal.timeout(timeout),headers:{'User-Agent':AGENT+'/5.2'}});
    if(!r.ok){await r.body?.cancel().catch(()=>{});return {status:r.status,error:'http_'+r.status};}
    const reader=r.body?.getReader();let n=0;const chunks=[];
    if(reader){try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>limit)throw Error('body_limit');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}}
    return {status:r.status,type:r.headers.get('content-type')??'',body:Buffer.concat(chunks).toString('utf8')};
  }catch{return {status:null,error:'network_or_body_limit'};}
}
export async function collectMarket({fetchImpl=fetch,timeout=10000,competitors=COMPETITORS,delay=750}={}) {
  const robots=new Map(), businesses=[];
  for(const c of competitors){
    const pages=[];
    for(const url of c.urls){
      const u=new URL(url);
      if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash)throw Error('invalid configured URL');
      const observedAt=new Date().toISOString();
      const unavailable=reason=>({url,observedAt,state:'unavailable',reason});
      if(!robots.has(u.origin)){
        const r=await request(u.origin+'/robots.txt',fetchImpl,512000,timeout);
        robots.set(u.origin,r.status===404?{body:''}:r.status===200&&/^text\/plain\b/i.test(r.type)?{body:r.body}:{error:'robots_unverified'});
        if(delay)await new Promise(r=>setTimeout(r,delay));
      }
      const policy=robots.get(u.origin);
      if(policy.error){pages.push(unavailable(policy.error));continue;}
      if(!robotsAllows(policy.body,url)){pages.push(unavailable('robots_disallowed_or_ambiguous'));continue;}
      const r=await request(url,fetchImpl,1500000,timeout);
      if(r.status!==200||!/(text\/html|application\/xhtml\+xml)/i.test(r.type??''))pages.push(unavailable(r.error??'non_html'));
      else pages.push({url,observedAt,state:'observed',fields:marketFields(r.body,url)});
      if(delay)await new Promise(r=>setTimeout(r,delay));
    }
    businesses.push({id:c.id,name:c.name,scopeNote:c.scopeNote??null,pages});
  }
  return businesses;
}
function hits(pages,variants){
  return pages.filter(p=>p.state==='observed'&&p.fields).flatMap(p=>{
    const matched=Object.entries(p.fields).filter(([,values])=>Array.isArray(values)&&values.some(v=>variants.some(t=>(' '+normalize(v)+' ').includes(' '+normalize(t)+' ')))).map(([field])=>field);
    return matched.length?[{url:p.url,fields:matched}]:[];
  });
}
export function compareMarket(audit,businesses,topics=TOPICS){
  const own=audit.pages.map(p=>({url:p.url,state:p.technical.status==='ok'&&p.technical.statusCode===200&&p.marketFields?'observed':'unavailable',fields:p.marketFields}));
  const complete=audit.scope.complete&&own.length>0&&own.every(p=>p.state==='observed');
  const rows=topics.map(t=>{
    const ownHits=hits(own,t.variants);
    const competitors=businesses.map(b=>({id:b.id,name:b.name,scopeNote:b.scopeNote??null,observed:b.pages.filter(p=>p.state==='observed').length,attempted:b.pages.length,hits:hits(b.pages,t.variants)}));
    const peers=competitors.filter(c=>c.hits.length).length;
    return {topic:t.topic,variants:t.variants,ownHits,competitors,peerMatches:peers,status:ownHits.length?'own_mentioned':!complete?'own_coverage_incomplete':peers?'metadata_gap_candidate':'no_peer_evidence'};
  });
  return {measuredAt:new Date().toISOString(),method:'static_title_description_h1_h2_h3_phrase_matches',ownCoverage:{observed:own.filter(p=>p.state==='observed').length,attempted:own.length,complete},businesses:businesses.map(b=>({...b,pages:b.pages.map(({fields,...p})=>p)})),rows};
}
