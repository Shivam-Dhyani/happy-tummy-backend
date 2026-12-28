const mongoose = require("mongoose");
mongoose.set("bufferCommands", false);
let startupReady=false, retry;
async function connectDB() {
  if(!process.env.MONGO_URI){console.error("MONGO_URI is not configured");return;}
  try{
    const options=process.env.MONGO_DB_NAME?{dbName:process.env.MONGO_DB_NAME}:{};
    await mongoose.connect(process.env.MONGO_URI,options);
    // Always await index creation before enabling registration. Do not drop any
    // legacy production indexes automatically. Staging uses its own database.
    await Promise.all(["Company","Account","Employee","Vegetable","TiffinSelection"].map(model=>require("../models/"+model).init()));
    startupReady=true;
    console.log("MongoDB connected; tenant indexes ready");
  }catch(error){
    startupReady=false;console.error("MongoDB connection/index initialization failed:",error.name,error.code||"");
    retry=setTimeout(connectDB,15000);retry.unref();
  }
}
function isReady(){return startupReady&&mongoose.connection.readyState===1;}
module.exports={connectDB,isReady};
