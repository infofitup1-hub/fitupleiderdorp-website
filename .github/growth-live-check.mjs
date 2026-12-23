import {execFileSync} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {proposeCopyRepairs} from './autoseo-v5-repair.mjs';
import {PATHS} from './autoseo-v6-loop.mjs';
const path='artifacts/growth-loop/execution.json';
try{
 const report=JSON.parse(await readFile(path,'utf8')), sources={}, http=[];
 let commit=null,remoteConfirmed=false;try{commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();execFileSync('git',['diff','--quiet']);const remote=execFileSync('git',['ls-remote','origin','refs/heads/main'],{encoding:'utf8',timeout:15000}).split(/\s+/)[0];remoteConfirmed=report.state==='source_verified'&&commit===remote;}catch{}
 report.sourcePublication={commit,remoteConfirmed,status:remoteConfirmed?'Source on main verified':'Source publication not verified'};
 for(const file of PATHS){
  const url='https://fitupleiderdorp.nl/'+file.replace(/index\.html$/,'');
  try{const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{'Cache-Control':'no-cache'}});http.push({path:file,status:r.status});if(r.ok&&r.headers.get('content-type')?.includes('text/html'))sources[file]=await r.text()}catch{http.push({path:file,status:null})}
 }
 const checks=proposeCopyRepairs(sources).map(x=>({path:x.path,status:x.status}));
 report.liveVerification={at:new Date().toISOString(),status:checks.every(x=>x.status==='no_known_mismatch')?'Live tekstregels bevestigd':'Live niet bevestigd',checks,http};
 await writeFile(path,JSON.stringify(report,null,2));
 console.log('Live verification completed; evidence attached.');
}catch{console.error('No execution evidence available for live verification.');process.exitCode=1}

