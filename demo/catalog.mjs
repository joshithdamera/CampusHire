// Fictional companies and original practice questions for demonstration only.
// These are not verified job descriptions or company interview questions.
const catalog=[
["demo-quality","Harbor Software","QA Engineer Intern",[
["testdesign","Test design","technical_fundamentals","Describe how you would test a login form.","What test cases would you add for password reset?",["valid","invalid","boundary","expected"]],
["defects","Defect reporting","technical_fundamentals","What details make a bug report reproducible?","How would you investigate an intermittent failure?",["steps","expected","actual","environment"]],
["automation","Test automation","coding_problem_solving","When would you automate a regression test?","How would you make a flaky test more reliable?",["repeat","stable","wait","isolate"]]]],
["demo-data","Northstar Analytics","Data Analyst Intern",[
["sql","SQL querying","technical_fundamentals","How would you find duplicate customer records using SQL?","Explain when you would use a left join.",["group","count","join","null"]],
["analysis","Data analysis","coding_problem_solving","How would you investigate a sudden drop in sales?","How would you check whether a metric has changed meaningfully?",["segment","compare","trend","baseline"]],
["quality","Data quality","technical_fundamentals","What checks would you run before using a new dataset?","How would you handle missing values?",["missing","duplicate","validate","outlier"]]]],
["demo-consult","Maple Consulting","Business Consultant Intern",[
["structure","Problem structuring","coding_problem_solving","How would you structure an investigation into falling profit?","What information would you request before making a recommendation?",["revenue","cost","hypothesis","data"]],
["stakeholder","Stakeholder communication","communication","How would you explain an uncertain finding to a client?","How would you handle conflicting stakeholder requests?",["evidence","uncertainty","clarify","priority"]],
["recommend","Recommendations","behavioral","How would you compare two possible business recommendations?","Describe how you would communicate a trade-off.",["cost","benefit","risk","trade"]]]],
["demo-business","Cedar Retail","Business Analyst Intern",[
["requirements","Requirements analysis","technical_fundamentals","How would you gather requirements for an order-tracking feature?","How would you resolve an ambiguous requirement?",["stakeholder","clarify","scope","acceptance"]],
["process","Process mapping","coding_problem_solving","How would you map and improve a delayed approval process?","How would you identify a bottleneck in a workflow?",["steps","measure","bottleneck","improve"]],
["communication","Business communication","communication","How would you explain a technical requirement to a nontechnical team?","What would you include in a stakeholder update?",["audience","clear","example","next"]]]],
["demo-web","Orchid Digital","Frontend Developer Intern",[
["web","HTML and accessibility","technical_fundamentals","How would you make a form accessible by keyboard?","Why are labels important in a web form?",["label","keyboard","focus","screen reader"]],
["javascript","JavaScript fundamentals","coding_problem_solving","How would you handle loading and error states when fetching data?","Explain how you would update a list after user input.",["async","error","state","update"]],
["testing","Frontend testing","technical_fundamentals","How would you test a responsive navigation menu?","What would you check when a page works on desktop but fails on mobile?",["viewport","keyboard","browser","test"]]]],
["demo-backend","Bluebird Systems","Backend Developer Intern",[
["api","API design","technical_fundamentals","How would you design an endpoint to create an order?","How should an API handle invalid input?",["validate","status","request","response"]],
["database","Database fundamentals","technical_fundamentals","When would you use a database transaction?","How would you investigate a slow database query?",["atomic","rollback","index","query"]],
["debug","Debugging","coding_problem_solving","How would you investigate an intermittent server error?","How would you narrow down the cause of a timeout?",["logs","reproduce","metrics","isolate"]]]],
["demo-support","Pine Cloud","Technical Support Intern",[
["troubleshooting","Troubleshooting","technical_fundamentals","How would you investigate a user unable to access an application?","What information would you collect before escalating an issue?",["reproduce","logs","environment","steps"]],
["customer","Customer communication","communication","How would you update a user while an issue is being investigated?","How would you explain a workaround clearly?",["impact","status","next","clear"]],
["prioritize","Issue prioritisation","behavioral","How would you prioritise several simultaneous support tickets?","When would you escalate a support issue?",["impact","urgency","escalate","users"]]]],
["demo-product","Summit Products","Product Analyst Intern",[
["metrics","Product metrics","technical_fundamentals","How would you measure adoption of a new feature?","Which metrics would you check after a change in onboarding?",["users","baseline","retention","conversion"]],
["experiments","Experiment design","coding_problem_solving","How would you assess whether a feature change improved onboarding?","What could make an A/B test result misleading?",["control","random","sample","metric"]],
["insights","Communicating insights","communication","How would you present a product finding with limited evidence?","How would you explain a trade-off between two metrics?",["evidence","uncertainty","trade","recommend"]]]],
["demo-security","Atlas Security","Security Analyst Intern",[
["security","Security fundamentals","technical_fundamentals","Why is least privilege useful for an application?","How would you reduce the risk of exposed credentials?",["access","permission","secret","rotate"]],
["incident","Incident response","coding_problem_solving","What steps would you take after noticing suspicious login activity?","What evidence would you preserve during an incident?",["contain","logs","report","investigate"]],
["risk","Risk communication","communication","How would you explain a security risk to a nontechnical colleague?","What details should a security finding include?",["impact","likelihood","evidence","mitigation"]]]],
["demo-operations","River Logistics","Operations Analyst Intern",[
["metrics","Operations metrics","technical_fundamentals","How would you measure delivery delays?","What data would you collect to monitor an operational process?",["time","baseline","rate","segment"]],
["analysis","Root-cause analysis","coding_problem_solving","How would you investigate a rise in late deliveries?","How would you test a possible cause of a process delay?",["data","compare","cause","test"]],
["improvement","Process improvement","behavioral","How would you prioritise two possible workflow improvements?","How would you check whether an operational change helped?",["impact","effort","measure","baseline"]]]]
];

export const demoPacks=catalog.map(([id,company,role,topics])=>({
  id,company,role,level:"intern",source:"Fictional demonstration role; not a verified job description",retrievedAt:"2026-12-07",reviewedAt:null,approved:true,demo:true,needsAdminReview:true,
  uncertainties:["Synthetic demonstration content. Company, JD evidence, role expectations, and questions are fictional and require human review before real use."],
  skills:topics.map(([skillId,name,category],i)=>({id:skillId,name,category,weight:i===0?5:4,typical_depth:"working",explicit:false,jd_evidence:"Demonstration only; no source job description.",prerequisites:[],minutes:30,resources:[]})),
  questions:topics.flatMap(([skillId,,category,q1,q2,words],i)=>[q1,q2].map((prompt,j)=>({id:"q"+(i*2+j+1),skillId,category,prompt,points:words.map(word=>[word])})))
}));
