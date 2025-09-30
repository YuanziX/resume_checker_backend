#!/usr/bin/env node

/**
 * Quick test script to verify the Gemini API integration
 * Run with: npm run test-api
 */

import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";

dotenv.config();

async function testGeminiConnection() {
  try {
    console.log("🔍 Testing Gemini API connection...");

    if (!process.env.GEMINI_API_KEY) {
      console.error("❌ GEMINI_API_KEY not found in environment variables");
      console.log("Please add your API key to the .env file:");
      console.log("GEMINI_API_KEY=your_api_key_here");
      process.exit(1);
    }

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash-exp" });

    const testPrompt = `
Analyze this simple resume text for authenticity:

"John Doe
Software Engineer
Experience: 2 years at Google as Senior Developer"

Respond with JSON: {"isAuthentic": boolean, "confidence": number, "reasoning": "explanation"}
`;

    console.log("📤 Sending test request to Gemini...");
    const result = await model.generateContent(testPrompt);
    const response = result.response.text();

    console.log("📥 Response received:");
    console.log(response);
    console.log("✅ Gemini API connection successful!");
  } catch (error) {
    console.error("❌ Error testing Gemini API:");
    console.error(error);
    process.exit(1);
  }
}

if (require.main === module) {
  testGeminiConnection();
}
