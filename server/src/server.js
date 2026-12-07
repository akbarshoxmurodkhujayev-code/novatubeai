require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");
const seed = require("./config/seedAdmin");

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();
    await seed();

    app.listen(PORT, () => {
      console.log(`NewTube AI server: http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Server xatosi:", error.message);
    process.exit(1);
  }
};

startServer();
