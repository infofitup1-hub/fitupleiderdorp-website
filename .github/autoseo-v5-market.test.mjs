import {test} from 'node:test';
import assert from 'node:assert/strict';
import {robotsAllows,marketFields,collectMarket,compareMarket,COMPETITORS} from './autoseo-v5-market.mjs';
const url='https://example.test/fitness';
test('robots: wildcard, specific agent, longest rule, blocked unknown',()=>{
  assert.equal(robotsAllows('User-agent: *\nDisallow: /\nAllow: /fitness$',url),true);
  assert.equal(robotsAllows('User-agent: *\nAllow: /\nUser-agent: FitUp-Growth-Audit\nDisallow: /fitness',url),false);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /fit*',url),false);
  assert.equal(robotsAllows('<html>error</html>',url),false);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /priv%61te',url),false);
  assert.equal(robotsAllows('User-agent: *\nCrawl-delay: 5',url),false);
});
test('extracts equivalent fields and ignores script/comment/template',()=>{
  const f=marketFields('<title>Gym</title><h1>Small <b>group</b> training</h1><h2>Judo &amp; jeugd</h2><script><h2>fake</h2></script><!--<h1>fake</h1>--><template><h1>fake</h1></template>',url);
  assert.deepEqual(f.headings,['Small group training','Judo & jeugd']);
  assert.deepEqual(f.titles,['Gym']);
});
test('blocked robots means zero page requests; redirects not followed',async()=>{
  const called=[];
  const competitors=[{id:'a',name:'A',urls:[url]}];
  const denied=await collectMarket({competitors,delay:0,fetchImpl:async u=>{called.push(u);return new Response('User-agent: *\nDisallow: /',{headers:{'content-type':'text/plain'}});}});
  assert.equal(called.length,1);assert.equal(denied[0].pages[0].state,'unavailable');
  const redirect=await collectMarket({competitors,delay:0,fetchImpl:async (u,o)=>{assert.equal(o.redirect,'manual');return u.endsWith('robots.txt')?new Response('',{status:404}):new Response(null,{status:302,headers:{location:'https://other.test/'}});}});
  assert.equal(redirect[0].pages[0].reason,'http_302');
});
test('unverified robots and non-HTML unavailable, observation provenance retained',async()=>{
  const competitors=[{id:'a',name:'A',urls:[url]}];
  let r=await collectMarket({competitors,delay:0,fetchImpl:async()=>new Response('error',{status:503})});
  assert.equal(r[0].pages[0].reason,'robots_unverified');
  r=await collectMarket({competitors,delay:0,fetchImpl:async u=>u.endsWith('robots.txt')?new Response('',{status:404}):new Response('<h1>Judo</h1>',{headers:{'content-type':'text/html'}})});
  assert.equal(r[0].pages[0].state,'observed');assert.equal(r[0].pages[0].url,url);assert.ok(r[0].pages[0].observedAt);
});
test('topic gaps require full own coverage and actual peer evidence; whole phrase matching',()=>{
  const t=[{topic:'judo',variants:['judo']},{topic:'gym',variants:['gym']},{topic:'boxing',variants:['boxing']}];
  const peers=[{id:'a',name:'A',pages:[{url,state:'observed',fields:{titles:['Judo','Gymnastiek']}}]}];
  const audit={scope:{complete:true},pages:[{url:'https://own.test/',technical:{status:'ok',statusCode:200},marketFields:{titles:['Boxing']}}]};
  let r=compareMarket(audit,peers,t);
  assert.deepEqual(r.rows.map(x=>x.status),['metadata_gap_candidate','no_peer_evidence','own_mentioned']);
  assert.equal(r.rows[0].competitors[0].hits[0].url,url);
  audit.scope.complete=false;
  r=compareMarket(audit,peers,t);assert.equal(r.rows[0].status,'own_coverage_incomplete');
  assert.equal(r.rows[2].status,'own_mentioned');
});
test('explicit six public URLs across four businesses',()=>{
  assert.equal(COMPETITORS.length,4);assert.equal(COMPETITORS.flatMap(x=>x.urls).length,6);
});
