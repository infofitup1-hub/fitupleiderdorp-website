import test from 'node:test';
import assert from 'node:assert/strict';
import {proposeCopyRepairs,applyVerifiedCopyPlan,collectRepairPlan} from './autoseo-v5-repair.mjs';
const path='tarieven/index.html';
const fixture='<p>per 4 weken · 4 sessies van 60 min</p><p>per 4 weken · incl. 24/7 Fitness + groepslessen</p><p>Vier sessies per maand met continue correctie</p><span><strong>4× 60 minuten</strong> 1-op-1 per maand</span><span><strong>4× 60 minuten</strong> 1-op-1 per maand</span><p>per maand opzegbaar</p><a href="/contact/">€350</a>';
const get=s=>proposeCopyRepairs({[path]:s}).find(r=>r.path===path);
test('exact source, confirmed anchors, narrow copy edits, no price or href edits',()=>{
 const p=get(fixture);assert.equal(p.status,'draft_candidate');assert.equal(p.count,3);
 const output=applyVerifiedCopyPlan(fixture,p);
 assert.match(output,/4 weken met continue correctie/);assert.match(output,/per maand opzegbaar/);
 assert.match(output,/<a href="\/contact\/">€350<\/a>/);
 assert.equal(get(output).status,'no_known_mismatch');
});
test('source drift and missing corroboration stop draft proposal',()=>{
 assert.equal(get(fixture.replace('per 4 weken · 4 sessies van 60 min','per maand')).status,'evidence_changed');
 assert.equal(get(fixture+'<p>Vier sessies per maand met continue correctie</p>').status,'manual_review');
 assert.throws(()=>applyVerifiedCopyPlan(fixture+'!',get(fixture)),/stale/);
});
test('tampered replacement rejected; malformed JSON LD blocks',()=>{
 const p=get(fixture);p.changes[0].after='different';assert.throws(()=>applyVerifiedCopyPlan(fixture,p),/rule_drift/);
 assert.equal(get(fixture+'<script type="application/ld+json">broken</script>').status,'manual_review');
});
test('redundancy remains review only, no source modification',async()=>{
 const p=await collectRepairPlan({pages:[{url:'https://fitupleiderdorp.nl/tarieven/',technical:{issues:['redundant_text']}}]},{read:async f=>{if(f===path)return fixture;throw Error('missing')}});
 assert.equal(p.repeatSignals[0].status,'review_only');assert.equal(p.copy.find(x=>x.path===path).status,'draft_candidate');
});
