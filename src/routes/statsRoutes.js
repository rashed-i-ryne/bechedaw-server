import express from "express";
import { getUserStats, getSellerStats, getAdminStats } from "../controllers/statsController.js";
import { verifyJWT, requireRole, requireApprovedSeller } from "../middlewares/authMiddleware.js";

const router = express.Router();
router.get("/user", verifyJWT, getUserStats);
router.get("/seller", verifyJWT, requireApprovedSeller, getSellerStats);
router.get("/admin", verifyJWT, requireRole("admin"), getAdminStats);
export default router;