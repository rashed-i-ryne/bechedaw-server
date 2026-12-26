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

export const connectDB = async () => {
  await client.connect();
  await db.command({ ping: 1 });

  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("categories").createIndex({ name: 1 }, { unique: true }),
    db.collection("listings").createIndex({ status: 1, categoryId: 1, price: 1 }),
    db.collection("listings").createIndex({ title: "text", description: "text" }),
    db.collection("payments").createIndex({ transactionId: 1 }, { unique: true }),
    db.collection("reviews").createIndex({ orderId: 1 }, { unique: true }),
    db.collection("sellerApplications").createIndex({ userId: 1, status: 1 }),
    db.collection("notifications").createIndex({ userId: 1, createdAt: -1 }),
  ]);

  console.log(`MongoDB connected to database: ${dbName}`);
  return db;
};