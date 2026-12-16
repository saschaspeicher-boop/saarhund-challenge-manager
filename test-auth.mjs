import assert from "node:assert/strict";
import worker from "./worker.mjs";
const url="https://saarhund-challenge-manager.sascha-speicher.workers.dev";
const password="TEST-ONLY-Not-A-Real-Credential!123";
let calls=0;
const env={SAARHUND_PASSWORD:password,ASSETS:{async fetch(req){
  calls++;
  assert.equal(req.headers.has("Authorization"),false);
  return new Response(req.method==="HEAD"?null:"website", {headers:{"Cache-Control":"public, max-age=1000"}});
}}};
const auth="Basic "+btoa("Saarhund:"+password);
const req=(path,headers={},method="GET")=>new Request(url+path,{headers,method});
for(const p of ["/","/index.html","/updates.js","/dashboard-original.png","/cache-vorschau.jpg","/index","/%69ndex.html","/unknown","/?test=1"]){
 let r=await worker.fetch(req(p),env);
 assert.equal(r.status,401,p);assert.match(r.headers.get("WWW-Authenticate"),/Basic/);
}
assert.equal(calls,0);
for(const value of ["Basic "+btoa("Saarhund:wrong"),"Basic "+btoa("Wrong:"+password),"garbage","Basic !!!"]){
 const r=await worker.fetch(req("/",{Authorization:value}),env);assert.equal(r.status,401);
}
assert.equal((await worker.fetch(req("/",{Authorization:auth}),{...env,SAARHUND_PASSWORD:undefined})).status,503);
assert.equal((await worker.fetch(req("/",{Authorization:auth}),{...env,SAARHUND_PASSWORD:"short"})).status,503);
assert.equal((await worker.fetch(new Request("https://preview-saarhund-challenge-manager.sascha-speicher.workers.dev/",{headers:{Authorization:auth}}),env)).status,404);
assert.equal((await worker.fetch(new Request(url.replace("https","http"),{headers:{Authorization:auth}}),env)).status,404);
assert.equal(calls,0);
for(const p of ["/","/index.html","/updates.js","/dashboard-original.png","/cache-vorschau.jpg"]){
 const r=await worker.fetch(req(p,{Authorization:auth}),env);assert.equal(r.status,200);assert.equal(await r.text(),"website");assert.match(r.headers.get("Cache-Control"),/no-store/);
}
assert.equal((await worker.fetch(req("/",{Authorization:auth},"POST"),env)).status,405);
assert.equal((await worker.fetch(req("/",{Authorization:auth},"HEAD"),env)).status,200);
assert.equal(calls,6);
console.log("PASS: fail closed, unauthorized HTML/JS/images, invalid credentials, preview blocks, authorized assets, HEAD, method restriction, cache privacy and credential stripping.");
