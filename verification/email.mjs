import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export function verificationConfig(env=process.env){
  const enabled=env.EMAIL_VERIFICATION_ENABLED==="true";
  const testMode=env.EMAIL_VERIFICATION_TEST_MODE==="true"&&env.NODE_ENV!=="production";
  if(enabled&&(!env.VERIFICATION_SECRET||env.VERIFICATION_SECRET.length<32||(!testMode&&(!env.RESEND_API_KEY||!env.VERIFICATION_FROM_EMAIL))))throw new Error("Email verification requires VERIFICATION_SECRET (32+ characters), RESEND_API_KEY and VERIFICATION_FROM_EMAIL.");
  return {enabled,testMode,secret:env.VERIFICATION_SECRET,apiKey:env.RESEND_API_KEY,from:env.VERIFICATION_FROM_EMAIL};
}
export function makeChallenge(userId,secret,now=Date.now()){
  const code=String(randomInt(0,1000000)).padStart(6,"0");
  return {code,record:{hash:createHmac("sha256",secret).update(userId+":"+code).digest("hex"),expiresAt:now+10*60000,sentAt:now,attempts:0}};
}
export function matchesChallenge(userId,code,record,secret,now=Date.now()){
  if(!record||record.expiresAt<=now||record.attempts>=5||!/^\d{6}$/.test(code))return false;
  const expected=Buffer.from(record.hash,"hex"),actual=createHmac("sha256",secret).update(userId+":"+code).digest();
  return expected.length===actual.length&&timingSafeEqual(expected,actual);
}
export async function sendVerificationEmail({email,code,config,fetchImpl=fetch}){
  if(config.testMode)return;
  const response=await fetchImpl("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+config.apiKey,"Content-Type":"application/json"},body:JSON.stringify({from:config.from,to:[email],subject:"Your CampusHire verification code",text:"Your CampusHire verification code is "+code+". It expires in 10 minutes. If you did not create an account, ignore this email."}),signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new Error("Unable to send verification email.");
}
