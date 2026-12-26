import { db } from "../config/db.js";
import { toObjectId, userIdQuery } from "../utils/id.js";
import { createNotification } from "../utils/notify.js";

const enrichOrders = async (orders) => {
  const listings = await db.collection("listings").find().toArray();
  const lMap = Object.fromEntries(listings.map((l) => [String(l._id), l]));

  return Promise.all(
    orders.map(async (o) => {
      const [buyer, seller] = await Promise.all([
        db.collection("users").findOne(userIdQuery(o.buyerId)),
        db.collection("users").findOne(userIdQuery(o.sellerId)),
      ]);
      const listing = lMap[o.listingId];
      return {
        ...o,
        _id: String(o._id),
        listingTitle: listing?.title || o.listingSnapshot?.title || "Item",
        listingImage: listing?.images?.[0] || o.listingSnapshot?.image || "",
        buyerName: buyer?.name || "Buyer",
        buyerEmail: buyer?.email || "",
        sellerName: seller?.businessName || seller?.name || "Seller",
      };
    })
  );
};

export const createOrder = async (req, res, next) => {
  try {
    const { listingId, shippingAddress } = req.body;
    const oid = toObjectId(listingId);
    if (!oid) return res.status(400).json({ message: "Invalid listing ID." });
    if (!shippingAddress?.trim()) {
      return res.status(400).json({ message: "Shipping address is required." });
    }

    const listing = await db.collection("listings").findOne({ _id: oid });
    if (!listing || !["approved", "active"].includes(listing.status)) {
      return res.status(400).json({ message: "This listing is not available for purchase." });
    }
    if (listing.sellerId === req.user.id) {
      return res.status(400).json({ message: "You cannot purchase your own listing." });
    }

    const existingPaid = await db.collection("orders").findOne({
      listingId: String(oid),
      paymentStatus: "paid",
      status: { $ne: "refunded" },
    });
    if (existingPaid) {
      return res.status(409).json({ message: "This item has already been sold." });
    }

    const doc = {
      buyerId: req.user.id,
      sellerId: listing.sellerId,
      listingId: String(oid),
      listingSnapshot: { title: listing.title, image: listing.images?.[0] || "", price: listing.price },
      amount: Number(listing.price), // Always computed from DB
      status: "pending",
      paymentStatus: "unpaid",
      shippingAddress: shippingAddress.trim(),
      timeline: [{ status: "pending", note: "Order created", at: new Date() }],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await db.collection("orders").insertOne(doc);
    await createNotification({
      userId: listing.sellerId,
      title: "New Order Placed",
      message: `${req.user.name} placed an order for "${listing.title}" (${listing.price} BDT).`,
      type: "info",
      link: "/dashboard/seller/sales",
    });

    res.status(201).json({ order: { ...doc, _id: String(result.insertedId) } });
  } catch (err) {
    next(err);
  }
};

export const getMyOrders = async (req, res, next) => {
  try {
    const orders = await db
      .collection("orders")
      .find({ buyerId: req.user.id })
      .sort({ createdAt: -1 })
      .toArray();
    const enriched = await enrichOrders(orders);
    res.json({ orders: enriched });
  } catch (err) {
    next(err);
  }
};

export const getSellerSales = async (req, res, next) => {
  try {
    const orders = await db
      .collection("orders")
      .find({ sellerId: req.user.id })
      .sort({ createdAt: -1 })
      .toArray();
    const enriched = await enrichOrders(orders);
    res.json({ orders: enriched });
  } catch (err) {
    next(err);
  }
};

export const getOrderById = async (req, res, next) => {
  try {
    const oid = toObjectId(req.params.id);
    if (!oid) return res.status(400).json({ message: "Invalid order ID." });

    const order = await db.collection("orders").findOne({ _id: oid });
    if (!order) return res.status(404).json({ message: "Order not found." });

    const allowed =
      req.user.role === "admin" ||
      order.buyerId === req.user.id ||
      order.sellerId === req.user.id;
    if (!allowed) return res.status(403).json({ message: "Unauthorized access to this order." });

    const [enriched] = await enrichOrders([order]);
    const [payment, review] = await Promise.all([
      db.collection("payments").findOne({ orderId: String(oid), status: { $in: ["paid", "refunded"] } }),
      db.collection("reviews").findOne({ orderId: String(oid) }),
    ]);

    res.json({ order: enriched, payment, review });
  } catch (err) {
    next(err);
  }
};

export const updateOrderStatus = async (req, res, next) => {
  try {
    const oid = toObjectId(req.params.id);
    if (!oid) return res.status(400).json({ message: "Invalid order ID." });

    const { status } = req.body;
    const order = await db.collection("orders").findOne({ _id: oid });
    if (!order) return res.status(404).json({ message: "Order not found." });

    const isAdmin = req.user.role === "admin";
    const isSeller = order.sellerId === req.user.id;
    const isBuyer = order.buyerId === req.user.id;

    const validTransitions = {
      shipped: isAdmin || (isSeller && order.paymentStatus === "paid" && order.status === "confirmed"),
      delivered:
        isAdmin ||
        (isBuyer && order.status === "shipped") ||
        (isSeller && order.status === "shipped"),
      cancelled:
        isAdmin || ((isBuyer || isSeller) && order.status === "pending" && order.paymentStatus !== "paid"),
      refunded: isAdmin && order.paymentStatus === "paid",
      confirmed: isAdmin && order.paymentStatus === "paid",
    };

    if (!validTransitions[status]) {
      return res.status(403).json({ message: `Status change to "${status}" is not permitted.` });
    }

    const updates = { status, updatedAt: new Date() };
    if (status === "refunded") updates.paymentStatus = "refunded";

    await db.collection("orders").updateOne(
      { _id: oid },
      {
        $set: updates,
        $push: { timeline: { status, note: `Updated by ${req.user.role}`, at: new Date() } },
      }
    );

    if (status === "refunded") {
      await db.collection("payments").updateMany({ orderId: String(oid) }, { $set: { status: "refunded" } });
      await db
        .collection("listings")
        .updateOne({ _id: toObjectId(order.listingId) }, { $set: { status: "approved" } });
    }

    const targetUser = isBuyer ? order.sellerId : order.buyerId;
    await createNotification({
      userId: targetUser,
      title: `Order ${status.charAt(0).toUpperCase() + status.slice(1)}`,
      message: `Order #${String(oid).slice(-6)} is now ${status}.`,
      type: status === "refunded" || status === "cancelled" ? "warning" : "success",
      link: `/dashboard/${isBuyer ? "seller/sales" : `user/orders/${String(oid)}`}`,
    });

    res.json({ message: `Order updated to ${status}.` });
  } catch (err) {
    next(err);
  }
};

export const getAllOrdersAdmin = async (req, res, next) => {
  try {
    const { status = "", paymentStatus = "", search = "" } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (paymentStatus) filter.paymentStatus = paymentStatus;
    if (search.trim()) {
      const oid = toObjectId(search.trim());
      filter.$or = oid
        ? [{ _id: oid }, { buyerId: search.trim() }]
        : [{ "listingSnapshot.title": { $regex: search.trim(), $options: "i" } }];
    }

    const orders = await db.collection("orders").find(filter).sort({ createdAt: -1 }).toArray();
    const enriched = await enrichOrders(orders);
    res.json({ orders: enriched });
  } catch (err) {
    next(err);
  }
};