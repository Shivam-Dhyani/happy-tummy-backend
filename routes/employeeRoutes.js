// routes/employeeRoutes.js

const express = require("express");
const router = express.Router();
const {
  addEmployee,
  getEmployees,
} = require("../controllers/employeeController");

// Route to add a new employee
const { managerOnly, setEmployeeAccess } = require("../middleware/auth");
router.post("/", managerOnly, addEmployee);
router.put("/:id/access", managerOnly, setEmployeeAccess);

// Route to get all employees
router.get("/", getEmployees);

module.exports = router;

