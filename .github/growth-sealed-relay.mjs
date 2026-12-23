import {createCipheriv,randomBytes,publicEncrypt,constants,createPublicKey} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const URL_RELAY='https://fitupleiderdorp.nl/.netlify/functions/growth-relay',AUD='https://fitupleiderdorp.nl/growth-relay-v1';
export function seal(payload,runId,publicKey){
 if(!/^\d{1,20}-\d{1,5}$/.test(runId))throw Error('invalid run');
 const key=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(Buffer.from('fitup-growth-relay-v1:'+runId));
 const encrypted=Buffer.concat([cipher.update(JSON.stringify(payload),'utf8'),cipher.final()]);
 if(encrypted.length>140000)throw Error('payload too large');
 const wrapped=publicEncrypt({key:createPublicKey({key:Buffer.from(publicKey,'base64'),format:'der',type:'spki'}),oaepHash:'sha256',padding:constants.RSA_PKCS1_OAEP_PADDING},key);
 return {v:1,runId,wrappedKey:wrapped.toString('base64url'),iv:iv.toString('base64url'),tag:cipher.getAuthTag().toString('base64url'),ciphertext:encrypted.toString('base64url')};
}
export async function relaySend({payload,runId,fetcher=fetch,env=process.env,publicKey}){
 const cfg=publicKey??JSON.parse(await readFile(new URL('../netlify/lib/growth-relay-public.json',import.meta.url),'utf8')).encPub;
 const u=new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);if(u.protocol!=='https:'||!u.hostname.endsWith('.actions.githubusercontent.com')||!env.ACTIONS_ID_TOKEN_REQUEST_TOKEN)throw Error('OIDC unavailable');
 u.searchParams.set('audience',AUD);const id=await fetcher(u,{headers:{Authorization:'Bearer '+env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},redirect:'error',signal:AbortSignal.timeout(10000)});if(!id.ok)throw Error('OIDC unavailable');const token=(await id.json()).value;if(typeof token!=='string'||!token)throw Error('OIDC unavailable');
 const e=seal(payload,runId,cfg);const res=await fetcher(URL_RELAY,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(e),redirect:'error',signal:AbortSignal.timeout(30000)});
 if(!res.ok)throw Error('Private relay rejected: HTTP '+res.status);const ack=await res.json();if(ack.stored!==true||ack.runId!==runId)throw Error('Private relay not verified');return ack;
}
