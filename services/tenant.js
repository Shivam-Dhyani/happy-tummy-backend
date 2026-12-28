// Legacy records without companyId are deliberately accessible only to legacy sessions.
// New account sessions are constructed from the database, never from client input.
function companyScope(session) {
  if (!session) throw new Error("Authenticated session required");
  if (session.accountId && !session.companyId) throw new Error("Tenant binding required");
  return { companyId: session.companyId || null };
}
module.exports = { companyScope };
