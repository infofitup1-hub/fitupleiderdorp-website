import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {collect, refreshGbpToken} from './growth-private.mjs';
import {sitemapPaths} from './growth-page-intelligence.mjs';
import {seal} from './growth-sealed-relay.mjs';
import {encPub} from '../netlify/lib/growth-dashboard-feed-keys.mjs';

const FEED = 'https://fitupleiderdorp.nl/.netlify/functions/growth-dashboard-feed';
const AUDIENCE = 'https://fitupleiderdorp.nl/growth-relay-v1';
const GBP_LOCATION = 'locations/613832855626153727';

export async function deliver({payload, runId, publicKey, env = process.env, fetcher = fetch}) {
  const url = new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.actions.githubusercontent.com')) throw Error('OIDC unavailable');
  url.searchParams.set('audience', AUDIENCE);
  const identity = await fetcher(url, {headers: {Authorization: 'Bearer ' + env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}, redirect: 'error', signal: AbortSignal.timeout(10000)});
  const token = identity.ok ? (await identity.json()).value : null;
  if (!token) throw Error('OIDC unavailable');
  const response = await fetcher(FEED, {method: 'POST', headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'}, body: JSON.stringify(seal(payload, runId, publicKey)), redirect: 'error', signal: AbortSignal.timeout(30000)});
  if (!response.ok) throw Error('Feed rejected: HTTP ' + response.status);
  const receipt = await response.json();
  if (receipt.stored !== true || receipt.runId !== runId) throw Error('Feed not verified');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!encPub) console.log('Dashboard feed not configured; skipped.');
  else try {
    const env = process.env;
    const gbp = await refreshGbpToken({clientId: env.GOOGLE_GBP_CLIENT_ID, clientSecret: env.GOOGLE_GBP_CLIENT_SECRET, refreshToken: env.GOOGLE_GBP_REFRESH_TOKEN});
    const payload = await collect({token: env.ACCESS_TOKEN, intakeEvent: env.FITUP_INTAKE_EVENT || null, gbpLocation: GBP_LOCATION, gbpToken: gbp.token || null, pagePaths: sitemapPaths(await readFile('sitemap.xml', 'utf8'))});
    if (!payload.searchConsole || payload.traffic.all.status !== 'ok') throw Error('Required Google API unavailable');
    await deliver({payload, runId: env.GITHUB_RUN_ID + '-' + env.GITHUB_RUN_ATTEMPT, publicKey: encPub});
    console.log('Dashboard feed receipt verified; no metrics logged.');
  } catch (e) {
    // Fixed messages only: never print upstream errors that could hold metrics or tokens.
    const known = /^(OIDC unavailable|Feed not verified|Feed rejected: HTTP \d+|Required Google API unavailable)$/;
    console.error('Dashboard feed failed: ' + (known.test(e.message) ? e.message : 'unexpected error'));
    process.exitCode = 1;
  }
}
