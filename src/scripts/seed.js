require("dotenv").config();
const { MongoClient } = require("mongodb");

const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.DB_NAME || "bechedaw";

const seedDatabase = async () => {
  if (!MONGODB_URI) {
    console.error("MONGODB_URI is missing in .env");
    process.exit(1);
  }

  const client = new MongoClient(MONGODB_URI);

  try {
    await client.connect();
    const db = client.db(DB_NAME);
    console.log(`Connected to MongoDB (${DB_NAME}) for seeding...`);

    const usersCol = db.collection("users");
    const categoriesCol = db.collection("categories");
    const listingsCol = db.collection("listings");

    // 1. Seed Users (Admin, Demo Buyer, Demo Seller)
    const now = new Date();
    const demoUsers = [
      {
        name: "Bechedaw Admin",
        email: "admin@bechedaw.com",
        role: "admin",
        profileImage: "https://i.ibb.co/placeholder/admin.png",
        phone: "+8801700000001",
        address: "Dhaka, Bangladesh",
        isBanned: false,
        wishlist: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        name: "Demo Buyer",
        email: "buyer@bechedaw.com",
        role: "user",
        profileImage: "https://i.ibb.co/placeholder/buyer.png",
        phone: "+8801700000002",
        address: "Banani, Dhaka",
        isBanned: false,
        wishlist: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        name: "Demo Seller",
        email: "seller@bechedaw.com",
        role: "seller",
        sellerStatus: "approved",
        businessName: "Dhaka Trusted Deals",
        businessDescription: "Verified seller of quality pre-owned electronics and gear.",
        profileImage: "https://i.ibb.co/placeholder/seller.png",
        phone: "+8801700000003",
        address: "Dhanmondi, Dhaka",
        isBanned: false,
        wishlist: [],
        createdAt: now,
        updatedAt: now,
      },
    ];

    for (const user of demoUsers) {
      await usersCol.updateOne(
        { email: user.email },
        { $setOnInsert: user },
        { upsert: true }
      );
    }

    const sellerDoc = await usersCol.findOne({ email: "seller@bechedaw.com" });

    // 2. Seed 6 Categories
    const categoryData = [
      { name: "Electronics", description: "Phones, laptops, cameras, and gadgets.", image: "https://images.unsplash.com/photo-1498049794561-7780e7231661?w=600", isActive: true, createdAt: now },
      { name: "Furniture", description: "Sofas, desks, chairs, and home decor.", image: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=600", isActive: true, createdAt: now },
      { name: "Vehicles", description: "Bikes, scooters, and pre-owned cars.", image: "https://images.unsplash.com/photo-1558981806-ec527fa84c39?w=600", isActive: true, createdAt: now },
      { name: "Books", description: "Academic, fiction, and self-help books.", image: "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=600", isActive: true, createdAt: now },
      { name: "Fashion", description: "Watches, bags, shoes, and apparel.", image: "https://images.unsplash.com/photo-1445205170230-053b83016050?w=600", isActive: true, createdAt: now },
      { name: "Home Appliances", description: "Fridges, ovens, fans, and kitchen gear.", image: "https://images.unsplash.com/photo-1556911220-bff31c812dba?w=600", isActive: true, createdAt: now },
    ];

    const categoryMap = {};
    for (const cat of categoryData) {
      await categoriesCol.updateOne(
        { name: cat.name },
        { $setOnInsert: cat },
        { upsert: true }
      );
      const saved = await categoriesCol.findOne({ name: cat.name });
      categoryMap[cat.name] = saved._id;
    }

    // 3. Seed 12 Listings (2 pages at 6 items/page)
    const listingsData = [
      { title: "iPhone 13 128GB", description: "Battery health 88%, no scratches, original box included.", price: 52000, categoryName: "Electronics", condition: "like-new", location: "Dhaka", isFeatured: true, views: 120, images: ["https://images.unsplash.com/photo-1632661674596-df8be070a5c5?w=600"] },
      { title: "MacBook Air M1 8GB/256GB", description: "Clean unit, lightly used for coding.", price: 78000, categoryName: "Electronics", condition: "used", location: "Dhaka", isFeatured: true, views: 210, images: ["https://images.unsplash.com/photo-1611186871348-b1ce696e52c9?w=600"] },
      { title: "Ergonomic Office Chair", description: "Mesh back, adjustable height and armrests.", price: 8500, categoryName: "Furniture", condition: "like-new", location: "Chattogram", isFeatured: true, views: 75, images: ["https://images.unsplash.com/photo-1580480055273-228ff5388ef8?w=600"] },
      { title: "Wooden Study Desk", description: "Solid mahogany finish with 2 drawers.", price: 6200, categoryName: "Furniture", condition: "used", location: "Dhaka", isFeatured: false, views: 44, images: ["https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?w=600"] },
      { title: "Yamaha FZ-S V3 (2022)", description: "Single owner, all papers up to date.", price: 185000, categoryName: "Vehicles", condition: "used", location: "Sylhet", isFeatured: true, views: 340, images: ["https://images.unsplash.com/photo-1558981403-c5f9899a28bc?w=600"] },
      { title: "Phoenix Mountain Bike", description: "21-speed gear, recently serviced brakes.", price: 11500, categoryName: "Vehicles", condition: "refurbished", location: "Dhaka", isFeatured: false, views: 63, images: ["https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=600"] },
      { title: "Clean Code by Robert C. Martin", description: "Paperback in great condition, no markings.", price: 650, categoryName: "Books", condition: "like-new", location: "Dhaka", isFeatured: false, views: 88, images: ["https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600"] },
      { title: "Atomic Habits Hardcover", description: "Original print, barely read.", price: 500, categoryName: "Books", condition: "like-new", location: "Rajshahi", isFeatured: false, views: 52, images: ["https://images.unsplash.com/photo-1512820790803-83ca734da794?w=600"] },
      { title: "Seiko 5 Automatic Watch", description: "Classic stainless steel strap, keeps accurate time.", price: 14000, categoryName: "Fashion", condition: "used", location: "Dhaka", isFeatured: true, views: 97, images: ["https://images.unsplash.com/photo-1524592094714-0f0654e20314?w=600"] },
      { title: "Leather Messenger Bag", description: "Fits up to 15-inch laptops comfortably.", price: 3200, categoryName: "Fashion", condition: "new", location: "Khulna", isFeatured: false, views: 39, images: ["https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=600"] },
      { title: "Panasonic Microwave Oven 25L", description: "Works perfectly, clean interior.", price: 9500, categoryName: "Home Appliances", condition: "used", location: "Dhaka", isFeatured: false, views: 66, images: ["https://images.unsplash.com/photo-1574269909862-7e1d70bb8078?w=600"] },
      { title: "Philips Air Fryer 4.1L", description: "Barely used, comes with recipe booklet.", price: 10800, categoryName: "Home Appliances", condition: "like-new", location: "Chattogram", isFeatured: true, views: 112, images: ["https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?w=600"] },
    ];

    for (const item of listingsData) {
      const { categoryName, ...rest } = item;
      await listingsCol.updateOne(
        { title: item.title },
        {
          $setOnInsert: {
            ...rest,
            categoryId: categoryMap[categoryName],
            sellerId: sellerDoc._id,
            status: "approved",
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true }
      );
    }

    console.log("Seed completed: 3 users, 6 categories, and 12 listings.");
  } catch (error) {
    console.error("Seed failed:", error);
    process.exit(1);
  } finally {
    await client.close();
  }
};

seedDatabase();