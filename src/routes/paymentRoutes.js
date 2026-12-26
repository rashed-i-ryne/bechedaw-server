import express from "express";
import {
  createCheckoutSession,
  verifyStripeSession,
  getTransactions,
} from "../controllers/paymentController.js";
import { verifyJWT } from "../middlewares/authMiddleware.js";

const router = express.Router();
router.post("/create-checkout-session", verifyJWT, createCheckoutSession);
router.post("/verify-session", verifyJWT, verifyStripeSession);
router.get("/transactions", verifyJWT, getTransactions);
export default router;