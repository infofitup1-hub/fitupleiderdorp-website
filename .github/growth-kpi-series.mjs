const add=(s,n)=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const escapeRegex=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const number=x=>x!==null&&x!==undefined&&String(x).trim()!==''&&Number.isFinite(Number(x))&&Number(x)>=0?Number(x):null;
const articles=new Set(['/nieuws/','/afvallen-na-40/','/afvallen-tijdens-overgang/','/beste-personal-trainer-leiderdorp/','/krachttraining-vrouwen-40-plus/','/kosten-personal-trainer/','/hyrox-voorbereiding-schema/','/spieropbouw-na-40/','/calorie-calculator/']);
const other=new Set(['/','/algemene-voorwaarden/','/tarieven/','/gratis-intake/','/over-fit-up/','/veteranenkorting/']);
export const categoryFor=path=>articles.has(path)||path.startsWith('/nieuws/')||path.startsWith('/blog/')?'articles':other.has(path)?'other':'services';
const exact=(fieldName,value)=>({filter:{fieldName,stringFilter:{matchType:'EXACT',value}}});
const and=(...xs)=>{const a=xs.filter(Boolean);return a.length>1?{andGroup:{expressions:a}}:a[0]};
export async function collectKpiSeries({post,gsc,end,paths,property}){
 const start=add(end,-179),dates=Array.from({length:180},(_,i)=>add(start,i)),categories={};
 for(const category of ['all','services','articles','other']){
  const selected=paths.filter(p=>categoryFor(p)===category);if(category!=='all'&&!selected.length)continue;
  const landing=category==='all'?null:{filter:{fieldName:'landingPage',stringFilter:{matchType:'FULL_REGEXP',value:'^('+selected.map(escapeRegex).join('|')+')$'}}};
  const validDay=s=>typeof s==='string'&&dates.includes(s);
  async function ga(metric,filter){try{const body={dateRanges:[{startDate:start,endDate:end}],dimensions:[{name:'date'}],metrics:[{name:metric}],limit:'200',keepEmptyRows:true,...(filter?{dimensionFilter:filter}:{})};const r=await post('https://analyticsdata.googleapis.com/v1beta/properties/'+property+':runReport',body);if(!r||typeof r!=='object'||r.metadata?.subjectToThresholding||r.metadata?.dataLossFromOtherRow||r.rowCount>200||r.rows!==undefined&&!Array.isArray(r.rows))return null;const m=new Map();for(const x of r.rows??[]){const d=String(x.dimensionValues?.[0]?.value??'').replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3'),v=number(x.metricValues?.[0]?.value);if(validDay(d)&&v!==null)m.set(d,v)}return m}catch{return null}}
  const sessions=await ga('sessions',landing),organic=await ga('sessions',and(landing,exact('sessionDefaultChannelGroup','Organic Search'))),leads=await ga('eventCount',and(landing,exact('eventName','conversion_lead_success')));
  let clicks=null;try{const body={startDate:start,endDate:end,dimensions:['date'],rowLimit:250,...(landing?{dimensionFilterGroups:[{filters:[{dimension:'page',operator:'includingRegex',expression:'^https://fitupleiderdorp\\.nl('+selected.map(escapeRegex).join('|')+')$'}]}]}:{})};const r=await gsc(body);if(r&&typeof r==='object'&&(r.rows===undefined||Array.isArray(r.rows))){clicks=new Map();for(const row of r.rows??[]){const d=row.keys?.[0],v=number(row.clicks);if(validDay(d)&&v!==null)clicks.set(d,v)}}}catch{}
  // Absent rows remain unknown except for absent filtered GA events on an explicitly observed session day.
  const values=(m,zero=false)=>dates.map(d=>m?.get(d)??(m&&zero&&sessions?.has(d)?0:null));
  categories[category]={sessions:values(sessions),organic:values(organic,true),leads:values(leads,true),clicks:values(clicks)};
  // Only club-wide social series; never mix paid with organic social.
  if(category==='all'){
   const organicSocial=exact('sessionDefaultChannelGroup','Organic Social');
   const [socialOrganic,socialPaid,socialLeads]=await Promise.all([ga('sessions',organicSocial),ga('sessions',exact('sessionDefaultChannelGroup','Paid Social')),ga('eventCount',and(organicSocial,exact('eventName','conversion_lead_success')))]);
   Object.assign(categories.all,{socialOrganic:values(socialOrganic,true),socialPaid:values(socialPaid,true),socialLeads:values(socialLeads,true)});
  }
 }
 return {version:1,start,end,categories};
}
