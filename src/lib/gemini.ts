import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function categorizeTransaction(description: string, amount: number) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-latest",
      contents: `Categorize this bank transaction: "${description}" for amount ${amount}. 
      Return only the category name (e.g., Food, Transport, Rent, Salary, Shopping, Entertainment, Utilities).`,
      config: {
        responseMimeType: "text/plain",
      }
    });
    return response.text?.trim() || "Other";
  } catch (error) {
    console.error("Gemini categorization error:", error);
    return "Other";
  }
}

export async function parseTransferInstruction(instruction: string) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-latest",
      contents: `Parse this money transfer instruction: "${instruction}". 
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
            isValid: { type: Type.BOOLEAN }
          },
          required: ["source", "destination", "amount", "isValid"]
        }
      }
    });
    return JSON.parse(response.text || "{}");
  } catch (error) {
    console.error("Gemini instruction parsing error:", error);
    return { isValid: false };
  }
}
