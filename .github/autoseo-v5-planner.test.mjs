import test from 'node:test';
import assert from 'node:assert/strict';
import {buildContentPlan,renderContentBriefs} from './autoseo-v5-planner.mjs';
import {renderDashboard} from './autoseo-v5-growth.mjs';
const path='/personal-training-leiderdorp/';
const page={path:path.slice(0,-1),url:'https://fitupleiderdorp.nl'+path};
const base=()=>({audit:{scope:{complete:true},pages:[page]},baseline:{period:{startDate:'2026-11-01',endDate:'2026-11-28'},targets:[
  {service:'personal training',query:'personal training leiderdorp',targetPath:path,status:'target_present',measurementStatus:'observed',targetObservedPage:{impressions:100,clicks:4,averagePosition:7.3}},
  {service:'personal trainer',query:'personal trainer leiderdorp',targetPath:path,status:'target_present',measurementStatus:'not_in_export'}
]}});
test('groups two terms into stable page brief, uses observed CTR and eligible near-win only',()=>{
  const p=buildContentPlan(base()),i=p.items[0];
  assert.equal(p.items.length,1);assert.equal(i.status,'edit_candidate');assert.equal(i.evidence.gsc[0].ctrPercent,4);
  assert.equal(i.queries.length,2);assert.equal(i.evidence.nearWinQueries.length,1);assert.deepEqual(p.weeklyReview,[i.id]);
  assert.equal(buildContentPlan(base()).items[0].id,i.id);assert.equal(i.brief.publication,'not_authorized');
});
test('technical blocker and incomplete crawl take precedence over observed data',()=>{
  let x=base();x.actions=[{priority:'P0',target:page.url,reason:'noindex'}];
  assert.equal(buildContentPlan(x).items[0].status,'blocked');
  x=base();x.audit.scope.complete=false;assert.equal(buildContentPlan(x).items[0].priority,'P0');
  x=base();x.baseline.targets[0].status='target_not_in_sitemap';
  assert.equal(buildContentPlan(x).weeklyReview.length,0);
});
test('different best page prompts overlap review instead of content rewrite',()=>{
  const x=base();x.baseline.targets[0].bestObservedPage={path:'/different/',impressions:150};
  assert.equal(buildContentPlan(x).items[0].status,'mapping_review');
});
test('missing period, invalid CTR and below heuristic threshold do not fabricate results',()=>{
  let x=base();x.baseline.period=null;
  assert.equal(buildContentPlan(x).items[0].status,'research');
  x=base();x.baseline.targets[0].targetObservedPage={impressions:19,clicks:20,averagePosition:7};
  const item=buildContentPlan(x).items[0];assert.equal(item.status,'research');assert.equal(item.evidence.gsc[0].ctrPercent,null);
});
test('observed competitor gap is content review, not search demand or new service',()=>{
  const x=base();x.baseline.targets[0].measurementStatus='not_in_export';
  x.market={rows:[{topic:'personal training',status:'metadata_gap_candidate',competitors:[{name:'Peer',hits:[{url:'https://peer.example/',fields:['titles']}]}]}]};
  const p=buildContentPlan(x);assert.equal(p.items[0].status,'content_review');
  assert.match(renderContentBriefs(p),/https:\/\/peer\.example\//);assert.match(renderContentBriefs(p),/Publicatie: niet geautoriseerd/);
  x.market.rows[0].status='own_coverage_incomplete';assert.equal(buildContentPlan(x).items[0].status,'research');
});
test('dashboard renders brief statuses and escapes query text',()=>{
  const x=base();x.baseline.targets[0].query='<script>no</script>';
  const contentPlan=buildContentPlan(x);
  const html=renderDashboard({audit:{site:'https://fitupleiderdorp.nl',measuredAt:'test',scope:{complete:true,sitemapUrls:1},summary:{observedPages:1,issuePages:0,brokenLinks:0}},baseline:{scope:'test',targets:[]},actions:[],contentPlan});
  assert.match(html,/SEO-werkvoorraad/);assert.match(html,/&lt;script&gt;no&lt;\/script&gt;/);assert.doesNotMatch(html,/<script>no<\/script>/);
});
