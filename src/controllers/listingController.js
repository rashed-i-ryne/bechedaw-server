import { db } from "../config/db.js";
import { toObjectId, userIdQuery } from "../utils/id.js";
import { createNotification } from "../utils/notify.js";

const VALID_CONDITIONS = ["new", "like-new", "used", "refurbished"];
const SORT_MAP = {
  newest: { createdAt: -1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  popular: { views: -1, createdAt: -1 },
};

const attachCategoryNames = async (listings) => {
  const cats = await db.collection("categories").find().toArray();
  const map = Object.fromEntries(cats.map((c) => [String(c._id), c.name]));
  return listings.map((l) => ({
    ...l,
    _id: String(l._id),
    categoryName: map[l.categoryId] || "Uncategorized",
  }));
};

export const getListings = async (req, res, next) => {
  try {
    const {
      search = "",
      category = "",
      minPrice,
      maxPrice,
      condition = "",
      location = "",
      featured,
      sort = "newest",
      page = 1,
      limit = 8,
    } = req.query;

    const filter = { status: { $in: ["approved", "active"] } };

    if (search.trim()) {
      const rx = { $regex: search.trim(), $options: "i" };
      filter.$or = [{ title: rx }, { description: rx }];
    }
    if (category.trim()) filter.categoryId = category.trim();
    if (condition.trim() && VALID_CONDITIONS.includes(condition.trim())) {
      filter.condition = condition.trim();
    }
    if (location.trim()) filter.location = { $regex: location.trim(), $options: "i" };
    if (featured === "true") filter.isFeatured = true;

    const min = minPrice !== undefined && minPrice !== "" ? Number(minPrice) : null;
    const max = maxPrice !== undefined && maxPrice !== "" ? Number(maxPrice) : null;
    if ((min !== null && !Number.isNaN(min)) || (max !== null && !Number.isNaN(max))) {
      filter.price = {};
      if (min !== null && !Number.isNaN(min)) filter.price.$gte = min;
      if (max !== null && !Number.isNaN(max)) filter.price.$lte = max;
    }

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(24, Math.max(1, Number(limit) || 8));
    const sortQuery = SORT_MAP[sort] || SORT_MAP.newest;

    const [items, total] = await Promise.all([
      db
        .collection("listings")
        .find(filter)
        .sort(sortQuery)
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .toArray(),
      db.collection("listings").countDocuments(filter),
    ]);

    const listings = await attachCategoryNames(items);
    res.json({
      listings,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getListingById = async (req, res, next) => {
  try {
    const oid = toObjectId(req.params.id);
    if (!oid) return res.status(400).json({ message: "Invalid listing ID." });

    const listing = await db.collection("listings").findOneAndUpdate(
      { _id: oid },
      { $inc: { views: 1 } },
      { returnDocument: "after" }
    );
    if (!listing) return res.status(404).json({ message: "Listing not found." });

    const [category, sellerRaw, reviews] = await Promise.all([
      toObjectId(listing.categoryId)
        ? db.collection("categories").findOne({ _id: toObjectId(listing.categoryId) })
        : null,
      db.collection("users").findOne(userIdQuery(listing.sellerId)),
      db.collection("reviews").find({ sellerId: listing.sellerId }).sort({ createdAt: -1 }).limit(10).toArray(),
    ]);

    const avgRating = reviews.length
      ? Number((reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviews.length).toFixed(1))
      : 0;

    res.json({
      listing: {
        ...listing,
        _id: String(listing._id),
        categoryName: category?.name || "Uncategorized",
      },
      seller: sellerRaw
        ? {
            id: String(sellerRaw.id || sellerRaw._id),
            name: sellerRaw.name,
            businessName: sellerRaw.businessName || sellerRaw.name,
            profileImage: sellerRaw.profileImage || sellerRaw.image || "",
            sellerStatus: sellerRaw.sellerStatus,
            avgRating,
            reviewCount: reviews.length,
          }
        : null,
      reviews,
    });
  } catch (err) {
    next(err);
  }
};

export const getMyListings = async (req, res, next) => {
  try {
    const items = await db
      .collection("listings")
      .find({ sellerId: req.user.id, status: { $ne: "archived" } })
      .sort({ createdAt: -1 })
      .toArray();
    const listings = await attachCategoryNames(items);
    res.json({ listings });
  } catch (err) {
    next(err);
  }
};

export const createListing = async (req, res, next) => {
  try {
    const { title, description, images, price, categoryId, condition, location } = req.body;
    const numericPrice = Number(price);

    if (!title?.trim() || !description?.trim() || !location?.trim()) {
      return res.status(400).json({ message: "Title, description, and location are required." });
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 60) {
      return res.status(400).json({ message: "Price must be a valid amount of at least 60 BDT." });
    }
    if (!VALID_CONDITIONS.includes(condition)) {
      return res.status(400).json({ message: "Invalid condition selected." });
    }
    const catOid = toObjectId(categoryId);
    if (!catOid || !(await db.collection("categories").findOne({ _id: catOid }))) {
      return res.status(400).json({ message: "Please select a valid category." });
    }
    const cleanImages = (Array.isArray(images) ? images : [images])
      .map((img) => String(img || "").trim())
      .filter((img) => img.startsWith("http://") || img.startsWith("https://"));
    if (!cleanImages.length) {
      return res.status(400).json({ message: "At least one valid image URL is required." });
    }

    const doc = {
      title: title.trim(),
      description: description.trim(),
      images: cleanImages,
      price: Math.round(numericPrice),
      categoryId: String(catOid),
      condition,
      location: location.trim(),
      sellerId: req.user.id,
      status: "pending",
      isFeatured: false,
      views: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await db.collection("listings").insertOne(doc);
    res.status(201).json({ listing: { ...doc, _id: String(result.insertedId) } });
  } catch (err) {
    next(err);
  }
};

export const updateListing = async (req, res, next) => {
  try {
    const oid = toObjectId(req.params.id);
    if (!oid) return res.status(400).json({ message: "Invalid listing ID." });

    const existing = await db.collection("listings").findOne({ _id: oid });
    if (!existing) return res.status(404).json({ message: "Listing not found." });

    if (req.user.role !== "admin" && existing.sellerId !== req.user.id) {
      return res.status(403).json({ message: "You can only edit your own listings." });
    }

    const confirmedOrder = await db.collection("orders").findOne({
      listingId: String(oid),
      status: { $in: ["confirmed", "shipped", "delivered"] },
    });

    const updates = { updatedAt: new Date() };
    if (typeof req.body.title === "string" && req.body.title.trim()) updates.title = req.body.title.trim();
    if (typeof req.body.description === "string" && req.body.description.trim()) {
      updates.description = req.body.description.trim();
    }
    if (typeof req.body.location === "string" && req.body.location.trim()) {
      updates.location = req.body.location.trim();
    }
    if (VALID_CONDITIONS.includes(req.body.condition)) updates.condition = req.body.condition;

    if (!confirmedOrder && req.body.price !== undefined) {
      const p = Number(req.body.price);
      if (!Number.isFinite(p) || p < 60) {
        return res.status(400).json({ message: "Price must be at least 60 BDT." });
      }
      updates.price = Math.round(p);
    }

    if (req.body.categoryId && toObjectId(req.body.categoryId)) {
      updates.categoryId = String(toObjectId(req.body.categoryId));
    }
    if (Array.isArray(req.body.images)) {
      const cleanImages = req.body.images
        .map((img) => String(img || "").trim())
        .filter((img) => img.startsWith("http://") || img.startsWith("https://"));
      if (cleanImages.length) updates.images = cleanImages;
    }

    if (req.user.role !== "admin" && existing.status === "rejected") {
      updates.status = "pending";
    }

    const updated = await db
      .collection("listings")
      .findOneAndUpdate({ _id: oid }, { $set: updates }, { returnDocument: "after" });
    res.json({ listing: { ...updated, _id: String(updated._id) } });
  } catch (err) {
    next(err);
  }
};

export const deleteListing = async (req, res, next) => {
  try {
    const oid = toObjectId(req.params.id);
    if (!oid) return res.status(400).json({ message: "Invalid listing ID." });

    const existing = await db.collection("listings").findOne({ _id: oid });
    if (!existing) return res.status(404).json({ message: "Listing not found." });

    if (req.user.role !== "admin" && existing.sellerId !== req.user.id) {
      return res.status(403).json({ message: "You can only delete your own listings." });
    }

    const hasOrders = await db.collection("orders").countDocuments({ listingId: String(oid) });
    if (hasOrders > 0) {
      await db
        .collection("listings")
        .updateOne({ _id: oid }, { $set: { status: "archived", isFeatured: false, updatedAt: new Date() } });
      return res.json({ message: "Listing archived to preserve existing order history." });
    }

    await db.collection("listings").deleteOne({ _id: oid });
    res.json({ message: "Listing deleted permanently." });
  } catch (err) {
    next(err);
  }
};

export const getAdminListings = async (req, res, next) => {
  try {
    const { status = "", search = "" } = req.query;
    const filter = { status: { $ne: "archived" } };
    if (status) filter.status = status;
    if (search.trim()) filter.title = { $regex: search.trim(), $options: "i" };

    const items = await db.collection("listings").find(filter).sort({ createdAt: -1 }).toArray();
    const listings = await attachCategoryNames(items);
    res.json({ listings });
  } catch (err) {
    next(err);
  }
};

export const moderateListing = async (req, res, next) => {
  try {
    const oid = toObjectId(req.params.id);
    if (!oid) return res.status(400).json({ message: "Invalid listing ID." });

    const { status, isFeatured } = req.body;
    const updates = { updatedAt: new Date() };
    if (["pending", "approved", "active", "rejected", "sold"].includes(status)) updates.status = status;
    if (typeof isFeatured === "boolean") updates.isFeatured = isFeatured;

    const updated = await db
      .collection("listings")
      .findOneAndUpdate({ _id: oid }, { $set: updates }, { returnDocument: "after" });
    if (!updated) return res.status(404).json({ message: "Listing not found." });

    if (status === "approved" || status === "rejected") {
      await createNotification({
        userId: updated.sellerId,
        title: `Listing ${status === "approved" ? "Approved" : "Rejected"}`,
        message: `Your listing "${updated.title}" has been ${status} by an admin.`,
        type: status === "approved" ? "success" : "warning",
        link: "/dashboard/seller/listings",
      });
    }

    res.json({ listing: { ...updated, _id: String(updated._id) } });
  } catch (err) {
    next(err);
  }
};