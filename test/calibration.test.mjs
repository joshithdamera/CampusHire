import test from "node:test";
import assert from "node:assert/strict";
import { calibrate,validateDataset } from "../scoring/calibration.mjs";

const rubric={"0":"None","1":"Limited","2":"Partial","3":"Mostly complete","4":"Complete"};
const dataset=()=>({consentToProvider:true,cases:Array.from({length:50},(_,i)=>({id:String(i),question:"Explain arrays",answer:"An array supports indexed access.",rubric,humanScore:2,languageGroup:i<3?"small":"main"}))});
test("requires permission, at least 50 valid human-scored cases, and unique IDs",()=>{
  assert.throws(()=>validateDataset({...dataset(),consentToProvider:false}));
  const short=dataset();short.cases.pop();assert.throws(()=>validateDataset(short));
  const duplicate=dataset();duplicate.cases[1].id=duplicate.cases[0].id;assert.throws(()=>validateDataset(duplicate));
  assert.equal(validateDataset(dataset()).cases.length,50);
});
test("reports agreement, repeatability, and suppresses small subgroups",async()=>{
  let calls=0;const scoreCase=async()=>{calls++;return{first:{score:2},second:{score:2}}};
  const result=await calibrate(dataset(),{scoreCase,model:"test",runs:5});
  assert.equal(calls,250);assert.equal(result.providerCallsPerCase,10);
  assert.equal(result.overall.withinHalfPointPercent,100);assert.equal(result.overall.stableWithinHalfPointPercent,100);
  assert.equal(result.overall.meanAbsoluteError,0);assert.deepEqual(result.byLanguage.small,{suppressed:true});assert.equal(result.calibrated,false);
});
test("tracks failures and inconsistent scores without exposing sample answers",async()=>{
  let calls=0;const scoreCase=async()=>{calls++;if(calls===1)throw Error("provider error");return {first:{score:1},second:{score:3}}};
  const result=await calibrate(dataset(),{scoreCase,model:"test",runs:1});
  assert.equal(result.overall.failedOrInsufficient,1);
  assert.equal(result.overall.stableWithinHalfPointPercent,0);
  assert.equal(JSON.stringify(result).includes("indexed access"),false);
});
