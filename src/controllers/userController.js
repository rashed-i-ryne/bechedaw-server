import { db } from "../config/db.js";
import { userIdQuery, serializeUser } from "../utils/id.js";
import { createNotification } from "../utils/notify.js";

export const getMe = async (req, res, next) => {
  try {
    const notifications = await db
      .collection("notifications")
      .find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .limit(15)
      .toArray();
    res.json({ user: req.user, notifications });
  } catch (err) {
    next(err);
  }
};

export const updateProfile = async (req, res, next) => {
  try {
    const allowed = ["name", "phone", "address", "profileImage", "businessName", "businessDescription"];
    const updates = { updatedAt: new Date() };
    allowed.forEach((field) => {
      if (typeof req.body[field] === "string") updates[field] = req.body[field].trim();
    });
    if (updates.profileImage) updates.image = updates.profileImage;

    const updated = await db
      .collection("users")
      .findOneAndUpdate(userIdQuery(req.user.id), { $set: updates }, { returnDocument: "after" });
    res.json({ user: serializeUser(updated) });
  } catch (err) {
    next(err);
  }
};

export const toggleWishlist = async (req, res, next) => {
  try {
    const { listingId } = req.body;
    if (!listingId) return res.status(400).json({ message: "listingId is required." });

    const exists = (req.user.wishlist || []).includes(listingId);
    const op = exists ? { $pull: { wishlist: listingId } } : { $addToSet: { wishlist: listingId } };

    const updated = await db
      .collection("users")
      .findOneAndUpdate(userIdQuery(req.user.id), op, { returnDocument: "after" });
    res.json({ wishlist: updated?.wishlist || [], saved: !exists });
  } catch (err) {
    next(err);
  }
};

export const markNotificationsRead = async (req, res, next) => {
  try {
    await db.collection("notifications").updateMany({ userId: req.user.id }, { $set: { isRead: true } });
    res.json({ message: "All notifications marked as read." });
  } catch (err) {
    next(err);
  }
};

export const getAdminUsers = async (req, res, next) => {
  try {
    const { role = "", sellerStatus = "", search = "" } = req.query;
    const filter = {};
    if (role) filter.role = role;
    if (sellerStatus) filter.sellerStatus = sellerStatus;
    if (search.trim()) {
      const rx = { $regex: search.trim(), $options: "i" };
      filter.$or = [{ name: rx }, { email: rx }];
    }

    const users = await db.collection("users").find(filter).sort({ createdAt: -1 }).toArray();
    res.json({ users: users.map(serializeUser) });
  } catch (err) {
    next(err);
  }
};

export const updateUserAdmin = async (req, res, next) => {
  try {
    const targetId = req.params.id;
    const { isBanned, role, sellerStatus } = req.body;
    const updates = { updatedAt: new Date() };

    if (typeof isBanned === "boolean") updates.isBanned = isBanned;
    if (["user", "seller", "admin"].includes(role)) updates.role = role;
    if (["none", "pending", "approved", "rejected"].includes(sellerStatus)) {
      updates.sellerStatus = sellerStatus;
    }

    const updated = await db
      .collection("users")
      .findOneAndUpdate(userIdQuery(targetId), { $set: updates }, { returnDocument: "after" });
    if (!updated) return res.status(404).json({ message: "User not found." });

    if (role === "seller" && sellerStatus === "approved") {
      await createNotification({
        userId: String(updated.id || updated._id),
        title: "Promoted to Verified Seller",
        message: "An admin promoted your account to Seller. You can now create listings.",
        type: "success",
        link: "/dashboard/seller",
      });
    }

    res.json({ user: serializeUser(updated) });
  } catch (err) {
    next(err);
  }
};