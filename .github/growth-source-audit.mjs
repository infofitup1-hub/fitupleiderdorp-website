import {readFile,lstat,realpath} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import {proposeCopyRepairs} from './autoseo-v5-repair.mjs';
import {inspectHtml,markDuplicates} from './autoseo-v4-technical.mjs';
const SITE='https://fitupleiderdorp.nl/';
export async function auditRepository({root=process.cwd(),read,now=()=>new Date().toISOString(),commit=process.env.GITHUB_SHA??null}={}){
 const safeRead=read??(async path=>{const base=await realpath(root),p=resolve(base,path),actual=await realpath(p);if(relative(base,actual).startsWith('..')||actual!==p||!(await lstat(p)).isFile())throw Error('unsafe source');return readFile(p,'utf8')});
 const report={source:'github_checkout_static_html',measuredAt:now(),commit:/^[a-f0-9]{40}$/.test(commit??'')?commit:null,scope:{complete:false,attempted:0,observed:0},pages:[],summary:{issuePages:0,missingSources:0}};
 let xml;try{xml=await safeRead('sitemap.xml')}catch{return report}
 if(typeof xml!=='string'||!/<urlset\b/i.test(xml)||xml.length>2000000)return report;
 const matched=[...xml.matchAll(/<loc>\s*([^<>]+)\s*<\/loc>/gi)],paths=new Map();let invalid=0;
 for(const m of matched){let u;try{u=new URL(m[1].trim());if(u.origin!==new URL(SITE).origin||u.search||u.hash||u.username||u.password||!/^\/(?:[A-Za-z0-9_-]+\/)*(?:[A-Za-z0-9_-]+\.html)?$/.test(u.pathname))throw Error();}catch{invalid++;continue}
  const path=u.pathname.endsWith('/')?u.pathname.slice(1)+'index.html':u.pathname.slice(1);paths.set(path,u.href);}
 report.scope.attempted=Math.min(paths.size,500);
 for(const [path,url] of [...paths].slice(0,500)){try{const html=await safeRead(path);if(typeof html!=='string'||!/<html\b/i.test(html)||html.length>2000000)throw Error();const technical=inspectHtml(html,url);if(technical.canonicals.some(x=>x!==url))technical.issues.push('canonical_source_review');report.pages.push({path,url,technical:{...technical,finalUrl:url,status:'ok'}})}catch{report.pages.push({path,url,technical:{status:'unavailable',issues:[]}})}}
 markDuplicates(report.pages);
 const copySources={};for(const path of ['trainingsaanbod/personal-training/index.html','tarieven/index.html'])try{copySources[path]=await safeRead(path)}catch{}
 report.copyChecks=proposeCopyRepairs(copySources).map(x=>({path:x.path,status:x.status}));
 report.scope.observed=report.pages.filter(x=>x.technical.status==='ok').length;
 report.scope.complete=paths.size>0&&paths.size<=500&&invalid===0&&report.scope.observed===paths.size;
 report.summary.issuePages=report.pages.filter(x=>x.technical.issues.length).length;report.summary.missingSources=report.pages.length-report.scope.observed;
 // Only issue codes, not text, customer data or source markup.
 report.pages=report.pages.map(x=>({path:x.path,url:x.url,status:x.technical.status,issues:[...new Set(x.technical.issues)]}));
 return report;
}
