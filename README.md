

# Happy Tummy Backend

The **Happy Tummy Backend** is the server-side application that powers the Happy Tummy app. It provides APIs for managing tiffin orders, tracking expenses, and enabling seamless communication between employees and managers.

## 🚀 Overview  

The backend handles the core functionalities of the Happy Tummy app, including:  

- Managing **Employee Tiffin Orders**  
- Supporting **CRUD Operations** for tiffin data  
- Providing a **centralized API layer** for the frontend  

---

## 🌐 Related Repository  

You can find the **Happy Tummy Frontend** repository here:  
[Happy Tummy Frontend Repository](https://github.com/Shivam-Dhyani/happy-tummy-frontend)  

---

## 📦 Project Setup  

### Prerequisites  

To run this backend locally, make sure you have:  

- [Node.js](https://nodejs.org/) installed  
- [MongoDB](https://www.mongodb.com/) set up locally or on the cloud  

### Installation  

1. Clone the repository:  

   ```bash  
   git clone https://github.com/Shivam-Dhyani/happy-tummy-backend  
   cd happy-tummy-backend  
   ```  

2. Install dependencies:  

   ```bash  
   npm install  
   ```  

3. Set up the `.env` file with the following:  

   ```env  
   PORT=5000  
   MONGO_URI=your-mongo-database-connection-string  
   ```  

4. Start the server:  

   ```bash  
   npm start  
   ```  

5. The backend will be running on `http://localhost:5000/` by default.  

---

## 🛠️ Built With  

- **Framework**: [Express.js](https://expressjs.com/)  
- **Database**: [MongoDB](https://www.mongodb.com/) with [Mongoose](https://mongoosejs.com/)  
- **Environment Variables**: [dotenv](https://www.npmjs.com/package/dotenv)  
- **Validation**: [express-validator](https://express-validator.github.io/docs/)  
- **CORS Handling**: [CORS](https://www.npmjs.com/package/cors)  

---

## 🌟 API Endpoints  

Below are the key API endpoints provided by the backend:  

- **Employee Operations**:  
  - `POST /employees` - Add a new employee  
  - `GET /employees` - Get the list of employees 
  
- **Vegetable Selection**:  
  - `POST /vegetables/add` - Add a new vegetable for a specific date
  - `GET /vegetables` - Get vegetables based on date

- **Tiffin Orders**:  
  - `POST /tiffins` - Place a new tiffin order  
  - `GET /tiffins` - Retrieve all orders  

---

## 🛡️ Development Tools  

- **Hot Reloading**: [Nodemon](https://nodemon.io/)  

---

## 🤝 Contribution  

We welcome contributions to improve the **Happy Tummy Backend**! To contribute:  

1. Fork the repository  
2. Create a feature branch: `git checkout -b feature-name`  
3. Commit your changes: `git commit -m "Add a new feature"`  
4. Push the branch: `git push origin feature-name`  
5. Open a Pull Request  

---

## ❤️ Acknowledgments  

Special thanks to everyone contributing to making organizations more efficient with **Happy Tummy**.  


## Protected live workspace

Set WORKSPACE_MANAGER_PASSWORD (12+ characters), WORKSPACE_SESSION_SECRET (random value of 32+ characters) and the existing MONGO_URI on the server only. Never commit secrets. Managers sign in with the configured password and create or reset employee passwords from Manage Employees. Employees can access their own orders only. Sessions expire after four hours. Public portfolio visitors use the isolated frontend demo. The /health route reports database readiness, without exposing data.

## Multi-company accounts (staging)
- Account registration: `POST /api/auth/register` with companyName, name, email, password. Registration creates a separate company and its sole admin; email addresses are unique across workspaces.
- Login: `POST /api/auth/login` with email and password. The server resolves company and role, never the client.
- Admins create employees with name, email, temporaryPassword, optional department and employeeCode. Admins can reset an employee's password only within their own company.
- Employees must change temporary passwords before any workspace data endpoint is accessible. Password changes and resets revoke previous sessions. Password hashes use salted scrypt; bearer tokens are held in browser memory.
- Company IDs are derived from authenticated database records and applied to employee, menu, order and reporting queries. The public demo remains local and fictional.
- No external email provider, email verification or automated password recovery is configured. Share temporary credentials privately; an admin can reset employee credentials.
- Staging uses a dedicated database via MONGO_DB_NAME, ENABLE_COMPANY_REGISTRATION=true, and a strong, independently generated WORKSPACE_SESSION_SECRET in Render. Do not commit secrets. Do not copy real employee data into staging.
- Before enabling this on production, take a backup and plan explicit migration of historical workspace records, account emails and the older globally unique menu-date index. Legacy records without company IDs are not assigned to a newly registered company.
- Run `npm test` for the authentication, password rotation and tenant-scoping unit tests.

## Staging authentication and invitations
- Browser authentication now uses the first-party `__Host-ht_session` cookie (Secure, HttpOnly, SameSite=Strict, seven-day absolute expiry). The Netlify build generates a same-origin `/api/*` proxy for the configured environment. The browser stores only a non-secret restoration flag; the server revalidates the current account on refresh. Other tabs discard their previous dashboard when the browser account changes.
- Former temporary-password accounts have a fifteen-minute restricted session in which they choose a new password without re-entering the already verified temporary password. Regular password changes still require the current password.
- New employee records and administrator-initiated access resets issue a 24-hour, single-use invitation rather than a password. Only the token hash is stored in MongoDB. A new invitation revokes previous links and sessions. The link uses a dedicated /activate page and a URL fragment to avoid server logs; the recipient chooses the password directly. Existing temporary-password users remain supported.
- When email is disabled, the admin can copy the private activation link. Optional Gmail HTTPS sending is gated by EMAIL_PROVIDER=gmail, GMAIL_FROM_EMAIL, GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, and EMAIL_ENABLED_COMPANY_IDS (comma-separated company IDs). Use a dedicated authorized Gmail sender and the gmail.send scope, not a personal mailbox connector. Enable only trusted company IDs until admin email verification and durable abuse protections are implemented. The service reports successful or failed delivery, never sends a password, and falls back to manual sharing. Keep all credentials in Render secrets; do not enable on production without review. No mail provider is provisioned automatically.
- PUBLIC_APP_URL sets the trusted URL for invites, with a staging-specific default. Browser sessions issued before this release will require a new sign-in.
