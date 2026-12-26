import "dotenv/config";
import { connectDB, db, client } from "../config/db.js";
import { auth } from "../config/auth.js";

const ensureAccount = async ({ name, email, password, role, sellerStatus, businessName }) => {
  const existing = await db.collection("users").findOne({ email });
  if (!existing) {
    await auth.api.signUpEmail({
      body: { name, email, password, signupIntent: role === "seller" ? "sell" : "buy" },
    });
  }
  const user = await db.collection("users").findOneAndUpdate(
    { email },
    {
      $set: {
        role,
        sellerStatus,
        isBanned: false,
        businessName: businessName || "",
        businessDescription: businessName ? "Verified Bechedaw community store" : "",
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );
  return String(user.id || user._id);
};

const run = async () => {
  await connectDB();

  await ensureAccount({
    name: "Bechedaw Admin",
    email: process.env.SEED_ADMIN_EMAIL || "admin@bechedaw.com",
    password: process.env.SEED_ADMIN_PASSWORD || "Admin@1234",
    role: "admin",
    sellerStatus: "none",
  });

  const sellerId = await ensureAccount({
    name: "Rafiq Hasan",
    email: process.env.SEED_SELLER_EMAIL || "seller@bechedaw.com",
    password: process.env.SEED_SELLER_PASSWORD || "Seller@1234",
    role: "seller",
    sellerStatus: "approved",
    businessName: "Dhaka PreLoved Tech",
  });

  await ensureAccount({
    name: "Nadia Karim",
    email: process.env.SEED_BUYER_EMAIL || "buyer@bechedaw.com",
    password: process.env.SEED_BUYER_PASSWORD || "Buyer@1234",
    role: "user",
    sellerStatus: "none",
  });

  const catSeed = [
    { name: "Electronics", description: "Phones, laptops, tablets & audio", image: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=800&q=80", isActive: true },
    { name: "Furniture", description: "Sofas, desks, chairs & home woodcraft", image: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=800&q=80", isActive: true },
    { name: "Vehicles", description: "Motorbikes, bicycles & accessories", image: "https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=800&q=80", isActive: true },
    { name: "Books", description: "Academic textbooks, novels & guides", image: "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=800&q=80", isActive: true },
    { name: "Fashion", description: "Watches, jackets, bags & footwear", image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800&q=80", isActive: true },
    { name: "Home Appliances", description: "Kitchen gear, ACs & daily essentials", image: "https://images.unsplash.com/photo-1585338107529-13afc5f02586?w=800&q=80", isActive: true },
  ];

  const catIds = {};
  for (const cat of catSeed) {
    const doc = await db.collection("categories").findOneAndUpdate(
      { name: cat.name },
      { $setOnInsert: { ...cat, createdAt: new Date() } },
      { upsert: true, returnDocument: "after" }
    );
    catIds[cat.name] = String(doc._id);
  }

  const existingListings = await db.collection("listings").countDocuments();
  if (existingListings === 0) {
    const items = [
      { title: "iPhone 12 128GB (Unlocked)", description: "Battery health 88%, clean display, original box included.", price: 28500, categoryId: catIds.Electronics, condition: "used", location: "Dhaka", images: ["https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=900&q=80"], isFeatured: true, views: 142 },
      { title: "Dell Latitude 5420 Core i5", description: "16GB RAM, 512GB NVMe SSD, ideal for EEE/CSE students.", price: 38000, categoryId: catIds.Electronics, condition: "refurbished", location: "Dhaka", images: ["https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=900&q=80"], isFeatured: true, views: 210 },
      { title: "Sony WH-1000XM4 Headphones", description: "Excellent ANC, barely used for 3 months, case included.", price: 18500, categoryId: catIds.Electronics, condition: "like-new", location: "Chattogram", images: ["https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=900&q=80"], isFeatured: true, views: 96 },
      { title: "Minimalist Teak Study Desk", description: "Solid wood desk with dual drawers, zero wobble.", price: 9500, categoryId: catIds.Furniture, condition: "used", location: "Dhaka", images: ["https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?w=900&q=80"], isFeatured: true, views: 74 },
      { title: "Ergonomic Mesh Office Chair", description: "Adjustable lumbar support and headrest, smooth wheels.", price: 7200, categoryId: catIds.Furniture, condition: "like-new", location: "Sylhet", images: ["https://images.unsplash.com/photo-1580480055273-228ff5388ef8?w=900&q=80"], isFeatured: false, views: 61 },
      { title: "Giant Escape 3 Hybrid Cycle", description: "21-speed Shimano drivetrain, serviced last month.", price: 24000, categoryId: catIds.Vehicles, condition: "used", location: "Dhaka", images: ["https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=900&q=80"], isFeatured: true, views: 118 },
      { title: "Engineering Circuit Analysis Set", description: "Bundle of 3 classic university textbooks in crisp shape.", price: 1800, categoryId: catIds.Books, condition: "used", location: "Mymensingh", images: ["https://images.unsplash.com/photo-1512820790803-83ca734da794?w=900&q=80"], isFeatured: false, views: 49 },
      { title: "Casio G-Shock GA-2100 Watch", description: "Original box and manual, matte black stealth edition.", price: 8900, categoryId: catIds.Fashion, condition: "like-new", location: "Dhaka", images: ["https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=900&q=80"], isFeatured: true, views: 88 },
      { title: "Philips Air Fryer 4.1L", description: "Works flawlessly, great condition with recipe booklet.", price: 6500, categoryId: catIds["Home Appliances"], condition: "used", location: "Rajshahi", images: ["https://images.unsplash.com/photo-1585338107529-13afc5f02586?w=900&q=80"], isFeatured: false, views: 54 },
      { title: "Canon EOS M50 Mirrorless Kit", description: "15-45mm lens, extra battery, SD card included.", price: 46000, categoryId: catIds.Electronics, condition: "used", location: "Dhaka", images: ["https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=900&q=80"], isFeatured: true, views: 163 },
      { title: "Three-Seater Fabric Sofa", description: "Warm oatmeal linen upholstery, freshly cleaned.", price: 21000, categoryId: catIds.Furniture, condition: "used", location: "Chattogram", images: ["https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=900&q=80"], isFeatured: false, views: 67 },
      { title: "Leather Commuter Backpack", description: "Fits 15.6 inch laptops, water-resistant inner lining.", price: 3200, categoryId: catIds.Fashion, condition: "new", location: "Dhaka", images: ["https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=900&q=80"], isFeatured: false, views: 38 },
    ];

    await db.collection("listings").insertMany(
      items.map((item) => ({
        ...item,
        sellerId,
        status: "approved",
        createdAt: new Date(Date.now() - Math.floor(Math.random() * 14) * 86400000),
        updatedAt: new Date(),
      }))
    );
  }

  console.log("Seed complete! Admin, Seller, Buyer, 6 categories, and 12 listings ready.");
  await client.close();
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});