import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { scoreAnswerWithOpenAI, PROMPT_VERSION } from "./openai.mjs";

const isScore=x=>typeof x==="number"&&x>=0&&x<=4&&Number.isInteger(x*2);
export function validateDataset(dataset){
  if(!dataset||dataset.consentToProvider!==true||!Array.isArray(dataset.cases)||dataset.cases.length<50)throw Error("Dataset must contain at least 50 cases and explicit consentToProvider: true.");
  const ids=new Set();
  for(const c of dataset.cases){
    if(!c||typeof c.id!=="string"||!c.id.trim()||ids.has(c.id))throw Error("Case IDs must be unique and nonempty.");
    ids.add(c.id);
    if(typeof c.question!=="string"||!c.question.trim()||typeof c.answer!=="string"||!c.answer.trim()||c.answer.length>12000||!isScore(c.humanScore)||!c.rubric||["0","1","2","3","4"].some(k=>typeof c.rubric[k]!=="string"||!c.rubric[k].trim()))throw Error("Every case needs a question, answer, human score 0–4 in half points, and five rubric anchors.");
    if(c.languageGroup!==undefined&&(typeof c.languageGroup!=="string"||c.languageGroup.length>50))throw Error("Language group must be a short label.");
  }
  return dataset;
}
const pct=(n,d)=>d?Math.round(n/d*1000)/10:null;
function summary(cases){
  const scored=cases.filter(x=>x.complete);
  return {cases:cases.length,scored:scored.length,failedOrInsufficient:cases.length-scored.length,
    withinHalfPointPercent:pct(scored.filter(x=>x.agrees).length,scored.length),
    stableWithinHalfPointPercent:pct(scored.filter(x=>x.stable).length,scored.length),
    meanAbsoluteError:scored.length?Math.round(scored.reduce((a,x)=>a+x.error,0)/scored.length*1000)/1000:null};
}
export async function calibrate(dataset,{scoreCase,model,runs=5}={}){
  validateDataset(dataset);
  if(typeof scoreCase!=="function"||typeof model!=="string"||!model.trim()||!Number.isInteger(runs)||runs<1||runs>10)throw Error("A scorer, model, and 1–10 repeated runs are required.");
  const results=[];
  for(const c of dataset.cases){
    const scores=[];let complete=true;
    for(let i=0;i<runs;i++){
      try{const result=await scoreCase({question:c.question,rubric:c.rubric,answer:c.answer});for(const s of [result.first?.score,result.second?.score]){if(!isScore(s))complete=false;else scores.push(s)}}catch{complete=false}
    }
    complete=complete&&scores.length===runs*2;
    const mean=complete?scores.reduce((a,b)=>a+b,0)/scores.length:null;
    results.push({complete,agrees:complete&&Math.abs(mean-c.humanScore)<=0.5,stable:complete&&Math.max(...scores)-Math.min(...scores)<=0.5,error:complete?Math.abs(mean-c.humanScore):null,group:c.languageGroup||"unspecified",length:c.answer.trim().split(/\s+/).length<40?"under_40_words":"40_or_more_words"});
  }
  const groups=(key)=>Object.fromEntries([...new Set(results.map(x=>x[key]))].sort().map(group=>{const subset=results.filter(x=>x[key]===group);return[group,subset.length<5?{suppressed:true}:summary(subset)]}));
  const hash=createHash("sha256").update(JSON.stringify(dataset.cases)).digest("hex");
  return {model,promptVersion:PROMPT_VERSION,datasetHash:hash,runsPerCase:runs,providerCallsPerCase:runs*2,overall:summary(results),byLanguage:groups("group"),byAnswerLength:groups("length"),calibrated:false,note:"Descriptive evaluation only. Human review and documented acceptance thresholds are required before any deployment decision."};
}

async function main(){
  const path=process.argv[2];
  if(!path||!process.env.OPENAI_API_KEY||!process.env.OPENAI_SCORING_MODEL){console.error("Usage: OPENAI_API_KEY and OPENAI_SCORING_MODEL must be configured, then npm run calibrate -- /path/to/consented-cases.json");process.exitCode=1;return}
  const data=JSON.parse(await readFile(path,"utf8"));
  const result=await calibrate(data,{model:process.env.OPENAI_SCORING_MODEL,scoreCase:sample=>scoreAnswerWithOpenAI({...sample,apiKey:process.env.OPENAI_API_KEY,model:process.env.OPENAI_SCORING_MODEL})});
  process.stdout.write(JSON.stringify(result,null,2)+"\n");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(error=>{console.error("Calibration failed: "+error.message);process.exitCode=1});
