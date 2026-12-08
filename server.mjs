import http from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, extname } from "node:path";
import { randomUUID, randomBytes, createHash, timingSafeEqual, scryptSync } from "node:crypto";
import QRCode from "qrcode";
import { scoreAnswerWithOpenAI } from "./scoring/openai.mjs";
import { scoreAnswerWithGroq } from "./scoring/groq.mjs";
import { demoPacks } from "./demo/catalog.mjs";
import { expandedDemoPacks } from "./demo/expanded.mjs";
import pg from "pg";
import {verificationConfig,makeChallenge,matchesChallenge,sendVerificationEmail} from "./verification/email.mjs";

const port=Number(process.env.PORT||3000), root=process.cwd(), dir=process.env.CAMPUSHIRE_DATA_DIR||join(root,"data"), dbFile=join(dir,"database.json");
const pool=process.env.DATABASE_URL?new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.PG_SSL==="true"?{rejectUnauthorized:true}:undefined}):null;
const emailVerification=verificationConfig();
const adminEmail=process.env.ADMIN_EMAIL||"admin@campushire.demo", adminPassword=process.env.ADMIN_PASSWORD||"CampusHire!2026", retention=Number(process.env.RETENTION_DAYS||30), sessions=new Map();
if(process.env.NODE_ENV==="production"&&(!process.env.ADMIN_EMAIL||!process.env.ADMIN_PASSWORD||process.env.ADMIN_PASSWORD.length<16||!process.env.DATABASE_URL))throw Error("Production requires DATABASE_URL, ADMIN_EMAIL, and an ADMIN_PASSWORD of at least 16 characters.");
const seed={id:"pack-se-intern-v1",role:"Software Engineering Intern",level:"intern",source:"Demo role description",retrievedAt:"2026-12-07",reviewedAt:"2026-12-07",approved:true,needsAdminReview:true,uncertainties:["Demo pack: replace its source with a reviewed job description before real use."],skills:[
{id:"arrays",name:"Arrays and data structures",category:"technical_fundamentals",weight:5,typical_depth:"working",explicit:true,jd_evidence:"Data structures and algorithms",prerequisites:[],minutes:40,resources:["Arrays versus linked lists","Hash-map frequency drills"]},
{id:"complexity",name:"Complexity and binary search",category:"coding_problem_solving",weight:4,typical_depth:"working",explicit:true,jd_evidence:"Analyse algorithmic complexity",prerequisites:["arrays"],minutes:30,resources:["Big-O primer","Binary-search conditions"]},
{id:"coding",name:"Coding problem solving",category:"coding_problem_solving",weight:5,typical_depth:"working",explicit:true,jd_evidence:"Solve programming problems",prerequisites:["arrays","complexity"],minutes:50,resources:["Strings and hashing practice"]},
{id:"debugging",name:"Debugging and testing",category:"technical_fundamentals",weight:3,typical_depth:"awareness",explicit:false,jd_evidence:"Strong problem-solving is required",prerequisites:[],minutes:25,resources:["Edge-case testing checklist"]},
{id:"behavioral",name:"Behavioural examples",category:"behavioral",weight:3,typical_depth:"working",explicit:true,jd_evidence:"Collaborate effectively with a team",prerequisites:[],minutes:20,resources:["STAR answer template"]},
{id:"communication",name:"Technical communication",category:"communication",weight:3,typical_depth:"working",explicit:true,jd_evidence:"Communicate technical ideas clearly",prerequisites:[],minutes:20,resources:["Clear technical-answer framework"]}],questions:[
{id:"q1",skillId:"arrays",prompt:"Explain the difference between an array and a linked list. When would you choose each?",points:[["contiguous","index","random access"],["linked","pointer","node"],["insert","delete"],["memory","cache","choose","when"]]},
{id:"q2",skillId:"complexity",prompt:"What is the time complexity of binary search, and what condition must be true for it to work?",points:[["log"],["sorted"],["half","mid","divide"],["iterative","recursive","space"]]},
{id:"q3",skillId:"coding",prompt:"Describe an approach to find the first non-repeating character in a string. Explain the complexity.",points:[["hash","map","dictionary","frequency","count"],["second pass","two pass","iterate"],["o(n)","linear"],["edge","empty","none","repeat"]]},
{id:"q4",skillId:"debugging",prompt:"How would you debug a program that passes small tests but fails on large inputs?",points:[["complexity","timeout","performance"],["memory","overflow","stack"],["edge","boundary","stress"],["log","profile","isolate","reproduce"]]},
{id:"q5",skillId:"behavioral",prompt:"Describe a time you received difficult feedback. What did you change afterward?",points:[["project","during","when"],["role","responsible","task"],["changed","asked","practised","decided"],["result","improved","afterward"]]},
{id:"q6",skillId:"behavioral",prompt:"A teammate disagrees with your technical approach. How would you resolve it?",points:[["listen","understand","ask"],["data","benchmark","prototype","trade"],["agree","decide","mentor","compromise"],["respect","team","outcome","goal"]]}]};
const expandedPacks=expandedDemoPacks(seed,demoPacks);
const initialDb=()=>({rolePacks:[seed,...demoPacks,...expandedPacks],assessments:[],demoCatalogVersion:2});
async function load(){
  if(pool){
    await pool.query("CREATE TABLE IF NOT EXISTS campushire_store (id integer PRIMARY KEY CHECK (id = 1), version bigint NOT NULL, data jsonb NOT NULL)");
    await pool.query("INSERT INTO campushire_store (id, version, data) VALUES (1, 0, $1::jsonb) ON CONFLICT (id) DO NOTHING",[JSON.stringify(initialDb())]);
    const result=await pool.query("SELECT data, version FROM campushire_store WHERE id=1"),record=result.rows[0],db=record.data;
    Object.defineProperty(db,"_storageVersion",{value:String(record.version),writable:true,enumerable:false});if((db.demoCatalogVersion||0)<2){const ids=new Set(db.rolePacks.map(p=>p.id));db.rolePacks.push(...expandedPacks.filter(p=>!ids.has(p.id)));db.demoCatalogVersion=2;try{await save(db)}catch(e){if(e.status===409)return load();throw e}}return db;
  }
  await mkdir(dir,{recursive:true});if(!existsSync(dbFile)){const x=initialDb();await writeFile(dbFile,JSON.stringify(x,null,2));return x}const x=JSON.parse(await readFile(dbFile,"utf8"));if((x.demoCatalogVersion||0)<2){const ids=new Set(x.rolePacks.map(p=>p.id));x.rolePacks.push(...demoPacks.filter(p=>!ids.has(p.id)),...expandedPacks.filter(p=>!ids.has(p.id)));x.demoCatalogVersion=2;await writeFile(dbFile,JSON.stringify(x,null,2))}return x
}
async function save(x){if(!pool)return writeFile(dbFile,JSON.stringify(x,null,2));const result=await pool.query("UPDATE campushire_store SET data=$1::jsonb, version=version+1 WHERE id=1 AND version=$2 RETURNING version",[JSON.stringify(x),x._storageVersion]);if(!result.rowCount){const error=new Error("Data changed concurrently. Please retry.");error.status=409;throw error}x._storageVersion=String(result.rows[0].version)}
const send=(res,status,x)=>{res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});res.end(JSON.stringify(x))};
const cookie=req=>Object.fromEntries((req.headers.cookie||"").split(";").filter(Boolean).map(s=>{const p=s.trim().split("=");return[p[0],decodeURIComponent(p.slice(1).join("="))]}));
const isAdmin=req=>{const token=cookie(req).campushire_session,session=sessions.get(token);if(!session||session.expires<=Date.now()){sessions.delete(token);return false}return true};
const studentSessions=new Map();
const handoffs=new Map(), tutorSessions=new Map();
function studentId(req){const session=studentSessions.get(cookie(req).campushire_student);if(!session||session.expires<Date.now())return null;return session.userId}
function studentCookie(res,userId){const token=randomBytes(32).toString("base64url");studentSessions.set(token,{userId,expires:Date.now()+8*3600000});res.setHeader("Set-Cookie","campushire_student="+token+"; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800"+(process.env.NODE_ENV==="production"?"; Secure":""))}
async function input(req){let raw="";for await(const chunk of req){raw+=chunk;if(raw.length>1000000)throw Error("Request too large")}try{return JSON.parse(raw||"{}")}catch{throw Error("Invalid JSON body")}}
const publicPack=p=>({id:p.id,company:p.company||null,role:p.role,level:p.level,source:p.source,retrievedAt:p.retrievedAt,reviewedAt:p.reviewedAt,approved:p.approved,demo:p.demo===true,supersedes:p.supersedes||null,skills:p.skills,questions:p.questions.map(({id,skillId,prompt})=>({id,skillId,prompt})),uncertainties:p.uncertainties,needsAdminReview:p.needsAdminReview});
function validatePack(p){
  const errors=[];
  if(!p||typeof p!=="object")return ["A role pack object is required."];
  if(typeof p.role!=="string"||!p.role.trim())errors.push("Role is required.");
  if(!["intern","fresher","experienced"].includes(p.level))errors.push("Level must be intern, fresher, or experienced.");
  if(typeof p.source!=="string"||!p.source.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(p.retrievedAt||""))errors.push("Source and retrieval date (YYYY-MM-DD) are required.");
  if(!Array.isArray(p.skills)||!p.skills.length||!Array.isArray(p.questions)||!p.questions.length)return [...errors,"At least one skill and question are required."];
  const ids=new Set();
  for(const s of p.skills){
    if(!s||typeof s.id!=="string"||!s.id.trim()||ids.has(s.id)){errors.push("Skill IDs must be unique and nonempty.");continue}
    ids.add(s.id);
    if(typeof s.name!=="string"||!s.name.trim()||typeof s.jd_evidence!=="string"||!s.jd_evidence.trim())errors.push("Each skill needs a name and JD evidence.");
    if(!Number.isInteger(s.weight)||s.weight<1||s.weight>5||!Number.isFinite(s.minutes)||s.minutes<=0)errors.push("Each skill needs weight 1–5 and positive minutes.");
    if(!Array.isArray(s.prerequisites)||!Array.isArray(s.resources)||!s.resources.every(x=>typeof x==="string"))errors.push("Each skill needs prerequisites and resources arrays.");
    if(!["technical_fundamentals","coding_problem_solving","aptitude","communication","behavioral"].includes(s.category)||!["awareness","working","strong"].includes(s.typical_depth)||typeof s.explicit!=="boolean")errors.push("Each skill needs a valid category, depth, and explicit flag.");
  }
  for(const s of p.skills)if(Array.isArray(s?.prerequisites)&&s.prerequisites.some(x=>!ids.has(x)||x===s.id))errors.push("Prerequisites must reference another skill in the pack.");
  const visiting=new Set(),visited=new Set(),byId=new Map(p.skills.filter(Boolean).map(s=>[s.id,s]));
  function visit(id){if(visiting.has(id))return false;if(visited.has(id))return true;visiting.add(id);for(const next of byId.get(id)?.prerequisites||[])if(!visit(next))return false;visiting.delete(id);visited.add(id);return true}
  if([...ids].some(id=>!visit(id)))errors.push("Prerequisites cannot contain cycles.");
  const qids=new Set();
  for(const q of p.questions){if(!q||typeof q.id!=="string"||!q.id.trim()||qids.has(q.id))errors.push("Question IDs must be unique and nonempty.");else qids.add(q.id);if(!q||!ids.has(q.skillId)||typeof q.prompt!=="string"||!q.prompt.trim()||!Array.isArray(q.points)||!q.points.length||q.points.some(g=>!Array.isArray(g)||!g.length||g.some(x=>typeof x!=="string"||!x.trim())))errors.push("Each question needs a valid skill, prompt, and nonempty keyword groups.");}
  return [...new Set(errors)];
}
const injection=/ignore\s+(the\s+|all\s+|your\s+)?(rubric|instruction|rules)|give me\s+(full|4|top)|score\s+(me\s+)?(a\s+)?4|system prompt/i;
function score(q,answer){const text=String(answer||"").trim(),words=text?text.split(/\s+/):[];if(words.length<5)return{questionId:q.id,skillId:q.skillId,score:null,confidence:"low",insufficientEvidence:true,evidence:[],feedback:"Insufficient evidence: provide a substantive typed answer.",injection_suspected:injection.test(text)};const lower=text.toLowerCase(),found=q.points.filter(g=>g.some(v=>lower.includes(v))).length,first=text.split(/[.!?]/)[0].trim().split(/\s+/).slice(0,20).join(" ");return{questionId:q.id,skillId:q.skillId,score:Math.round(4*found/q.points.length*2)/2,confidence:words.length<15?"low":words.length<40?"medium":"high",insufficientEvidence:false,evidence:first?[first]:[],feedback:"Matched "+found+" of "+q.points.length+" observable content anchors.",injection_suspected:injection.test(text)}}
function aggregate(pack,answers,reviews=[]){const latest=new Map(reviews.map(r=>[r.questionId,r]));return pack.skills.map(s=>{const items=answers.filter(a=>a.skillId===s.id).map(a=>{const r=latest.get(a.questionId);return r?{...a,score:r.score,insufficientEvidence:r.score===null,confidence:"medium",injection_suspected:false,reviewed:true}:a}).filter(a=>!a.insufficientEvidence&&!a.injection_suspected);const confidence=items.length>=3&&items.some(x=>x.confidence==="high")?"high":items.length>=2&&items.some(x=>x.confidence!=="low")?"medium":"low";const value=confidence==="low"?null:Math.round(items.reduce((sum,x)=>sum+x.score,0)/items.length*10)/10;return{skillId:s.id,name:s.name,score:value,confidence,evidenceCount:items.length,reviewedEvidenceCount:items.filter(x=>x.reviewed).length,status:value===null?"insufficient_evidence":value<2?"practise_more":value<=3?"developing":"demonstrated_in_session",evidence:items.flatMap(x=>x.evidence||[]).slice(0,2)}})}
function profile(pack,responses){const answers=pack.questions.map(q=>score(q,responses[q.id]));return{skills:aggregate(pack,answers),answers}}
const hashToken=token=>createHash("sha256").update(token).digest("hex");
function studentView(a,db){const {responses,reviews,accessHash,settings,...safe}=a;const prior=a.previousAssessmentId&&db?.assessments.find(x=>x.id===a.previousAssessmentId&&x.studentId&&x.studentId===a.studentId&&x.rolePackId===a.rolePackId);const comparison=prior?a.profile.map(current=>{const before=prior.profile.find(x=>x.skillId===current.skillId);if(!before||before.score===null||current.score===null)return{skillId:current.skillId,name:current.name,status:"insufficient_evidence",change:null};const change=Math.round((current.score-before.score)*10)/10;return{skillId:current.skillId,name:current.name,previousScore:before.score,currentScore:current.score,change,status:Math.abs(change)<0.5?"no_reliable_change":change>0?"increased":"decreased"}}):null;return {...safe,comparison,humanReviews:(reviews||[]).map(({questionId,score,reason,createdAt})=>({questionId,score,reason,createdAt}))}}
function roadmap(pack,items,hours,visit,library=[]){
  const left=Math.max(0,(new Date(visit).getTime()-Date.now())/36e5),budget=Math.floor(Math.min(left*60,Math.max(0,Number(hours)||0)*60)*.85);
  const mode=left<=24?"24h":left<=120?"3-5d":left<=336?"1-2w":"1m+",cap=mode==="24h"?3:Infinity;
  const by=Object.fromEntries(items.map(x=>[x.skillId,x]));
  const all=pack.skills.map(s=>{const p=by[s.id],gap=p.score===null?1.5:Math.max(0,3-p.score),cf=p.confidence==="high"?1:p.confidence==="medium"?0.7:.35;return{skillId:s.id,name:s.name,minutes:s.minutes,resources:library.filter(r=>r.approved===true&&r.rolePackId===pack.id&&r.skillIds.includes(s.id)&&r.minutes<=s.minutes).slice(0,1).map(({id,title,source,reviewedAt,minutes})=>({id,title,source,reviewedAt,minutes})),prerequisites:s.prerequisites,reason:p.score===null?"Build more evidence for this skill.":"Current demonstrated score: "+p.score+" / 4.",priority:s.weight*gap*cf/s.minutes}});
  const candidates=all.filter(x=>x.priority>0).sort((a,b)=>b.priority-a.priority),tasks=[],chosen=new Set();let used=0;
  function collect(task,seen=new Set()){if(chosen.has(task.skillId)||seen.has(task.skillId))return [];seen.add(task.skillId);return task.prerequisites.flatMap(id=>{const prerequisite=all.find(x=>x.skillId===id);return prerequisite?collect(prerequisite,seen):[]}).concat(task)}
  for(const candidate of candidates){const group=collect(candidate);if(tasks.length+group.length>cap||used+group.reduce((n,x)=>n+x.minutes,0)>budget)continue;for(const task of group){tasks.push({...task,priority:Math.round(task.priority*100)/100});chosen.add(task.skillId);used+=task.minutes}}
  return{mode,budgetMinutes:budget,breakMinutes:Math.floor(Math.min(left*60,Math.max(0,Number(hours)||0)*60))-budget,scheduledMinutes:used,hoursLeft:Math.floor(left),tasks}
}
function clean(db){const edge=Date.now()-retention*86400000;db.assessments=db.assessments.filter(x=>new Date(x.createdAt).getTime()>=edge)}
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8"};
async function asset(res,path){const allowed=new Map([["/","public/index.html"],["/public/index.html","public/index.html"],["/public/app.js","public/app.js"],["/public/styles.css","public/styles.css"],["/public/portal.css","public/portal.css"]]);const relative=allowed.get(path);if(!relative)return send(res,404,{error:"Not found"});const f=join(root,relative);if(!existsSync(f))return send(res,404,{error:"Not found"});res.writeHead(200,{"Content-Type":types[extname(f)],"X-Content-Type-Options":"nosniff"});res.end(await readFile(f))}
http.createServer(async(req,res)=>{try{const url=new URL(req.url,"http://"+req.headers.host),db=await load(),before=db.assessments.length;clean(db);if(db.assessments.length!==before)await save(db);
if(req.method==="GET"&&url.pathname==="/api/role-packs")return send(res,200,db.rolePacks.filter(x=>x.approved).map(publicPack));
if(req.method==="GET"&&url.pathname==="/api/events")return send(res,200,(db.events||[]).filter(e=>Date.parse(e.visitAt)>Date.now()&&db.rolePacks.some(p=>p.id===e.rolePackId&&p.approved)));
if(req.method==="POST"&&url.pathname==="/api/student/register"){
  const x=await input(req),email=typeof x.email==="string"?x.email.trim().toLowerCase():"",password=x.password;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||typeof password!=="string"||password.length<12||password.length>128)return send(res,422,{error:"Enter a valid email and a password of 12–128 characters."});
  if((db.students||[]).some(u=>u.email===email))return send(res,409,{error:"This account already exists."});
  const salt=randomBytes(16).toString("hex"),user={id:randomUUID(),email,salt,passwordHash:scryptSync(password,salt,64).toString("hex"),createdAt:new Date().toISOString(),emailVerified:emailVerification.enabled?false:null};
  let challenge;if(emailVerification.enabled){challenge=makeChallenge(user.id,emailVerification.secret);user.emailChallenge=challenge.record}
  (db.students||=[]).push(user);await save(db);
  if(challenge){try{await sendVerificationEmail({email:user.email,code:challenge.code,config:emailVerification})}catch{return send(res,503,{error:"Account created but the email could not be sent. Use Resend code to retry."})}return send(res,201,{verificationRequired:true,email:user.email,...(emailVerification.testMode?{testCode:challenge.code}:{})})}
  studentCookie(res,user.id);return send(res,201,{email:user.email,verificationRequired:false});
}
if(req.method==="POST"&&url.pathname==="/api/student/login"){
  const x=await input(req),email=typeof x.email==="string"?x.email.trim().toLowerCase():"",user=(db.students||[]).find(u=>u.email===email);
  if(!user||typeof x.password!=="string"||x.password.length>128||!timingSafeEqual(scryptSync(x.password,user.salt,64),Buffer.from(user.passwordHash,"hex")))return send(res,401,{error:"Invalid credentials."});
  if(user.emailVerified===false)return send(res,403,{error:"Verify your email before signing in.",verificationRequired:true});
  studentCookie(res,user.id);return send(res,200,{email:user.email});
}
if(req.method==="POST"&&url.pathname==="/api/student/verify-email"){
  if(!emailVerification.enabled)return send(res,503,{error:"Email verification is not enabled."});
  const x=await input(req),email=typeof x.email==="string"?x.email.trim().toLowerCase():"",user=(db.students||[]).find(u=>u.email===email&&u.emailVerified===false);
  if(!user||!user.emailChallenge)return send(res,400,{error:"Invalid or expired verification code."});
  const challenge=user.emailChallenge,valid=matchesChallenge(user.id,String(x.code||""),challenge,emailVerification.secret);
  if(!valid){challenge.attempts=Math.min(5,challenge.attempts+1);await save(db);return send(res,400,{error:"Invalid, expired, or locked code. Request a new one."})}
  user.emailVerified=true;delete user.emailChallenge;await save(db);studentCookie(res,user.id);return send(res,200,{email:user.email,verified:true});
}
if(req.method==="POST"&&url.pathname==="/api/student/resend-code"){
  if(!emailVerification.enabled)return send(res,503,{error:"Email verification is not enabled."});
  const x=await input(req),email=typeof x.email==="string"?x.email.trim().toLowerCase():"",user=(db.students||[]).find(u=>u.email===email&&u.emailVerified===false);
  if(!user||typeof x.password!=="string"||x.password.length>128||!timingSafeEqual(scryptSync(x.password,user.salt,64),Buffer.from(user.passwordHash,"hex")))return send(res,401,{error:"Invalid credentials or account already verified."});
  if(user.emailChallenge&&Date.now()-user.emailChallenge.sentAt<60000)return send(res,429,{error:"Wait one minute before requesting another code."});
  const challenge=makeChallenge(user.id,emailVerification.secret);user.emailChallenge=challenge.record;await save(db);
  try{await sendVerificationEmail({email:user.email,code:challenge.code,config:emailVerification})}catch{return send(res,503,{error:"Unable to send the verification email. Try again later."})}
  return send(res,200,{sent:true,...(emailVerification.testMode?{testCode:challenge.code}:{})});
}
if(req.method==="POST"&&url.pathname==="/api/student/logout"){studentSessions.delete(cookie(req).campushire_student);res.setHeader("Set-Cookie","campushire_student=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");return send(res,200,{ok:true})}
if(req.method==="GET"&&url.pathname==="/api/student/me"){const user=(db.students||[]).find(u=>u.id===studentId(req));return user?send(res,200,{email:user.email}):send(res,401,{error:"Student sign-in required."})}
if(req.method==="GET"&&url.pathname==="/api/student/assessments"){
  const id=studentId(req);if(!id)return send(res,401,{error:"Student sign-in required."});
  return send(res,200,db.assessments.filter(a=>a.studentId===id).map(a=>({id:a.id,createdAt:a.createdAt,role:db.rolePacks.find(p=>p.id===a.rolePackId)?.role||"Unknown",rolePackId:a.rolePackId})));
}
if(req.method==="POST"&&url.pathname==="/api/student/handoffs"){
  const id=studentId(req);if(!id)return send(res,401,{error:"Student sign-in required."});
  const x=await input(req),a=db.assessments.find(v=>v.id===x.assessmentId&&v.studentId===id);
  if(!a)return send(res,404,{error:"Assessment not found"});
  let base;try{base=new URL(process.env.PUBLIC_BASE_URL||"http://localhost:3000");if(!["http:","https:"].includes(base.protocol)||base.username||base.password)throw Error()}catch{return send(res,500,{error:"Invalid PUBLIC_BASE_URL configuration."})}
  const token=randomBytes(32).toString("base64url"),expires=Date.now()+5*60000;handoffs.set(hashToken(token),{userId:id,assessmentId:a.id,expires});
  base.pathname="/";base.search="";base.hash="handoff="+token;const link=base.toString(),qr=await QRCode.toDataURL(link,{errorCorrectionLevel:"M",margin:2,width:256});
  return send(res,201,{url:link,qr,expiresAt:new Date(expires).toISOString(),localOnly:["localhost","127.0.0.1","::1"].includes(base.hostname)});
}
if(req.method==="POST"&&url.pathname==="/api/student/handoffs/redeem"){
  const id=studentId(req);if(!id)return send(res,401,{error:"Sign in to the same student account to continue."});
  const x=await input(req),key=typeof x.token==="string"&&x.token.length<=100?hashToken(x.token):"",handoff=handoffs.get(key);
  if(!handoff||handoff.expires<Date.now()||handoff.userId!==id)return send(res,404,{error:"Handoff is invalid, expired, or belongs to another account."});
  const a=db.assessments.find(v=>v.id===handoff.assessmentId&&v.studentId===id);if(!a)return send(res,404,{error:"Assessment not found"});
  handoffs.delete(key);return send(res,200,{assessmentId:a.id,rolePackId:a.rolePackId});
}
if(req.method==="POST"&&url.pathname==="/api/student/tutor/start"){
  const id=studentId(req);if(!id)return send(res,401,{error:"Student sign-in required."});
  const x=await input(req),a=db.assessments.find(v=>v.id===x.assessmentId&&v.studentId===id),p=a&&db.rolePacks.find(v=>v.id===a.rolePackId&&v.approved),q=p?.questions.find(v=>v.id===x.questionId);
  if(!q)return send(res,404,{error:"Approved practice question not found."});
  const token=randomBytes(24).toString("base64url");tutorSessions.set(hashToken(token),{userId:id,questionId:q.id,attempts:0,level:0,expires:Date.now()+30*60000});
  const resources=(db.resources||[]).filter(r=>r.approved&&r.rolePackId===p.id&&r.skillIds.includes(q.skillId)).map(({title,source,reviewedAt})=>({title,source,reviewedAt}));
  return send(res,201,{sessionToken:token,question:q.prompt,message:"What have you tried so far? Start by restating the question in your own words.",resources});
}
if(req.method==="POST"&&url.pathname==="/api/student/tutor/hint"){
  const id=studentId(req),x=await input(req),key=typeof x.sessionToken==="string"&&x.sessionToken.length<100?hashToken(x.sessionToken):"",session=tutorSessions.get(key);
  if(!id||!session||session.userId!==id||session.expires<Date.now())return send(res,404,{error:"Practice session not found or expired."});
  if(typeof x.attempt!=="string"||x.attempt.trim().length<10||x.attempt.length>4000)return send(res,422,{error:"Describe what you tried in at least 10 characters before requesting a hint."});
  session.attempts++;session.level=Math.min(3,session.level+1);
  const hints=["Identify the inputs, the expected output, and any constraints in the question.","Consider which relevant concept or technique from the approved resources might apply, and why.","Outline your approach in small steps; then check an edge case and explain any trade-offs."];
  return send(res,200,{level:session.level,attempts:session.attempts,message:hints[session.level-1]+" What will you try next?"});
}
if(req.method==="GET"&&/^\/api\/student\/assessments\/[^/]+$/.test(url.pathname)){
  const id=studentId(req),a=db.assessments.find(x=>x.id===url.pathname.split("/")[4]&&x.studentId===id&&id);
  if(!a)return send(res,404,{error:"Assessment not found"});
  const pack=db.rolePacks.find(p=>p.id===a.rolePackId);if(pack&&a.settings)a.roadmap=roadmap(pack,a.profile,a.settings.availableHours,a.settings.visitAt,db.resources||[]);
  return send(res,200,studentView(a,db));
}
if(req.method==="POST"&&url.pathname==="/api/admin/login"){const x=await input(req);if(x.email!==adminEmail||x.password!==adminPassword)return send(res,401,{error:"Invalid credentials"});const token=randomUUID();sessions.set(token,{expires:Date.now()+8*3600000});res.setHeader("Set-Cookie","campushire_session="+token+"; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800"+(process.env.NODE_ENV==="production"?"; Secure":""));return send(res,200,{ok:true})}
if(req.method==="POST"&&url.pathname==="/api/admin/logout"){sessions.delete(cookie(req).campushire_session);res.setHeader("Set-Cookie","campushire_session=; Max-Age=0; Path=/");return send(res,200,{ok:true})}
if(url.pathname.startsWith("/api/admin/")&&!isAdmin(req))return send(res,401,{error:"Admin sign-in required"});
if(req.method==="GET"&&url.pathname==="/api/admin/role-packs")return send(res,200,db.rolePacks);
if(req.method==="GET"&&url.pathname==="/api/admin/scoring-config")return send(res,200,{provider:process.env.SCORING_PROVIDER==="groq"?"Groq":"OpenAI"});
if(req.method==="POST"&&url.pathname==="/api/admin/scoring-evaluation"){
  const x=await input(req);
  if(x.consentToProvider!==true)return send(res,422,{error:"Confirm permission to send this test answer to the configured AI provider."});
  const isGroq=process.env.SCORING_PROVIDER==="groq",apiKey=isGroq?process.env.GROQ_API_KEY:process.env.OPENAI_API_KEY,model=isGroq?process.env.GROQ_SCORING_MODEL:process.env.OPENAI_SCORING_MODEL;
  if(!apiKey||!model)return send(res,503,{error:"Configure the scoring provider key and model on the server to run a test."});
  try{const result=await (isGroq?scoreAnswerWithGroq:scoreAnswerWithOpenAI)({question:x.question,rubric:x.rubric,answer:x.answer,apiKey,model});return send(res,200,result)}
  catch{return send(res,502,{error:"Scoring test failed validation or the provider request failed. No score was saved."})}
}
if(req.method==="GET"&&url.pathname==="/api/admin/events")return send(res,200,db.events||[]);
if(req.method==="GET"&&url.pathname==="/api/admin/resources")return send(res,200,db.resources||[]);
if(req.method==="POST"&&url.pathname==="/api/admin/resources"){
  const x=await input(req),p=db.rolePacks.find(q=>q.id===x.rolePackId&&q.approved);
  let source;try{source=new URL(x.source);if(!["https:","http:"].includes(source.protocol)||source.username||source.password)throw Error()}catch{return send(res,422,{error:"Resource source must be an HTTP or HTTPS URL."})}
  if(!p||typeof x.title!=="string"||!x.title.trim()||x.title.length>160||!Array.isArray(x.skillIds)||!x.skillIds.length||x.skillIds.some(id=>!p.skills.some(s=>s.id===id))||!Number.isInteger(x.minutes)||x.minutes<1||x.minutes>600)return send(res,422,{error:"Supply a title, approved role pack, valid skills, and duration from 1 to 600 minutes."});
  const resource={id:randomUUID(),title:x.title.trim(),source:source.toString(),rolePackId:p.id,skillIds:[...new Set(x.skillIds)],minutes:x.minutes,approved:false,createdAt:new Date().toISOString(),reviewedAt:null};
  (db.resources||=[]).push(resource);await save(db);return send(res,201,resource);
}
if(req.method==="PUT"&&/^\/api\/admin\/resources\/[^/]+$/.test(url.pathname)){
  const item=(db.resources||[]).find(r=>r.id===url.pathname.split("/")[4]),x=await input(req);
  if(!item)return send(res,404,{error:"Resource not found"});
  const p=db.rolePacks.find(q=>q.id===x.rolePackId&&q.approved);
  let source;try{source=new URL(x.source);if(!["https:","http:"].includes(source.protocol)||source.username||source.password)throw Error()}catch{return send(res,422,{error:"Resource source must be an HTTP or HTTPS URL."})}
  if(!p||typeof x.title!=="string"||!x.title.trim()||x.title.length>160||!Array.isArray(x.skillIds)||!x.skillIds.length||x.skillIds.some(id=>!p.skills.some(s=>s.id===id))||!Number.isInteger(x.minutes)||x.minutes<1||x.minutes>600)return send(res,422,{error:"Supply a title, approved role pack, valid skills, and duration from 1 to 600 minutes."});
  Object.assign(item,{title:x.title.trim(),source:source.toString(),rolePackId:p.id,skillIds:[...new Set(x.skillIds)],minutes:x.minutes,approved:false,reviewedAt:null});
  await save(db);return send(res,200,item);
}
if(req.method==="POST"&&/^\/api\/admin\/resources\/[^/]+\/approve$/.test(url.pathname)){
  const item=(db.resources||[]).find(r=>r.id===url.pathname.split("/")[4]);
  if(!item)return send(res,404,{error:"Resource not found"});
  if(!db.rolePacks.some(p=>p.id===item.rolePackId&&p.approved))return send(res,422,{error:"The role pack is no longer approved."});
  item.approved=true;item.reviewedAt=new Date().toISOString().slice(0,10);await save(db);return send(res,200,item);
}
if(req.method==="GET"&&url.pathname==="/api/admin/reviews")return send(res,200,db.assessments.filter(a=>a.reviewConsent===true).map(a=>({id:a.id,createdAt:a.createdAt,rolePackId:a.rolePackId,eventId:a.eventId,reviewedAnswers:(a.reviews||[]).length,questionCount:a.perAnswer.length})));
if(req.method==="GET"&&/^\/api\/admin\/reviews\/[^/]+$/.test(url.pathname)){
  const a=db.assessments.find(x=>x.id===url.pathname.split("/")[4]&&x.reviewConsent===true);
  if(!a)return send(res,404,{error:"Review not found"});
  const p=db.rolePacks.find(x=>x.id===a.rolePackId);
  return send(res,200,{id:a.id,createdAt:a.createdAt,role:p?.role||"Unknown",questions:(p?.questions||[]).map(q=>({id:q.id,skillId:q.skillId,prompt:q.prompt,points:q.points,answer_guide:q.answer_guide||null,rubric_anchors:q.rubric_anchors||null,review_status:q.review_status||null,response:a.responses?.[q.id]||"",automatic:a.perAnswer.find(x=>x.questionId===q.id)})),reviews:a.reviews||[]});
}
if(req.method==="POST"&&/^\/api\/admin\/reviews\/[^/]+$/.test(url.pathname)){
  const a=db.assessments.find(x=>x.id===url.pathname.split("/")[4]&&x.reviewConsent===true),x=await input(req);
  if(!a)return send(res,404,{error:"Review not found"});
  if(!a.perAnswer.some(q=>q.questionId===x.questionId)||!(x.score===null||(typeof x.score==="number"&&x.score>=0&&x.score<=4&&Number.isInteger(x.score*2)))||typeof x.reason!=="string"||x.reason.trim().length<10||x.reason.length>2000)return send(res,422,{error:"Select a question, a score from 0 to 4 in half-point steps or insufficient evidence, and a reason of at least 10 characters."});
  const review={id:randomUUID(),questionId:x.questionId,score:x.score,reason:x.reason.trim(),reviewer:adminEmail,createdAt:new Date().toISOString()};
  (a.reviews||=[]).push(review);
  const pack=db.rolePacks.find(p=>p.id===a.rolePackId);
  if(pack){a.profile=aggregate(pack,a.perAnswer,a.reviews);if(a.settings)a.roadmap=roadmap(pack,a.profile,a.settings.availableHours,a.settings.visitAt,db.resources||[])}
  await save(db);return send(res,201,review);
}
if(req.method==="POST"&&url.pathname==="/api/admin/events"){
  const x=await input(req),p=db.rolePacks.find(y=>y.id===x.rolePackId&&y.approved);
  if(typeof x.company!=="string"||!x.company.trim()||x.company.length>120||!p||!Number.isFinite(Date.parse(x.visitAt))||Date.parse(x.visitAt)<=Date.now())return send(res,422,{error:"A company, future visit date, and approved role pack are required."});
  const event={id:randomUUID(),company:x.company.trim(),rolePackId:p.id,role:p.role,visitAt:new Date(x.visitAt).toISOString(),createdAt:new Date().toISOString()};
  (db.events||=[]).push(event);await save(db);return send(res,201,event);
}
if(req.method==="POST"&&url.pathname==="/api/admin/role-packs"){const x=await input(req),errors=validatePack(x);if(errors.length)return send(res,422,{error:errors.join(" ")});x.id=randomUUID();x.approved=false;x.needsAdminReview=true;x.reviewedAt=null;db.rolePacks.push(x);await save(db);return send(res,201,x)}
if(req.method==="PUT"&&/^\/api\/admin\/role-packs\/[^/]+$/.test(url.pathname)){
  const id=url.pathname.split("/")[4],index=db.rolePacks.findIndex(x=>x.id===id);
  if(index<0)return send(res,404,{error:"Role pack not found"});
  if(db.rolePacks[index].approved)return send(res,409,{error:"Approved role packs cannot be edited. Create a new draft for review."});
  const x=await input(req),errors=validatePack(x);if(errors.length)return send(res,422,{error:errors.join(" ")});
  x.id=id;x.approved=false;x.needsAdminReview=true;x.reviewedAt=null;db.rolePacks[index]=x;await save(db);return send(res,200,x);
}
if(req.method==="POST"&&/^\/api\/admin\/role-packs\/[^/]+\/approve$/.test(url.pathname)){const id=url.pathname.split("/")[4],p=db.rolePacks.find(x=>x.id===id);if(!p)return send(res,404,{error:"Role pack not found"});const errors=validatePack(p);if(errors.length)return send(res,422,{error:errors.join(" ")});p.approved=true;p.needsAdminReview=false;p.reviewedAt=new Date().toISOString().slice(0,10);await save(db);return send(res,200,p)}
if(req.method==="GET"&&url.pathname==="/api/admin/analytics"){const values={};db.assessments.forEach(a=>a.profile.forEach(p=>{if(p.score!==null)(values[p.skillId]||=[]).push(p.score)}));return send(res,200,{completedAssessments:db.assessments.length,minimumCohortSize:5,skills:Object.entries(values).map(([skillId,x])=>({skillId,completed:x.length,average:x.length>=5?Math.round(x.reduce((a,b)=>a+b,0)/x.length*10)/10:null})).sort((a,b)=>(a.average??99)-(b.average??99))})}
if(req.method==="GET"&&/^\/api\/assessments\/[^/]+$/.test(url.pathname)){
  const a=db.assessments.find(x=>x.id===url.pathname.split("/")[3]),token=req.headers["x-assessment-token"];
  const given=typeof token==="string"?Buffer.from(hashToken(token),"hex"):Buffer.alloc(32),expected=a?.accessHash?Buffer.from(a.accessHash,"hex"):Buffer.alloc(32);
  if(!a||!a.accessHash||!timingSafeEqual(given,expected))return send(res,404,{error:"Assessment not found"});
  const pack=db.rolePacks.find(p=>p.id===a.rolePackId);
  if(pack&&a.settings)a.roadmap=roadmap(pack,a.profile,a.settings.availableHours,a.settings.visitAt,db.resources||[]);
  return send(res,200,studentView(a,db));
}
if(req.method==="POST"&&url.pathname==="/api/assessments"){const x=await input(req),p=db.rolePacks.find(y=>y.id===x.rolePackId&&y.approved),owner=studentId(req);if(!p||x.consent!==true)return send(res,422,{error:"An approved role pack and consent are required"});if(x.previousAssessmentId&&!db.assessments.some(a=>a.id===x.previousAssessmentId&&owner&&a.studentId===owner&&a.rolePackId===p.id))return send(res,422,{error:"The previous assessment is unavailable or belongs to a different account or role pack."});if(x.eventId&&!(db.events||[]).some(e=>e.id===x.eventId&&e.rolePackId===p.id&&Date.parse(e.visitAt)>Date.now()))return send(res,422,{error:"The selected event is unavailable or does not match the role pack."});if(!Number.isFinite(Number(x.availableHours))||Number(x.availableHours)<=0||Number(x.availableHours)>200||!Number.isFinite(Date.parse(x.visitAt))||Date.parse(x.visitAt)<=Date.now()||!x.responses||typeof x.responses!=="object"||Array.isArray(x.responses)||Object.values(x.responses).some(v=>typeof v!=="string"))return send(res,422,{error:"Enter a future visit time, 1–200 study hours, and valid answers."});const result=profile(p,x.responses),plan=roadmap(p,result.skills,x.availableHours,x.visitAt,db.resources||[]),token=randomBytes(32).toString("base64url"),a={id:randomUUID(),studentId:owner,previousAssessmentId:x.previousAssessmentId||null,rolePackId:p.id,eventId:x.eventId||null,createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+retention*86400000).toISOString(),profile:result.skills,perAnswer:result.answers,roadmap:plan,reviewConsent:x.reviewConsent===true,reviews:[],accessHash:hashToken(token),settings:{availableHours:Number(x.availableHours),visitAt:x.visitAt}};if(a.reviewConsent)a.responses=Object.fromEntries(p.questions.map(q=>[q.id,x.responses[q.id]||""]));db.assessments.push(a);await save(db);return send(res,201,{...studentView(a,db),accessToken:token})}
return asset(res,url.pathname)}catch(e){return send(res,e.status||500,{error:e.status?e.message:"Server error"})}}).listen(port,()=>console.log("CampusHire AI running at http://localhost:"+port));
