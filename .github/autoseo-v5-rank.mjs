/** Provider-neutral local rank importer. No paid calls, no fabricated positions. */
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const nonempty=v=>typeof v==='string'&&v.trim().length>0;
const integer=v=>Number.isInteger(v)&&v>0;
const round=v=>Math.round(v*100)/100;
const clean=v=>v.trim().replace(/\s+/g,' ');
const safeDate=v=>nonempty(v)&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
export function validateSnapshot(input){
  if(!input||!nonempty(input.source)||!nonempty(input.query)||!nonempty(input.market)||!nonempty(input.device)||!safeDate(input.observedAt))throw Error('Missing source, query, market, device or ISO timestamp');
  if(!['google_maps','google_organic','other_search'].includes(input.platform))throw Error('Invalid platform');
  if(!integer(input.resultDepth)||input.resultDepth>100)throw Error('resultDepth must be 1..100');
  if(!Array.isArray(input.points)||!input.points.length||input.points.length>500)throw Error('points must contain 1..500 entries');
  const ids=new Set();
  const points=input.points.map(p=>{
    if(!p||!nonempty(p.id)||!Number.isFinite(p.latitude)||!Number.isFinite(p.longitude)||Math.abs(p.latitude)>90||Math.abs(p.longitude)>180)throw Error('Invalid point identity or coordinates');
    const id=clean(p.id);if(ids.has(id))throw Error('Duplicate point id');ids.add(id);
    if(!['ranked','not_found','unavailable'].includes(p.status))throw Error('Invalid point status');
    if(p.status==='ranked'&&(!integer(p.rank)||p.rank>input.resultDepth))throw Error('Rank outside measured depth');
    if(p.status!=='ranked'&&p.rank!=null)throw Error('Unranked/unavailable must have null rank');
    return {id,latitude:p.latitude,longitude:p.longitude,status:p.status,rank:p.rank??null};
  }).sort((a,b)=>a.id.localeCompare(b.id));
  return {source:clean(input.source),query:clean(input.query),market:clean(input.market),device:clean(input.device),platform:input.platform,resultDepth:input.resultDepth,observedAt:new Date(input.observedAt).toISOString(),points};
}
const groupKey=s=>JSON.stringify([s.source,s.query.toLowerCase(),s.market,s.device,s.platform,s.resultDepth,s.points.map(p=>[p.id,p.latitude,p.longitude])]);
export function summarizeSnapshot(s){
  const ranked=s.points.filter(p=>p.status==='ranked');
  const observed=s.points.filter(p=>p.status!=='unavailable');
  const top1=ranked.filter(p=>p.rank===1).length;
  const top3=ranked.filter(p=>p.rank<=3).length;
  const percent=n=>observed.length?round(n/observed.length*100):null;
  return {plannedPoints:s.points.length,observedPoints:observed.length,unavailablePoints:s.points.length-observed.length,rankedPoints:ranked.length,notFoundPoints:observed.length-ranked.length,coveragePercent:round(observed.length/s.points.length*100),top1Points:top1,top3Points:top3,top1Percent:percent(top1),top3Percent:s.resultDepth>=3?percent(top3):null,averageRankAmongRanked:ranked.length?round(ranked.reduce((sum,p)=>sum+p.rank,0)/ranked.length):null};
}
export function rankHistory(raw){
  if(!Array.isArray(raw))throw Error('Expected array of snapshots');
  const groups=new Map();
  for(const entry of raw){
    const s=validateSnapshot(entry),key=groupKey(s);
    if(!groups.has(key))groups.set(key,new Map());
    const g=groups.get(key);
    if(g.has(s.observedAt)&&JSON.stringify(g.get(s.observedAt))!==JSON.stringify(s))throw Error('Conflicting snapshot at same source and timestamp');
    g.set(s.observedAt,s);
  }
  return [...groups.values()].map(g=>{
    const sorted=[...g.values()].sort((a,b)=>a.observedAt.localeCompare(b.observedAt));
    const last=sorted.at(-1),prev=sorted.at(-2);
    const latest=summarizeSnapshot(last);
    let comparison=null;
    if(prev){
      const previous=new Map(prev.points.map(p=>[p.id,p]));
      const paired=last.points.filter(p=>p.status!=='unavailable'&&previous.get(p.id).status!=='unavailable');
      const comparable=(n)=>paired.length&&last.resultDepth>=n?round((paired.filter(p=>p.status==='ranked'&&p.rank<=n).length-paired.filter(p=>previous.get(p.id).status==='ranked'&&previous.get(p.id).rank<=n).length)/paired.length*100):null;
      comparison={previousAt:prev.observedAt,pairedObservedPoints:paired.length,top1PercentagePointChange:comparable(1),top3PercentagePointChange:comparable(3)};
    }
    return {source:last.source,query:last.query,market:last.market,device:last.device,platform:last.platform,resultDepth:last.resultDepth,latestAt:last.observedAt,latest,comparison,points:last.points,history:sorted.map(s=>({observedAt:s.observedAt,...summarizeSnapshot(s)}))};
  }).sort((a,b)=>a.query.localeCompare(b.query)||a.platform.localeCompare(b.platform));
}
export async function main(){
  const input=process.env.GROWTH_RANK_INPUT||process.argv[2];if(!input)throw Error('Supply GROWTH_RANK_INPUT or a local JSON file');
  const report={schemaVersion:'1.0.0',source:'user_supplied_measurement_import',generatedAt:new Date().toISOString(),series:rankHistory(JSON.parse(await readFile(input,'utf8')))};
  const output=resolve(process.env.GROWTH_OUTPUT_DIR||'artifacts/growth-v5');await mkdir(output,{recursive:true});
  await writeFile(resolve(output,'local-rank-history.json'),JSON.stringify(report,null,2));console.log('Imported '+report.series.length+' comparable rank series. No live searches performed.');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error(e.message);process.exitCode=1;});
