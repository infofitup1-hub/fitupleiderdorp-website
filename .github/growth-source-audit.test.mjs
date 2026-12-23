import test from 'node:test';
import assert from 'node:assert/strict';
import {auditRepository} from './growth-source-audit.mjs';
const sitemap='<urlset><url><loc>https://fitupleiderdorp.nl/</loc></url><url><loc>https://fitupleiderdorp.nl/fitness/</loc></url><url><loc>https://external.example/</loc></url></urlset>';
test('source-only audit never reads external or arbitrary files; missing is not live 404',async()=>{
 const paths=[];const a=await auditRepository({read:async p=>{paths.push(p);if(p==='sitemap.xml')return sitemap;if(p==='index.html')return '<html><head><title>Home</title></head><body><h1>Home</h1></body></html>';throw Error()}});
 assert.deepEqual(paths,['sitemap.xml','index.html','fitness/index.html','trainingsaanbod/personal-training/index.html','tarieven/index.html']);assert.equal(a.scope.complete,false);assert.equal(a.scope.observed,1);assert.equal(a.summary.missingSources,1);assert.equal(a.source,'github_checkout_static_html');assert.equal(a.pages[1].status,'unavailable');assert(a.pages[0].issues.includes('missing_canonical'));assert(!JSON.stringify(a).includes('<html>'));
});
