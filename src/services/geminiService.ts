import {
  GoogleGenerativeAI,
  GenerativeModel,
  GenerationConfig,
} from "@google/generative-ai";
import { TextChunk } from "../utils/textChunker";

export interface ChunkScore {
  chunkId: string;
  authenticityScore: number;
  confidenceScore: number;
}

export interface FactCheckResult {
  chunkId: string;
  text: string;
  isAuthentic: boolean;
  confidence: number;
  issues: string[];
  suggestions: string[];
  verifiedFacts: string[];
  flaggedContent: string[];
  reasoning: string;
}

export interface ResumeAnalysisResult {
  overallAuthenticity: number;
  overallConfidence: number;
  chunkResults: FactCheckResult[];
  chunkScores: ChunkScore[];
  summary: {
    totalChunks: number;
    authenticChunks: number;
    flaggedChunks: number;
    commonIssues: string[];
    recommendations: string[];
    averageScore: number;
    scoreDistribution: number[];
  };
}

export class GeminiFactChecker {
  private genAI: GoogleGenerativeAI;
  private model: GenerativeModel;
  private generationConfig: GenerationConfig;
  private chunkSize: number;
  private useChunking: boolean;

  constructor(
    apiKey: string,
    chunkSize: number = 1000,
    useChunking: boolean = true
  ) {
    this.chunkSize = chunkSize;
    this.useChunking = useChunking;
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = this.genAI.getGenerativeModel({
      model: "gemini-2.0-flash-exp",
    });

    this.generationConfig = {
      temperature: 0.1, // Low temperature for more consistent fact-checking
      topP: 0.8,
      topK: 40,
      maxOutputTokens: 2048,
    };
  }

  /**
   * Fact-checks a resume by analyzing chunks for scores then combining results
   */
  async analyzeResume(chunks: TextChunk[]): Promise<ResumeAnalysisResult> {
    if (chunks.length === 0) {
      throw new Error("No chunks provided for analysis");
    }

    console.log(
      `🔍 Starting score-based analysis of ${chunks.length} chunks...`
    );

    try {
      // Get scores for each chunk
      const chunkScores = await this.analyzeChunksForScores(chunks);

      // Calculate overall scores
      const scores = chunkScores.map((c) => c.authenticityScore);
      const confidences = chunkScores.map((c) => c.confidenceScore);

      const overallAuthenticity = this.calculateWeightedAverage(
        scores,
        confidences
      );
      const overallConfidence = this.calculateAverage(confidences);

      console.log(
        `✅ Score analysis completed. Overall authenticity: ${overallAuthenticity}%`
      );

      // Create a summary result based on scores
      const summaryResult = this.createSummaryFromScores(chunkScores, chunks);

      return {
        overallAuthenticity: Math.round(overallAuthenticity),
        overallConfidence: Math.round(overallConfidence),
        chunkResults: [summaryResult],
        chunkScores,
        summary: {
          totalChunks: chunks.length,
          authenticChunks: chunkScores.filter((c) => c.authenticityScore >= 70)
            .length,
          flaggedChunks: chunkScores.filter((c) => c.authenticityScore < 70)
            .length,
          commonIssues:
            overallAuthenticity < 70
              ? ["Low authenticity scores detected across chunks"]
              : [],
          recommendations:
            overallAuthenticity < 70
              ? ["Review flagged sections for potential issues"]
              : ["Resume appears authentic"],
          averageScore: Math.round(this.calculateAverage(scores)),
          scoreDistribution: scores,
        },
      };
    } catch (error) {
      console.error("Error analyzing resume:", error);

      // Return a basic error result
      return {
        overallAuthenticity: 50,
        overallConfidence: 0,
        chunkResults: [
          this.createErrorResult(
            "analysis_error",
            chunks[0]?.text || "",
            error
          ),
        ],
        chunkScores: [],
        summary: {
          totalChunks: chunks.length,
          authenticChunks: 0,
          flaggedChunks: chunks.length,
          commonIssues: ["Analysis failed due to API error"],
          recommendations: ["Please try again or review manually"],
          averageScore: 0,
          scoreDistribution: [],
        },
      };
    }
  }

  /**
   * Analyzes chunks to get authenticity and confidence scores only
   */
  private async analyzeChunksForScores(
    chunks: TextChunk[]
  ): Promise<ChunkScore[]> {
    const scores: ChunkScore[] = [];

    // Process chunks with rate limiting
    for (let i = 0; i < chunks.length; i++) {
      try {
        console.log(
          `📊 Analyzing chunk ${i + 1}/${chunks.length} for score...`
        );

        // Add delay to respect rate limits (6 seconds between requests for 10/min limit)
        if (i > 0) await this.delay(6000);

        const score = await this.getChunkScore(chunks[i]);
        scores.push(score);
      } catch (error) {
        console.error(`Error analyzing chunk ${chunks[i].id}:`, error);
        // Add a low score for failed chunks
        scores.push({
          chunkId: chunks[i].id,
          authenticityScore: 30,
          confidenceScore: 20,
        });
      }
    }

    return scores;
  }

  /**
   * Gets authenticity and confidence score for a single chunk
   */
  private async getChunkScore(chunk: TextChunk): Promise<ChunkScore> {
    const prompt = this.createScoreOnlyPrompt(chunk.text);

    const result = await this.model.generateContent({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        ...this.generationConfig,
        maxOutputTokens: 100, // Reduced tokens for score-only response
      },
    });

    const response = result.response.text();
    return this.parseScoreResponse(chunk.id, response);
  }

  /**
   * Creates a prompt for score-only analysis
   */
  private createScoreOnlyPrompt(text: string): string {
    return `Analyze this resume section for authenticity. Provide ONLY numeric scores.

Text: "${text}"

Respond with only this JSON format:
{
  "authenticity": number (0-100),
  "confidence": number (0-100)
}

No other text or explanation needed.`;
  }

  /**
   * Parses score-only response from Gemini
   */
  private parseScoreResponse(chunkId: string, response: string): ChunkScore {
    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error("No JSON found");

      const parsed = JSON.parse(jsonMatch[0]);

      return {
        chunkId,
        authenticityScore: Math.min(
          100,
          Math.max(0, Number(parsed.authenticity) || 50)
        ),
        confidenceScore: Math.min(
          100,
          Math.max(0, Number(parsed.confidence) || 50)
        ),
      };
    } catch (error) {
      console.error("Failed to parse score response:", error);
      return {
        chunkId,
        authenticityScore: 50,
        confidenceScore: 30,
      };
    }
  }

  /**
   * Creates a summary result from chunk scores
   */
  private createSummaryFromScores(
    chunkScores: ChunkScore[],
    chunks: TextChunk[]
  ): FactCheckResult {
    const lowScoreChunks = chunkScores.filter((c) => c.authenticityScore < 70);
    const avgScore = this.calculateAverage(
      chunkScores.map((c) => c.authenticityScore)
    );

    return {
      chunkId: "score_summary",
      text: "Combined analysis from all chunks",
      isAuthentic: avgScore >= 70,
      confidence: Math.round(
        this.calculateAverage(chunkScores.map((c) => c.confidenceScore))
      ),
      issues:
        lowScoreChunks.length > 0
          ? [`${lowScoreChunks.length} chunk(s) scored below 70% authenticity`]
          : [],
      suggestions:
        lowScoreChunks.length > 0
          ? ["Review sections with low authenticity scores"]
          : ["Resume appears authentic overall"],
      verifiedFacts: [
        `${
          chunkScores.length - lowScoreChunks.length
        } chunk(s) scored 70%+ authenticity`,
      ],
      flaggedContent: lowScoreChunks.map(
        (c) => `Chunk ${c.chunkId}: ${c.authenticityScore}% authentic`
      ),
      reasoning: `Analyzed ${
        chunkScores.length
      } chunks. Average authenticity: ${Math.round(avgScore)}%. ${
        lowScoreChunks.length > 0
          ? `${lowScoreChunks.length} chunks flagged for review.`
          : "All chunks appear authentic."
      }`,
    };
  }

  /**
   * Calculates weighted average of scores based on confidence
   */
  private calculateWeightedAverage(
    scores: number[],
    weights: number[]
  ): number {
    if (scores.length === 0) return 0;

    const weightedSum = scores.reduce((sum, score, i) => {
      const weight = (weights[i] || 50) / 100; // Normalize confidence to 0-1
      return sum + score * weight;
    }, 0);

    const totalWeight = weights.reduce((sum, weight) => sum + weight / 100, 0);
    return totalWeight > 0
      ? weightedSum / totalWeight
      : this.calculateAverage(scores);
  }

  /**
   * Calculates simple average
   */
  private calculateAverage(numbers: number[]): number {
    if (numbers.length === 0) return 0;
    return numbers.reduce((sum, num) => sum + num, 0) / numbers.length;
  }

  /**
   * Analyzes the full resume text for authenticity (legacy method)
   */
  private async analyzeFullResume(text: string): Promise<ResumeAnalysisResult> {
    const prompt = this.createFactCheckPrompt(text);

    try {
      // Add delay to respect rate limits (6 seconds between requests for 10/min limit)
      await this.delay(6000);

      const result = await this.model.generateContent({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: this.generationConfig,
      });

      const response = result.response;
      const responseText = response.text();

      return this.parseFullResumeResponse(text, responseText);
    } catch (error) {
      console.error(`Error analyzing resume:`, error);
      throw new Error(
        `Failed to analyze resume: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }

  /**
   * Creates a comprehensive prompt for fact-checking entire resume content
   */
  private createFactCheckPrompt(text: string): string {
    return `
You are an expert resume fact-checker and hiring professional. Analyze the following COMPLETE resume for authenticity and accuracy.

**Complete Resume Text:**
"${text}"

**Analysis Instructions:**
1. Evaluate the overall credibility and authenticity of all claims
2. Check for inconsistencies, exaggerations, or impossible achievements across the entire resume
3. Assess if technical skills, job responsibilities, and achievements seem realistic
4. Identify timeline inconsistencies or career progression issues
5. Look for red flags that suggest fabricated information
6. Consider industry standards and typical career progression

**Provide your response in this exact JSON format:**
{
  "overallAuthenticity": number (0-100),
  "confidence": number (0-100),
  "issues": ["list of specific problems found across the resume"],
  "suggestions": ["recommendations for improvement"],
  "verifiedFacts": ["claims that seem credible"],
  "flaggedContent": ["specific phrases/claims that seem suspicious"],
  "reasoning": "detailed explanation of your overall assessment",
  "sectionAnalysis": {
    "experience": "brief assessment of work experience section",
    "education": "brief assessment of education section",
    "skills": "brief assessment of skills section"
  }
}

**Guidelines:**
- Provide an overall authenticity score for the entire resume
- Flag unrealistic claims (impossible timeframes, inflated achievements, etc.)
- Consider career progression and timeline consistency
- Focus on factual accuracy rather than writing style
- Be fair but thorough in your assessment

Respond only with the JSON object, no additional text.`;
  }

  /**
   * Parses Gemini's response for full resume analysis
   */
  private parseFullResumeResponse(
    originalText: string,
    response: string
  ): ResumeAnalysisResult {
    try {
      // Clean the response to extract JSON
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error("No JSON found in response");
      }

      const parsed = JSON.parse(jsonMatch[0]);

      const factCheckResult: FactCheckResult = {
        chunkId: "full_resume",
        text: originalText,
        isAuthentic: (parsed.overallAuthenticity || 0) >= 70,
        confidence: Math.min(100, Math.max(0, Number(parsed.confidence) || 0)),
        issues: Array.isArray(parsed.issues) ? parsed.issues : [],
        suggestions: Array.isArray(parsed.suggestions)
          ? parsed.suggestions
          : [],
        verifiedFacts: Array.isArray(parsed.verifiedFacts)
          ? parsed.verifiedFacts
          : [],
        flaggedContent: Array.isArray(parsed.flaggedContent)
          ? parsed.flaggedContent
          : [],
        reasoning: String(parsed.reasoning || "No reasoning provided"),
      };

      return {
        overallAuthenticity: Math.min(
          100,
          Math.max(0, Number(parsed.overallAuthenticity) || 50)
        ),
        overallConfidence: Math.min(
          100,
          Math.max(0, Number(parsed.confidence) || 0)
        ),
        chunkResults: [factCheckResult],
        chunkScores: [
          {
            chunkId: "full_resume",
            authenticityScore: Math.min(
              100,
              Math.max(0, Number(parsed.overallAuthenticity) || 50)
            ),
            confidenceScore: Math.min(
              100,
              Math.max(0, Number(parsed.confidence) || 0)
            ),
          },
        ],
        summary: {
          totalChunks: 1,
          authenticChunks: factCheckResult.isAuthentic ? 1 : 0,
          flaggedChunks: factCheckResult.isAuthentic ? 0 : 1,
          commonIssues: factCheckResult.issues.slice(0, 5),
          recommendations: factCheckResult.suggestions.slice(0, 5),
          averageScore: Math.min(
            100,
            Math.max(0, Number(parsed.overallAuthenticity) || 50)
          ),
          scoreDistribution: [
            Math.min(
              100,
              Math.max(0, Number(parsed.overallAuthenticity) || 50)
            ),
          ],
        },
      };
    } catch (error) {
      console.error("Failed to parse Gemini response:", error);

      // Fallback analysis
      const isAuthentic =
        !response.toLowerCase().includes("suspicious") &&
        !response.toLowerCase().includes("unlikely") &&
        !response.toLowerCase().includes("fabricated");

      const factCheckResult: FactCheckResult = {
        chunkId: "full_resume",
        text: originalText,
        isAuthentic,
        confidence: 30,
        issues: ["Failed to parse detailed analysis"],
        suggestions: ["Manual review recommended"],
        verifiedFacts: [],
        flaggedContent: [],
        reasoning: `Analysis parsing failed. Raw response: ${response.substring(
          0,
          200
        )}...`,
      };

      return {
        overallAuthenticity: isAuthentic ? 60 : 30,
        overallConfidence: 30,
        chunkResults: [factCheckResult],
        chunkScores: [
          {
            chunkId: "full_resume_fallback",
            authenticityScore: isAuthentic ? 60 : 30,
            confidenceScore: 30,
          },
        ],
        summary: {
          totalChunks: 1,
          authenticChunks: isAuthentic ? 1 : 0,
          flaggedChunks: isAuthentic ? 0 : 1,
          commonIssues: ["Analysis parsing error"],
          recommendations: ["Manual review required"],
          averageScore: isAuthentic ? 60 : 30,
          scoreDistribution: [isAuthentic ? 60 : 30],
        },
      };
    }
  }

  /**
   * Creates error result for failed analysis
   */
  private createErrorResult(
    chunkId: string,
    text: string,
    error: any
  ): FactCheckResult {
    return {
      chunkId,
      text,
      isAuthentic: false,
      confidence: 0,
      issues: [
        `Analysis failed: ${
          error instanceof Error ? error.message : "Unknown error"
        }`,
      ],
      suggestions: ["Manual review required"],
      verifiedFacts: [],
      flaggedContent: [],
      reasoning: "Could not complete automated analysis due to technical error",
    };
  }

  /**
   * Analyzes resume chunks in parallel for faster processing
   */
  async analyzeResumeParallel(
    chunks: TextChunk[]
  ): Promise<ResumeAnalysisResult> {
    if (chunks.length === 0) {
      throw new Error("No chunks provided for analysis");
    }

    console.log(
      `🚀 Starting PARALLEL score analysis of ${chunks.length} chunks...`
    );

    try {
      // Process all chunks in parallel with staggered delays to respect rate limits
      const chunkPromises = chunks.map(
        (chunk, index) => this.getChunkScoreWithDelay(chunk, index * 1000) // Stagger by 1 second each
      );

      // Wait for all chunks to complete
      const chunkScores = await Promise.all(chunkPromises);

      // Calculate overall scores
      const scores = chunkScores.map((c) => c.authenticityScore);
      const confidences = chunkScores.map((c) => c.confidenceScore);

      const overallAuthenticity = this.calculateWeightedAverage(
        scores,
        confidences
      );
      const overallConfidence = this.calculateAverage(confidences);

      console.log(
        `✅ Parallel analysis completed. Overall authenticity: ${overallAuthenticity}%`
      );

      // Create a summary result based on scores
      const summaryResult = this.createSummaryFromScores(chunkScores, chunks);

      return {
        overallAuthenticity: Math.round(overallAuthenticity),
        overallConfidence: Math.round(overallConfidence),
        chunkResults: [summaryResult],
        chunkScores,
        summary: {
          totalChunks: chunks.length,
          authenticChunks: chunkScores.filter((c) => c.authenticityScore >= 70)
            .length,
          flaggedChunks: chunkScores.filter((c) => c.authenticityScore < 70)
            .length,
          commonIssues:
            overallAuthenticity < 70
              ? ["Low authenticity scores detected across chunks"]
              : [],
          recommendations:
            overallAuthenticity < 70
              ? ["Review flagged sections for potential issues"]
              : ["Resume appears authentic"],
          averageScore: Math.round(this.calculateAverage(scores)),
          scoreDistribution: scores,
        },
      };
    } catch (error) {
      console.error("Error in parallel analysis:", error);

      // Return error result
      return {
        overallAuthenticity: 50,
        overallConfidence: 0,
        chunkResults: [
          this.createErrorResult(
            "parallel_error",
            chunks[0]?.text || "",
            error
          ),
        ],
        chunkScores: [],
        summary: {
          totalChunks: chunks.length,
          authenticChunks: 0,
          flaggedChunks: chunks.length,
          commonIssues: ["Parallel analysis failed"],
          recommendations: [
            "Please try sequential analysis or check API limits",
          ],
          averageScore: 0,
          scoreDistribution: [],
        },
      };
    }
  }

  /**
   * Gets chunk score with a delay to stagger parallel requests
   */
  private async getChunkScoreWithDelay(
    chunk: TextChunk,
    delayMs: number
  ): Promise<ChunkScore> {
    // Add staggered delay
    if (delayMs > 0) {
      await this.delay(delayMs);
    }

    try {
      console.log(`📊 Analyzing chunk ${chunk.id} (parallel processing)...`);
      return await this.getChunkScore(chunk);
    } catch (error) {
      console.error(`Error analyzing chunk ${chunk.id} in parallel:`, error);

      // Return low score for failed chunks
      return {
        chunkId: chunk.id,
        authenticityScore: 30,
        confidenceScore: 20,
      };
    }
  }

  /**
   * Simple delay utility
   */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
