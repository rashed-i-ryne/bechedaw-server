import express from "express";
import { getCategories, createCategory, updateCategory, deleteCategory } from "../controllers/categoryController.js";
import { verifyJWT, requireRole } from "../middlewares/authMiddleware.js";

const router = express.Router();
router.get("/", getCategories);
router.post("/", verifyJWT, requireRole("admin"), createCategory);
router.patch("/:id", verifyJWT, requireRole("admin"), updateCategory);
router.delete("/:id", verifyJWT, requireRole("admin"), deleteCategory);
export default router;