// routes/employeeRoutes.js

const express = require("express");
const router = express.Router();
const {
  addEmployee,
  getEmployees,
  inviteEmployee,
} = require("../controllers/employeeController");

// Route to add a new employee
const { managerOnly, setEmployeeAccess, invitationLimit } = require("../middleware/auth");
router.post("/", managerOnly, invitationLimit, addEmployee);
router.post("/:id/invitation", managerOnly, invitationLimit, inviteEmployee);
router.put("/:id/access", managerOnly, setEmployeeAccess);

// Route to get all employees
router.get("/", getEmployees);

module.exports = router;

