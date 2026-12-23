import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,constants,createPrivateKey,privateDecrypt,createDecipheriv} from 'node:crypto';
import {seal,relaySend} from './growth-sealed-relay.mjs';
import {authGithub,authDashboard,relay,ISSUER,AUD} from '../netlify/lib/growth-relay.mjs';
const gen=n=>generateKeyPairSync('rsa',{modulusLength:n,publicKeyEncoding:{format:'der',type:'spki'},privateKeyEncoding:{format:'der',type:'pkcs8'}});
const rsa=gen(3072),pub=rsa.publicKey.toString('base64'),privateKey=createPrivateKey({key:rsa.privateKey,format:'der',type:'pkcs8'});const run='123-1';
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const timestamp=String(Date.now()),now=Math.floor(Date.now()/1000),repo='infofitup1-hub/fitupleiderdorp-website';
test('sealed envelope decrypts only with private key and authenticated AAD, has no plaintext',()=>{
 const payload={sessions:12345,privateMarker:'no-plaintext-fixture'},e=seal(payload,run,pub);
 assert(!JSON.stringify(e).includes('no-plaintext-fixture'));const key=privateDecrypt({key:privateKey,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},Buffer.from(e.wrappedKey,'base64url'));
 const d=createDecipheriv('aes-256-gcm',key,Buffer.from(e.iv,'base64url'));d.setAAD(Buffer.from('fitup-growth-relay-v1:'+run));d.setAuthTag(Buffer.from(e.tag,'base64url'));assert.deepEqual(JSON.parse(Buffer.concat([d.update(Buffer.from(e.ciphertext,'base64url')),d.final()])),payload);
});
test('OIDC verifies signature, immutable repo and exact workflow/main/event/audience, rejects wrong claims',async()=>{
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});const jwk={...publicKey.export({format:'jwk'}),kid:'kid',alg:'RS256',use:'sig'};
 const base={iss:ISSUER,aud:AUD,repository:repo,repository_id:'1260716226',repository_owner_id:'283942994',ref:'refs/heads/main',workflow_ref:repo+'/.github/workflows/seo-intelligence-v4.yml@refs/heads/main',event_name:'schedule',exp:now+300,nbf:now-5,iat:now-5,run_id:'123',run_attempt:'1'};
 const jwt=x=>{const p=b64({alg:'RS256',kid:'kid'})+'.'+b64(x);return p+'.'+sign('RSA-SHA256',Buffer.from(p),privateKey).toString('base64url')};
 const fetcher=async url=>{assert.equal(url,ISSUER+'/.well-known/jwks');return new Response(JSON.stringify({keys:[jwk]}))};
 assert.equal(await authGithub(jwt(base),{fetcher,now}),run);
 assert.equal(await authGithub(jwt({...base,event_name:'push'}),{fetcher,now}),run);
 await assert.rejects(authGithub(jwt({...base,event_name:'push',ref:'refs/heads/other'}),{fetcher,now}));
 await assert.rejects(authGithub(jwt(base),{fetcher,now,kind:'audit'}));
 assert.equal(await authGithub(jwt({...base,workflow_ref:repo+'/.github/workflows/growth-engine-v5.yml@refs/heads/main'}),{fetcher,now,kind:'audit'}),run);
 for(const x of [{aud:'other'},{repository_id:'2'},{ref:'refs/heads/evil'},{event_name:'pull_request'},{workflow_ref:'other'},{exp:now-1}])await assert.rejects(authGithub(jwt({...base,...x}),{fetcher,now}));
 await assert.rejects(authGithub(jwt(base).slice(0,-5)+'AAAAA',{fetcher,now}));
});
test('dashboard verifies separate RSA-PSS signature; stale or tampered rejected',()=>{
 const k=gen(2048),p=createPrivateKey({key:k.privateKey,format:'der',type:'pkcs8'}),sig=sign('sha256',Buffer.from('fitup-growth-relay-v1\nGET\n'+timestamp),{key:p,padding:constants.RSA_PKCS1_PSS_PADDING,saltLength:32}).toString('base64url');
 assert(authDashboard(timestamp,sig,{publicKey:k.publicKey.toString('base64')}));assert(!authDashboard(timestamp,sig,{now:Number(timestamp)+61000,publicKey:k.publicKey.toString('base64')}));assert(!authDashboard(timestamp,sig.slice(0,-5)+'AAAAA',{publicKey:k.publicKey.toString('base64')}));
});
test('relay authorization and storage readback, duplicate, stale and altered run rejected',async()=>{
 let value;const store={get:async()=>value,setJSON:async(k,x)=>{value=x}};const deps={store,github:async token=>{if(token==='valid')return run;throw Error()},dashboard:(t,s)=>s==='valid'};
 const e=seal({test:true},run,pub),post=(x,t='valid')=>new Request('https://x.example',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify(x)});
 assert.equal((await relay(post(e,'wrong'),deps)).status,401);assert.equal(value,undefined);
 assert.equal((await relay(post(e),deps)).status,200);assert.equal((await relay(post(e),deps)).status,200);
 assert.equal((await relay(post({...e,runId:'122-1'}),deps)).status,400);
 assert.equal((await relay(new Request('https://x.example'),deps)).status,401);
 const r=await relay(new Request('https://x.example',{headers:{'X-FitUp-Signature':'valid'}}),deps);assert.deepEqual((await r.json()).envelope,e);
});
test('sender uses OIDC and encrypted data, checks verified ack',async()=>{
 const calls=[];const env={ACTIONS_ID_TOKEN_REQUEST_URL:'https://pipelines.actions.githubusercontent.com/token',ACTIONS_ID_TOKEN_REQUEST_TOKEN:'fixture-token'};const r=await relaySend({payload:{secret:'fixture-data'},runId:run,publicKey:pub,env,fetcher:async(url,init)=>{calls.push([String(url),init]);if(calls.length===1)return new Response(JSON.stringify({value:'fixture-oidc'}));return new Response(JSON.stringify({stored:true,runId:run}))}});assert.equal(r.stored,true);assert.match(calls[0][0],/audience=/);assert(!calls[1][1].body.includes('fixture-data'));assert.equal(calls[1][1].headers.Authorization,'Bearer fixture-oidc');
});
test('separate audit and execution namespaces prevent cross-stream overwrite and signing confusion',async()=>{
 const values=new Map(),store={get:async k=>values.get(k),setJSON:async(k,v)=>values.set(k,v)};
 const deps={store,github:async(t,{kind})=>{if(t!==kind)throw Error();return run},dashboard:(t,s,{kind})=>s===kind};
 const request=(kind,e,token=kind)=>new Request('https://x.example?kind='+kind,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(e)});
 const a=seal({test:'audit'},run,pub,'audit'),b=seal({test:'execution'},run,pub,'execution');
 assert.equal((await relay(request('audit',a),deps)).status,200);
 assert.equal((await relay(request('execution',b),deps)).status,200);
 assert.equal((await relay(request('execution',a),deps)).status,400);
 assert.equal((await relay(request('execution',b,'audit'),deps)).status,401);
 assert.equal(values.size,2);
 for(const [kind,e] of [['audit',a],['execution',b]]){
  const r=await relay(new Request('https://x.example?kind='+kind,{headers:{'X-FitUp-Signature':kind}}),deps);assert.deepEqual((await r.json()).envelope,e);
 }
});

