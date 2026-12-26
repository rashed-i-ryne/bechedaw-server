import "dotenv/config";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { jwt } from "better-auth/plugins";
import { db, client } from "./db.js";

const isProd = process.env.NODE_ENV === "production";
const clientUrl = (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/$/, "");
const serverUrl = (process.env.BETTER_AUTH_URL || "http://localhost:8000").replace(/\/$/, "");

const trustedOrigins = [clientUrl, "http://localhost:3000", "http://127.0.0.1:3000"].filter(Boolean);

const socialProviders =
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          prompt: "select_account",
        },
      }
    : {};

export const auth = betterAuth({
  baseURL: serverUrl,
  secret: process.env.BETTER_AUTH_SECRET,
  database: mongodbAdapter(db, { client }),
  trustedOrigins,
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
    autoSignIn: true,
  },
  socialProviders,
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
    },
  },
  user: {
    modelName: "users",
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "user", input: false },
      sellerStatus: { type: "string", required: false, defaultValue: "none", input: false },
      signupIntent: { type: "string", required: false, defaultValue: "buy", input: true },
      profileImage: { type: "string", required: false, defaultValue: "", input: true },
      phone: { type: "string", required: false, defaultValue: "", input: true },
      address: { type: "string", required: false, defaultValue: "", input: true },
      businessName: { type: "string", required: false, defaultValue: "", input: true },
      businessDescription: { type: "string", required: false, defaultValue: "", input: true },
      isBanned: { type: "boolean", required: false, defaultValue: false, input: false },
      wishlist: { type: "string[]", required: false, defaultValue: [], input: false },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const wantsSeller = user.signupIntent === "sell";
          return {
            data: {
              ...user,
              role: wantsSeller ? "seller" : "user",
              sellerStatus: wantsSeller ? "pending" : "none",
              isBanned: false,
              wishlist: [],
              profileImage: user.profileImage || user.image || "",
              image: user.profileImage || user.image || "",
              signupIntent: undefined,
            },
          };
        },
      },
    },
  },
  advanced: {
    defaultCookieAttributes: {
      sameSite: isProd ? "none" : "lax",
      secure: isProd,
      httpOnly: true,
    },
  },
  plugins: [
    jwt({
      jwks: { keyPairConfig: { alg: "EdDSA", crv: "Ed25519" } },
      jwt: {
        expirationTime: "15m",
        definePayload: ({ user }) => ({
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role || "user",
          sellerStatus: user.sellerStatus || "none",
        }),
      },
    }),
  ],
});