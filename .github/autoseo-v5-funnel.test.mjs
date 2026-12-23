import test from 'node:test';
import assert from 'node:assert/strict';
import {acquisitionFunnel} from './autoseo-v5-funnel.mjs';
const row=(channel='organic_search',extra={})=>({cohortStart:'2026-11-01',cohortEnd:'2026-11-30',observedThrough:'2026-12-15',channel,source:'CRM aggregate',attributionModel:'first known acquisition',leads:10,bookedIntakes:7,attendedIntakes:5,newMembers:3,...extra});
const input=(...cohorts)=>({version:1,cohorts});
test('aggregate explicit organic channels, distinguish unknown and paid, calculate rates',()=>{
  const r=acquisitionFunnel(input(row(),row('google_business_profile'),row('organic_social'),row('paid')));
  assert.equal(r.periods[0].organic.leads,30);assert.equal(r.periods[0].organic.newMembers,9);assert.equal(r.periods[0].organic.leadToMember,30);
});
test('missing channel or null count is unknown, actual zero stays zero',()=>{
  let r=acquisitionFunnel(input(row()));assert.equal(r.periods[0].organic.leads,null);
  const zero={leads:0,bookedIntakes:0,attendedIntakes:0,newMembers:0};
  r=acquisitionFunnel(input(row('organic_search',zero),row('google_business_profile',zero),row('organic_social',zero)));
  assert.equal(r.periods[0].organic.leads,0);assert.equal(r.periods[0].organic.leadToMember,null);
  r=acquisitionFunnel(input(row(),row('google_business_profile',{newMembers:null}),row('organic_social')));
  assert.equal(r.periods[0].organic.newMembers,null);
});
test('reject personal fields, inconsistent nested counts, invalid dates',()=>{
  assert.throws(()=>acquisitionFunnel(input(row('organic_search',{email:'fake@example.test'}))),/aggregated/);
  assert.throws(()=>acquisitionFunnel(input(row('organic_search',{newMembers:8}))),/nested/);
  assert.throws(()=>acquisitionFunnel(input(row('organic_search',{cohortStart:'2026-02-31'}))),/dates/);
});
test('reject duplicate, incompatible or overlapping cohorts to prevent double counting',()=>{
  assert.throws(()=>acquisitionFunnel(input(row(),row())),/duplicate/);
  assert.throws(()=>acquisitionFunnel(input(row(),row('organic_social',{attributionModel:'last click'}))),/incomparable/);
  assert.throws(()=>acquisitionFunnel(input(row(),row('organic_social',{cohortStart:'2026-11-15',cohortEnd:'2026-12-01'}))),/overlapping/);
});
