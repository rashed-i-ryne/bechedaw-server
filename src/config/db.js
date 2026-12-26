import "dotenv/config";
import { MongoClient, ServerApiVersion } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.DB_NAME || "bechedaw_db";

if (!uri) {
  throw new Error("MONGODB_URI environment variable is required.");
}

export const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: false,
    deprecationErrors: true,
  },
});

export const db = client.db(dbName);

const ensureIndex = async (collectionName, keys, options = {}) => {
  try {
    await db.collection(collectionName).createIndex(keys, options);
  } catch (err) {
    if (err.code === 85 || err.code === 86) {
      console.warn(
        `Skipping index on "${collectionName}" (${err.codeName}): ${err.message}`
      );
      return;
    }
    throw err;
  }
};

export const connectDB = async () => {
  await client.connect();
  await db.command({ ping: 1 });

  await Promise.all([
    ensureIndex("users", { email: 1 }, { unique: true }),
    ensureIndex("categories", { name: 1 }, { unique: true }),
    ensureIndex("listings", { status: 1, categoryId: 1, price: 1 }),
    ensureIndex("listings", { title: "text", description: "text" }),
    ensureIndex("payments", { transactionId: 1 }, { unique: true }),
    ensureIndex("reviews", { orderId: 1 }, { unique: true }),
    ensureIndex("sellerApplications", { userId: 1, status: 1 }),
    ensureIndex("notifications", { userId: 1, createdAt: -1 }),
  ]);

  console.log(`MongoDB connected to database: ${dbName}`);
  return db;
};