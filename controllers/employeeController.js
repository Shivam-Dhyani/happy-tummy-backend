const Employee = require("../models/Employee");
const Account = require("../models/Account");
const auth = require("../middleware/auth");
const accounts = require("../services/accounts");
const {companyScope}=require("../services/tenant");
exports.addEmployee=async (req,res)=>{
  const name=accounts.cleanText(req.body?.name,120);
  if(!name)return res.status(400).json({error:"Enter a valid employee name."});
  try {
    if (req.auth.accountId) {
      const email=accounts.normalizeEmail(req.body?.email),password=req.body?.temporaryPassword;
      const department=accounts.cleanText(req.body?.department,100),employeeCode=accounts.cleanText(req.body?.employeeCode,60);
      if(!accounts.validEmail(email)||!auth.validPassword(password))return res.status(400).json({error:"Enter a valid email and a temporary password of 12–128 characters."});
      const employee=await accounts.createEmployee({companyId:req.auth.companyId,name,email,department,employeeCode,credentialHash:await auth.hashPassword(password)});
      return res.status(201).json({message:"Employee created. Share their temporary password privately.",employee:{_id:employee.id,name:employee.name,email:employee.email,department:employee.department,employeeCode:employee.employeeCode,hasAccess:true,mustChangePassword:true}});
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
      const linked=await Account.find({companyId:req.auth.companyId,role:"employee"}).select("employeeId mustChangePassword");
      byEmployee=new Map(linked.map(a=>[String(a.employeeId),a]));
    }
    return res.json(employees.map(e=>{
      const result={_id:e.id,name:e.name};
      if(req.auth.role==="manager"){
        const account=byEmployee.get(e.id);
        Object.assign(result,{email:e.email,department:e.department,employeeCode:e.employeeCode,hasAccess:req.auth.accountId?!!account:!!e.credentialHash,mustChangePassword:!!account?.mustChangePassword});
      }
      return result;
    }));
  } catch(error){console.error("Employee list failed:",error.name);return res.status(500).json({error:"Unable to load employees."});}
};
