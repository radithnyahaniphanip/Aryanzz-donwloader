/* Official Twilio Verify SMS transport for optional ARYANZZ phone signup.
 * All credentials are Cloudflare Worker secrets, never browser variables.
 * Twilio stores/checks the OTP; ARYANZZ never creates or logs the SMS code. */
export function normalizeIdPhone(value){
  const raw=String(value||"").trim().replace(/[\s().-]/g,"");
  if(/^08\d{8,11}$/.test(raw))return "+62"+raw.slice(1);
  if(/^628\d{8,11}$/.test(raw))return "+"+raw;
  if(/^\+628\d{8,11}$/.test(raw))return raw;
  return "";
}
export function smsOtpConfigured(env){
  return /^AC[a-f0-9]{32}$/i.test(String(env.TWILIO_ACCOUNT_SID||""))
    && /^VA[a-f0-9]{32}$/i.test(String(env.TWILIO_VERIFY_SERVICE_SID||""))
    && String(env.TWILIO_AUTH_TOKEN||"").length>=16;
}
export async function ensureVerifiedPhonesTable(db){
  await db.prepare("CREATE TABLE IF NOT EXISTS auth_verified_phones (user_id TEXT NOT NULL PRIMARY KEY, phone_e164 TEXT NOT NULL UNIQUE, verified_at INTEGER NOT NULL, FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
  await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_verified_phones_phone ON auth_verified_phones(phone_e164)").run();
}
async function twilioVerify(path,phone,code,env){
  if(!smsOtpConfigured(env))throw new Error("SMS_NOT_CONFIGURED");
  const sid=String(env.TWILIO_VERIFY_SERVICE_SID);
  const url="https://verify.twilio.com/v2/Services/"+encodeURIComponent(sid)+"/"+path;
  const body=new URLSearchParams(path==="Verifications"?{To:phone,Channel:"sms"}:{To:phone,Code:code});
  let response;
  try{
    response=await fetch(url,{
      method:"POST",
      headers:{"authorization":"Basic "+btoa(String(env.TWILIO_ACCOUNT_SID)+":"+String(env.TWILIO_AUTH_TOKEN)),
        "content-type":"application/x-www-form-urlencoded"},
      body:body.toString(),
      signal:AbortSignal.timeout(12000)
    });
  }catch{throw new Error("SMS_PROVIDER_UNAVAILABLE");}
  // Twilio HTTP 400/404 during a check can mean rejected / expired code.
  if(path==="VerificationCheck"&&(response.status===400||response.status===404))return {status:"denied"};
  if(response.status===429)throw new Error("SMS_PROVIDER_RATE_LIMITED");
  if(!response.ok)throw new Error("SMS_PROVIDER_UNAVAILABLE");
  const result=await response.json().catch(()=>null);
  if(!result||typeof result.status!=="string")throw new Error("SMS_PROVIDER_UNAVAILABLE");
  return result;
}
export async function sendPhoneOtp(phone,env){
  const result=await twilioVerify("Verifications",phone,null,env);
  if(result.status!=="pending")throw new Error("SMS_PROVIDER_UNAVAILABLE");
  return true;
}
export async function checkPhoneOtp(phone,code,env){
  const result=await twilioVerify("VerificationCheck",phone,code,env);
  return result.status==="approved";
}
