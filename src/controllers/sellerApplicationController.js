import { db } from "../config/db.js";
import { toObjectId, userIdQuery } from "../utils/id.js";
import { createNotification } from "../utils/notify.js";

export const applyForSeller = async (req, res, next) => {
  try {
    const { businessName, businessDescription, nidOrDocument } = req.body;
    if (!businessName?.trim() || !businessDescription?.trim()) {
      return res.status(400).json({ message: "Business name and description are required." });
    }
    if (req.user.role === "seller" && req.user.sellerStatus === "approved") {
      return res.status(400).json({ message: "You are already an approved seller." });
    }

    const pending = await db
      .collection("sellerApplications")
      .findOne({ userId: req.user.id, status: "pending" });
    if (pending) {
      return res.status(409).json({ message: "You already have a pending seller application." });
    }

    const doc = {
      userId: req.user.id,
      applicantName: req.user.name,
      applicantEmail: req.user.email,
      businessName: businessName.trim(),
      businessDescription: businessDescription.trim(),
      nidOrDocument: (nidOrDocument || "").trim(),
      status: "pending",
      reviewedBy: null,
      reviewedAt: null,
      createdAt: new Date(),
    };

    const result = await db.collection("sellerApplications").insertOne(doc);
    await db.collection("users").updateOne(userIdQuery(req.user.id), {
      $set: {
        businessName: doc.businessName,
        businessDescription: doc.businessDescription,
        sellerStatus: "pending",
        updatedAt: new Date(),
      },
    });

    res.status(201).json({ application: { ...doc, _id: String(result.insertedId) } });
  } catch (err) {
    next(err);
  }
};

export const getMyApplication = async (req, res, next) => {
  try {
    const application = await db
      .collection("sellerApplications")
      .findOne({ userId: req.user.id }, { sort: { createdAt: -1 } });
    res.json({ application, sellerStatus: req.user.sellerStatus, role: req.user.role });
  } catch (err) {
    next(err);
  }
};

export const getAllApplicationsAdmin = async (req, res, next) => {
  try {
    const filter = req.query.status ? { status: req.query.status } : {};
    const applications = await db
      .collection("sellerApplications")
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();
    res.json({ applications });
  } catch (err) {
    next(err);
  }
};

export const reviewApplicationAdmin = async (req, res, next) => {
  try {
    const oid = toObjectId(req.params.id);
    const { decision } = req.body;
    if (!oid || !["approved", "rejected"].includes(decision)) {
      return res.status(400).json({ message: "Valid decision (approved | rejected) is required." });
    }

    const appDoc = await db.collection("sellerApplications").findOneAndUpdate(
      { _id: oid },
      { $set: { status: decision, reviewedBy: req.user.id, reviewedAt: new Date() } },
      { returnDocument: "after" }
    );
    if (!appDoc) return res.status(404).json({ message: "Application not found." });

    const userUpdates =
      decision === "approved"
        ? {
            role: "seller",
            sellerStatus: "approved",
            businessName: appDoc.businessName,
            businessDescription: appDoc.businessDescription,
            updatedAt: new Date(),
          }
        : { sellerStatus: "rejected", updatedAt: new Date() };

    await db.collection("users").updateOne(userIdQuery(appDoc.userId), { $set: userUpdates });
    await createNotification({
      userId: appDoc.userId,
      title: `Seller Application ${decision === "approved" ? "Approved" : "Rejected"}`,
      message:
        decision === "approved"
          ? "Congratulations! Your seller dashboard is now unlocked."
          : "Your seller application was not approved. You may update your details and reapply.",
      type: decision === "approved" ? "success" : "warning",
      link: decision === "approved" ? "/dashboard/seller" : "/dashboard/user/become-seller",
    });

    res.json({ application: appDoc });
  } catch (err) {
    next(err);
  }
};