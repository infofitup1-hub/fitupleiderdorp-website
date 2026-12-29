import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {EventEmitter} from 'node:events';
import https from 'node:https';
const require=createRequire(import.meta.url);

// Runs the real weekly agent against a fake GitHub; every request is recorded.
async function runAgent({title,blogExists}){
 process.env.GITHUB_TOKEN='fixture';process.env.ANTHROPIC_API_KEY='fixture';delete process.env.BREVO_API_KEY;delete process.env.DRY_RUN;
 const calls=[],original=https.request,page=Buffer.from(`<html><head><title>${title}</title></head><body><h1>Fit Up</h1></body></html>`).toString('base64');
 let done;const finished=new Promise(r=>{done=r});
 https.request=(options,cb)=>{
  const req=new EventEmitter();let body='';req.write=x=>{body+=x};req.destroy=()=>{};
  req.end=()=>{
   calls.push({method:options.method,host:options.hostname,path:options.path,body});
   const missing=options.path.includes('beginnen-met-sporten-na-40')&&!blogExists;
   const redirect=Buffer.from('<html><head><meta http-equiv="refresh" content="0; url=/"></head></html>').toString('base64');
   const res=new EventEmitter();res.headers={};res.statusCode=options.method==='POST'?201:missing?404:200;
   setImmediate(()=>{cb(res);res.emit('data',JSON.stringify(options.hostname==='api.anthropic.com'?{content:[{text:'advies'}]}:options.method==='POST'?{html_url:'x'}:{sha:'1',content:options.path.includes('/contact/')?redirect:page}));res.emit('end');if(options.path.endsWith('/comments'))setImmediate(done)});
  };
  return req;
 };
 const realNow=Date.now,log=console.log,timer=globalThis.setTimeout;Date.now=()=>Date.parse('2026-12-28T08:00:00Z');console.log=()=>{};
 globalThis.setTimeout=(f,ms,...a)=>timer(f,0,...a);
 try{for(const f of ['./autoseo.js','./autoblog.js'])delete require.cache[require.resolve(f)];require('./autoseo.js');await finished}
 finally{https.request=original;Date.now=realNow;console.log=log;globalThis.setTimeout=timer}
 return calls;
}
test('weekly agent never writes to the website: long titles and new articles are proposals only',async()=>{
 const calls=await runAgent({title:'Een veel te lange paginatitel die ruim boven de zestig tekens uitkomt | Fit Up',blogExists:false});
 assert.deepEqual(calls.filter(c=>!['GET','POST'].includes(c.method)),[]);
 assert.ok(calls.filter(c=>c.method==='POST').every(c=>c.host==='api.anthropic.com'||/\/issues\/\d+\/comments$/.test(c.path)));
 assert.equal(calls.filter(c=>c.host==='api.anthropic.com').length,1);
 const report=JSON.parse(calls.find(c=>c.path.endsWith('/comments')).body).body;
 assert.match(report,/Voorstel voor een artikel \(akkoord nodig, niet gepubliceerd\)[\s\S]*Beginnen met sporten na je 40e/);
 assert.match(report,/Titels om te beoordelen \(24, akkoord nodig\)/);
 assert.doesNotMatch(report,/\/contact\/|→ \/(sportschool-zoeterwoude|afvallen-na-40|kosten-personal-trainer|hyrox-voorbereiding-schema)\//);
});
test('weekly workflow has no write access to the repository contents',async()=>{
 const y=await readFile(new URL('./workflows/autoseo.yml',import.meta.url),'utf8');
 assert.match(y,/contents: read/);assert.doesNotMatch(y,/contents: write|git push|git commit/);
});
