import {relay, authGithub, authDashboard} from './growth-relay.mjs';
import {signPub as configuredSignPub} from './growth-dashboard-feed-keys.mjs';

// Second, independent recipient of the Google measurements. Uses its own store and keys, so the
// existing growth-relay delivery cannot be read, replaced or delayed through this route.
export function feed(req, {store, github = authGithub, signPub = configuredSignPub}) {
  const kind = new URL(req.url).searchParams.get('kind') ?? 'google';
  if (kind !== 'google') return new Response(JSON.stringify({error: 'invalid kind'}), {status: 400, headers: {'Content-Type': 'application/json', 'Cache-Control': 'private, no-store'}});
  const dashboard = (timestamp, signature) => Boolean(signPub) && authDashboard(timestamp, signature, {kind, publicKey: signPub});
  return relay(req, {store, github, dashboard});
}
