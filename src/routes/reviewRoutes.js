import express from "express";
import {
  createReview,
  getMyReviews,
  getPublicReviews,
  getAllReviewsAdmin,
  deleteReviewAdmin,
} from "../controllers/reviewController.js";
import { verifyJWT, requireRole } from "../middlewares/authMiddleware.js";

const router = express.Router();
router.get("/public", getPublicReviews);
router.get("/me", verifyJWT, getMyReviews);
router.get("/admin/all", verifyJWT, requireRole("admin"), getAllReviewsAdmin);
router.post("/", verifyJWT, createReview);
router.delete("/:id", verifyJWT, requireRole("admin"), deleteReviewAdmin);
export default router;