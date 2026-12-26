import { db } from "../config/db.js";
import { ai, geminiModel } from "../config/gemini.js";

export const chatWithAssistant = async (req, res, next) => {
  try {
    const message = String(req.body?.message || "").trim();
    if (!message) return res.status(400).json({ message: "Please enter a question." });
    if (!ai) {
      return res.status(503).json({
        message: "Bechedaw Assistant is currently offline (missing GEMINI_API_KEY).",
      });
    }

    const categories = await db.collection("categories").find({ isActive: true }).toArray();
    const catMap = Object.fromEntries(categories.map((c) => [String(c._id), c.name]));

    const priceMatch = message.match(/(\d[\d,]*)\s*(bdt|taka|tk)?/i);
    const maxPrice = priceMatch ? Number(priceMatch[1].replace(/,/g, "")) : null;

    const query = { status: { $in: ["approved", "active"] } };
    if (maxPrice && maxPrice >= 100 && /under|below|max|budget|within/i.test(message)) {
      query.price = { $lte: maxPrice };
    }

    const words = message
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !["need", "want", "find", "under", "used", "with", "from", "bdt", "taka", "for", "the", "and"].includes(w));

    let listings = await db
      .collection("listings")
      .find(
        words.length
          ? {
              ...query,
              $or: words.flatMap((w) => [
                { title: { $regex: w, $options: "i" } },
                { description: { $regex: w, $options: "i" } },
                { location: { $regex: w, $options: "i" } },
              ]),
            }
          : query
      )
      .sort({ isFeatured: -1, views: -1 })
      .limit(10)
      .toArray();

    if (!listings.length) {
      listings = await db
        .collection("listings")
        .find({ status: { $in: ["approved", "active"] } })
        .sort({ isFeatured: -1, createdAt: -1 })
        .limit(8)
        .toArray();
    }

    const safeCatalog = listings.map((l) => ({
      id: String(l._id),
      title: l.title,
      priceBDT: l.price,
      condition: l.condition,
      location: l.location,
      category: catMap[l.categoryId] || "Other",
    }));

    const systemInstruction = `You are Bechedaw Assistant, the official AI shopping assistant for Bechedaw.com, a community pre-owned goods marketplace in Bangladesh.
Rules:
1. Only recommend items that appear EXACTLY in the provided AVAILABLE_LISTINGS JSON. Never invent titles, prices, links, or availability.
2. When mentioning a listing, include its title, exact price in BDT, condition, location, and relative path /listings/<id>.
3. Explain buying/selling clearly: sellers must be approved by an Admin before listing; listings require Admin approval; payments go securely via Stripe checkout; reviews are allowed once per delivered order.
4. If no listing matches the user's request, say clearly that none currently match and suggest the closest categories or adjusting filters.
5. Keep replies concise, helpful, and friendly.`;

    const prompt = `AVAILABLE_CATEGORIES: ${JSON.stringify(categories.map((c) => c.name))}
AVAILABLE_LISTINGS: ${JSON.stringify(safeCatalog)}

USER_QUESTION: ${message}`;

    const response = await ai.models.generateContent({
      model: geminiModel,
      contents: prompt,
      config: {
        systemInstruction,
        maxOutputTokens: 700,
      },
    });

    res.json({
      reply: response.text || "I could not generate a response right now. Please try again.",
      suggestions: safeCatalog.slice(0, 4),
    });
  } catch (err) {
    console.error("Gemini error:", err);
    res.status(502).json({
      message: "Bechedaw Assistant is temporarily unavailable. Please try again shortly.",
    });
  }
};