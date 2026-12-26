import crypto from "crypto";
import { db } from "../config/db.js";
import { stripe } from "../config/stripe.js";
import { toObjectId } from "../utils/id.js";
import { createNotification } from "../utils/notify.js";

const finalizePaidOrder = async ({ orderId, transactionId, amount, method = "stripe", gatewayResponse = {} }) => {
  const oid = toObjectId(orderId);
  if (!oid) return null;

  const order = await db.collection("orders").findOne({ _id: oid });
  if (!order) return null;
  if (order.paymentStatus === "paid") return order;

  const existingTx = await db.collection("payments").findOne({ transactionId });
  if (!existingTx) {
    await db.collection("payments").insertOne({
      orderId: String(oid),
      buyerId: order.buyerId,
      sellerId: order.sellerId,
      transactionId,
      amount: Number(order.amount),
      method,
      status: "paid",
      gatewayResponse,
      createdAt: new Date(),
    });
  }

  await db.collection("orders").updateOne(
    { _id: oid },
    {
      $set: { paymentStatus: "paid", status: "confirmed", updatedAt: new Date() },
      $push: { timeline: { status: "confirmed", note: "Payment verified", at: new Date() } },
    }
  );

  await db
    .collection("listings")
    .updateOne({ _id: toObjectId(order.listingId) }, { $set: { status: "sold", updatedAt: new Date() } });

  await Promise.all([
    createNotification({
      userId: order.buyerId,
      title: "Payment Successful",
      message: `Your payment of ${order.amount} BDT is confirmed.`,
      type: "success",
      link: `/dashboard/user/orders/${String(oid)}`,
    }),
    createNotification({
      userId: order.sellerId,
      title: "Order Paid & Ready to Ship",
      message: `Order #${String(oid).slice(-6)} has been paid. Please ship the item.`,
      type: "info",
      link: "/dashboard/seller/sales",
    }),
  ]);

  return order;
};

export const createCheckoutSession = async (req, res, next) => {
  try {
    if (!stripe) return res.status(503).json({ message: "Stripe is not configured on this server." });

    const { orderId } = req.body;
    const oid = toObjectId(orderId);
    if (!oid) return res.status(400).json({ message: "Invalid order ID." });

    const order = await db.collection("orders").findOne({ _id: oid });
    if (!order) return res.status(404).json({ message: "Order not found." });
    if (order.buyerId !== req.user.id) {
      return res.status(403).json({ message: "You can only pay for your own order." });
    }
    if (order.status === "cancelled" || order.status === "refunded") {
      return res.status(400).json({ message: "Cannot pay for a cancelled or refunded order." });
    }
    if (order.paymentStatus === "paid") {
      return res.status(409).json({ message: "This order is already paid." });
    }

    const listing = await db.collection("listings").findOne({ _id: toObjectId(order.listingId) });
    if (!listing) return res.status(404).json({ message: "Listing no longer exists." });

    const amount = Number(listing.price); // DB source of truth
    const clientUrl = (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/$/, "");

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: req.user.email,
      metadata: { orderId: String(oid), buyerId: req.user.id },
      line_items: [
        {
          price_data: {
            currency: "bdt",
            product_data: {
              name: listing.title,
              description: `Condition: ${listing.condition} | Location: ${listing.location}`,
              images: listing.images?.[0] ? [listing.images[0]] : [],
            },
            unit_amount: Math.round(amount * 100),
          },
          quantity: 1,
        },
      ],
      success_url: `${clientUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}&order_id=${String(oid)}`,
      cancel_url: `${clientUrl}/checkout/cancel?order_id=${String(oid)}`,
    });

    res.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    next(err);
  }
};

export const verifyStripeSession = async (req, res, next) => {
  try {
    if (!stripe) return res.status(503).json({ message: "Stripe is not configured." });

    const { sessionId } = req.body;
    if (!sessionId) return res.status(400).json({ message: "sessionId is required." });

    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== "paid") {
      return res.status(400).json({ message: "Payment has not been completed yet." });
    }

    const orderId = session.metadata?.orderId;
    const transactionId = session.payment_intent || `stripe_${session.id}`;
    const order = await finalizePaidOrder({
      orderId,
      transactionId: String(transactionId),
      amount: Number(session.amount_total || 0) / 100,
      method: "stripe",
      gatewayResponse: { sessionId: session.id, status: session.payment_status },
    });

    if (!order) return res.status(404).json({ message: "Related order not found." });
    if (order.buyerId !== req.user.id && req.user.role !== "admin") {
      return res.status(403).json({ message: "Forbidden." });
    }

    res.json({ message: "Payment verified successfully.", orderId: String(order._id), transactionId });
  } catch (err) {
    next(err);
  }
};

export const stripeWebhook = async (req, res) => {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(400).send("Stripe webhook not configured.");
  }
  try {
    const sig = req.headers["stripe-signature"];
    const event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);

    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      if (session.payment_status === "paid" && session.metadata?.orderId) {
        await finalizePaidOrder({
          orderId: session.metadata.orderId,
          transactionId: String(session.payment_intent || `wh_${session.id}`),
          amount: Number(session.amount_total || 0) / 100,
          method: "stripe",
          gatewayResponse: { eventId: event.id, sessionId: session.id },
        });
      }
    }

    res.json({ received: true });
  } catch (err) {
    res.status(400).send(`Webhook Error: ${err.message}`);
  }
};

export const getTransactions = async (req, res, next) => {
  try {
    const filter =
      req.user.role === "admin"
        ? {}
        : { $or: [{ buyerId: req.user.id }, { sellerId: req.user.id }] };
    const payments = await db.collection("payments").find(filter).sort({ createdAt: -1 }).toArray();
    res.json({ payments });
  } catch (err) {
    next(err);
  }
};

export const generateTxId = () => `BDW-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;