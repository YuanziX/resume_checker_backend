import { Router } from "express";
import { uploadConfig, validateFileUpload } from "../config/upload";
import {
  analyzePdf,
  analyzeText,
  getHealth,
  getSamplePrompts,
} from "../controllers/resume.controller";

const router = Router();

/**
 * POST /api/resume/analyze
 * Analyzes an uploaded PDF resume for authenticity using configurable chunking
 * Query Parameters:
 * - chunkSize: number (400-1500) - Characters per chunk
 * - maxChunks: number (1-10) - Maximum chunks to process
 */
router.post(
  "/analyze",
  uploadConfig.single("resume"),
  validateFileUpload,
  analyzePdf
);

/**
 * POST /api/resume/analyze-text
 * Analyzes raw text for authenticity using configurable chunking
 * Body Parameters:
 * - text: string - Resume content to analyze
 * - chunkSize: number (optional) - Characters per chunk
 * - maxChunks: number (optional) - Maximum chunks to process
 * - useChunking: boolean (optional) - Enable/disable chunking
 * - parallel: boolean (optional) - Use parallel processing (default: true)
 */
router.post("/analyze-text", analyzeText);

/**
 * GET /api/resume/health
 * Health check endpoint with configuration details
 */
router.get("/health", getHealth);

/**
 * GET /api/resume/sample-prompts
 * Returns sample resume data for testing different configurations
 */
router.get("/sample-prompts", getSamplePrompts);

export default router;
