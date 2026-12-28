const crypto=require("node:crypto");
const Account=require("../models/Account");
const auth=require("../middleware/auth");
const accounts=require("./accounts");
const WINDOW=24*60*60*1000;
const digest=token=>crypto.createHash("sha256").update(token).digest("hex");
function createInvitation() {
  const token=crypto.randomBytes(32).toString("base64url");
  return {token, fields:{inviteHash:digest(token),inviteExpiresAt:new Date(Date.now()+WINDOW)}};
}
function validToken(token) {return typeof token==="string"&&/^[A-Za-z0-9_-]{43}$/.test(token);}
function filter(token) {return {inviteHash:digest(token),inviteExpiresAt:{$gt:new Date()},role:"employee",mustChangePassword:true};}
async function accept(req,res) {
  const {token,password}=req.body||{};
  if (!validToken(token)||!auth.validPassword(password)) return res.status(400).json({error:"Enter a valid invitation and a password of 12–128 characters."});
  try {
    // Verify tenant binding before consuming the invite. The atomic update prevents replay and races.
    const match=filter(token);
    const account=await Account.findOne(match).select("+authVersion");
    if(!account)return res.status(400).json({error:"This invitation has expired or already been used. Ask your admin for a new link."});
    await auth.accountSession(account);
    const updated=await Account.findOneAndUpdate({...match,_id:account._id,authVersion:account.authVersion},{$set:{credentialHash:await auth.hashPassword(password),authVersion:accounts.newVersion(),mustChangePassword:false},$unset:{inviteHash:1,inviteExpiresAt:1}},{new:true}).select("+authVersion");
    if(!updated)return res.status(400).json({error:"This invitation is no longer valid. Ask your admin for a new link."});
    return auth.sendSession(res,await auth.accountSession(updated),req);
  } catch(error){console.error("Invitation activation failed:",error.name);return res.status(503).json({error:"Unable to activate your account. Please try again."});}
}
module.exports={createInvitation,validToken,filter,accept};
