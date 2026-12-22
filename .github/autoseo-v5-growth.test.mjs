import test from 'node:test';
import assert from 'node:assert/strict';
import { SITE,safeUrl,parseSitemap,extractLinks,auditSite,localBaseline,actionQueue,renderDashboard } from './autoseo-v5-growth.mjs';
const html=(title, links='',canonical=SITE)=>`<!doctype html><html><head><title>${title}</title><meta name="description" content="Beschrijving ${title}"><link rel="canonical" href="${canonical}"></head><body><h1>${title}</h1>${links}</body></html>`;
const sitemap=paths=>'<urlset>'+paths.map(p=>'<url><loc>'+new URL(p,SITE)+'</loc></url>').join('')+'</urlset>';
const resp=(body,status=200,headers={'content-type':'text/html'})=>new Response(body,{status,headers});
test('sitemap filters out foreign origins, handles entities and index',()=>{
  const parsed=parseSitemap('<sitemapindex><sitemap><loc>'+SITE+'a.xml?x=1&amp;y=2</loc></sitemap><sitemap><loc>https://bad.example/x</loc></sitemap></sitemapindex>',SITE);
  assert.equal(parsed.kind,'index');assert.equal(parsed.urls[0],SITE+'a.xml?x=1&y=2');assert.equal(parsed.rejected.length,1);
  assert.equal(safeUrl('https://user:pass@fitupleiderdorp.nl/',SITE),null);
  assert.throws(()=>parseSitemap('<html/>',SITE));
});
test('link targets stay same-origin and skip action endpoints and queries',()=>{
  assert.deepEqual(extractLinks('<a href="/abc/#x">a</a><a href="/abc/">a</a><a href="/api/x">a</a><a href="/x?delete=1">a</a><a href="https://other.example/">a</a>',SITE),[SITE+'abc/']);
});
test('crawl traverses sitemap index, detects broken links, duplicate metadata and redirects; never leaves origin',async()=>{
  const calls=[];
  const fetchImpl=async(url,opt)=>{
    calls.push(url);assert.equal(opt.redirect,'manual');assert.equal(new URL(url).origin,new URL(SITE).origin);
    const p=new URL(url).pathname;
    if(p==='/sitemap.xml')return resp('<sitemapindex><sitemap><loc>'+SITE+'part.xml</loc></sitemap></sitemapindex>');
    if(p==='/part.xml')return resp(sitemap(['/','/fitnessclub-leiderdorp/','/old/','/external/']));
    if(p==='/')return resp(html('Same','<a href="/missing/">gone</a><a href="/fitnessclub-leiderdorp/">fitness</a><a href="/uncertain/">error</a>'));
    if(p==='/fitnessclub-leiderdorp/')return resp(html('Same','<a href="/">home</a>',SITE+'fitnessclub-leiderdorp/'));
    if(p==='/old/')return resp(null,301,{location:'/fitnessclub-leiderdorp/'});
    if(p==='/external/')return resp(null,302,{location:'https://other.example/'});
    if(p==='/missing/')return resp('not found',404);
    return resp('quota',429);
  };
  const a=await auditSite({fetchImpl});assert.equal(a.scope.sitemapUrls,4);assert.equal(a.scope.complete,true);
  assert.equal(a.summary.brokenLinks,1);assert.equal(a.summary.unavailablePages,1);
  assert.ok(a.pages[0].technical.issues.includes('duplicate_title'));
  assert.ok(a.pages.find(p=>p.path==='/old').technical.issues.includes('sitemap_redirect'));
  assert.equal(a.links.unavailable.find(l=>l.url===SITE+'uncertain/').status,429);
  assert.equal(calls.some(u=>u.includes('other.example')),false);
  const b=localBaseline(a);
  assert.equal(b.targets[0].measurementStatus,'unavailable');
  assert.equal(b.targets[0].mapsRank,null);
  assert.ok(actionQueue(a,b).some(x=>x.type==='broken_link'&&x.priority==='P0'));
});
test('partial sitemap never turns missing pages into confirmed gaps',async()=>{
  const a=await auditSite({maxPages:1,fetchImpl:async(u)=>u.endsWith('sitemap.xml')?resp(sitemap(['/','/a/'])):resp(html('Home'))});
  assert.equal(a.scope.complete,false);
  assert.equal(localBaseline(a).targets[0].status,'target_not_verified');
});
test('invalid sitemap is unavailable, no false zero-coverage conclusion',async()=>{
  const a=await auditSite({fetchImpl:async()=>resp('bad',500)});
  assert.equal(a.scope.complete,false);assert.equal(a.pages.length,0);
  assert.equal(actionQueue(a,localBaseline(a))[0].type,'coverage');
});
test('uses observed exact query and per-page GSC metrics, never maps rank or fabricated data',()=>{
  const a={site:SITE,scope:{complete:true},pages:[{path:'/fitnessclub-leiderdorp',technical:{status:'ok',statusCode:200,issues:[]}}]};
  const input={metadata:{siteUrl:SITE,dateRanges:{current:{startDate:'2026-11-01',endDate:'2026-11-28'}}},searchConsole:{current:[{query:'Fitness Leiderdorp',path:'/fitnessclub-leiderdorp/',impressions:100,clicks:4,position:7.3},{query:'fitness leiderdorp',path:'/sportschool-leiderdorp/',impressions:150,clicks:5,position:6},{query:'fitness in leiderdorp',path:'/fitnessclub-leiderdorp/',impressions:900,clicks:9,position:1}]}};
  const b=localBaseline(a,input);let t=b.targets[0];assert.equal(t.targetObservedPage.averagePosition,7.3);assert.equal(t.bestObservedPage.path,'/sportschool-leiderdorp');assert.equal(t.mapsRank,null);assert.equal(b.targets[1].measurementStatus,'not_in_export');
  assert.equal(localBaseline(a,{...input,metadata:{siteUrl:'https://other.example/'}}).source,'not_connected');
});
test('dashboard escapes external text and includes working filter',()=>{
  const report={audit:{site:SITE,measuredAt:'test',scope:{complete:true,sitemapUrls:1},summary:{observedPages:1,issuePages:1,brokenLinks:0}},baseline:{scope:'x',targets:[]},actions:[{priority:'P0',type:'x',target:'<script>alert(1)</script>',reason:'x'}]};
  const page=renderDashboard(report);assert.ok(page.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));assert.ok(!page.includes('<script>alert(1)</script>'));assert.ok(page.includes('addEventListener("input"'));
});
test('dashboard shows imported source with unavailable percentages as unknown',()=>{
 const report={audit:{site:SITE,measuredAt:'test',scope:{complete:true,sitemapUrls:1},summary:{observedPages:1,issuePages:0,brokenLinks:0}},baseline:{scope:'x',targets:[]},actions:[],rankSeries:[{query:'imported query',platform:'google_maps',source:'test provider',latestAt:'2026-01-01',latest:{top1Percent:null,top3Percent:null,coveragePercent:0}}]};
 const page=renderDashboard(report);assert.ok(page.includes('imported query'));assert.ok(page.includes('test provider'));assert.ok(!page.includes('—%'));
});
