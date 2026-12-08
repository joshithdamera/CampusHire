import test from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdtemp} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {verificationConfig,makeChallenge,matchesChallenge,sendVerificationEmail} from "../verification/email.mjs";

test("verification configuration fails closed and cannot enable test mode in production",()=>{
  assert.throws(()=>verificationConfig({EMAIL_VERIFICATION_ENABLED:"true"}));
  assert.throws(()=>verificationConfig({EMAIL_VERIFICATION_ENABLED:"true",EMAIL_VERIFICATION_TEST_MODE:"true",NODE_ENV:"production",VERIFICATION_SECRET:"x".repeat(32)}));
});
test("challenge expires and locks after five failures",()=>{
  const secret="s".repeat(32),c=makeChallenge("user",secret,1000);
  assert.match(c.code,/^\d{6}$/);assert.equal(matchesChallenge("user",c.code,c.record,secret,1001),true);
  assert.equal(matchesChallenge("user",c.code,c.record,secret,601001),false);
  c.record.attempts=5;assert.equal(matchesChallenge("user",c.code,c.record,secret,1001),false);
});
test("provider request uses server secret and sends only verification message",async()=>{
  let sent;await sendVerificationEmail({email:"student@example.test",code:"123456",config:{apiKey:"private",from:"CampusHire <verify@example.test>"},fetchImpl:async(url,options)=>{sent={url,options};return{ok:true}}});
  assert.equal(sent.url,"https://api.resend.com/emails");assert.equal(JSON.parse(sent.options.body).to[0],"student@example.test");assert.match(JSON.parse(sent.options.body).text,/123456/);
});
test("new student must verify before login; verified session can access account",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"campushire-verify-")),port=3117;
  const child=spawn(process.execPath,["server.mjs"],{env:{...process.env,PORT:String(port),CAMPUSHIRE_DATA_DIR:dir,EMAIL_VERIFICATION_ENABLED:"true",EMAIL_VERIFICATION_TEST_MODE:"true",VERIFICATION_SECRET:"test-secret-value-32-characters-long"}});
  try{
    await new Promise(resolve=>setTimeout(resolve,500));
    const base="http://127.0.0.1:"+port,headers={"Content-Type":"application/json"},post=(path,body)=>fetch(base+path,{method:"POST",headers,body:JSON.stringify(body)});
    const credentials={email:"test-verify@example.test",password:"A long test password!"};
    const registration=await post("/api/student/register",credentials),body=await registration.json();
    assert.equal(registration.status,201);assert.equal(body.verificationRequired,true);assert.match(body.testCode,/^\d{6}$/);assert.equal(registration.headers.get("set-cookie"),null);
    assert.equal((await post("/api/student/login",credentials)).status,403);
    const wrong=body.testCode==="000000"?"000001":"000000";
    assert.equal((await post("/api/student/verify-email",{email:credentials.email,code:wrong})).status,400);
    assert.equal((await post("/api/student/resend-code",credentials)).status,429);
    const verified=await post("/api/student/verify-email",{email:credentials.email,code:body.testCode});assert.equal(verified.status,200);assert.ok(verified.headers.get("set-cookie"));
    assert.equal((await post("/api/student/verify-email",{email:credentials.email,code:body.testCode})).status,400);
    assert.equal((await post("/api/student/login",credentials)).status,200);
  }finally{child.kill()}
});
