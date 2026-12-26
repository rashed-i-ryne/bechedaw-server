import { db } from "../config/db.js";
import { toObjectId } from "../utils/id.js";

export const getCategories = async (req, res, next) => {
  try {
    const includeInactive = req.query.all === "true";
    const match = includeInactive ? {} : { isActive: true };

    const categories = await db
      .collection("categories")
      .aggregate([
        { $match: match },
        {
          $lookup: {
            from: "listings",
            let: { catId: { $toString: "$_id" } },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ["$categoryId", "$$catId"] },
                      { $in: ["$status", ["approved", "active"]] },
                    ],
                  },
                },
              },
              { $count: "total" },
            ],
            as: "listingStats",
          },
        },
        {
          $project: {
            name: 1,
            description: 1,
            image: 1,
            isActive: 1,
            createdAt: 1,
            listingCount: { $ifNull: [{ $arrayElemAt: ["$listingStats.total", 0] }, 0] },
          },
        },
        { $sort: { name: 1 } },
      ])
      .toArray();

    res.json({ categories });
  } catch (err) {
    next(err);
  }
};

export const createCategory = async (req, res, next) => {
  try {
    const { name, description = "", image = "", isActive = true } = req.body;
    if (!name?.trim()) return res.status(400).json({ message: "Category name is required." });

    const doc = {
      name: name.trim(),
      description: description.trim(),
      image: image.trim(),
      isActive: Boolean(isActive),
      createdAt: new Date(),
    };
    const result = await db.collection("categories").insertOne(doc);
    res.status(201).json({ category: { _id: result.insertedId, ...doc } });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: "Category already exists." });
    next(err);
  }
};

export const updateCategory = async (req, res, next) => {
  try {
    const oid = toObjectId(req.params.id);
    if (!oid) return res.status(400).json({ message: "Invalid category ID." });

    const updates = {};
    ["name", "description", "image"].forEach((k) => {
      if (typeof req.body[k] === "string") updates[k] = req.body[k].trim();
    });
    if (typeof req.body.isActive === "boolean") updates.isActive = req.body.isActive;

    const result = await db
      .collection("categories")
      .findOneAndUpdate({ _id: oid }, { $set: updates }, { returnDocument: "after" });
    if (!result) return res.status(404).json({ message: "Category not found." });
    res.json({ category: result });
  } catch (err) {
    next(err);
  }
};

export const deleteCategory = async (req, res, next) => {
  try {
    const oid = toObjectId(req.params.id);
    if (!oid) return res.status(400).json({ message: "Invalid category ID." });

    const attachedCount = await db
      .collection("listings")
      .countDocuments({ categoryId: String(oid), status: { $ne: "archived" } });
    if (attachedCount > 0) {
      return res.status(400).json({
        message: `Cannot delete category with ${attachedCount} active listing(s) attached.`,
      });
    }

    const deleted = await db.collection("categories").deleteOne({ _id: oid });
    if (!deleted.deletedCount) return res.status(404).json({ message: "Category not found." });
    res.json({ message: "Category deleted." });
  } catch (err) {
    next(err);
  }
};