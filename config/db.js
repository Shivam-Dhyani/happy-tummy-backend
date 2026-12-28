const mongoose = require("mongoose");
mongoose.set("bufferCommands", false);
// Disable implicit index creation before the connection opens.
mongoose.set("autoCreate", false);
mongoose.set("autoIndex", false);
let startupReady=false, retry;
async function connectDB() {
  if(!process.env.MONGO_URI){console.error("MONGO_URI is not configured");return;}
  try{
    const options=process.env.MONGO_DB_NAME?{dbName:process.env.MONGO_DB_NAME}:{};
    if (mongoose.connection.readyState !== 1) await mongoose.connect(process.env.MONGO_URI,options);
    // Always await index creation before enabling registration. Do not drop any
    // legacy production indexes automatically. Staging uses its own database.
    for (const name of ["Company","Account","Employee","Vegetable","TiffinSelection"]) {
      const model=require("../models/"+name);
      await model.createCollection();
      await model.createIndexes();
    }
    startupReady=true;
    console.log("MongoDB connected; tenant indexes ready");
  }catch(error){
    startupReady=false;console.error("MongoDB connection/index initialization failed:",error.name,error.code||"", String(error.stack || "").split("\n").slice(1,3).join(" ").slice(0,350));
    retry=setTimeout(connectDB,15000);retry.unref();
  }
}
function isReady(){return startupReady&&mongoose.connection.readyState===1;}
module.exports={connectDB,isReady};
