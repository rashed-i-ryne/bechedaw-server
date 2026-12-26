import express from "express";
import {
  createOrder,
  getMyOrders,
  getSellerSales,
  getOrderById,
  updateOrderStatus,
  getAllOrdersAdmin,
} from "../controllers/orderController.js";
import { verifyJWT, requireRole, requireApprovedSeller } from "../middlewares/authMiddleware.js";

const router = express.Router();
router.post("/", verifyJWT, createOrder);
router.get("/me", verifyJWT, getMyOrders);
router.get("/seller/sales", verifyJWT, requireApprovedSeller, getSellerSales);
router.get("/admin/all", verifyJWT, requireRole("admin"), getAllOrdersAdmin);
router.get("/:id", verifyJWT, getOrderById);
router.patch("/:id/status", verifyJWT, updateOrderStatus);
export default router;