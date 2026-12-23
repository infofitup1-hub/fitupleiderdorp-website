// Search Console only. Exact sitemap paths, aggregate metrics, no arbitrary query or URL disclosure.
const arr=x=>Array.isArray(x)?x:[];
const metric=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const day=(s,offset)=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10)};
export function sitemapPaths(xml){const paths=new Set();for(const m of String(xml??'').matchAll(/<loc>\s*(https:\/\/fitupleiderdorp\.nl\/[a-z0-9/-]*)\s*<\/loc>/g)){const path=new URL(m[1]).pathname;if(/^\/(?:[a-z0-9/-]*\/)?$/.test(path)&&!path.includes('//'))paths.add(path)}return paths.size<=250?[...paths]:[]}
function pathFor(url,allowed){try{const u=new URL(url);return u.origin==='https://fitupleiderdorp.nl'&&!u.search&&!u.hash&&allowed.has(u.pathname)?u.pathname:null}catch{return null}}
function rowMetric(r){return metric(r.clicks)&&metric(r.impressions)&&r.clicks<=r.impressions&&metric(r.position)&&r.position>=1?{clicks:r.clicks,impressions:r.impressions,position:r.position,ctr:r.impressions?Math.round(r.clicks/r.impressions*10000)/100:null}:null}
export async function collectPageIntelligence({gsc,end,paths,queries}){
 const recent={start:day(end,-89),end},previous={start:day(end,-179),end:day(end,-90)},short={start:day(end,-27),end};
 const result={version:1,period:recent,previousPeriod:previous,overlapPeriod:short,coverage:{sitemap:paths.length,recent:'unavailable',previous:'unavailable',overlap:'unavailable'},pages:[],overlaps:[]};
 if(!paths.length)return result;
 const allowed=new Set(paths), terms=new Set(queries.map(x=>x.toLowerCase()));
 async function read(period,dimensions,filter){try{const x=await gsc({startDate:period.start,endDate:period.end,dimensions,rowLimit:1000,aggregationType:'byPage',...(filter?{dimensionFilterGroups:[{filters:[filter]}]}:{})});if(!x||typeof x!=='object'||(x.rows!==undefined&&!Array.isArray(x.rows)))return null;return {rows:arr(x.rows),status:arr(x.rows).length>=1000?'limited':'observed'}}catch{return null}}
 const current=await read(recent,['page']);const prior=await read(previous,['page']);
 const pageMap=x=>{const m=new Map();for(const r of arr(x?.rows)){const p=pathFor(r.keys?.[0],allowed),v=rowMetric(r);if(p&&v)m.set(p,v)}return m};
 const now=pageMap(current),before=pageMap(prior);result.coverage.recent=current?.status??'unavailable';result.coverage.previous=prior?.status??'unavailable';
 for(const path of paths){const a=now.get(path)??null,b=before.get(path)??null;const flags=[];
  if(a&&a.impressions>=50&&a.clicks===0)flags.push('zero_clicks');
  else if(a&&a.impressions>=50&&a.position<=15&&a.ctr!==null&&a.ctr<1)flags.push('low_ctr');
  if(a&&b&&b.clicks>=10&&a.clicks<=b.clicks*0.7)flags.push('click_decay');
  // 0 observed clicks is only a review signal; missing rows never become zero.
  if(a&&a.impressions>=20&&a.clicks===0&&path!=='/'&&!/\/(tarieven|algemene-voorwaarden|gratis-intake|over-fit-up)\//.test(path))flags.push('pruning_review');
  result.pages.push({path,current:a,previous:b,flags});
 }
 const escaped=[...terms].map(q=>q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
 if(escaped.length){const pair=await read(short,['query','page'],{dimension:'query',operator:'includingRegex',expression:'(?i)^('+escaped.join('|')+')$'});result.coverage.overlap=pair?.status??'unavailable';
  const groups=new Map();for(const r of arr(pair?.rows)){const q=String(r.keys?.[0]??'').toLowerCase(),p=pathFor(r.keys?.[1],allowed),v=rowMetric(r);if(!terms.has(q)||!p||!v||v.impressions<10)continue;const group=groups.get(q)??new Map();group.set(p,v);groups.set(q,group)}
  for(const [query,g] of groups){if(g.size<2)continue;const pages=[...g].map(([path,v])=>({path,...v})).sort((a,b)=>b.impressions-a.impressions||a.path.localeCompare(b.path));result.overlaps.push({query,pages:pages.slice(0,8),status:'review_required'})}
 }
 result.overlaps.sort((a,b)=>a.query.localeCompare(b.query));return result;
}
