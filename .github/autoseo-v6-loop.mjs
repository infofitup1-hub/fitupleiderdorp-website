import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {proposeCopyRepairs, applyVerifiedCopyPlan} from './autoseo-v5-repair.mjs';

export const PATHS=['trainingsaanbod/personal-training/index.html','tarieven/index.html'];
export async function improvementLoop({read,write,maxRounds=3,now=()=>new Date().toISOString()}){
 const rounds=[];
 for(let i=1;i<=maxRounds;i++){
  const sources={};
  for(const path of PATHS)try{sources[path]=await read(path)}catch{}
  const plans=proposeCopyRepairs(sources);
  const candidates=plans.filter(p=>p.status==='draft_candidate');
  const round={round:i,at:now(),checks:plans.map(p=>({path:p.path,status:p.status,count:p.count??0})),applied:[]};
  rounds.push(round);
  if(!candidates.length){
   return {schema:1,policy:'Approved exact PT copy only; all other audit findings require separate policy.',state:plans.every(p=>p.status==='no_known_mismatch')?'source_verified':'blocked',rounds};
  }
  // Validate all proposals before writing anything, and reread to detect stale inputs.
  const updates=[];
  for(const p of candidates){
   const current=await read(p.path);
   if(current!==sources[p.path])throw Error('Source changed during loop; no writes permitted.');
   updates.push({p,revised:applyVerifiedCopyPlan(current,p)});
  }
  for(const {p,revised} of updates){
   await write(p.path,revised);
   if(await read(p.path)!==revised)throw Error('Source write verification failed.');
   round.applied.push({path:p.path,count:p.count,sourceHash:p.sourceHash,revisedHash:p.revisedHash});
  }
 }
 return {schema:1,state:'round_limit',rounds};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let report;try{report=await improvementLoop({read:path=>readFile(path,'utf8'),write:(path,s)=>writeFile(path,s)})}catch{report={schema:1,state:'blocked',measuredAt:new Date().toISOString(),reason:'Source changed or verification failed; no publication allowed',rounds:[]}};
 const out=resolve('artifacts/growth-loop');await mkdir(out,{recursive:true});
 await writeFile(resolve(out,'execution.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 // Block publishing if any rule drift, missing input, or unverified change was found.
 if(report.state!=='source_verified')process.exitCode=1;
}

