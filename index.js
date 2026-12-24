require("dotenv").config();
const { MongoClient } = require("mongodb");
const app = require("./src/app");

const PORT = process.env.PORT || 8000;
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.DB_NAME || "bechedaw";

const startServer = async () => {
  try {
    if (!MONGODB_URI) {
      throw new Error("MONGODB_URI is missing in .env");
    }

    const client = new MongoClient(MONGODB_URI);
    await client.connect();
    app.locals.db = client.db(DB_NAME);
    console.log(`Connected to MongoDB database: ${DB_NAME}`);

    app.listen(PORT, () => {
      console.log(`Bechedaw server running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
};

startServer();