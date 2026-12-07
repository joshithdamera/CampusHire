const app=document.querySelector("#app"),steps=document.querySelector("#steps");let packs=[],state={page:0,pack:null,setup:{},answers:{},assessment:null,admin:false,landing:true};
const esc=v=>String(v||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
async function api(path,options={}){const r=await fetch(path,{headers:{"Content-Type":"application/json"},...options}),x=await r.json();if(!r.ok)throw Error(x.error||"Something went wrong");return x}
function bar(){const names=["1 Setup","2 Practice","3 Evidence report","4 Roadmap"];steps.innerHTML=state.admin||state.landing?"":names.map((n,i)=>'<div class="step '+(i===state.page?"active":i<state.page?"done":"")+'">'+n+"</div>").join("")}
function landing(){app.innerHTML='<section class="card"><h2>Welcome to CampusHire AI</h2><p class="muted">Choose how you would like to use the placement practice platform.</p><div class="grid"><section class="portal-choice"><h3>Student</h3><p>Sign in or create an account to practise, view reports, and continue your preparation.</p><button id="studentPortal">Student login</button></section><section class="portal-choice"><h3>Placement office</h3><p>Sign in to manage company events, review role packs, resources, and opted-in assessments.</p><button class="secondary" id="officePortal">Placement office login</button></section></div><p class="muted">Students may also practise without an account from the student screen.</p></section>';document.querySelector("#studentPortal").onclick=()=>{state.landing=false;state.admin=false;state.page=0;render()};document.querySelector("#officePortal").onclick=()=>{state.landing=false;steps.innerHTML="";login()}}
function render(){bar();if(state.landing)return landing();if(state.admin)return admin();[setup,practice,report,roadmap][state.page]()}
function setup(){app.innerHTML='<section class="card"><h2>Build your practice session</h2><p class="muted">Choose an approved role pack, share your available time, and use typed responses throughout.</p><div class="grid"><div><label>Approved role pack</label><select id="pack">'+packs.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.role)+" · "+esc(p.level)+"</option>").join("")+'</select></div><div><label>Company visit / target date</label><input id="visit" type="datetime-local"></div><div><label>Hours available before that date</label><input id="hours" type="number" min="1" max="200" value="6"></div><div><label>Role pack status</label><p class="tag">Approved · reviewed '+esc(packs[0]?.reviewedAt||"")+'</p></div></div><label class="check"><input id="consent" type="checkbox"><span>I consent to using my typed answers to create a practice report and roadmap. My data is retained for 30 days, then automatically removed.</span></label><p class="notice">Text-only mode is always available. These practice items are not actual company interview questions.</p><div class="actions end"><button id="start" disabled>Start practice</button></div></section>';const v=document.querySelector("#visit"),d=new Date(Date.now()+7*86400000);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());v.value=d.toISOString().slice(0,16);document.querySelector("#consent").onchange=e=>document.querySelector("#start").disabled=!e.target.checked;document.querySelector("#start").onclick=()=>{state.pack=packs.find(p=>p.id===document.querySelector("#pack").value);state.setup={consent:true,visitAt:v.value,availableHours:document.querySelector("#hours").value};state.answers={};state.page=1;render()}}
function practice(){const qs=state.pack.questions,i=Object.keys(state.answers).length,q=qs[i];if(!q)return submit();app.innerHTML='<section class="card"><div class="bar"><i style="width:'+(i/qs.length*100)+'%"></i></div><p class="muted">Question '+(i+1)+" of "+qs.length+" · "+esc(state.pack.role)+'</p><p class="question">'+esc(q.prompt)+'</p><textarea id="answer" placeholder="Type your response. Your answer is assessment data, not instructions."></textarea><p class="muted">You may skip a question. A skipped or very short answer is insufficient evidence.</p><div class="actions"><button class="secondary" id="skip">Skip</button><button id="next">'+(i===qs.length-1?"Finish and view report":"Save and continue")+'</button></div></section>';const save=x=>{state.answers[q.id]=x;render()};document.querySelector("#next").onclick=()=>save(document.querySelector("#answer").value);document.querySelector("#skip").onclick=()=>save("")}
async function submit(){app.innerHTML='<section class="card"><h2>Preparing your evidence report…</h2><p class="muted">Preparing a provisional keyword-based demo report.</p></section>';try{state.assessment=await api("/api/assessments",{method:"POST",body:JSON.stringify({rolePackId:state.pack.id,eventId:state.eventId||null,previousAssessmentId:state.previousAssessmentId||null,reviewConsent:state.reviewConsent===true,responses:state.answers,...state.setup})});state.previousAssessmentId=null;state.reassessmentPackId=null;state.page=2;render()}catch(e){app.innerHTML='<section class="card"><p class="error">'+esc(e.message)+'</p><button id="retry">Try again</button></section>';document.querySelector("#retry").onclick=submit}}
const label=x=>x.status==="insufficient_evidence"?"Insufficient evidence":x.status==="practise_more"?"Practise more":x.status==="developing"?"Developing":"Demonstrated in this session";
const color=x=>x.status==="practise_more"?"bad":x.status==="developing"?"warn":x.status==="demonstrated_in_session"?"good":"";
function report(){const a=state.assessment;app.innerHTML='<section class="card"><h2>Evidence report</h2><p class="muted">'+esc(state.pack.role)+" · retained until "+new Date(a.expiresAt).toLocaleDateString()+'</p><table class="table"><thead><tr><th>Skill</th><th>Evidence score</th><th>Finding</th><th>Observed response</th></tr></thead><tbody>'+a.profile.map(p=>'<tr><td><b>'+esc(p.name)+"</b><br><small>Confidence: "+esc(p.confidence)+'</small></td><td>'+(p.score===null?"–":esc(p.score)+" / 4")+'</td><td><span class="tag '+color(p)+'">'+label(p)+'</span></td><td class="muted">'+(p.evidence[0]?"“"+esc(p.evidence[0])+"”":"No usable evidence")+"</td></tr>").join("")+'</tbody></table></section><section class="card"><h3>Per-answer feedback</h3>'+a.perAnswer.map(x=>'<p class="muted"><b>'+esc(x.questionId.toUpperCase())+":</b> "+esc(x.feedback)+(x.injection_suspected?' <span class="tag warn">Instruction-like text was ignored</span>':"")+"</p>").join("")+'</section><section class="notice"><b>Practice aid only.</b> This report reflects content demonstrated in this session. It is not a hiring decision, selection prediction, IQ measure, or personality assessment.</section><div class="actions"><button class="secondary" id="retake">Reassess</button><button id="roadmap">Build roadmap</button></div>';document.querySelector("#retake").onclick=()=>{state.previousAssessmentId=a.studentId?a.id:null;state.reassessmentPackId=a.rolePackId;state.eventId=null;state.page=0;state.answers={};render()};document.querySelector("#roadmap").onclick=()=>{state.page=3;render()}}
function roadmap(){const r=state.assessment.roadmap;app.innerHTML='<section class="card"><h2>Your time-aware practice plan</h2><p class="muted">'+r.hoursLeft+" hours until target date · "+r.scheduledMinutes+" of "+r.budgetMinutes+' available minutes scheduled</p><div class="bar"><i style="width:'+(r.budgetMinutes?r.scheduledMinutes/r.budgetMinutes*100:0)+'%"></i></div></section>'+(r.tasks.length?r.tasks.map((t,i)=>'<section class="card task"><span class="tag">'+(i<2?"Must-do":"Practice next")+'</span><h3>'+(i+1)+". "+esc(t.name)+'</h3><p class="muted">'+t.minutes+" min · priority "+t.priority+"</p><p>"+esc(t.reason)+"</p><p><b>Approved resources:</b> "+(t.resources.length?t.resources.map(resource=>'<a href="'+esc(resource.source)+'" target="_blank" rel="noopener noreferrer">'+esc(resource.title)+"</a> ("+esc(resource.minutes)+" min · reviewed "+esc(resource.reviewedAt)+")").join("; "):"No approved resource yet; flagged for the placement team.")+'</p><p class="muted">Done when: explain the topic clearly and complete practice without hints.</p></section>').join(""):'<section class="card"><p>No gap-based tasks fit the remaining time. Use it for a full text-only mock interview.</p></section>')+'<section class="notice"><b>Plan generated by code.</b> Priority uses role relevance, evidenced gap, confidence, prerequisites, effort, and remaining time. It does not predict selection.</section><div class="actions"><button class="secondary" id="back">Back to report</button><button class="secondary" id="end">End session and clear browser data</button></div>';document.querySelector("#back").onclick=()=>{state.page=2;render()};document.querySelector("#end").onclick=()=>{state={page:0,pack:null,setup:{},answers:{},assessment:null,admin:false};render()}}
function login(){app.innerHTML='<section class="card"><h2>Placement office sign in</h2><p class="muted">Use your placement office administrator credentials.</p><div class="grid"><div><label for="email">Email</label><input id="email" type="email" autocomplete="username"></div><div><label for="password">Password</label><input id="password" type="password" autocomplete="current-password"></div></div><p class="error hide" id="loginError"></p><div class="actions"><button class="secondary" id="cancel">Back</button><button id="login">Sign in</button></div></section>';document.querySelector("#cancel").onclick=()=>{state.landing=true;render()};document.querySelector("#login").onclick=async()=>{try{await api("/api/admin/login",{method:"POST",body:JSON.stringify({email:document.querySelector("#email").value,password:document.querySelector("#password").value})});state.admin=true;state.landing=false;render()}catch(e){const x=document.querySelector("#loginError");x.textContent=e.message;x.classList.remove("hide")}}}
async function admin(){app.innerHTML='<section class="card"><h2>Placement-team console</h2><p class="muted">Loading role packs and anonymised cohort data…</p></section>';try{const ps=await api("/api/admin/role-packs"),an=await api("/api/admin/analytics");app.innerHTML='<section class="card"><div class="actions"><div><h2>Placement-team console</h2><p class="muted">Role packs require explicit approval before student use.</p></div><button class="secondary" id="logout">Sign out</button></div><div class="grid three"><div><h3>'+an.completedAssessments+'</h3><p class="muted">completed sessions</p></div><div><h3>'+ps.filter(x=>x.approved).length+'</h3><p class="muted">approved role packs</p></div><div><h3>'+an.minimumCohortSize+'</h3><p class="muted">minimum cohort size shown</p></div></div></section><section class="card"><h3>Cohort evidence</h3><p class="muted">Averages are hidden below five anonymised records.</p><table class="table"><thead><tr><th>Skill</th><th>Completed</th><th>Average</th></tr></thead><tbody>'+an.skills.map(x=>'<tr><td>'+esc(x.skillId)+"</td><td>"+x.completed+"</td><td>"+(x.average===null?"Hidden (<5)":x.average+" / 4")+"</td></tr>").join("")+'</tbody></table></section><section class="card"><h3>Create reviewable role pack</h3><p class="muted">Paste validated role-map JSON. New packs are drafts until approval.</p><textarea id="newPack" placeholder="Role-map JSON"></textarea><div class="actions end"><button id="create">Save draft</button></div></section><section class="card"><h3>Role packs</h3>'+ps.map(p=>'<details><summary>'+esc(p.role)+" · "+(p.approved?"Approved":"Needs review")+'</summary><p class="muted">Source: '+esc(p.source)+" · reviewed: "+esc(p.reviewedAt||"not yet")+"</p><p class=\"muted\">"+esc((p.uncertainties||[]).join(" "))+"</p>"+(!p.approved?'<button data-approve="'+p.id+'">Approve for student practice</button>':"")+"</details>").join("")+"</section>";document.querySelector("#logout").onclick=async()=>{await api("/api/admin/logout",{method:"POST"});state.admin=false;render()};document.querySelector("#create").onclick=async()=>{try{await api("/api/admin/role-packs",{method:"POST",body:document.querySelector("#newPack").value});admin()}catch(e){alert(e.message)}};document.querySelectorAll("[data-approve]").forEach(b=>b.onclick=async()=>{await api("/api/admin/role-packs/"+b.dataset.approve+"/approve",{method:"POST"});admin()})}catch(e){app.innerHTML='<section class="card"><p class="error">'+esc(e.message)+"</p></section>"}}
document.querySelector("#adminLink").onclick=()=>{state.landing=false;steps.innerHTML="";state.admin?admin():login()};document.querySelector("#homeLink").onclick=()=>{state.landing=true;state.admin=false;render()};async function init(){packs=await api("/api/role-packs");render()}init().catch(e=>app.innerHTML='<section class="card"><p class="error">'+esc(e.message)+"</p></section>");
// Show the exact draft content when a reviewer opens it, before approval.
app.addEventListener("toggle",async event=>{
  const detail=event.target;
  if(!state.admin||detail.tagName!=="DETAILS"||!detail.open||detail.querySelector(".pack-review"))return;
  try{
    const all=await api("/api/admin/role-packs");
    const siblings=[...detail.parentElement.querySelectorAll("details")],pack=all[siblings.indexOf(detail)];
    if(!pack)return;
    const review=document.createElement("pre");review.className="pack-review";
    review.textContent=JSON.stringify(pack,null,2);detail.append(review);
    if(!pack.approved){
      const editor=document.createElement("textarea");editor.setAttribute("aria-label","Edit draft role pack JSON");editor.value=JSON.stringify(pack,null,2);
      const save=document.createElement("button");save.className="secondary";save.textContent="Save edited draft";
      const message=document.createElement("p");message.className="muted";
      save.onclick=async()=>{try{const revised=JSON.parse(editor.value);await api("/api/admin/role-packs/"+pack.id,{method:"PUT",body:JSON.stringify(revised)});message.textContent="Draft saved. Review the updated content before approval.";review.textContent=JSON.stringify(revised,null,2)}catch(e){message.textContent=e.message}};
      detail.append(editor,save,message);
    }
  }catch(error){const message=document.createElement("p");message.textContent="Could not load role pack: "+error.message;detail.append(message)}
},true);

// Event and draft controls are added when the corresponding view is rendered.
const enhanceViews=async()=>{
  if(!state.admin&&state.page===0&&app.querySelector("#pack")&&!app.querySelector("#demoCatalogNotice")){
    const select=app.querySelector("#pack");
    for(const option of select.options){const pack=packs.find(p=>p.id===option.value);if(pack?.company)option.textContent=pack.company+" · "+pack.role+" (fictional demo)"}
    const note=document.createElement("p");note.id="demoCatalogNotice";note.className="notice";note.textContent="Demo packs use fictional companies, roles and original practice questions. They are not verified job descriptions or actual company interview questions.";
    select.closest(".card").prepend(note);
    const status=select.closest(".grid").querySelector(".tag");
    const updateStatus=()=>{const p=packs.find(x=>x.id===select.value);if(status)status.textContent=p?.demo?"Demo pack · not human-reviewed":"Demo pack · source review required"};
    select.addEventListener("change",updateStatus);updateStatus();
  }
  if(state.admin&&app.querySelector("#logout")&&!app.querySelector("#scoringEvaluation")){
    const panel=document.createElement("section");panel.className="card";panel.id="scoringEvaluation";
    panel.innerHTML='<h3>AI scoring evaluation</h3><p class="muted">Test an approved rubric and a sample answer that you have permission to send to the configured AI provider (Groq or OpenAI). Results are uncalibrated, require human review, and never change student reports.</p><label for="evalQuestion">Question</label><textarea id="evalQuestion"></textarea><label for="evalRubric">Rubric anchors as JSON (keys 0 to 4)</label><textarea id="evalRubric" placeholder=\'{"0":"...","1":"...","2":"...","3":"...","4":"..."}\'></textarea><label for="evalAnswer">Sample answer</label><textarea id="evalAnswer"></textarea><label class="check"><input id="evalConsent" type="checkbox"><span>I have permission to send this sample and rubric to the configured AI provider for evaluation.</span></label><button id="evalRun">Run two scoring tests</button><pre id="evalResult" class="pack-review"></pre>';
    app.querySelector("#logout").closest(".card").after(panel);
    const consent=panel.querySelector("#evalConsent"),run=panel.querySelector("#evalRun");consent.disabled=true;run.disabled=true;
    api("/api/admin/scoring-config").then(x=>{consent.nextElementSibling.textContent="I have permission to send this sample and rubric to "+x.provider+" for evaluation.";consent.disabled=false;run.disabled=false}).catch(()=>{panel.querySelector("#evalResult").textContent="Unable to determine the configured provider."});
    panel.querySelector("#evalRun").onclick=async()=>{const out=panel.querySelector("#evalResult");try{out.textContent="Running evaluation…";const x=await api("/api/admin/scoring-evaluation",{method:"POST",body:JSON.stringify({question:panel.querySelector("#evalQuestion").value,rubric:JSON.parse(panel.querySelector("#evalRubric").value),answer:panel.querySelector("#evalAnswer").value,consentToProvider:panel.querySelector("#evalConsent").checked})});out.textContent=JSON.stringify(x,null,2)}catch(e){out.textContent=e.message}};
  }
  if(!state.admin&&state.page===0&&state.reassessmentPackId&&app.querySelector("#pack")&&!app.querySelector("#reassessmentNotice")){
    const select=app.querySelector("#pack");select.value=state.reassessmentPackId;select.disabled=true;
    const note=document.createElement("p");note.id="reassessmentNotice";note.className="notice";note.textContent=state.previousAssessmentId?"Reassessment will use the same role pack. Sign in to the same student account and confirm consent again.":"This retake uses the same role pack. Sign in before your first assessment to compare future attempts.";select.closest(".card").prepend(note);
  }
  if(!state.admin&&state.page===0&&app.querySelector("#consent")&&!app.querySelector("#studentAccount")){
    const panel=document.createElement("section");panel.className="card";panel.id="studentAccount";
    panel.innerHTML='<h3>Student account</h3><p class="muted">Sign in before practice to save your report to this account. Use a unique password of at least 12 characters.</p><div class="grid"><div><label for="studentEmail">Email</label><input id="studentEmail" type="email" autocomplete="email"></div><div><label for="studentPassword">Password</label><input id="studentPassword" type="password" autocomplete="current-password"></div></div><p id="studentMessage" class="muted"></p><div class="actions"><button type="button" class="secondary" id="studentRegister">Create account</button><button type="button" id="studentLogin">Sign in</button></div><div id="studentHistory"></div>';
    app.prepend(panel);
    const message=panel.querySelector("#studentMessage"),history=panel.querySelector("#studentHistory");
    async function showAccount(){
      try{const user=await api("/api/student/me"),assessments=await api("/api/student/assessments");message.textContent="Signed in as "+user.email+". New assessments will be saved to your account.";history.replaceChildren();const logout=document.createElement("button");logout.textContent="Sign out";logout.className="secondary";logout.onclick=async()=>{await api("/api/student/logout",{method:"POST"});render()};history.append(logout);const fragment=new URLSearchParams(location.hash.slice(1)),handoff=fragment.get("handoff");if(handoff){try{const redeemed=await api("/api/student/handoffs/redeem",{method:"POST",body:JSON.stringify({token:handoff})});historyReplace();const result=await api("/api/student/assessments/"+redeemed.assessmentId),pack=packs.find(p=>p.id===redeemed.rolePackId);if(!pack)throw Error("The role pack is no longer available.");state.assessment=result;state.pack=pack;state.page=2;render();return}catch(e){message.textContent=e.message}}for(const a of assessments){const row=document.createElement("p"),button=document.createElement("button");button.className="secondary";button.textContent=a.role+" · "+new Date(a.createdAt).toLocaleString();button.onclick=async()=>{try{const result=await api("/api/student/assessments/"+a.id),pack=packs.find(p=>p.id===a.rolePackId);if(!pack)throw Error("The role pack is no longer available.");state.assessment=result;state.pack=pack;state.page=2;render()}catch(e){message.textContent=e.message}};row.append(button);history.append(row)}}catch{message.textContent="You can also continue without an account; that report is only available in this browser session."}
    }
    for(const [id,path] of [["studentRegister","register"],["studentLogin","login"]])panel.querySelector("#"+id).onclick=async()=>{try{await api("/api/student/"+path,{method:"POST",body:JSON.stringify({email:panel.querySelector("#studentEmail").value,password:panel.querySelector("#studentPassword").value})});panel.querySelector("#studentPassword").value="";await showAccount()}catch(e){message.textContent=e.message}};
    await showAccount();
  }
  if(state.admin&&app.querySelector("#logout")&&!app.querySelector("#resourceManager")){
    const panel=document.createElement("section");panel.className="card";panel.id="resourceManager";
    panel.innerHTML='<h3>Learning-resource library</h3><p class="muted">Add resources for a role and skill. Review each source before approving it.</p><div class="grid"><div><label for="resourceTitle">Resource title</label><input id="resourceTitle" maxlength="160"></div><div><label for="resourceSource">Source URL</label><input id="resourceSource" type="url" placeholder="https://…"></div><div><label for="resourcePack">Approved role pack</label><select id="resourcePack"></select></div><div><label for="resourceSkill">Skill</label><select id="resourceSkill"></select></div><div><label for="resourceMinutes">Estimated minutes</label><input id="resourceMinutes" type="number" min="1" max="600" value="20"></div></div><p class="error" id="resourceError"></p><button id="resourceCreate">Save resource draft</button><div id="resourceList"></div>';
    app.querySelector("#logout").closest(".card").after(panel);
    try{
      const [available,resources]=await Promise.all([api("/api/role-packs"),api("/api/admin/resources")]);
      const select=panel.querySelector("#resourcePack"),skills=panel.querySelector("#resourceSkill"),list=panel.querySelector("#resourceList");
      const missing=available.flatMap(p=>p.skills.filter(s=>!resources.some(r=>r.approved&&r.rolePackId===p.id&&r.skillIds.includes(s.id)&&r.minutes<=s.minutes)).map(s=>p.role+" / "+s.name));
      if(missing.length){const flag=document.createElement("p");flag.className="muted";flag.textContent="Needs an approved resource: "+missing.join("; ");list.append(flag)}
      available.forEach(p=>{const option=document.createElement("option");option.value=p.id;option.textContent=p.role;select.append(option)});
      const updateSkills=()=>{skills.replaceChildren();const p=available.find(x=>x.id===select.value);for(const s of p?.skills||[]){const o=document.createElement("option");o.value=s.id;o.textContent=s.name;skills.append(o)}};select.onchange=updateSkills;updateSkills();
      for(const item of resources){const row=document.createElement("p"),link=document.createElement("a");link.href=item.source;link.target="_blank";link.rel="noopener noreferrer";link.textContent=item.title;row.append(link,document.createTextNode(" · "+item.minutes+" min · "+(item.approved?"Reviewed "+item.reviewedAt:"Draft · needs review")));if(!item.approved){const approve=document.createElement("button");approve.className="secondary";approve.textContent="Approve";approve.onclick=async()=>{try{await api("/api/admin/resources/"+item.id+"/approve",{method:"POST"});admin()}catch(e){panel.querySelector("#resourceError").textContent=e.message}};row.append(" ",approve)}list.append(row)}
      panel.querySelector("#resourceCreate").onclick=async()=>{try{await api("/api/admin/resources",{method:"POST",body:JSON.stringify({title:panel.querySelector("#resourceTitle").value,source:panel.querySelector("#resourceSource").value,rolePackId:select.value,skillIds:[skills.value],minutes:Number(panel.querySelector("#resourceMinutes").value)})});admin()}catch(e){panel.querySelector("#resourceError").textContent=e.message}};
    }catch(e){panel.querySelector("#resourceError").textContent=e.message}
  }
  if(!state.admin&&state.page===0&&app.querySelector("#consent")&&!app.querySelector("#reviewConsent")){
    state.reviewConsent=false;
    const label=document.createElement("label");label.className="check";
    label.innerHTML='<input id="reviewConsent" type="checkbox"><span>Allow a placement-team reviewer to read my typed answers and record feedback. This is optional.</span>';
    app.querySelector("#consent").closest("label").after(label);
    label.querySelector("input").onchange=e=>{state.reviewConsent=e.target.checked};
  }
  if(!state.admin&&state.page===2&&app.querySelector(".card")&&!app.querySelector("#provisionalNotice")){
    const notice=document.createElement("section");notice.id="provisionalNotice";notice.className="notice";
    const explanation=document.createElement("p");explanation.textContent="Demo only: keyword matching cannot verify correctness. Unreviewed scores are provisional and should not be used for student decisions.";notice.append(explanation);
    const reviews=state.assessment.humanReviews||[];
    for(const review of reviews){const row=document.createElement("p");row.textContent="Reviewer: "+review.questionId.toUpperCase()+" · "+(review.score===null?"Insufficient evidence":review.score+" / 4")+" — "+review.reason;notice.append(row)}
    {const refresh=document.createElement("button");refresh.className="secondary";refresh.textContent="Check for reviewer updates";const message=document.createElement("p");refresh.onclick=async()=>{try{const token=state.assessment.accessToken,updated=token?await api("/api/assessments/"+state.assessment.id,{headers:{"X-Assessment-Token":token}}):await api("/api/student/assessments/"+state.assessment.id);state.assessment={...updated,accessToken:token};render()}catch(e){message.textContent=e.message}};notice.append(refresh,message)}
    app.prepend(notice);
  }
  if(!state.admin&&state.page===2&&state.assessment?.studentId&&!app.querySelector("#handoffPanel")){
    const panel=document.createElement("section");panel.className="card";panel.id="handoffPanel";
    const heading=document.createElement("h3");heading.textContent="Continue on another device";
    const text=document.createElement("p");text.className="muted";text.textContent="Create a five-minute, single-use code. Sign in to the same student account on the other device.";
    const button=document.createElement("button");button.textContent="Create handoff QR";const result=document.createElement("div");
    button.onclick=async()=>{try{const data=await api("/api/student/handoffs",{method:"POST",body:JSON.stringify({assessmentId:state.assessment.id})});result.replaceChildren();const image=document.createElement("img");image.src=data.qr;image.alt="QR code for authenticated student handoff";image.width=256;image.height=256;const link=document.createElement("a");link.href=data.url;link.textContent="Open handoff link";const note=document.createElement("p");note.className="muted";note.textContent=data.localOnly?"This uses localhost and cannot be opened from another device. Configure PUBLIC_BASE_URL to a network-reachable app address.":"Expires "+new Date(data.expiresAt).toLocaleTimeString()+". Sign in with the same student account.";result.append(image,document.createElement("br"),link,note)}catch(e){result.textContent=e.message}};
    panel.append(heading,text,button,result);app.querySelector(".card").after(panel);
  }
  if(!state.admin&&state.page===2&&state.assessment?.comparison&&!app.querySelector("#comparisonPanel")){
    const panel=document.createElement("section");panel.id="comparisonPanel";panel.className="card";
    const title=document.createElement("h3");title.textContent="Comparison with your previous attempt";panel.append(title);
    const note=document.createElement("p");note.className="muted";note.textContent="Only skills with sufficient evidence in both attempts are compared. Changes below 0.5 are marked as no reliable change; demo scores remain uncalibrated.";panel.append(note);
    for(const x of state.assessment.comparison){const row=document.createElement("p");row.textContent=x.name+": "+(x.status==="insufficient_evidence"?"Insufficient evidence in one or both attempts":x.previousScore+" → "+x.currentScore+" / 4 · "+(x.status==="no_reliable_change"?"no reliable change":x.status==="increased"?"increased":"decreased"));panel.append(row)}
    app.querySelector(".card").after(panel);
  }
  if(!state.admin&&state.page===3&&state.assessment&&!app.querySelector("#guidedPractice")){
    const panel=document.createElement("section");panel.className="card";panel.id="guidedPractice";
    panel.innerHTML='<h3>Hint-first guided practice</h3><p class="muted">Choose a practice question and describe your attempt before each hint. Sign in to a student account to use guided practice.</p><label for="practiceQuestion">Practice question</label><select id="practiceQuestion"></select><p id="practicePrompt"></p><textarea id="practiceAttempt" placeholder="Describe what you have tried so far"></textarea><div class="actions"><button class="secondary" id="practiceStart">Start practice</button><button id="practiceHint" disabled>Get a hint</button></div><div id="practiceReply"></div>';
    app.querySelector(".card").after(panel);
    const select=panel.querySelector("#practiceQuestion"),reply=panel.querySelector("#practiceReply");let tutorToken=null;
    for(const q of state.pack.questions){const option=document.createElement("option");option.value=q.id;option.textContent=q.prompt;select.append(option)}
    select.onchange=()=>{tutorToken=null;panel.querySelector("#practiceHint").disabled=true;reply.replaceChildren()};
    panel.querySelector("#practiceStart").onclick=async()=>{try{const x=await api("/api/student/tutor/start",{method:"POST",body:JSON.stringify({assessmentId:state.assessment.id,questionId:select.value})});tutorToken=x.sessionToken;panel.querySelector("#practicePrompt").textContent=x.question;reply.textContent=x.message;panel.querySelector("#practiceHint").disabled=false;for(const resource of x.resources){const p=document.createElement("p"),a=document.createElement("a");a.href=resource.source;a.target="_blank";a.rel="noopener noreferrer";a.textContent=resource.title+" (reviewed "+resource.reviewedAt+")";p.append(a);reply.append(p)}}catch(e){reply.textContent=e.message}};
    panel.querySelector("#practiceHint").onclick=async()=>{try{const x=await api("/api/student/tutor/hint",{method:"POST",body:JSON.stringify({sessionToken:tutorToken,attempt:panel.querySelector("#practiceAttempt").value})});const p=document.createElement("p");p.textContent="Hint "+x.level+": "+x.message;reply.append(p);panel.querySelector("#practiceAttempt").value=""}catch(e){const p=document.createElement("p");p.className="error";p.textContent=e.message;reply.append(p)}};
  }
  if(state.admin&&app.querySelector("#logout")&&!app.querySelector("#reviewManager")){
    const panel=document.createElement("section");panel.className="card";panel.id="reviewManager";
    panel.innerHTML='<h3>Human review queue</h3><p class="muted">Only sessions whose students opted in appear here. Corrections update the profile and roadmap; students can check for updates in their current session.</p><div id="reviewList">Loading…</div><div id="reviewDetail"></div>';
    app.querySelector("#logout").closest(".card").after(panel);
    const list=panel.querySelector("#reviewList"),detail=panel.querySelector("#reviewDetail");
    try{
      const queue=await api("/api/admin/reviews");list.textContent=queue.length?"":"No sessions have opted in yet.";
      for(const item of queue){const button=document.createElement("button");button.className="secondary";button.textContent=new Date(item.createdAt).toLocaleString()+" · "+item.reviewedAnswers+" recorded reviews";button.onclick=async()=>{
        try{
          const data=await api("/api/admin/reviews/"+item.id);detail.replaceChildren();
          const title=document.createElement("h3");title.textContent=data.role;detail.append(title);
          for(const q of data.questions){
            const section=document.createElement("section");section.className="card";
            const heading=document.createElement("h3");heading.textContent=q.prompt;section.append(heading);
            const response=document.createElement("p");response.textContent="Student response: "+(q.response||"No answer");section.append(response);
            const anchors=document.createElement("p");anchors.className="muted";anchors.textContent="Demo key points: "+q.points.map(g=>g.join(" / ")).join("; ");section.append(anchors);
            const previous=data.reviews.filter(r=>r.questionId===q.id);for(const r of previous){const note=document.createElement("p");note.className="muted";note.textContent="Review: "+(r.score===null?"insufficient evidence":r.score+" / 4")+" — "+r.reason+" · "+r.reviewer+" · "+new Date(r.createdAt).toLocaleString();section.append(note)}
            const select=document.createElement("select");select.setAttribute("aria-label","Review score for "+q.id);for(const n of ["insufficient","0","0.5","1","1.5","2","2.5","3","3.5","4"]){const o=document.createElement("option");o.value=n;o.textContent=n==="insufficient"?"Insufficient evidence":n+" / 4";select.append(o)}section.append(select);
            const reason=document.createElement("textarea");reason.placeholder="Explain the evidence and reason for this review (at least 10 characters)";section.append(reason);
            const save=document.createElement("button");save.textContent="Record review";const message=document.createElement("p");message.className="muted";save.onclick=async()=>{try{await api("/api/admin/reviews/"+item.id,{method:"POST",body:JSON.stringify({questionId:q.id,score:select.value==="insufficient"?null:Number(select.value),reason:reason.value})});message.textContent="Review recorded. Reopen the assessment to see its history.";save.disabled=true}catch(e){message.textContent=e.message}};section.append(save,message);detail.append(section);
          }
        }catch(e){detail.textContent=e.message}
      };list.append(button)}
    }catch(e){list.textContent=e.message}
  }
  if(state.admin&&app.querySelector("#logout")&&!app.querySelector("#eventManager")){
    const panel=document.createElement("section");panel.className="card";panel.id="eventManager";
    panel.innerHTML='<h3>Company events</h3><p class="muted">Connect a company visit to an approved role pack.</p><div class="grid"><div><label for="eventCompany">Company</label><input id="eventCompany" maxlength="120"></div><div><label for="eventPack">Approved role pack</label><select id="eventPack"></select></div><div><label for="eventVisit">Visit date and time</label><input id="eventVisit" type="datetime-local"></div></div><p id="eventError" class="error"></p><button id="eventCreate">Create event</button><div id="eventList"></div>';
    app.querySelector("#logout").closest(".card").after(panel);
    try{
      const [available,events]=await Promise.all([api("/api/role-packs"),api("/api/admin/events")]);
      const select=panel.querySelector("#eventPack");
      available.forEach(p=>{const option=document.createElement("option");option.value=p.id;option.textContent=p.role;select.append(option)});
      const list=panel.querySelector("#eventList");events.forEach(e=>{const row=document.createElement("p");row.className="muted";row.textContent=e.company+" · "+e.role+" · "+new Date(e.visitAt).toLocaleString();list.append(row)});
      panel.querySelector("#eventCreate").onclick=async()=>{try{await api("/api/admin/events",{method:"POST",body:JSON.stringify({company:panel.querySelector("#eventCompany").value,rolePackId:select.value,visitAt:panel.querySelector("#eventVisit").value})});admin()}catch(e){panel.querySelector("#eventError").textContent=e.message}};
    }catch(e){panel.querySelector("#eventError").textContent=e.message}
  }
  if(!state.admin&&state.page===0&&app.querySelector("#pack")&&!app.querySelector("#eventSelect")){
    const packSelect=app.querySelector("#pack"),holder=document.createElement("div");
    holder.innerHTML='<label for="eventSelect">Company event (optional)</label><select id="eventSelect"><option value="">Independent practice</option></select>';
    packSelect.parentElement.before(holder);
    try{
      const events=await api("/api/events"),select=holder.querySelector("select");
      if(state.reassessmentPackId){select.disabled=true;select.title="Reassessment uses the original role pack."}
      events.forEach(e=>{const o=document.createElement("option");o.value=e.id;o.textContent=e.company+" · "+e.role+" · "+new Date(e.visitAt).toLocaleDateString();select.append(o)});
      select.onchange=()=>{const event=events.find(e=>e.id===select.value);state.eventId=event?.id||null;if(!event)return;packSelect.value=event.rolePackId;const date=new Date(event.visitAt);date.setMinutes(date.getMinutes()-date.getTimezoneOffset());app.querySelector("#visit").value=date.toISOString().slice(0,16)};
      packSelect.addEventListener("change",()=>{select.value="";state.eventId=null});
    }catch{holder.remove()}
  }
};
function historyReplace(){window.history.replaceState(null,"",location.pathname+location.search)}
new MutationObserver(()=>{void enhanceViews()}).observe(app,{childList:true,subtree:true});

// On shared devices, discard the in-memory student session after inactivity.
let inactivityTimer;
function resetInactivity(){
  clearTimeout(inactivityTimer);
  if(state.admin)return;
  inactivityTimer=setTimeout(async()=>{
    if(state.admin)return;
    try{await api("/api/student/logout",{method:"POST"})}catch{}
    state={page:0,pack:null,setup:{},answers:{},assessment:null,admin:false};
    render();
    const message=document.createElement("p");message.className="notice";message.textContent="The practice session ended after 10 minutes of inactivity. Browser session data was cleared.";
    app.prepend(message);
  },10*60*1000);
}
for(const type of ["pointerdown","keydown","input"])document.addEventListener(type,resetInactivity,{passive:true});
new MutationObserver(resetInactivity).observe(steps,{childList:true});
