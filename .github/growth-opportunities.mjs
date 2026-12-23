// Evidence-based opportunity triage. No estimated search volume, paid competition or rank claims.
export function growthOpportunities(report, google=null){
 const list=x=>Array.isArray(x)?x:[];
 const finite=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
 const key=x=>String(x??'').trim().toLowerCase();
 const targets=list(report?.baseline?.targets), measured=list(google?.keywords), seen=new Set();
 const keywords=[];
 for(const row of measured){
  const query=key(row.query); if(!query||seen.has(query)||!finite(row.position)||row.position<1||!finite(row.impressions))continue;
  seen.add(query);
  const target=targets.find(t=>key(t.query)===query);
  const eligible=row.position>=4&&row.position<=20&&row.impressions>=20;
  const clicks=finite(row.clicks)&&row.clicks<=row.impressions?row.clicks:null;
  const score=eligible?Math.round(Math.log1p(row.impressions)*10*(row.position<=10?1.5:1)):null;
  keywords.push({query,position:row.position,impressions:row.impressions,clicks,ctr:clicks!==null&&row.impressions>0?Math.round(1000*clicks/row.impressions)/10:null,path:target?.targetPath??null,eligible,score,searchVolume:null,difficulty:null});
 }
 keywords.sort((a,b)=>(b.score??-1)-(a.score??-1)||b.impressions-a.impressions||a.query.localeCompare(b.query));
 const plan=list(report?.contentPlan?.items), candidates=[];const paths=new Set();
 const approved=plan.filter(x=>['edit_candidate','content_review','mapping_review'].includes(x.status));
 const ordered=approved.map(x=>({x,win:keywords.find(k=>k.eligible&&k.path===x.path)})).sort((a,b)=>(b.win?.score??0)-(a.win?.score??0)||String(a.x.priority).localeCompare(String(b.x.priority))||String(a.x.path).localeCompare(String(b.x.path)));
 // One existing target per slot; incomplete audits do not create executable tasks.
 if(report?.audit?.scope?.complete===true)for(const {x,win} of ordered){
  if(typeof x.path!=='string'||!/^\/[a-z0-9/-]*\/$/.test(x.path)||paths.has(x.path))continue;paths.add(x.path);
  candidates.push({id:String(x.id??x.path),path:x.path,queries:list(x.queries).map(String),week:candidates.length+1,action:x.status==='mapping_review'?'Controleer overlappende pagina’s':x.status==='content_review'?'Onderzoek ontbrekende inhoud':'Verbeter zoekintentie, titel en inhoud',status:'review_required',reason:String(x.reason??''),quickWin:win?.query??null,checks:list(x.brief?.checks).map(String)});
  if(candidates.length===4)break;
 }
 return {version:1,period:google?.period??null,keywords,calendar:candidates,blocked:report?.audit?.scope?.complete!==true,gaps:list(report?.market?.rows).filter(g=>g.status==='metadata_gap_candidate').map(g=>({topic:g.topic,sources:list(g.competitors).flatMap(c=>list(c.hits).map(h=>({name:c.name,url:h.url})))})),policy:'GSC-eigen vertoningen, geen marktvraag. Score = interne triage, geen keyword difficulty. Conceptwerkvoorraad, geen publicatie.'};
}
