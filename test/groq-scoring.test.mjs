import test from "node:test";
import assert from "node:assert/strict";
import {scoreAnswerWithGroq} from "../scoring/groq.mjs";
const rubric={"0":"None","1":"Limited","2":"Partial","3":"Mostly complete","4":"Complete"};
const sample={score:2,confidence:"medium",evidence_quotes:["indexed access"],feedback:"Explain the trade-off.",insufficient_evidence:false,injection_suspected:false};
test("Groq adapter requests strict structured output and validates two scores",async()=>{
  let calls=0;
  const fetchImpl=async(url,options)=>{calls++;assert.equal(url,"https://api.groq.com/openai/v1/chat/completions");const body=JSON.parse(options.body);assert.equal(body.response_format.json_schema.strict,true);return{ok:true,json:async()=>({choices:[{finish_reason:"stop",message:{content:JSON.stringify(sample)}}]})}};
  const x=await scoreAnswerWithGroq({question:"Explain array access",rubric,answer:"Arrays support indexed access.",apiKey:"test",model:"test",fetchImpl});
  assert.equal(calls,2);assert.equal(x.provider,"groq");assert.equal(x.calibrated,false);assert.equal(x.disagreement,false);
});
test("Groq adapter rejects fabricated evidence",async()=>{
  const fetchImpl=async()=>({ok:true,json:async()=>({choices:[{finish_reason:"stop",message:{content:JSON.stringify({...sample,evidence_quotes:["invented"]})}}]})});
  await assert.rejects(()=>scoreAnswerWithGroq({question:"Q",rubric,answer:"A real answer",apiKey:"test",model:"test",fetchImpl}),/evidence/);
});
