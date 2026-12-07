const mongoose = require("mongoose");
const { StartupError } = require("./startupDiagnostics");

function validateMongoUri() {
  const uri = process.env.MONGO_URI;
  if (!uri?.trim()) throw new StartupError("required_value_missing", "MONGO_URI");
  if (!/^mongodb(?:\+srv)?:\/\//.test(uri)) throw new StartupError("expected_mongodb_connection_uri", "MONGO_URI");
  return uri;
}

async function connectDB() {
  await mongoose.connect(validateMongoUri(), {
    serverSelectionTimeoutMS: 10_000,
    socketTimeoutMS: 45_000
  });
  await mongoose.connection.db.command({ ping: 1 });
}

module.exports = { connectDB, validateMongoUri };
