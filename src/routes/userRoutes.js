import express from "express";
import {
  getMe,
  updateProfile,
  toggleWishlist,
  markNotificationsRead,
  getAdminUsers,
  updateUserAdmin,
} from "../controllers/userController.js";
import { verifyJWT, requireRole } from "../middlewares/authMiddleware.js";

const router = express.Router();
router.get("/me", verifyJWT, getMe);
router.patch("/me", verifyJWT, updateProfile);
router.post("/wishlist/toggle", verifyJWT, toggleWishlist);
router.patch("/notifications/read", verifyJWT, markNotificationsRead);
router.get("/admin/all", verifyJWT, requireRole("admin"), getAdminUsers);
router.patch("/admin/:id", verifyJWT, requireRole("admin"), updateUserAdmin);
export default router;