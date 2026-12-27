import test from 'node:test';
import assert from 'node:assert/strict';
import {createDecipheriv, createPrivateKey, constants, generateKeyPairSync, privateDecrypt, sign} from 'node:crypto';
import {collectAi, deliver} from './growth-dashboard-feed.mjs';
import {feed} from '../netlify/lib/growth-dashboard-feed.mjs';

const pair = () => generateKeyPairSync('rsa', {modulusLength: 3072, publicKeyEncoding: {format: 'der', type: 'spki'}, privateKeyEncoding: {format: 'der', type: 'pkcs8'}});
const enc = pair(), sig = pair(), stranger = pair();
const pub = k => k.publicKey.toString('base64');
const priv = k => createPrivateKey({key: k.privateKey, format: 'der', type: 'pkcs8'});
const runId = '123-1';
const memory = () => { const m = new Map(); return {m, get: async k => m.get(k) ?? null, setJSON: async (k, v) => { m.set(k, v); }}; };
const github = async token => { if (token !== 'oidc') throw Error('unauthorized'); return runId; };
const signedGet = (key, kind = 'google') => {
  const t = String(Date.now());
  const signature = sign('sha256', Buffer.from('fitup-growth-relay-v1\nGET\n' + t), {key: priv(key), padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: 32}).toString('base64url');
  return new Request('https://x.example/?kind=' + kind, {headers: {'X-FitUp-Timestamp': t, 'X-FitUp-Signature': signature}});
};
const env = {ACTIONS_ID_TOKEN_REQUEST_URL: 'https://pipelines.actions.githubusercontent.com/token', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'request-token'};
const through = deps => async (url, init) => String(url).includes('actions.githubusercontent.com')
  ? new Response(JSON.stringify({value: 'oidc'})) : feed(new Request(url, init), deps);

test('delivery reaches only the signed reader and decrypts to the same payload', async () => {
  const store = memory(), deps = {store, github, signPub: pub(sig)}, payload = {marker: 'plain-fixture', clicks: 384};
  await deliver({payload, runId, publicKey: pub(enc), env, fetcher: through(deps)});
  assert(!JSON.stringify([...store.m]).includes('plain-fixture'));
  const response = await feed(signedGet(sig), deps);
  assert.equal(response.status, 200);
  const e = (await response.json()).envelope;
  const key = privateDecrypt({key: priv(enc), padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256'}, Buffer.from(e.wrappedKey, 'base64url'));
  const d = createDecipheriv('aes-256-gcm', key, Buffer.from(e.iv, 'base64url'));
  d.setAAD(Buffer.from('fitup-growth-relay-v1:' + e.runId)); d.setAuthTag(Buffer.from(e.tag, 'base64url'));
  assert.deepEqual(JSON.parse(Buffer.concat([d.update(Buffer.from(e.ciphertext, 'base64url')), d.final()])), payload);
});
test('unsigned, foreign and unconfigured readers are refused, as are other kinds', async () => {
  const deps = {store: memory(), github, signPub: pub(sig)};
  assert.equal((await feed(new Request('https://x.example/'), deps)).status, 401);
  assert.equal((await feed(signedGet(stranger), deps)).status, 401);
  assert.equal((await feed(signedGet(sig), {...deps, signPub: ''})).status, 401);
  assert.equal((await feed(signedGet(sig, 'audit'), deps)).status, 400);
});
test('a rejected or unverified delivery is reported as a failure', async () => {
  const deps = {store: memory(), github: async () => { throw Error(); }, signPub: pub(sig)};
  await assert.rejects(deliver({payload: {a: 1}, runId, publicKey: pub(enc), env, fetcher: through(deps)}), /HTTP 401/);
  await assert.rejects(deliver({payload: {a: 1}, runId, publicKey: pub(enc), env, fetcher: async u => new Response(JSON.stringify(String(u).includes('actions.') ? {value: 'oidc'} : {stored: true, runId: '9-9'}))}), /not verified/);
});
test('AI figures are totals only, and an unavailable source stays empty', async () => {
  const period = {start: '2026-11-26', end: '2026-12-23'}, bodies = [];
  const ok = async (url, init) => { bodies.push(JSON.parse(init.body)); return new Response(JSON.stringify(String(url).includes('analyticsdata')
    ? {rows: [{metricValues: [{value: '12'}]}]} : {rows: [{clicks: 3, impressions: 40}]})); };
  assert.deepEqual(await collectAi({token: 't', period, fetcher: ok}), {sessions: 12, google: {clicks: 3, impressions: 40}});
  assert.equal(bodies[1].scope, 'generativeAi');
  const source = new RegExp(bodies[0].dimensionFilter.orGroup.expressions[1].filter.stringFilter.value);
  for (const s of ['chatgpt.com', 'chat.openai.com', 'perplexity.ai', 'perplexity', 'gemini.google.com', 'claude.ai', 'copilot.microsoft.com', 'copilot.com']) assert.match(s, source);
  for (const s of ['google', 'fitupleiderdorp.nl', 'notchatgpt.com', '(direct)']) assert.doesNotMatch(s, source);
  assert.deepEqual(await collectAi({token: 't', period, fetcher: async () => new Response('{}')}), {sessions: 0, google: null});
  assert.deepEqual(await collectAi({token: 't', period, fetcher: async () => new Response('', {status: 403})}), {sessions: null, google: null});
});
