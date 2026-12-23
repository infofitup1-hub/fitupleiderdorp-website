import test from 'node:test';
import assert from 'node:assert/strict';
import {improvementLoop, PATHS} from './autoseo-v6-loop.mjs';
function fixtures(){return {
 [PATHS[0]]:'Vier 1-op-1 sessies per 4 weken. per 4 weken · 4 sessies van 60 min Standaard 4 sessies van 60 minuten per 4 weken Hoe vaak per maand train ik? Hoe vaak per maand train ik? Vier sessies per maand, meetbare progressie. Vier sessies per maand 1-op-1. 4× 60 min 1-op-1 per maand 4× 60 min 1-op-1 per maand €300 <a href="/intake/">intake</a>',
 [PATHS[1]]:'per 4 weken · 4 sessies van 60 min per 4 weken · incl. 24/7 Fitness + groepslessen Vier sessies per maand met continue correctie 4× 60 minuten</strong> 1-op-1 per maand 4× 60 minuten</strong> 1-op-1 per maand €350'
}}
test('applies exact corrections, rechecks, and is idempotent',async()=>{
 const data=fixtures();let writes=0;const io={read:async p=>data[p],write:async(p,s)=>{writes++;data[p]=s}};
 const first=await improvementLoop(io);assert.equal(first.state,'source_verified');assert.equal(first.rounds.length,2);assert.equal(first.rounds[0].applied.reduce((a,x)=>a+x.count,0),9);assert.equal(writes,2);
 assert.match(data[PATHS[0]],/€300 <a href="\/intake\/">/);
 const second=await improvementLoop(io);assert.equal(second.state,'source_verified');assert.equal(second.rounds.length,1);assert.equal(writes,2);
});
test('drift blocks publication, no changes to drifted page',async()=>{
 const data=fixtures();data[PATHS[0]]='unknown text';let wrote=[];
 const result=await improvementLoop({read:async p=>data[p],write:async(p,s)=>{wrote.push(p);data[p]=s}});assert.equal(result.state,'blocked');assert.ok(!wrote.includes(PATHS[0]));
});
test('source change after planning aborts before any writes',async()=>{
 const data=fixtures();let n=0;await assert.rejects(improvementLoop({read:async p=>++n===3?'changed':data[p],write:async()=>assert.fail('write')}),/Source changed/);
});
