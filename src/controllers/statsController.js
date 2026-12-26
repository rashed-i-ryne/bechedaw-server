import { db } from "../config/db.js";

const monthLabel = (year, month) =>
  new Date(year, month - 1, 1).toLocaleString("en-US", { month: "short", year: "2-digit" });

export const getUserStats = async (req, res, next) => {
  try {
    const [orderAgg, recentOrders, recentReviews] = await Promise.all([
      db
        .collection("orders")
        .aggregate([
          { $match: { buyerId: req.user.id } },
          {
            $group: {
              _id: null,
              totalOrders: { $sum: 1 },
              totalSpent: {
                $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] },
              },
            },
          },
        ])
        .toArray(),
      db.collection("orders").find({ buyerId: req.user.id }).sort({ createdAt: -1 }).limit(5).toArray(),
      db.collection("reviews").find({ reviewerId: req.user.id }).sort({ createdAt: -1 }).limit(5).toArray(),
    ]);

    res.json({
      totalOrders: orderAgg[0]?.totalOrders || 0,
      totalSpent: orderAgg[0]?.totalSpent || 0,
      wishlistCount: (req.user.wishlist || []).length,
      recentOrders,
      recentReviews,
    });
  } catch (err) {
    next(err);
  }
};

export const getSellerStats = async (req, res, next) => {
  try {
    const sellerId = req.user.id;
    const [listingDist, orderAgg, monthlyRev, recentOrders] = await Promise.all([
      db
        .collection("listings")
        .aggregate([
          { $match: { sellerId, status: { $ne: "archived" } } },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ])
        .toArray(),
      db
        .collection("orders")
        .aggregate([
          { $match: { sellerId } },
          {
            $group: {
              _id: null,
              totalOrders: { $sum: 1 },
              totalRevenue: {
                $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] },
              },
              pendingShipments: {
                $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, 1, 0] },
              },
            },
          },
        ])
        .toArray(),
      db
        .collection("payments")
        .aggregate([
          { $match: { sellerId, status: "paid" } },
          {
            $group: {
              _id: { y: { $year: "$createdAt" }, m: { $month: "$createdAt" } },
              revenue: { $sum: "$amount" },
              orders: { $sum: 1 },
            },
          },
          { $sort: { "_id.y": 1, "_id.m": 1 } },
        ])
        .toArray(),
      db.collection("orders").find({ sellerId }).sort({ createdAt: -1 }).limit(5).toArray(),
    ]);

    const statusCounts = listingDist.reduce((acc, item) => ({ ...acc, [item._id]: item.count }), {});

    res.json({
      totalListings: Object.values(statusCounts).reduce((a, b) => a + b, 0),
      listingDistribution: listingDist.map((d) => ({ status: d._id, count: d.count })),
      activeListings: (statusCounts.approved || 0) + (statusCounts.active || 0),
      pendingListings: statusCounts.pending || 0,
      soldListings: statusCounts.sold || 0,
      totalOrders: orderAgg[0]?.totalOrders || 0,
      totalRevenue: orderAgg[0]?.totalRevenue || 0,
      pendingShipments: orderAgg[0]?.pendingShipments || 0,
      monthlyRevenue: monthlyRev.map((m) => ({
        month: monthLabel(m._id.y, m._id.m),
        revenue: m.revenue,
        orders: m.orders,
      })),
      recentOrders,
    });
  } catch (err) {
    next(err);
  }
};

export const getAdminStats = async (req, res, next) => {
  try {
    const [
      userCounts,
      listingDist,
      orderSummary,
      revenueSummary,
      monthlyListings,
      monthlyOrders,
      topCategories,
      sellerApps,
    ] = await Promise.all([
      db
        .collection("users")
        .aggregate([
          {
            $group: {
              _id: { role: "$role", sellerStatus: "$sellerStatus" },
              count: { $sum: 1 },
            },
          },
        ])
        .toArray(),
      db
        .collection("listings")
        .aggregate([
          { $match: { status: { $ne: "archived" } } },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ])
        .toArray(),
      db
        .collection("orders")
        .aggregate([{ $group: { _id: null, totalOrders: { $sum: 1 } } }])
        .toArray(),
      db
        .collection("payments")
        .aggregate([
          { $match: { status: "paid" } },
          { $group: { _id: null, totalRevenue: { $sum: "$amount" } } },
        ])
        .toArray(),
      db
        .collection("listings")
        .aggregate([
          {
            $group: {
              _id: { y: { $year: "$createdAt" }, m: { $month: "$createdAt" } },
              listings: { $sum: 1 },
            },
          },
          { $sort: { "_id.y": 1, "_id.m": 1 } },
        ])
        .toArray(),
      db
        .collection("orders")
        .aggregate([
          {
            $group: {
              _id: { y: { $year: "$createdAt" }, m: { $month: "$createdAt" } },
              orders: { $sum: 1 },
              revenue: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] } },
            },
          },
          { $sort: { "_id.y": 1, "_id.m": 1 } },
        ])
        .toArray(),
      db
        .collection("listings")
        .aggregate([
          { $match: { status: { $in: ["approved", "active"] } } },
          { $group: { _id: "$categoryId", count: { $sum: 1 } } },
          { $addFields: { catOid: { $toObjectId: "$_id" } } },
          {
            $lookup: {
              from: "categories",
              localField: "catOid",
              foreignField: "_id",
              as: "category",
            },
          },
          {
            $project: {
              _id: 0,
              name: { $ifNull: [{ $arrayElemAt: ["$category.name", 0] }, "Other"] },
              count: 1,
            },
          },
          { $sort: { count: -1 } },
          { $limit: 6 },
        ])
        .toArray(),
      db
        .collection("sellerApplications")
        .aggregate([
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ])
        .toArray(),
    ]);

    const totalUsers = userCounts.reduce((acc, row) => acc + row.count, 0);
    const totalSellers = userCounts
      .filter((r) => r._id.role === "seller")
      .reduce((acc, r) => acc + r.count, 0);
    const pendingSellers = userCounts
      .filter((r) => r._id.role === "seller" && r._id.sellerStatus === "pending")
      .reduce((acc, r) => acc + r.count, 0);
    const approvedSellers = userCounts
      .filter((r) => r._id.role === "seller" && r._id.sellerStatus === "approved")
      .reduce((acc, r) => acc + r.count, 0);

    const trendMap = {};
    monthlyListings.forEach((l) => {
      const k = monthLabel(l._id.y, l._id.m);
      trendMap[k] = { month: k, listings: l.listings, orders: 0, revenue: 0 };
    });
    monthlyOrders.forEach((o) => {
      const k = monthLabel(o._id.y, o._id.m);
      trendMap[k] = { ...(trendMap[k] || { month: k, listings: 0 }), orders: o.orders, revenue: o.revenue };
    });

    res.json({
      totalUsers,
      totalSellers,
      pendingSellers,
      approvedSellers,
      totalOrders: orderSummary[0]?.totalOrders || 0,
      totalRevenue: revenueSummary[0]?.totalRevenue || 0,
      listingDistribution: listingDist.map((d) => ({ status: d._id, count: d.count })),
      monthlyTrends: Object.values(trendMap),
      topCategories,
      applicationBreakdown: sellerApps.map((s) => ({ status: s._id, count: s.count })),
    });
  } catch (err) {
    next(err);
  }
};