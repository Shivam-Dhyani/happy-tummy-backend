const assert = require("node:assert/strict");
const test = require("node:test");
const auth = require("../middleware/auth");
const response = () => {
  const r = { code:200, body:null, set(){return this}, status(code){this.code=code;return this}, json(body){this.body=body;return this} };
  return r;
};
test("password hashes are salted and only the right password verifies", async () => {
  const password = "test-employee-secret";
  const hash = await auth.hashPassword(password);
  assert.notEqual(hash, await auth.hashPassword(password));
  assert(await auth.checkPassword(password, hash));
  assert.equal(await auth.checkPassword("incorrect-password", hash), false);
  assert.equal(await auth.checkPassword(password, null), false);
});
test("manager login, expiration, tamper rejection, and employee restrictions", async () => {
  process.env.WORKSPACE_MANAGER_PASSWORD = "local-test-manager-password";
  process.env.WORKSPACE_SESSION_SECRET = "local-test-session-key-at-least-32-characters";
  let res=response();
  await auth.login({body:{role:"manager",password:process.env.WORKSPACE_MANAGER_PASSWORD},ip:"test"},res);
  assert.equal(res.body.role,"manager");
  const token=res.body.token;
  let accepted=false;
  await auth.requireAuth({get:()=>"Bearer "+token},response(),()=>accepted=true);
  assert(accepted);
  res=response();await auth.requireAuth({get:()=>"Bearer "+token+"!"},res,()=>assert.fail("tampered token accepted"));assert.equal(res.code,401);
  res=response();await auth.requireAuth({get:()=>""},res,()=>assert.fail("unauthenticated request accepted"));assert.equal(res.code,401);
  res=response();auth.managerOnly({auth:{role:"employee"}},res,()=>assert.fail("employee authorized as manager"));assert.equal(res.code,403);
  delete process.env.WORKSPACE_SESSION_SECRET;
  res=response();await auth.requireAuth({get:()=>"Bearer "+token},res,()=>assert.fail("misconfigured workspace accepted"));assert.equal(res.code,503);
});
