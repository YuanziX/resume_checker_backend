export interface TextChunk {
  id: string;
  text: string;
  startIndex: number;
  endIndex: number;
  wordCount: number;
}

export class TextChunker {
  private readonly maxChunkSize: number;
  private readonly overlapSize: number;

  constructor(maxChunkSize: number = 2000, overlapSize: number = 300) {
    this.maxChunkSize = maxChunkSize;
    this.overlapSize = overlapSize;
  }

  /**
   * Returns cleaned full text for single analysis (no chunking)
   */
  public getCleanedText(text: string): string {
    return this.cleanText(text);
  }

  /**
   * Creates chunks with a specific size (configurable chunking)
   */
  public createChunksWithSize(text: string, chunkSize: number): TextChunk[] {
    const originalMaxSize = this.maxChunkSize;

    // Temporarily update chunk size
    (this as any).maxChunkSize = chunkSize;

    const chunks = this.chunkText(text);

    // Restore original chunk size
    (this as any).maxChunkSize = originalMaxSize;

    return chunks;
  }

  /**
   * Creates optimized chunks for score analysis
   */
  public createScoreChunks(
    text: string,
    targetChunkSize: number = 800
  ): TextChunk[] {
    const cleanText = this.cleanText(text);

    // If text is very short, return as single chunk
    if (cleanText.length <= targetChunkSize) {
      return [
        {
          id: "single_chunk",
          text: cleanText,
          startIndex: 0,
          endIndex: cleanText.length,
          wordCount: cleanText.split(/\s+/).length,
        },
      ];
    }

    // Create chunks of target size with minimal overlap to reduce API calls
    const words = cleanText.split(/\s+/);
    const chunks: TextChunk[] = [];
    let chunkId = 0;
    let startIndex = 0;

    while (startIndex < words.length) {
      const chunkWords: string[] = [];
      let charCount = 0;
      let wordIndex = startIndex;

      // Build chunk up to target size
      while (wordIndex < words.length && charCount < targetChunkSize) {
        const word = words[wordIndex];
        if (
          charCount + word.length + 1 > targetChunkSize &&
          chunkWords.length > 0
        ) {
          break;
        }
        chunkWords.push(word);
        charCount += word.length + 1; // +1 for space
        wordIndex++;
      }

      if (chunkWords.length > 0) {
        const chunkText = chunkWords.join(" ");
        const startCharIndex =
          startIndex > 0
            ? cleanText.indexOf(
                chunkWords[0],
                chunks[chunks.length - 1]?.endIndex || 0
              )
            : 0;

        chunks.push({
          id: `score_chunk_${chunkId++}`,
          text: chunkText,
          startIndex: startCharIndex,
          endIndex: startCharIndex + chunkText.length,
          wordCount: chunkWords.length,
        });
      }

      // Move to next chunk with minimal overlap (10% to maintain some context)
      const overlapWords = Math.floor(chunkWords.length * 0.1);
      startIndex = Math.max(wordIndex - overlapWords, startIndex + 1);
    }

    console.log(
      `📊 Created ${chunks.length} score chunks (target size: ${targetChunkSize} chars)`
    );
    return chunks;
  }

  /**
   * Splits text into overlapping chunks for better context preservation
   */
  public chunkText(text: string): TextChunk[] {
    if (!text.trim()) {
      return [];
    }

    // Clean and normalize the text
    const cleanText = this.cleanText(text);
    const words = cleanText.split(/\s+/);

    if (words.length === 0) {
      return [];
    }

    const chunks: TextChunk[] = [];
    let startWordIndex = 0;
    let chunkId = 0;

    while (startWordIndex < words.length) {
      const endWordIndex = Math.min(
        startWordIndex + this.getWordsPerChunk(words, startWordIndex),
        words.length
      );

      const chunkWords = words.slice(startWordIndex, endWordIndex);
      const chunkText = chunkWords.join(" ");

      // Calculate character indices in original text
      const startCharIndex = this.getCharacterIndex(
        cleanText,
        words,
        startWordIndex
      );
      const endCharIndex =
        this.getCharacterIndex(cleanText, words, endWordIndex - 1) +
          words[endWordIndex - 1]?.length || 0;

      chunks.push({
        id: `chunk_${chunkId++}`,
        text: chunkText,
        startIndex: startCharIndex,
        endIndex: endCharIndex,
        wordCount: chunkWords.length,
      });

      // Move to next chunk with overlap
      const overlapWords = Math.min(this.overlapSize / 5, chunkWords.length); // Approximate words for overlap
      startWordIndex = Math.max(
        startWordIndex + chunkWords.length - overlapWords,
        startWordIndex + 1
      );
    }

    return chunks;
  }

  /**
   * Splits text into semantic chunks optimized for score analysis
   */
  public chunkTextSemantically(
    text: string,
    maxChunks: number = 5
  ): TextChunk[] {
    // Use the score chunks method with a reasonable target size
    const chunks = this.createScoreChunks(text, this.maxChunkSize);

    // Limit number of chunks to avoid too many API calls
    return chunks.slice(0, maxChunks);
  }

  private cleanText(text: string): string {
    return (
      text
        // Remove excessive whitespace but preserve line breaks
        .replace(/[ \t]+/g, " ")
        .replace(/\n\s*\n/g, "\n\n")
        .trim()
    );
  }

  private getWordsPerChunk(words: string[], startIndex: number): number {
    let charCount = 0;
    let wordCount = 0;

    for (
      let i = startIndex;
      i < words.length && charCount < this.maxChunkSize;
      i++
    ) {
      charCount += words[i].length + 1; // +1 for space
      wordCount++;
    }

    return Math.max(1, wordCount);
  }

  private getCharacterIndex(
    text: string,
    words: string[],
    wordIndex: number
  ): number {
    if (wordIndex <= 0) return 0;

    const wordsUpToIndex = words.slice(0, wordIndex);
    const textUpToIndex = wordsUpToIndex.join(" ");
    return text.indexOf(textUpToIndex);
  }

  private identifySections(
    text: string
  ): Array<{ type: string; text: string; startIndex: number }> {
    const sections: Array<{ type: string; text: string; startIndex: number }> =
      [];

    // Common resume section patterns
    const sectionPatterns = [
      {
        pattern:
          /(?:^|\n)(EXPERIENCE|WORK\s+EXPERIENCE|EMPLOYMENT\s+HISTORY|PROFESSIONAL\s+EXPERIENCE)[\s\n]/i,
        type: "experience",
      },
      {
        pattern:
          /(?:^|\n)(EDUCATION|EDUCATIONAL\s+BACKGROUND|ACADEMIC\s+BACKGROUND)[\s\n]/i,
        type: "education",
      },
      {
        pattern:
          /(?:^|\n)(SKILLS|TECHNICAL\s+SKILLS|CORE\s+COMPETENCIES|EXPERTISE)[\s\n]/i,
        type: "skills",
      },
      {
        pattern: /(?:^|\n)(PROJECTS|PERSONAL\s+PROJECTS|KEY\s+PROJECTS)[\s\n]/i,
        type: "projects",
      },
      {
        pattern:
          /(?:^|\n)(CERTIFICATIONS|CERTIFICATES|PROFESSIONAL\s+CERTIFICATIONS)[\s\n]/i,
        type: "certifications",
      },
      {
        pattern:
          /(?:^|\n)(CONTACT|CONTACT\s+INFORMATION|PERSONAL\s+INFORMATION)[\s\n]/i,
        type: "contact",
      },
    ];

    const matches: Array<{ index: number; type: string }> = [];

    // Find all section headers
    for (const { pattern, type } of sectionPatterns) {
      const match = text.match(pattern);
      if (match && match.index !== undefined) {
        matches.push({ index: match.index, type });
      }
    }

    // Sort matches by position
    matches.sort((a, b) => a.index - b.index);

    // Create sections
    for (let i = 0; i < matches.length; i++) {
      const currentMatch = matches[i];
      const nextMatch = matches[i + 1];

      const startIndex = currentMatch.index;
      const endIndex = nextMatch ? nextMatch.index : text.length;
      const sectionText = text.slice(startIndex, endIndex).trim();

      if (sectionText) {
        sections.push({
          type: currentMatch.type,
          text: sectionText,
          startIndex,
        });
      }
    }

    // If no sections found, treat entire text as one section
    if (sections.length === 0) {
      sections.push({
        type: "general",
        text: text,
        startIndex: 0,
      });
    }

    return sections;
  }
}
