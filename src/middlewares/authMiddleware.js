import { createRemoteJWKSet, jwtVerify } from "jose";
import { db } from "../config/db.js";
import { userIdQuery, serializeUser } from "../utils/id.js";

const serverUrl = (process.env.BETTER_AUTH_URL || "http://localhost:8000").replace(/\/$/, "");
const JWKS = createRemoteJWKSet(new URL(`${serverUrl}/api/auth/jwks`));

export const verifyJWT = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    if (!token) {
      return res.status(401).json({ message: "Authentication token required." });
    }

    const { payload } = await jwtVerify(token, JWKS, {
      issuer: serverUrl,
      audience: serverUrl,
    });

    const uid = payload.id || payload.sub;
    const rawUser = await db.collection("users").findOne(userIdQuery(uid));
    if (!rawUser) {
      return res.status(401).json({ message: "Account not found." });
    }

    const user = serializeUser(rawUser);
    if (user.isBanned) {
      return res.status(403).json({ message: "Your account has been suspended. Contact support." });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid or expired authentication token." });
  }
};

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: "Unauthorized." });
  }
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ message: "You do not have permission to access this resource." });
  }
  next();
};

export const requireApprovedSeller = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: "Unauthorized." });
  }
  if (req.user.role === "admin") return next();
  if (req.user.role !== "seller" || req.user.sellerStatus !== "approved") {
    return res.status(403).json({
      message: "Approved seller status is required to perform this action.",
      sellerStatus: req.user.sellerStatus,
    });
  }
  next();
};