import { Request, Response, NextFunction } from "express";
import { parsePdf } from "../utils/pdfProcessor";
import { TextChunker } from "../utils/textChunker";
import { GeminiFactChecker } from "../services/gemini.service";
import dotenv from "dotenv";
dotenv.config();

// Initialize services with configurable chunk size
const DEFAULT_CHUNK_SIZE = parseInt(process.env.CHUNK_SIZE || "800");
const MAX_CHUNKS = parseInt(process.env.MAX_CHUNKS || "5");
const USE_CHUNKING = process.env.USE_CHUNKING !== "false";

const textChunker = new TextChunker(DEFAULT_CHUNK_SIZE, 100);
const geminiChecker = new GeminiFactChecker(
  process.env.GEMINI_API_KEY!,
  DEFAULT_CHUNK_SIZE,
  USE_CHUNKING
);

/**
 * Analyzes an uploaded PDF resume for authenticity
 */
export async function analyzePdf(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const startTime = Date.now();

    if (!req.file) {
      res.status(400).json({
        error: "No file uploaded",
        message: "Please upload a PDF resume file",
      });
      return;
    }

    console.log(
      `📄 Processing resume: ${req.file.originalname} (${req.file.size} bytes)`
    );

    // Step 1: Parse PDF
    const pdfResult = await parsePdf(req.file.buffer);
    console.log(
      `📖 Extracted ${pdfResult.text.length} characters from ${pdfResult.metadata.pages} pages`
    );

    if (!pdfResult.text.trim()) {
      res.status(400).json({
        error: "Empty PDF",
        message:
          "The PDF file appears to be empty or contains no extractable text",
      });
      return;
    }

    // Step 2: Get chunk parameters
    const chunkSize = req.query.chunkSize
      ? parseInt(req.query.chunkSize as string)
      : DEFAULT_CHUNK_SIZE;
    const maxChunks = req.query.maxChunks
      ? parseInt(req.query.maxChunks as string)
      : MAX_CHUNKS;

    // Step 3: Create chunks for score analysis
    const chunks = USE_CHUNKING
      ? textChunker.createScoreChunks(pdfResult.text, chunkSize)
      : [
          {
            id: "full_text",
            text: textChunker.getCleanedText(pdfResult.text),
            startIndex: 0,
            endIndex: pdfResult.text.length,
            wordCount: pdfResult.text.split(/\s+/).length,
          },
        ];

    const limitedChunks = chunks.slice(0, maxChunks);

    console.log(
      `📊 Created ${limitedChunks.length} chunks for parallel analysis (${chunkSize} chars each)`
    );

    if (limitedChunks.length === 0) {
      res.status(400).json({
        error: "No analyzable content",
        message: "Could not extract analyzable content from the resume",
      });
      return;
    }

    // Step 4: Analyze chunks for scores (now in parallel)
    const analysisResult = await geminiChecker.analyzeResumeParallel(
      limitedChunks
    );

    const processingTime = Date.now() - startTime;
    console.log(`✅ Parallel analysis completed in ${processingTime}ms`);

    res.json({
      success: true,
      data: {
        fileName: req.file.originalname,
        fileSize: req.file.size,
        processingTime: `${processingTime}ms`,
        pdfMetadata: pdfResult.metadata,
        textLength: pdfResult.text.length,
        chunkCount: limitedChunks.length,
        chunkSize: chunkSize,
        useChunking: USE_CHUNKING,
        parallelProcessing: true,
        analysis: analysisResult,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Error analyzing PDF resume:", error);
    next(error);
  }
}

/**
 * Analyzes raw text for authenticity
 */
export async function analyzeText(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { text } = req.body;

    if (!text || typeof text !== "string" || !text.trim()) {
      res.status(400).json({
        error: "Invalid input",
        message: "Please provide text content to analyze",
      });
      return;
    }

    const startTime = Date.now();
    console.log(`📝 Analyzing text content (${text.length} characters)`);

    // Get chunk parameters from request body
    const {
      chunkSize: reqChunkSize,
      maxChunks: reqMaxChunks,
      useChunking: reqUseChunking,
      parallel: reqParallel = true,
    } = req.body;

    const chunkSize = reqChunkSize || DEFAULT_CHUNK_SIZE;
    const maxChunks = reqMaxChunks || MAX_CHUNKS;
    const useChunking =
      reqUseChunking !== undefined ? reqUseChunking : USE_CHUNKING;
    const useParallel = reqParallel !== false; // Default to parallel processing

    // Create chunks for analysis
    const chunks = useChunking
      ? textChunker.createScoreChunks(text, chunkSize)
      : [
          {
            id: "full_text",
            text: textChunker.getCleanedText(text),
            startIndex: 0,
            endIndex: text.length,
            wordCount: text.split(/\s+/).length,
          },
        ];

    const limitedChunks = chunks.slice(0, maxChunks);

    console.log(
      `📊 Created ${limitedChunks.length} chunks for ${
        useParallel ? "parallel" : "sequential"
      } analysis`
    );

    if (limitedChunks.length === 0) {
      res.status(400).json({
        error: "No analyzable content",
        message: "Could not create analyzable content from the provided text",
      });
      return;
    }

    // Analyze chunks (parallel or sequential based on request)
    const analysisResult = useParallel
      ? await geminiChecker.analyzeResumeParallel(limitedChunks)
      : await geminiChecker.analyzeResume(limitedChunks);

    const processingTime = Date.now() - startTime;
    console.log(`✅ Text analysis completed in ${processingTime}ms`);

    res.json({
      success: true,
      data: {
        textLength: text.length,
        chunkCount: limitedChunks.length,
        chunkSize: chunkSize,
        useChunking: useChunking,
        parallelProcessing: useParallel,
        processingTime: `${processingTime}ms`,
        analysis: analysisResult,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Error analyzing text:", error);
    next(error);
  }
}

/**
 * Health check for the resume service
 */
export async function getHealth(req: Request, res: Response): Promise<void> {
  res.json({
    status: "OK",
    service: "Resume Fact-Check API",
    features: {
      pdfProcessing: true,
      textAnalysis: true,
      configurableChunking: true,
      parallelProcessing: true,
      scoreBasedAnalysis: true,
    },
    geminiConnected: !!process.env.GEMINI_API_KEY,
    configuration: {
      defaultChunkSize: DEFAULT_CHUNK_SIZE,
      maxChunks: MAX_CHUNKS,
      useChunking: USE_CHUNKING,
    },
    timestamp: new Date().toISOString(),
  });
}

/**
 * Returns sample resume data for testing
 */
export async function getSamplePrompts(
  req: Request,
  res: Response
): Promise<void> {
  const sampleResumes = [
    {
      id: "authentic_resume",
      title: "Software Engineer Resume (Authentic)",
      content: `John Doe
Software Engineer
john.doe@email.com | (555) 123-4567 | linkedin.com/in/johndoe

EXPERIENCE
Senior Software Engineer | Tech Corp | 2020-2023
• Led development of microservices architecture serving 1M+ users
• Improved system performance by 40% through optimization
• Mentored 5 junior developers on best practices

Software Engineer | StartupXYZ | 2018-2020  
• Built scalable web applications using React and Node.js
• Implemented CI/CD pipelines reducing deployment time by 60%
• Collaborated with cross-functional teams on product features

EDUCATION
Bachelor of Science in Computer Science | University of Technology | 2014-2018
GPA: 3.8/4.0

SKILLS
Programming: JavaScript, Python, Java, TypeScript
Frameworks: React, Node.js, Express, Spring Boot
Databases: PostgreSQL, MongoDB, Redis
Cloud: AWS, Docker, Kubernetes`,
      expectedScore: 85,
      suggestedParams: {
        chunkSize: 800,
        maxChunks: 3,
        parallel: true,
      },
    },
    {
      id: "suspicious_resume",
      title: "Suspicious Resume (For Testing)",
      content: `Jane Smith  
CEO & Founder | Multiple Fortune 500 Companies | 2020-2023
• Generated $1B in revenue in first year as CEO
• Managed 50,000+ employees across 100 countries
• Invented revolutionary AI technology that solved climate change
• Won Nobel Prize in Economics at age 25

Previous Experience:
• NASA Astronaut | 2019-2020 (part-time while in college)
• Professional Athlete | Olympics | 2018-2019
• Surgeon | Mayo Clinic | 2017-2018 (no medical degree)

Education:
• PhD in Quantum Physics | MIT | Age 16
• Medical Degree | Harvard | Age 17  
• Law Degree | Yale | Age 18
• All completed simultaneously while running Fortune 500 company

Skills: Everything`,
      expectedScore: 25,
      suggestedParams: {
        chunkSize: 600,
        maxChunks: 5,
        parallel: true,
      },
    },
    {
      id: "short_resume",
      title: "Short Resume (Single Chunk)",
      content: `Alex Johnson
Junior Developer
alex@email.com

EXPERIENCE
Junior Developer | StartupABC | 2023-Present
• Built responsive web interfaces
• Learned React and Node.js

EDUCATION
Bootcamp Graduate | Code Academy | 2023

SKILLS
HTML, CSS, JavaScript, React`,
      expectedScore: 75,
      suggestedParams: {
        chunkSize: 1000,
        maxChunks: 1,
        parallel: false,
      },
    },
  ];

  res.json({
    success: true,
    data: sampleResumes,
    usage: {
      analyzeText: "POST /api/resume/analyze-text",
      analyzePdf: "POST /api/resume/analyze (with form-data)",
      parameters: {
        chunkSize: "Number (400-1500) - Characters per chunk",
        maxChunks: "Number (1-10) - Maximum chunks to analyze",
        useChunking: "Boolean - Enable/disable chunking",
        parallel: "Boolean - Use parallel processing for chunks",
      },
    },
    message: "Use these samples to test different analysis configurations",
  });
}
