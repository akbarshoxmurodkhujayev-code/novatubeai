const mongoose = require("mongoose");
const User = require("../models/User");
const { StartupError } = require("./startupDiagnostics");

function validateMongoUri() {
  const uri = process.env.MONGO_URI;
  if (!uri?.trim()) throw new StartupError("required_value_missing", "MONGO_URI");
  if (!/^mongodb(?:\+srv)?:\/\//.test(uri)) throw new StartupError("expected_mongodb_connection_uri", "MONGO_URI");
  return uri;
}

async function connectDB({ initializeModels = true } = {}) {
  await mongoose.connect(validateMongoUri(), {
    serverSelectionTimeoutMS: 10_000,
    socketTimeoutMS: 45_000,
    ...(initializeModels ? {} : { autoCreate: false, autoIndex: false })
  });
  const expectedName = process.env.MONGO_DB_NAME?.trim();
  if (expectedName && mongoose.connection.name !== expectedName) {
    throw new StartupError("mongodb_database_name_does_not_match", "MONGO_DB_NAME");
  }
  await mongoose.connection.db.command({ ping: 1 });
  return { databaseNameChecked: Boolean(expectedName), userCollection: User.collection.name };
}

module.exports = { connectDB, validateMongoUri };
