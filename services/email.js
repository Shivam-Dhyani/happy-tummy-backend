// Optional server-side Gmail REST integration. Never use the ChatGPT mailbox connection,
// SMTP credentials, or send passwords. Disabled unless explicitly configured for a company.
const {validEmail}=require("./accounts");
const windows=new Map();
function gmailConfigured() {
  return process.env.EMAIL_PROVIDER==="gmail" &&
    ["GMAIL_CLIENT_ID","GMAIL_CLIENT_SECRET","GMAIL_REFRESH_TOKEN","GMAIL_FROM_EMAIL"].every(key=>!!process.env[key]) &&
    validEmail(process.env.GMAIL_FROM_EMAIL);
}
function emailAllowed(companyId) {
  return gmailConfigured() && (process.env.EMAIL_ENABLED_COMPANY_IDS||"").split(",").map(v=>v.trim()).includes(String(companyId));
}
function inviteUrl(token) {
  const base=process.env.PUBLIC_APP_URL || (process.env.MONGO_DB_NAME==="happy_tummy_staging" ? "https://dev-happy-tummy-app.netlify.app" : "https://happy-tummy-app.netlify.app");
  const url=new URL("/activate",base);
  if(url.protocol!=="https:" && url.hostname!=="localhost")throw new Error("Invitation base URL must be HTTPS");
  url.hash="invite="+token;
  return url.toString();
}
async function sendInvitation({to,companyName,name,url,companyId}) {
  if(!emailAllowed(companyId))return "not_configured";
  if(!validEmail(to))return "failed";
  const now=Date.now(), id=String(companyId);
  for(const [key,value] of windows)if(value.until<=now)windows.delete(key);
  const quota=windows.get(id)||{count:0,until:now+3600000};
  if(quota.count>=10)return "rate_limited";
  quota.count++;windows.set(id,quota);
  try {
    const credentials=new URLSearchParams({client_id:process.env.GMAIL_CLIENT_ID,client_secret:process.env.GMAIL_CLIENT_SECRET,refresh_token:process.env.GMAIL_REFRESH_TOKEN,grant_type:"refresh_token"});
    const refresh=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:credentials,signal:AbortSignal.timeout(10000)});
    if(!refresh.ok)throw new Error("Gmail token refresh failed");
    const {access_token}=await refresh.json();
    if(!access_token)throw new Error("Missing access token");
    const content=`Hello ${name},\n\nYour administrator at ${companyName} invited you to Happy Tummy. Set your password using this private, one-time link:\n\n${url}\n\nThis link expires after 24 hours. If you weren't expecting it, ignore this email. Never share your activation link.\n\nHappy Tummy`;
    const raw=Buffer.from([
      `From: Happy Tummy <${process.env.GMAIL_FROM_EMAIL}>`,`To: ${to}`,"Subject: Set up your Happy Tummy account","MIME-Version: 1.0","Content-Type: text/plain; charset=UTF-8","Content-Transfer-Encoding: base64","",Buffer.from(content).toString("base64").match(/.{1,76}/g).join("\r\n")
    ].join("\r\n")).toString("base64url");
    const resp=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send",{method:"POST",headers:{Authorization:"Bearer "+access_token,"Content-Type":"application/json"},body:JSON.stringify({raw}),signal:AbortSignal.timeout(10000)});
    if(!resp.ok)throw new Error("Gmail sending failed");
    return "sent";
  } catch(error) {console.error("Invitation email delivery failed:",error.name);return "failed";}
}
async function invitationResult({token,fields,email,name,auth}) {
  const url=inviteUrl(token);
  const delivery=await sendInvitation({to:email,name,companyName:auth.companyName,url,companyId:auth.companyId});
  return {url,expiresAt:fields.inviteExpiresAt,delivery};
}
module.exports={gmailConfigured,emailAllowed,inviteUrl,sendInvitation,invitationResult};
