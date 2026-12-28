// controllers/employeeController.js

const Employee = require("../models/Employee");

// Controller to add a new employee
exports.addEmployee = async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name || name.length > 120) return res.status(400).json({ error: "Enter a valid employee name." }); // Get employee name from request body

  try {
    // Check if an employee with the same name already exists
    const existingEmployee = await Employee.findOne({ name });
    if (existingEmployee) {
      return res
        .status(400)
        .json({ error: "Employee with this name already exists." });
    }

    // Create and save a new employee
    const employee = new Employee({ name });
    await employee.save();

    // Respond with success message and employee name
    res.json({
      message: "Employee added!",
      employee: { _id: employee.id, name: employee.name, hasAccess: false },
    });
  } catch (error) {
    res.status(500).json({ error: "Server Error" }); // Handle errors
  }
};

// Controller to get all employees
exports.getEmployees = async (req, res) => {
  try {
    const filter = req.auth.role === "employee" ? { _id: req.auth.employeeId } : {};
    const employees = await Employee.find(filter).select("name +credentialHash");
    res.json(employees.map((employee) => ({ _id: employee.id, name: employee.name, ...(req.auth.role === "manager" ? { hasAccess: Boolean(employee.credentialHash) } : {}) }))); // Send employees as JSON response
  } catch (error) {
    res.status(500).json({ error: "Server Error" });
  }
};

