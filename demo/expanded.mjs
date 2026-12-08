// Synthetic practice material. These are not human-approved rubrics or company questions.
const extraQuestions=[
  {id:"q7",skillId:"arrays",prompt:"How would you choose between an array and a linked list for a collection with frequent insertions and indexed lookups?",points:[["index","random access"],["insert","insertion"],["array","contiguous"],["list","node","pointer"]]},
  {id:"q8",skillId:"complexity",prompt:"When searching for a value in a sorted array, explain binary search and its time complexity.",points:[["sorted"],["mid","middle"],["half","divide"],["log"]]},
  {id:"q9",skillId:"coding",prompt:"Explain how you would find whether any character appears more than once in a string, including the time complexity.",points:[["hash","map","set","count"],["iterate","scan","pass"],["o(n)","linear"],["empty","edge","boundary"]]},
  {id:"q10",skillId:"debugging",prompt:"A program produces incorrect output only for very large numbers. How would you investigate and test it?",points:[["overflow","integer"],["boundary","edge","large"],["reproduce","test","input"],["log","isolate","compare"]]},
  {id:"q11",skillId:"communication",prompt:"Explain to a teammate how you would investigate a slow API, using a clear sequence of steps.",points:[["first","start","begin"],["measure","profile","logs"],["then","next","after"],["result","confirm","test"]]},
  {id:"q12",skillId:"communication",prompt:"Explain a technical trade-off to a nontechnical stakeholder using a brief example and a clear recommendation.",points:[["example","instance"],["trade","benefit","cost"],["because","reason"],["recommend","suggest","choose"]]}
];
const anchors={
  "0":"No relevant answer or only unrelated content.",
  "1":"Mentions a relevant idea but does not explain it or includes a major error.",
  "2":"Explains part of the relevant approach but misses important elements.",
  "3":"Explains a mostly correct approach with relevant reasoning and minor omissions.",
  "4":"Explains a correct, complete approach with relevant reasoning and limitations or examples."
};
export function expandedDemoPacks(seed,demoPacks){
  return [seed,...demoPacks].map(original=>{
    const questions=[...original.questions,...(original.id===seed.id?extraQuestions:[])].map(q=>({
      ...structuredClone(q),
      answer_guide:"Review the response for relevant reasoning and factual correctness. Suggested concepts to consider (not a complete model answer): "+q.points.map(group=>group.join(" / ")).join("; ")+".",
      rubric_anchors:{...anchors},
      review_status:"synthetic_unreviewed"
    }));
    return {...structuredClone(original),id:original.id+"-expanded-v2",role:original.role,version:"demo-expanded-v2",supersedes:original.id,approved:true,demo:true,reviewedAt:null,needsAdminReview:true,
      source:"Synthetic demonstration content; no verified job description",
      skills:original.skills.map(skill=>({...structuredClone(skill),explicit:false,jd_evidence:"Synthetic demonstration only; no verified job description."})),
      uncertainties:["Synthetic demo; questions, suggested concepts and generic rubric anchors require human review before real use. Keyword matching is not a reliable scoring method."],questions};
  });
}
