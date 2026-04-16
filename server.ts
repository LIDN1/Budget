import "dotenv/config";
import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", gemini: !!process.env.GEMINI_API_KEY });
  });

  // AI: Parse transfer instruction (server-side so API key is never exposed)
  app.post("/api/ai/parse-transfer", async (req, res) => {
    const { instruction } = req.body;
    if (!instruction) {
      res.status(400).json({ error: "instruction is required" });
      return;
    }
    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.0-flash",
        contents: `Parse this money transfer instruction in Turkish or English: "${instruction}".
        Identify the source account name, destination account name, and amount.
        Return as JSON.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              source: { type: Type.STRING },
              destination: { type: Type.STRING },
              amount: { type: Type.NUMBER },
              isValid: { type: Type.BOOLEAN },
            },
            required: ["source", "destination", "amount", "isValid"],
          },
        },
      });
      res.json(JSON.parse(response.text || "{}"));
    } catch (error) {
      console.error("Gemini parse-transfer error:", error);
      res.status(500).json({ isValid: false, error: "AI service error" });
    }
  });

  // AI: Categorize a transaction
  app.post("/api/ai/categorize", async (req, res) => {
    const { description, amount } = req.body;
    if (!description) {
      res.status(400).json({ error: "description is required" });
      return;
    }
    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.0-flash",
        contents: `Categorize this bank transaction in Turkish: "${description}" for amount ${amount}.
        Return only the category name (e.g., Market, Ulaşım, Kira, Maaş, Alışveriş, Eğlence, Faturalar, Sağlık, Eğitim, Restoran, Diğer).`,
        config: {
          responseMimeType: "text/plain",
        },
      });
      res.json({ category: response.text?.trim() || "Diğer" });
    } catch (error) {
      console.error("Gemini categorize error:", error);
      res.json({ category: "Diğer" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Gemini AI: ${process.env.GEMINI_API_KEY ? "✓ Connected" : "✗ No API key set"}`);
  });
}

startServer();

