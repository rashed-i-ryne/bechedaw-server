import express from "express";
import {
  getListings,
  getListingById,
  getMyListings,
  createListing,
  updateListing,
  deleteListing,
  getAdminListings,
  moderateListing,
} from "../controllers/listingController.js";
import { verifyJWT, requireRole, requireApprovedSeller } from "../middlewares/authMiddleware.js";

const router = express.Router();
router.get("/", getListings);
router.get("/seller/me", verifyJWT, requireApprovedSeller, getMyListings);
router.get("/admin/all", verifyJWT, requireRole("admin"), getAdminListings);
router.get("/:id", getListingById);
router.post("/", verifyJWT, requireApprovedSeller, createListing);
router.patch("/:id", verifyJWT, requireApprovedSeller, updateListing);
router.delete("/:id", verifyJWT, requireApprovedSeller, deleteListing);
router.patch("/:id/moderate", verifyJWT, requireRole("admin"), moderateListing);
export default router;