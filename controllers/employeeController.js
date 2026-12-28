const Employee = require("../models/Employee");
const Account = require("../models/Account");
const auth = require("../middleware/auth");
const accounts = require("../services/accounts");
const {createInvitation}=require("../services/invitations");
const {invitationResult}=require("../services/email");
const crypto=require("node:crypto");
const {companyScope}=require("../services/tenant");
exports.addEmployee=async (req,res)=>{
  const name=accounts.cleanText(req.body?.name,120);
  if(!name)return res.status(400).json({error:"Enter a valid employee name."});
  try {
    if (req.auth.accountId) {
      const email=accounts.normalizeEmail(req.body?.email),password=req.body?.temporaryPassword;
      const department=accounts.cleanText(req.body?.department,100),employeeCode=accounts.cleanText(req.body?.employeeCode,60);
      if(!accounts.validEmail(email))return res.status(400).json({error:"Enter a valid employee email."});
      // Legacy clients can still explicitly request a temporary password. New UI uses invitations.
      const manualPassword=typeof password!=="undefined";
      if(manualPassword&&!auth.validPassword(password))return res.status(400).json({error:"Choose a temporary password of 12–128 characters."});
      const invitation=manualPassword?null:createInvitation();
      const employee=await accounts.createEmployee({companyId:req.auth.companyId,name,email,department,employeeCode,credentialHash:await auth.hashPassword(manualPassword?password:crypto.randomBytes(32).toString("hex")),invitation:invitation?.fields});
      res.set("Cache-Control","no-store");
      const result={message:manualPassword?"Employee created. Share their temporary password privately.":"Employee created. Send their activation link privately.",employee:{_id:employee.id,name:employee.name,email:employee.email,department:employee.department,employeeCode:employee.employeeCode,hasAccess:true,mustChangePassword:true}};
      if(invitation)result.invitation=await invitationResult({...invitation,email,name,auth:req.auth});
      return res.status(201).json(result);
    }
    if(await Employee.exists({name,companyId:null}))return res.status(409).json({error:"Employee with this name already exists."});
    const employee=await Employee.create({name,companyId:null});
    return res.json({message:"Employee added!",employee:{_id:employee.id,name:employee.name,hasAccess:false}});
  } catch(error){
    if(error.code===11000)return res.status(409).json({error:"This email is already registered. Use a different employee email."});
    console.error("Employee creation failed:",error.name);return res.status(500).json({error:"Unable to add employee."});
  }
};
exports.getEmployees=async(req,res)=>{
  try {
    const scope=companyScope(req.auth);
    const filter={...scope,...(req.auth.role==="employee"?{_id:req.auth.employeeId}:{})};
    const employees=await Employee.find(filter).select("name email department employeeCode +credentialHash");
    let byEmployee=new Map();
    if(req.auth.role==="manager"&&req.auth.accountId) {
      const linked=await Account.find({companyId:req.auth.companyId,role:"employee"}).select("employeeId mustChangePassword inviteExpiresAt");
      byEmployee=new Map(linked.map(a=>[String(a.employeeId),a]));
    }
    return res.json(employees.map(e=>{
      const result={_id:e.id,name:e.name};
      if(req.auth.role==="manager"){
        const account=byEmployee.get(e.id);
        Object.assign(result,{email:e.email,department:e.department,employeeCode:e.employeeCode,hasAccess:req.auth.accountId?!!account:!!e.credentialHash,mustChangePassword:!!account?.mustChangePassword, inviteExpiresAt:account?.inviteExpiresAt || null});
      }
      return result;
    }));
  } catch(error){console.error("Employee list failed:",error.name);return res.status(500).json({error:"Unable to load employees."});}
};

exports.inviteEmployee=async(req,res)=>{
  if(!req.auth.accountId)return res.status(400).json({error:"Company accounts only."});
  try {
    const invitation=createInvitation();
    // Reset and resend revoke previous sessions and invalidate previous links in one atomic update.
    const account=await Account.findOneAndUpdate({companyId:req.auth.companyId,employeeId:req.params.id,role:"employee"},{$set:{...invitation.fields,credentialHash:await auth.hashPassword(crypto.randomBytes(32).toString("hex")),authVersion:accounts.newVersion(),mustChangePassword:true}},{new:true});
    if(!account)return res.status(404).json({error:"Employee not found."});
    res.set("Cache-Control","no-store");
    return res.json({invitation:await invitationResult({...invitation,email:account.email,name:account.name,auth:req.auth})});
  } catch(error){console.error("Employee invitation failed:",error.name);return res.status(error.name==="CastError"?400:503).json({error:"Unable to issue invitation. Try again."});}
};
