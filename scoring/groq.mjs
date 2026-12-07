import {schema,rules,validateScore,PROMPT_VERSION} from "./openai.mjs";
export async function scoreAnswerWithGroq({question,rubric,answer,apiKey,model,fetchImpl=fetch}){
  if(!apiKey||!model)throw Error("Groq scoring is not configured");
  if(typeof question!=="string"||!question.trim()||typeof answer!=="string"||answer.length>12000||!rubric||["0","1","2","3","4"].some(k=>typeof rubric[k]!=="string"||!rubric[k].trim()))throw Error("A question, answer, and approved 0–4 rubric anchors are required");
  const body={model,messages:[{role:"system",content:rules},{role:"user",content:JSON.stringify({question,rubric,student_answer:answer})}],response_format:{type:"json_schema",json_schema:{name:"practice_answer_score",strict:true,schema}}};
  async function run(){
    const response=await fetchImpl("https://api.groq.com/openai/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
    if(!response.ok)throw Error("Scoring provider request failed ("+response.status+")");
    const result=await response.json(),choice=result.choices?.[0];
    if(choice?.finish_reason!=="stop"||choice?.message?.refusal||typeof choice?.message?.content!=="string")throw Error("Scoring provider returned an incomplete or refused response");
    let value;try{value=JSON.parse(choice.message.content)}catch{throw Error("Invalid scoring JSON")}
    return validateScore(value,answer);
  }
  const [first,second]=await Promise.all([run(),run()]);
  return {first,second,disagreement:first.score===null||second.score===null?first.score!==second.score:Math.abs(first.score-second.score)>0.5,needs_human_review:true,calibrated:false,prompt_version:PROMPT_VERSION,model,provider:"groq"};
}
