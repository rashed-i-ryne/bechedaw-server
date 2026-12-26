import { db } from "../config/db.js";

export const createNotification = async ({ userId, title, message, type = "info", link = "" }) => {
  if (!userId) return;
  await db.collection("notifications").insertOne({
    userId: String(userId),
    title,
    message,
    type,
    link,
    isRead: false,
    createdAt: new Date(),
  });
};