/** Read-only, deterministic proposal generator for narrowly verified Fit Up copy consistency.
 * It never writes a website page. Any application requires fresh source and a reviewed draft.
 */
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const digest=s=>createHash('sha256').update(s).digest('hex');
const policies=[
 {path:'trainingsaanbod/personal-training/index.html',evidence:['Vier 1-op-1 sessies per 4 weken.','per 4 weken · 4 sessies van 60 min','Standaard 4 sessies van 60 minuten per 4 weken'],rules:[
 ['Hoe vaak per maand train ik?','Hoe vaak train ik?',2],
 ['Vier sessies per maand, meetbare progressie.','Vier sessies per 4 weken, meetbare progressie.',1],
 ['Vier sessies per maand 1-op-1.','Vier sessies per 4 weken 1-op-1.',1],
 ['4× 60 min 1-op-1 per maand','4× 60 min 1-op-1 per 4 weken',2]]},
 {path:'tarieven/index.html',evidence:['per 4 weken · 4 sessies van 60 min','per 4 weken · incl. 24/7 Fitness + groepslessen'],rules:[
 ['Vier sessies per maand met continue correctie','Vier sessies per 4 weken met continue correctie',1],
 ['4× 60 minuten</strong> 1-op-1 per maand','4× 60 minuten</strong> 1-op-1 per 4 weken',2]]}
];
const count=(s,a)=>s.split(a).length-1;
const links=s=>[...s.matchAll(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map(m=>m[1]??m[2]);
const prices=s=>[...s.matchAll(/€\s*[\d.,]+/g)].map(m=>m[0]);
const jsonLd=s=>[...s.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map(m=>JSON.parse(m[1]));
export function proposeCopyRepairs(sources){
 return policies.map(p=>{
  const source=sources[p.path];
  const base={path:p.path,type:'pt_period_consistency',publication:'not_authorized'};
  if(typeof source!=='string')return {...base,status:'source_unavailable'};
  const sourceHash=digest(source);
  if(!p.evidence.every(e=>source.includes(e)))return {...base,sourceHash,status:'evidence_changed',reason:'The current source no longer confirms all expected four-week anchors.'};
  const occurrences=p.rules.map(([before,after,expected])=>({before,after,expected,count:count(source,before)}));
  if(occurrences.every(r=>r.count===0))return {...base,sourceHash,status:'no_known_mismatch'};
  if(occurrences.some(r=>r.count!==r.expected))return {...base,sourceHash,status:'manual_review',reason:'The exact prior pattern changed; no automatic replacement proposed.'};
  const result={...base,sourceHash,status:'draft_candidate',reason:'Existing package copy and FAQ establish four sessions per four weeks. Align only these exact phrases.',changes:occurrences};
  try{const revised=applyVerifiedCopyPlan(source,result);return {...result,revisedHash:digest(revised),count:occurrences.reduce((a,r)=>a+r.count,0)};}
  catch{return {...base,sourceHash,status:'manual_review',reason:'Safety checks did not pass.'};}
 });
}
export function applyVerifiedCopyPlan(source,plan){
 if(plan?.status!=='draft_candidate'||digest(source)!==plan.sourceHash)throw Error('stale_or_unapproved_plan');
 const p=policies.find(x=>x.path===plan.path);
 if(!p||!p.evidence.every(e=>source.includes(e)))throw Error('unexpected_policy');
 if(plan.changes.length!==p.rules.length)throw Error('unexpected_rules');
 let revised=source;
 for(let i=0;i<p.rules.length;i++){
  const [before,after,expected]=p.rules[i], r=plan.changes[i];
  if(r.before!==before||r.after!==after||r.expected!==expected||r.count!==expected||count(revised,before)!==expected)throw Error('rule_drift');
  revised=revised.split(before).join(after);
 }
 if(JSON.stringify(links(source))!==JSON.stringify(links(revised))||JSON.stringify(prices(source))!==JSON.stringify(prices(revised)))throw Error('links_or_prices_changed');
 jsonLd(source);jsonLd(revised);
 if(plan.revisedHash&&plan.revisedHash!==digest(revised))throw Error('unexpected_output');
 return revised;
}
export async function collectRepairPlan(audit,{read=readFile}={}){
 const sources={};
 for(const p of policies)try{sources[p.path]=await read(p.path,'utf8')}catch{}
 const repeats=arr(audit?.pages).filter(p=>arr(p.technical?.issues).includes('redundant_text')).map(p=>({url:p.url,status:'review_only',reason:'Repeated wording may be useful in separate package cards, conditions or FAQs. Never delete on similarity alone.'}));
 return {version:1,policy:'Read-only draft recommendations; no website writes, no pricing or link changes. Fresh source and review required.',repeatSignals:repeats,copy:proposeCopyRepairs(sources)};
}
const arr=v=>Array.isArray(v)?v:[];
