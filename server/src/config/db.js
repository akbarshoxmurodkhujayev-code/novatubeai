
const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI sozlanmagan");
    }

    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB muvaffaqiyatli ulandi");
  } catch (error) {
    console.error("MongoDB ulanish xatosi:", error.message);
    process.exit(1);
  }
};

module.exports = connectDB;
