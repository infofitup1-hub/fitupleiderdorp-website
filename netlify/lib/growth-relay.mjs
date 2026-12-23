import {createPublicKey,verify,constants} from 'node:crypto';
const config={"version":1,"encPub":"MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAo24hUPk9T3FkNUecyuZz2U6ssyd7iflWTRFJwScIE0krw7adFUlDHftNWjJQxNH9olXihBXAuNThiXqnycRxVZkwkefJlGaZsAHxLQorpHS59oxWjqIGHmO7aahjkeEbP9ISO3mCbffDcbu/I3CmdOmrbqwvmiAXad23RHgbSLh1knaD3Tj6tLhQmn7YnIy9MGveR/sBT1xiq3MTZ3XaCJ9IkWra6z6S2St9p2ENQF++pzeoG7c7VZehgbb/udQGDlT7CGtd8TrAce6Kggy068Pxc/ujgQ2mo8wdkVzTgag/LBConesiy0l3GF6qgqadAhj8b1XklF5GCDeGPhG+VQGIc3OKJm0NSuFPkG2x+2kyUmteQkc75MuIVoHjKRqJgJvyXHqw94nTV7D1q8BAE2cAN8NDxXpCeeTkLwyhq1Y7ReRXM7Hjb8+xB4cwhIXJln68UEsvVSb0SLyAeYfnUkgEUOEc68JfK0S9TzxSuGfIabzxXtOlDPlrDfWt4YfhAgMBAAE=","signPub":"MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAvJCroBGPcAd9yDoxEW3oTztVeUk0+7MBhWQMDP3rnSve7gnPv93IG77Z9LCfg9bAmZfMbbqM5Nm5BKsEpwBOF399HsOWXMgAu2LgyoaSUiW4+BsWkrJ1fIS6p/w0hFveMAPWa7cC6aJpikyEWL97liXOn6hTZteyvnKGhYuKy+5vKPjjcehaLsWNIXvBzufRRsi9CMcF810R+q+rXf7p7bLLy75ZAEN8XWbMYLRT2hrteSKEscAXQ+dOTSH5pz1R6XlHR9emtANq0Bk4K6seJlpEr2PwXuJY2wz2fTkD5RXuuEptQ+P2dPlOQK7uOCUIueXAqwTGvByRpwIrFD+dWwIDAQAB"};
export const ISSUER='https://token.actions.githubusercontent.com', AUD='https://fitupleiderdorp.nl/growth-relay-v1';
const REPO='infofitup1-hub/fitupleiderdorp-website';
const workflows={google:'seo-intelligence-v4.yml',audit:'growth-engine-v5.yml',execution:'growth-engine-loop-v6.yml'};
const decode=s=>JSON.parse(Buffer.from(s,'base64url').toString('utf8'));
const validB64=(s,max)=>typeof s==='string'&&s.length>0&&s.length<=max&&/^[A-Za-z0-9_-]+$/.test(s);
export async function authGithub(token,{fetcher=fetch,now=Date.now()/1000,kind='google'}={}){
 if(typeof token!=='string'||token.length>16000)throw Error('unauthorized');
 const p=token.split('.');if(p.length!==3||p.some(x=>!validB64(x,16000)))throw Error('unauthorized');const [h,b,s]=p,head=decode(h),claims=decode(b);
 if(head.alg!=='RS256'||typeof head.kid!=='string'||head.kid.length>200||claims.iss!==ISSUER||claims.aud!==AUD||claims.repository!==REPO||String(claims.repository_id)!=='1260716226'||String(claims.repository_owner_id)!=='283942994'||claims.ref!=='refs/heads/main'||!Object.hasOwn(workflows,kind)||claims.workflow_ref!==REPO+'/.github/workflows/'+workflows[kind]+'@refs/heads/main'||!['schedule','workflow_dispatch','push'].includes(claims.event_name)||!Number.isFinite(claims.exp)||!Number.isFinite(claims.nbf)||!Number.isFinite(claims.iat)||claims.exp<=now||claims.nbf>now+10||claims.iat>now+10||now-claims.iat>600||claims.exp-claims.iat>600||!/^\d{1,20}$/.test(String(claims.run_id))||!/^\d{1,5}$/.test(String(claims.run_attempt)))throw Error('unauthorized');
 const response=await fetcher(ISSUER+'/.well-known/jwks',{redirect:'error',signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('unauthorized');const list=await response.json();const jwk=list.keys?.find(k=>k.kid===head.kid&&k.kty==='RSA'&&(k.alg===undefined||k.alg==='RS256')&&(k.use===undefined||k.use==='sig'));if(!jwk||!verify('RSA-SHA256',Buffer.from(h+'.'+b),createPublicKey({key:jwk,format:'jwk'}),Buffer.from(s,'base64url')))throw Error('unauthorized');
 return String(claims.run_id)+'-'+String(claims.run_attempt);
}
export function authDashboard(timestamp,signature,{now=Date.now(),publicKey=config.signPub,kind='google'}={}){
 if(typeof timestamp!=='string'||!/^\d{13}$/.test(timestamp)||Math.abs(now-Number(timestamp))>60000||!validB64(signature,600))return false;
 try{return verify('sha256',Buffer.from(kind==='google'?'fitup-growth-relay-v1\nGET\n'+timestamp:'fitup-growth-relay-v2\nGET\n'+kind+'\n'+timestamp),{key:createPublicKey({key:Buffer.from(publicKey,'base64'),format:'der',type:'spki'}),padding:constants.RSA_PKCS1_PSS_PADDING,saltLength:32},Buffer.from(signature,'base64url'))}catch{return false}
}
export function validEnvelope(e,runId,kind='google'){
 return e&&Object.keys(e).sort().join(',')===(kind==='google'?'ciphertext,iv,runId,tag,v,wrappedKey':'ciphertext,iv,kind,runId,tag,v,wrappedKey')&&(kind==='google'?e.v===1:e.v===2&&e.kind===kind)&&e.runId===runId&&/^\d{1,20}-\d{1,5}$/.test(runId)&&validB64(e.wrappedKey,600)&&Buffer.from(e.wrappedKey,'base64url').length===384&&validB64(e.iv,20)&&Buffer.from(e.iv,'base64url').length===12&&validB64(e.tag,30)&&Buffer.from(e.tag,'base64url').length===16&&validB64(e.ciphertext,200000);
}
const headers={'Content-Type':'application/json','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex,nofollow'};
const reply=(x,status=200)=>new Response(JSON.stringify(x),{status,headers});
const parts=x=>x.split('-').map(BigInt);
function newer(a,b){const [ar,aa]=parts(a),[br,ba]=parts(b);return ar>br||(ar===br&&aa>ba)}
export async function relay(req,{store,github=authGithub,dashboard=authDashboard}){
 try{
 const kind=new URL(req.url).searchParams.get('kind')||'google';if(!Object.hasOwn(workflows,kind))return reply({error:'invalid kind'},400);
 const storageKey=kind==='google'?'latest':'latest/'+kind;
 if(req.method==='GET'){
  if(!dashboard(req.headers.get('X-FitUp-Timestamp'),req.headers.get('X-FitUp-Signature'),{kind}))return reply({error:'unauthorized'},401);
  const envelope=await store.get(storageKey,{type:'json'});return envelope?reply({envelope}):reply({error:'no measurement'},404);
 }
 if(req.method!=='POST')return reply({error:'method'},405);
 let runId;try{const h=req.headers.get('Authorization')||'';if(!h.startsWith('Bearer '))throw Error();runId=await github(h.slice(7),{kind});}catch{return reply({error:'unauthorized'},401)}
 let e;try{if(!req.headers.get('Content-Type')?.startsWith('application/json'))throw Error();const reader=req.body.getReader(), chunks=[];let n=0;for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>205000){await reader.cancel();return reply({error:'too large'},413)}chunks.push(value)}e=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return reply({error:'invalid body'},400)}
 if(!validEnvelope(e,runId,kind))return reply({error:'invalid envelope'},400);
 const existing=await store.get(storageKey,{type:'json'});if(existing?.runId===runId){if(JSON.stringify(existing)!==JSON.stringify(e))return reply({error:'run already stored'},409);return reply({stored:true,runId})}
 if(existing?.runId&&!newer(runId,existing.runId))return reply({error:'stale run'},409);
 await store.setJSON(storageKey,e);const saved=await store.get(storageKey,{type:'json'});if(JSON.stringify(saved)!==JSON.stringify(e))return reply({error:'readback failed'},503);return reply({stored:true,runId});
 }catch{return reply({error:'storage unavailable'},503)}
}


