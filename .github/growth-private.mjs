import {collectKpiSeries} from './growth-kpi-series.mjs';
import {collectPageIntelligence,sitemapPaths} from './growth-page-intelligence.mjs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const SITE='https://fitupleiderdorp.nl/', PROPERTY='540487028';
const ENDPOINT='https://fit-up-growth-dashboard.patrickhollander.chatgpt.site/api/sync';
const num=v=>v!==undefined&&v!==null&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
const day=d=>d.toISOString().slice(0,10);
export function period(now=new Date()){
 const end=new Date(now);end.setUTCDate(end.getUTCDate()-3);
 const start=new Date(end);start.setUTCDate(start.getUTCDate()-27);
 return {start:day(start),end:day(end)};
}
// Official GBP location discovery; only a unique location matching Fit Up's street and town is accepted.
// Report only fixed Google ErrorInfo reasons. Never log response bodies, metadata, or credentials.
export async function gbpError(response){
 const status=response.status===401||response.status===403?'authorization_denied':response.status===429?'quota_unavailable':'unavailable';
 const safe=['SERVICE_DISABLED','API_DISABLED','ACCESS_TOKEN_SCOPE_INSUFFICIENT','IAM_PERMISSION_DENIED','USER_PROJECT_DENIED','CONSUMER_INVALID','PROJECT_DELETED','BILLING_DISABLED','RATE_LIMIT_EXCEEDED','QUOTA_EXCEEDED','ACCESS_DENIED','PERMISSION_DENIED','CREDENTIALS_MISSING'];
 let reason='UNSPECIFIED';
 try{const j=await response.json();const matched=(j?.error?.details??[]).find(d=>d?.['@type']==='type.googleapis.com/google.rpc.ErrorInfo'&&safe.includes(d.reason));if(matched)reason=matched.reason;else if(safe.includes(j?.error?.status))reason=j.error.status;}catch{}
 return {status,diagnostic:reason,httpStatus:response.status};
}
export async function discoverGbpLocation({token,fetcher=fetch}){
 if(!token)return {status:'authorization_missing'};
 const matches=new Set();let pageToken=null;
 const norm=v=>String(v??'').toLowerCase().replace(/[^a-z0-9]/g,'');
 try{
  for(let page=0;page<20;page++){
   const url=new URL('https://mybusinessbusinessinformation.googleapis.com/v1/accounts/-/locations');
   url.searchParams.set('readMask','name,title,storefrontAddress,websiteUri');url.searchParams.set('pageSize','100');
   if(pageToken)url.searchParams.set('pageToken',pageToken);
   const r=await fetcher(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000),redirect:'error'});
   if(!r.ok){const e=await gbpError(r);return {...e,status:e.status==='unavailable'?'discovery_unavailable':e.status};}
   const body=await r.json();if(!Array.isArray(body.locations)&&body.locations!==undefined)return {status:'discovery_unavailable'};
   for(const loc of body.locations??[]){
    const a=loc.storefrontAddress??{},street=(a.addressLines??[]).map(norm).join('');
    const title=norm(loc.title),town=norm(a.locality);
    if(typeof loc.name==='string'&&loc.name.startsWith('locations/')&&/^[0-9]+$/.test(loc.name.slice(10))&&title.includes('fitup')&&town==='leiderdorp'&&street==='weversbaan9')matches.add(loc.name);
   }
   pageToken=body.nextPageToken;if(!pageToken)return matches.size===1?{status:'matched',location:[...matches][0]}:{status:matches.size?'ambiguous_location':'location_not_found'};
  }
  return {status:'discovery_incomplete'};
 }catch{return {status:'discovery_unavailable'};}
}
// Exchange the owner-authorized refresh token server-side. Never print tokens or OAuth response bodies.
export async function refreshGbpToken({clientId,clientSecret,refreshToken,fetcher=fetch}){
 if(!clientId||!clientSecret||!refreshToken)return {status:'authorization_missing'};
 try{
  const response=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,refresh_token:refreshToken,grant_type:'refresh_token'}),redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!response.ok){return {status:response.status===429?'quota_unavailable':[400,401,403].includes(response.status)?'authorization_denied':'unavailable',httpStatus:response.status};}
  const body=await response.json();if(typeof body.access_token!=='string'||!body.access_token||/[\r\n]/.test(body.access_token))return {status:'authorization_denied'};
  if(typeof body.scope==='string'&&!body.scope.split(/\s+/).includes('https://www.googleapis.com/auth/business.manage'))return {status:'authorization_denied'};
  return {status:'ok',token:body.access_token};
 }catch{return {status:'unavailable'};}
}
export async function collect({token,fetcher=fetch,now=new Date(),intakeEvent=null,gbpLocation=null,gbpToken=null,pagePaths=[]}){
 if(!token)throw Error('Google authentication missing');
 if(intakeEvent&&!/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(intakeEvent))throw Error('Invalid intake event');
 const p=period(now), out={schema:'fitup-private-google-v2',site:SITE,measuredAt:now.toISOString(),period:p,property:PROPERTY,traffic:{},searchConsole:null,keywords:[],intakeEvent:intakeEvent||null,maps:{status:'not_configured',position:null}};
 const post=async(url,body)=>{
  const r=await fetcher(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000),redirect:'error'});
  if(!r.ok)throw Error('API unavailable');return r.json();
 };
 const ga=async(metrics,dimensionFilter,dimensions)=>post('https://analyticsdata.googleapis.com/v1beta/properties/'+PROPERTY+':runReport',{dateRanges:[{startDate:p.start,endDate:p.end}],metrics:metrics.map(name=>({name})),...(dimensions?{dimensions:dimensions.map(name=>({name}))}:{}),...(dimensionFilter?{dimensionFilter}:{}),limit:'100'});
 const exact=(fieldName,value)=>({filter:{fieldName,stringFilter:{matchType:'EXACT',value}}});
 const metrics=(x,names)=>{if(x.metadata?.subjectToThresholding||x.metadata?.dataLossFromOtherRow)return null;const r=x.rows?.[0];return r?Object.fromEntries(names.map((n,i)=>[n,num(r.metricValues?.[i]?.value)])):null};
 const channels={all:null,organic:exact('sessionDefaultChannelGroup','Organic Search'),paid:{filter:{fieldName:'sessionDefaultChannelGroup',inListFilter:{values:['Paid Search','Paid Social','Paid Shopping','Paid Video','Paid Other','Display','Cross-network']}}}};
 for(const [name,filter] of Object.entries(channels)){
  const item={status:'unavailable',sessions:null,activeUsers:null,bookedIntakeEvents:null,confirmedLeadEvents:null};
  try{const x=metrics(await ga(['sessions','activeUsers'],filter),['sessions','activeUsers']);if(x)Object.assign(item,x,{status:'ok'});}catch{}
  // Existing widget fires conversion_lead_success only after webhook success:true.
  // This is a confirmed enquiry, NOT a booked appointment or an entire-site CRM count.
  try{const leadFilter=filter?{andGroup:{expressions:[filter,exact('eventName','conversion_lead_success')]}}:exact('eventName','conversion_lead_success');
   const r=await ga(['eventCount'],leadFilter);item.confirmedLeadEvents=metrics(r,['eventCount'])?.eventCount??null;
  }catch{}
  // Only an explicitly verified event that fires after a successful booking is counted.
  if(intakeEvent){try{const f=filter?{andGroup:{expressions:[filter,exact('eventName',intakeEvent)]}}:exact('eventName',intakeEvent);
   const r=await ga(['eventCount'],f);const m=metrics(r,['eventCount']);item.bookedIntakeEvents=m?.eventCount??null;
  }catch{}}
  out.traffic[name]=item;
 }
 const gsc=body=>post('https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(SITE)+'/searchAnalytics/query',{startDate:p.start,endDate:p.end,type:'web',dataState:'final',...body});
 try{const r=(await gsc({rowLimit:1})).rows?.[0];if(r)out.searchConsole={clicks:num(r.clicks),impressions:num(r.impressions),position:num(r.position),ctr:num(r.ctr)};}catch{}
 // Only targeted exact queries, no raw URLs/query strings or visitor records.
 const queries=['fitness leiderdorp','sportschool leiderdorp','gym leiderdorp','24/7 fitness leiderdorp','personal training leiderdorp','personal trainer leiderdorp','small group personal training leiderdorp','groepslessen leiderdorp','boksen leiderdorp','kickboksen leiderdorp','judo leiderdorp','jeugdsport leiderdorp','hyrox leiderdorp','voedingscoach leiderdorp'];
 try{const x=await gsc({dimensions:['query'],dimensionFilterGroups:[{filters:[{dimension:'query',operator:'includingRegex',expression:'(?i)^('+queries.map(q=>q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')$'}]}],rowLimit:100});
  out.keywords=(x.rows||[]).filter(r=>queries.includes(String(r.keys?.[0]).toLowerCase())).map(r=>({query:String(r.keys[0]).toLowerCase(),clicks:num(r.clicks),impressions:num(r.impressions),position:num(r.position)}));
 }catch{}
 if(pagePaths.length){try{out.pageIntelligence=await collectPageIntelligence({gsc,end:p.end,paths:pagePaths,queries});}catch{}}
 if(pagePaths.length){try{out.kpiSeries=await collectKpiSeries({post,gsc,end:p.end,paths:pagePaths,property:PROPERTY});}catch{}}
 if(!gbpLocation&&gbpToken){const found=await discoverGbpLocation({token:gbpToken,fetcher});gbpLocation=found.location??null;out.maps={status:found.status,position:null,...(found.diagnostic?{diagnostic:found.diagnostic,httpStatus:found.httpStatus}: {})};}
 if(gbpLocation&&/^locations\/\d+$/.test(gbpLocation)){
  out.maps={status:'unavailable',position:null};
  try{if(!gbpToken)throw Error('GBP authorization unavailable');const url=new URL('https://businessprofileperformance.googleapis.com/v1/'+gbpLocation+':fetchMultiDailyMetricsTimeSeries');
   for(const metric of ['BUSINESS_IMPRESSIONS_MOBILE_MAPS','BUSINESS_IMPRESSIONS_DESKTOP_MAPS','BUSINESS_IMPRESSIONS_MOBILE_SEARCH','BUSINESS_IMPRESSIONS_DESKTOP_SEARCH','WEBSITE_CLICKS','CALL_CLICKS','BUSINESS_DIRECTION_REQUESTS'])url.searchParams.append('dailyMetrics',metric);
   for(const [key,val] of [['start_date',p.start],['end_date',p.end]]){const [y,m,d]=val.split('-');for(const [k,v] of [['year',y],['month',m],['day',d]])url.searchParams.set('dailyRange.'+key+'.'+k,String(Number(v)));}
   const r=await fetcher(url,{headers:{Authorization:'Bearer '+gbpToken},signal:AbortSignal.timeout(20000),redirect:'error'});if(!r.ok){out.maps={...await gbpError(r),position:null};throw Error('GBP unavailable');}
   const data=await r.json(), totals={};
   for(const group of data.multiDailyMetricTimeSeries||[])for(const s of group.dailyMetricTimeSeries||[]){const values=s.timeSeries?.datedValues||[];if(values.length)totals[s.dailyMetric]=values.reduce((sum,v)=>sum+(num(v.value)??0),0);}
   out.maps={status:Object.keys(totals).length?'ok':'unavailable',position:null,metrics:totals};
  }catch{}
 }
 return out;
}
export async function send({kind,payload,secret,runId,fetcher=fetch}){
 if(!secret)throw Error('Private dashboard secret not configured');
 if(!['google','audit','execution'].includes(kind)||!/^\d+-\d+$/.test(runId))throw Error('Invalid sync identity');
 const response=await fetcher(ENDPOINT,{method:'POST',redirect:'error',headers:{'OAI-Sites-Authorization':'Bearer '+secret,'Content-Type':'application/json','X-FitUp-Sync':'v2'},body:JSON.stringify({kind,runId,payload}),signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error('Private transfer rejected: HTTP '+response.status);
 const ack=await response.json();if(ack.stored!==true||ack.runId!==runId||ack.kind!==kind)throw Error('Private transfer not verified');return ack;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
 const kind=process.argv[2], runId=process.env.GITHUB_RUN_ID+'-'+process.env.GITHUB_RUN_ATTEMPT;
 const gbp=kind==='google'?await refreshGbpToken({clientId:process.env.GOOGLE_GBP_CLIENT_ID,clientSecret:process.env.GOOGLE_GBP_CLIENT_SECRET,refreshToken:process.env.GOOGLE_GBP_REFRESH_TOKEN}):null;
 // Exact location already verified by the owner through the Business Information API.
 const payload=kind==='google'?await collect({token:process.env.ACCESS_TOKEN,intakeEvent:process.env.FITUP_INTAKE_EVENT||null,gbpLocation:'locations/613832855626153727',gbpToken:gbp.token||null,pagePaths:sitemapPaths(await readFile('sitemap.xml','utf8').catch(()=>''))}):JSON.parse(await readFile(process.argv[3],'utf8'));
 if(kind==='google'&&gbp.status!=='ok')payload.maps={status:gbp.status,position:null,...(gbp.httpStatus?{httpStatus:gbp.httpStatus}:{})};
 if(kind==='google'&&(!payload.searchConsole||payload.traffic.all.status!=='ok'))throw Error('Required Google API unavailable');
 if(kind==='google'){
  const allowed=['ok','unavailable','not_configured','authorization_missing','authorization_denied','quota_unavailable','discovery_unavailable','ambiguous_location','location_not_found','discovery_incomplete','matched'];
  console.log('Business Profile diagnostic: '+(allowed.includes(payload.maps?.status)?payload.maps.status:'unknown')+(payload.maps?.diagnostic?' / '+payload.maps.diagnostic+' / HTTP '+payload.maps.httpStatus:''));
 }
 if(!['google','audit','execution'].includes(kind))throw Error('Invalid kind');
 const {relaySend,sealConfigured}=await import('./growth-sealed-relay.mjs');
 const envelope=await sealConfigured(payload,runId,kind);
 await mkdir('artifacts/private-sealed',{recursive:true});await writeFile('artifacts/private-sealed/'+kind+'.json',JSON.stringify(envelope),{mode:0o600});
 await relaySend({runId,kind,envelope});
 console.log('Private '+kind+' transfer receipt verified; no metrics logged.');
 }catch(e){console.error('Private sync failed: '+(e.message.startsWith('Private')?e.message:'source or configuration unavailable'));process.exitCode=1;}
}

