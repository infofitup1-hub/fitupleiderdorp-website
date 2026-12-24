import test from 'node:test';
import assert from 'node:assert/strict';
import {collect,send,period,discoverGbpLocation,gbpError,refreshGbpToken} from './growth-private.mjs';
test('date range includes 28 finalized days',()=>assert.deepEqual(period(new Date('2026-12-23T12:00Z')),{start:'2026-11-23',end:'2026-12-20'}));
test('total users are queried without rows breakdown; organic and paid separate; no unverified intakes',async()=>{
 const calls=[];const x=await collect({token:'test',fetcher:async(url,init)=>{const b=JSON.parse(init.body);calls.push(b);return new Response(JSON.stringify(url.includes('webmasters')?{rows:[{clicks:0,impressions:4,position:2,ctr:0}]}:{rows:[{metricValues:[{value:'12'},{value:'10'}]}]}))}});
 assert.equal(x.traffic.all.sessions,12);assert.equal(x.traffic.organic.activeUsers,10);assert.equal(x.traffic.paid.bookedIntakeEvents,null);assert.equal(x.searchConsole.clicks,0);assert.equal(calls[0].dimensions,undefined);assert.equal(calls[2].dimensionFilter.filter.stringFilter.value,'Organic Search');assert(calls[4].dimensionFilter.filter.inListFilter.values.includes('Paid Search'));assert.equal(x.maps.position,null);assert.equal(x.traffic.all.confirmedLeadEvents,12);assert.equal(calls[1].dimensionFilter.filter.stringFilter.value,'conversion_lead_success');assert(!JSON.stringify(x).includes('test'));
});
test('explicit intake event measured independently',async()=>{
 const calls=[];const x=await collect({token:'test',intakeEvent:'intake_booked',fetcher:async(url,init)=>{const b=JSON.parse(init.body);calls.push(b);return new Response(JSON.stringify({rows:[{metricValues:[{value:'2'},{value:'1'}]}]}))}});
 assert.equal(x.traffic.organic.bookedIntakeEvents,2);assert.equal(calls[5].dimensionFilter.andGroup.expressions[1].filter.stringFilter.value,'intake_booked');
});
test('missing authorization and failed readings remain unknown',async()=>{
 const x=await collect({token:'test',fetcher:async()=>new Response('',{status:403})});assert.equal(x.traffic.all.sessions,null);assert.equal(x.searchConsole,null);assert.equal(x.traffic.organic.status,'unavailable');
 await assert.rejects(collect({token:''}));
});
test('transfer requires private token, rejects false receipts and forbids redirects',async()=>{
 await assert.rejects(send({kind:'google',payload:{},runId:'12-1',secret:''}));
 const input={kind:'google',payload:{},runId:'12-1',secret:'test'};
 await assert.rejects(send({...input,fetcher:async()=>new Response('{}')}));
 const r=await send({...input,fetcher:async(url,init)=>{assert.match(url,/chatgpt\.site\/api\/sync$/);assert.equal(init.redirect,'error');assert.equal(init.headers['OAI-Sites-Authorization'],'Bearer test');return new Response(JSON.stringify({stored:true,runId:'12-1',kind:'google'}))}});assert.equal(r.stored,true);
});
test('GBP monitoring uses separate authorized token and documented daily metric query, never rank',async()=>{
 const x=await collect({token:'test',gbpToken:'gbp',gbpLocation:'locations/123',now:new Date('2026-12-23T12:00Z'),fetcher:async(url,init)=>{
  if(String(url).includes('businessprofileperformance')){assert.equal(init.headers.Authorization,'Bearer gbp');assert.equal(url.searchParams.get('dailyRange.start_date.year'),'2026');return new Response(JSON.stringify({multiDailyMetricTimeSeries:[{dailyMetricTimeSeries:[{dailyMetric:'WEBSITE_CLICKS',timeSeries:{datedValues:[{value:'2'},{value:'4'}]}}]}]}))}
  return new Response(JSON.stringify({rows:[{metricValues:[{value:'2'},{value:'1'}]}]}))
 }});
 assert.equal(x.maps.status,'ok');assert.equal(x.maps.metrics.WEBSITE_CLICKS,6);assert.equal(x.maps.position,null);
});

test('GBP auto-discovery accepts only unique verified Fit Up location, paginates, and never discloses other locations',async()=>{
 const good={name:'locations/123',title:'Fit Up Leiderdorp',storefrontAddress:{locality:'Leiderdorp',addressLines:['Weversbaan 9']}};
 const bad={...good,name:'locations/987',storefrontAddress:{locality:'Leiden',addressLines:['Weversbaan 9']}};
 let count=0;const found=await discoverGbpLocation({token:'test',fetcher:async(url,init)=>{assert.match(String(url),/mybusinessbusinessinformation.googleapis.com/);assert.equal(init.redirect,'error');count++;return new Response(JSON.stringify(count===1?{locations:[bad],nextPageToken:'next'}:{locations:[good]}))}});
 assert.deepEqual(found,{status:'matched',location:'locations/123'});
 assert.equal((await discoverGbpLocation({token:'test',fetcher:async()=>new Response(JSON.stringify({locations:[good,{...good,name:'locations/456'}]}))})).status,'ambiguous_location');
 assert.equal((await discoverGbpLocation({token:'test',fetcher:async()=>new Response('',{status:403})})).status,'authorization_denied');
 assert.equal((await discoverGbpLocation({token:'test',fetcher:async()=>new Response(JSON.stringify({locations:[bad]}))})).status,'location_not_found');
});

test('Google diagnostic exposes only allowlisted reason and HTTP code',async()=>{
 const x=await gbpError(new Response(JSON.stringify({error:{status:'PERMISSION_DENIED',message:'private',details:[{'@type':'type.googleapis.com/google.rpc.ErrorInfo',reason:'SERVICE_DISABLED',metadata:{consumer:'private'}}]}}),{status:403}));
 assert.deepEqual(x,{status:'authorization_denied',diagnostic:'SERVICE_DISABLED',httpStatus:403});
 assert.equal((await gbpError(new Response(JSON.stringify({error:{details:[{'@type':'type.googleapis.com/google.rpc.ErrorInfo',reason:'private'}]}}),{status:403}))).diagnostic,'UNSPECIFIED');
});

test('GBP refresh uses form body, fixed TLS destination, no redirects and no leaked errors',async()=>{
 const input={clientId:'mock-client',clientSecret:'mock-secret',refreshToken:'mock-refresh'};
 assert.deepEqual(await refreshGbpToken({}),{status:'authorization_missing'});
 const success=await refreshGbpToken({...input,fetcher:async(url,init)=>{
  assert.equal(url,'https://oauth2.googleapis.com/token');assert.equal(init.method,'POST');assert.equal(init.redirect,'error');assert.equal(init.body.get('grant_type'),'refresh_token');assert.equal(init.body.get('client_secret'),'mock-secret');assert.equal(init.body.get('refresh_token'),'mock-refresh');
  return new Response(JSON.stringify({access_token:'mock-access',scope:'https://www.googleapis.com/auth/business.manage'}));
 }});
 assert.deepEqual(success,{status:'ok',token:'mock-access'});
 assert.deepEqual(await refreshGbpToken({...input,fetcher:async()=>new Response('private response body',{status:400})}),{status:'authorization_denied',httpStatus:400});
 assert.deepEqual(await refreshGbpToken({...input,fetcher:async()=>new Response(JSON.stringify({access_token:'mock-access',scope:'other'}))}),{status:'authorization_denied'});
});
