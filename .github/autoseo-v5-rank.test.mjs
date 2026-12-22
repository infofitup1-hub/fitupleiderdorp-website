import test from 'node:test';
import assert from 'node:assert/strict';
import {validateSnapshot,summarizeSnapshot,rankHistory} from './autoseo-v5-rank.mjs';
const point=(id,status,rank=null)=>({id,latitude:0,longitude:0,status,rank});
const fixture=(points,observedAt='2026-01-01T10:00:00Z',more={})=>({source:'synthetic test only',query:'test query',market:'test market',device:'mobile',platform:'google_maps',resultDepth:20,observedAt,points,...more});
test('unavailable is not rank zero and not_found remains distinct',()=>{
 const s=validateSnapshot(fixture([point('a','ranked',1),point('b','not_found'),point('c','unavailable')]));
 assert.deepEqual(summarizeSnapshot(s),{plannedPoints:3,observedPoints:2,unavailablePoints:1,rankedPoints:1,notFoundPoints:1,coveragePercent:66.67,top1Points:1,top3Points:1,top1Percent:50,top3Percent:50,averageRankAmongRanked:1});
});
test('all unavailable returns null share, not zero',()=>{
 const r=summarizeSnapshot(validateSnapshot(fixture([point('a','unavailable')])));
 assert.equal(r.top1Percent,null);assert.equal(r.averageRankAmongRanked,null);
});
test('rank must be within measured depth and coordinate IDs must be unique',()=>{
 assert.throws(()=>validateSnapshot(fixture([point('a','ranked',21)])));
 assert.throws(()=>validateSnapshot(fixture([point('a','ranked',1),point('a','ranked',2)])));
 assert.throws(()=>validateSnapshot(fixture([point('a','unavailable',3)])));
});
test('trend only pairs points available in both observations',()=>{
 const a=fixture([point('a','ranked',5),point('b','ranked',1),point('c','unavailable')]);
 const b=fixture([point('a','ranked',1),point('b','unavailable'),point('c','ranked',1)],'2026-01-08T10:00:00Z');
 const history=rankHistory([a,b]);
 assert.equal(history[0].comparison.pairedObservedPoints,1);
 assert.equal(history[0].comparison.top1PercentagePointChange,100);
});
test('source, platform, depth or grid change starts a separate series',()=>{
 const p=[point('a','ranked',2)];
 assert.equal(rankHistory([fixture(p),fixture(p,'2026-01-02T00:00:00Z',{source:'different'})]).length,2);
 assert.equal(rankHistory([fixture(p),fixture(p,'2026-01-02T00:00:00Z',{platform:'google_organic'})]).length,2);
 assert.equal(rankHistory([fixture(p),fixture(p,'2026-01-02T00:00:00Z',{resultDepth:10})]).length,2);
});
test('duplicate identical observation dedupes; conflicting snapshot fails',()=>{
 const a=fixture([point('a','ranked',1)]);
 assert.equal(rankHistory([a,a])[0].history.length,1);
 assert.throws(()=>rankHistory([a,fixture([point('a','ranked',2)])]));
});
