import {readFile,writeFile} from 'node:fs/promises';
import {proposeCopyRepairs} from './autoseo-v5-repair.mjs';
import {PATHS} from './autoseo-v6-loop.mjs';
const path='artifacts/growth-loop/execution.json';
try{
 const report=JSON.parse(await readFile(path,'utf8')), sources={}, http=[];
 for(const file of PATHS){
  const url='https://fitupleiderdorp.nl/'+file.replace(/index\.html$/,'');
  try{const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{'Cache-Control':'no-cache'}});http.push({path:file,status:r.status});if(r.ok&&r.headers.get('content-type')?.includes('text/html'))sources[file]=await r.text()}catch{http.push({path:file,status:null})}
 }
 const checks=proposeCopyRepairs(sources).map(x=>({path:x.path,status:x.status}));
 report.liveVerification={at:new Date().toISOString(),status:checks.every(x=>x.status==='no_known_mismatch')?'Live tekstregels bevestigd':'Live niet bevestigd',checks,http};
 await writeFile(path,JSON.stringify(report,null,2));
 console.log('Live verification completed; evidence attached.');
}catch{console.error('No execution evidence available for live verification.');process.exitCode=1}
