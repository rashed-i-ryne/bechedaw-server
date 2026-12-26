import { ObjectId } from "mongodb";

export const toObjectId = (value) => {
  if (!value) return null;
  if (value instanceof ObjectId) return value;
  return ObjectId.isValid(value) && String(new ObjectId(value)) === String(value)
    ? new ObjectId(value)
    : null;
};

export const userIdQuery = (id) => {
  const oid = toObjectId(id);
  return oid ? { $or: [{ _id: oid }, { id: String(id) }] } : { $or: [{ _id: String(id) }, { id: String(id) }] };
};

export const serializeUser = (u) => {
  if (!u) return null;
  const { password, ...safe } = u;
  return {
    ...safe,
    _id: String(u._id),
    id: String(u.id || u._id),
    role: u.role || "user",
    sellerStatus: u.sellerStatus || "none",
    isBanned: Boolean(u.isBanned),
    wishlist: Array.isArray(u.wishlist) ? u.wishlist : [],
  };
};