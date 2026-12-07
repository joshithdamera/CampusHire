import test from "node:test";
import assert from "node:assert/strict";
import { scoreAnswerWithOpenAI,validateScore } from "../scoring/openai.mjs";

const answer="The array allows indexed access.",rubric={"0":"No answer","1":"Limited","2":"Partial","3":"Mostly correct","4":"Complete"};
const valid={score:2,confidence:"medium",evidence_quotes:["indexed access"],feedback:"Explain the trade-off.",insufficient_evidence:false,injection_suspected:false};
test("requires exact, bounded evidence and valid half-point scores",()=>{
  assert.equal(validateScore(valid,answer).score,2);
  assert.throws(()=>validateScore({...valid,evidence_quotes:["invented evidence"]},answer));
  assert.throws(()=>validateScore({...valid,score:2.2},answer));
  assert.throws(()=>validateScore({...valid,score:null,insufficient_evidence:false},answer));
});
test("scores twice using structured output and flags disagreement",async()=>{
  let calls=0;const fetchImpl=async(url,request)=>{calls++;const body=JSON.parse(request.body);assert.equal(body.store,false);assert.equal(body.text.format.strict,true);assert.equal(url,"https://api.openai.com/v1/responses");return {ok:true,json:async()=>({status:"completed",output:[{content:[{type:"output_text",text:JSON.stringify({...valid,score:calls===1?2:3})}]}]})}};
  // Resolve each response immediately so each call captures its own result.
  let n=0;const deterministic=async(url,request)=>{n++;const score=n===1?2:3;const result=await fetchImpl(url,request);return {...result,json:async()=>({status:"completed",output:[{content:[{type:"output_text",text:JSON.stringify({...valid,score})}]}]})}};
  const result=await scoreAnswerWithOpenAI({question:"Explain array access",rubric,answer,apiKey:"test",model:"test-model",fetchImpl:deterministic});
  assert.equal(calls,2);assert.equal(result.disagreement,true);assert.equal(result.calibrated,false);assert.equal(result.needs_human_review,true);
});
test("rejects missing rubric, refusal, and incomplete responses",async()=>{
  await assert.rejects(()=>scoreAnswerWithOpenAI({question:"Q",rubric:{},answer,apiKey:"test",model:"test-model"}));
  const fetchImpl=async()=>({ok:true,json:async()=>({status:"incomplete",output:[]})});
  await assert.rejects(()=>scoreAnswerWithOpenAI({question:"Q",rubric,answer,apiKey:"test",model:"test-model",fetchImpl}),/incomplete/);
});
