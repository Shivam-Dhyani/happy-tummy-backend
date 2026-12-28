const AvailableVegetables = require("../models/Vegetable");
const { companyScope } = require("../services/tenant");

// Controller to add multiple vegetables for a specific date
exports.addVegetables = async (req, res) => {
  const { vegetables, date } = req.body || {}; // 'vegetables' will be an array of {name, price}

  if (typeof date !== "string" || !Number.isFinite(new Date(date).getTime()) || !Array.isArray(vegetables) || vegetables.length < 1 || vegetables.length > 50 || vegetables.some(v => !v || typeof v.name !== "string" || !v.name.trim() || v.name.length > 120 || !Number.isFinite(Number(v.price)) || Number(v.price) <= 0)) return res.status(400).json({ error: "Enter a valid date and menu." });
  try {
    const scope=companyScope(req.auth);
    // Check if a document for the given date already exists
    let availableVegetables = await AvailableVegetables.findOne({
      ...scope,
      date: new Date(date),
    });
    if (availableVegetables) {
      // If the document exists, append new vegetables to the existing array
      availableVegetables.vegetables.push(...vegetables);
    } else {
      // If no document exists, create a new one
      availableVegetables = new AvailableVegetables({
        ...scope,
      date: new Date(date),
        vegetables,
      });
    }

    // Save the document (insert or update)
    await availableVegetables.save();

    res.json({ message: "Vegetables added successfully!" });
  } catch (error) {
    res.status(500).json({ error: "Server Error" });
  }
};

// Controller to get vegetables for a specific date
exports.getVegetablesForDate = async (req, res) => {
  const { date } = req.query;

  try {
    if (typeof date !== "string" || !Number.isFinite(new Date(date).getTime())) return res.status(400).json({error:"Invalid date."});
    const vegetables = await AvailableVegetables.find({
      ...companyScope(req.auth),
      date: new Date(date),
    });

    res.json(vegetables);
  } catch (error) {
    res.status(500).json({ error: "Server Error" });
  }
};

