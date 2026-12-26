import { db } from "../config/db.js";
import { toObjectId } from "../utils/id.js";

export const createReview = async (req, res, next) => {
  try {
    const { orderId, rating, comment = "" } = req.body;
    const oid = toObjectId(orderId);
    const numRating = Number(rating);

    if (!oid) return res.status(400).json({ message: "Valid orderId required." });
    if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
      return res.status(400).json({ message: "Rating must be an integer between 1 and 5." });
    }

    const order = await db.collection("orders").findOne({ _id: oid });
    if (!order) return res.status(404).json({ message: "Order not found." });
    if (order.buyerId !== req.user.id) {
      return res.status(403).json({ message: "Only the buyer of this order can submit a review." });
    }
    if (order.status !== "delivered") {
      return res.status(400).json({ message: "You can only review delivered orders." });
    }

    const doc = {
      orderId: String(oid),
      reviewerId: req.user.id,
      reviewerName: req.user.name,
      sellerId: order.sellerId,
      listingId: order.listingId,
      listingTitle: order.listingSnapshot?.title || "Item",
      rating: numRating,
      comment: comment.trim(),
      createdAt: new Date(),
    };

    const result = await db.collection("reviews").insertOne(doc);
    res.status(201).json({ review: { ...doc, _id: String(result.insertedId) } });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "You have already reviewed this order." });
    }
    next(err);
  }
};

export const getMyReviews = async (req, res, next) => {
  try {
    const reviews = await db
      .collection("reviews")
      .find({ reviewerId: req.user.id })
      .sort({ createdAt: -1 })
      .toArray();
    res.json({ reviews });
  } catch (err) {
    next(err);
  }
};

export const getPublicReviews = async (req, res, next) => {
  try {
    const reviews = await db
      .collection("reviews")
      .find({ rating: { $gte: 4 } })
      .sort({ createdAt: -1 })
      .limit(6)
      .toArray();
    res.json({ reviews });
  } catch (err) {
    next(err);
  }
};

export const getAllReviewsAdmin = async (req, res, next) => {
  try {
    const reviews = await db.collection("reviews").find().sort({ createdAt: -1 }).toArray();
    res.json({ reviews });
  } catch (err) {
    next(err);
  }
};

export const deleteReviewAdmin = async (req, res, next) => {
  try {
    const oid = toObjectId(req.params.id);
    if (!oid) return res.status(400).json({ message: "Invalid review ID." });
    const result = await db.collection("reviews").deleteOne({ _id: oid });
    if (!result.deletedCount) return res.status(404).json({ message: "Review not found." });
    res.json({ message: "Review removed." });
  } catch (err) {
    next(err);
  }
};