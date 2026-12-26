import express from "express";
import {
  applyForSeller,
  getMyApplication,
  getAllApplicationsAdmin,
  reviewApplicationAdmin,
} from "../controllers/sellerApplicationController.js";
import { verifyJWT, requireRole } from "../middlewares/authMiddleware.js";

const router = express.Router();
router.get("/me", verifyJWT, getMyApplication);
router.post("/", verifyJWT, applyForSeller);
router.get("/admin/all", verifyJWT, requireRole("admin"), getAllApplicationsAdmin);
router.patch("/:id/review", verifyJWT, requireRole("admin"), reviewApplicationAdmin);
export default router;