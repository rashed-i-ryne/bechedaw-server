import { GoogleGenAI } from "@google/genai";

export const geminiModel = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

export const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;