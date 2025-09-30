# Resume Fact-Check Backend

A TypeScript Express backend that analyzes PDF resumes for authenticity using Google's Gemini 2.5 Flash API. The system extracts text from PDF files, chunks the content intelligently, and performs AI-powered fact-checking to detect potentially fabricated or exaggerated information.

## Features

- 📄 **PDF Processing**: Extract text from PDF resumes with metadata
- 🔍 **Intelligent Text Chunking**: Split resumes into semantic sections (experience, education, skills, etc.)
- 🤖 **AI-Powered Fact-Checking**: Use Gemini 2.5 Flash to analyze content authenticity
- 🛡️ **Security**: Rate limiting, file validation, and secure upload handling
- 📊 **Comprehensive Analysis**: Detailed reports with confidence scores and recommendations
- 🚀 **Production Ready**: Error handling, logging, and environment configuration

## Tech Stack

- **Backend**: Node.js, Express.js, TypeScript
- **AI**: Google Gemini 2.5 Flash API
- **PDF Processing**: pdf-parse
- **Security**: Helmet, CORS, Rate limiting
- **File Upload**: Multer with validation
- **Development**: ts-node-dev, TypeScript

## Quick Start

### Prerequisites

- Node.js 18+
- npm or yarn
- Google AI API key for Gemini

### Installation

1. **Clone and setup**:

   ```bash
   cd /home/kit/Projects/capstone/resume-fact-check
   npm install
   ```

2. **Environment Configuration**:

   Copy the `.env` file and add your Gemini API key:

   ```bash
   # Update .env file
   GEMINI_API_KEY=your_actual_gemini_api_key_here
   ```

   Get your API key from: [Google AI Studio](https://makersuite.google.com/app/apikey)

3. **Build and Run**:

   ```bash
   # Development mode with auto-reload
   npm run dev

   # Production build
   npm run build
   npm start
   ```

4. **Verify Setup**:
   ```bash
   curl http://localhost:3000/health
   ```

## API Endpoints

### 📄 Analyze Resume (PDF Upload)

**POST** `/api/resume/analyze`

Upload a PDF resume for comprehensive fact-checking analysis.

**Request**:

- Content-Type: `multipart/form-data`
- Field: `resume` (PDF file, max 5MB)

**Example**:

```bash
curl -X POST \
  -F "resume=@/path/to/resume.pdf" \
  http://localhost:3000/api/resume/analyze
```

**Response**:

```json
{
  "success": true,
  "data": {
    "fileName": "john_doe_resume.pdf",
    "fileSize": 245760,
    "processingTime": "3240ms",
    "pdfMetadata": {
      "pages": 2,
      "title": "John Doe Resume",
      "author": "John Doe"
    },
    "textLength": 1847,
    "chunkCount": 4,
    "analysis": {
      "overallAuthenticity": 85,
      "overallConfidence": 78,
      "chunkResults": [...],
      "summary": {
        "totalChunks": 4,
        "authenticChunks": 3,
        "flaggedChunks": 1,
        "commonIssues": ["Vague achievement metrics"],
        "recommendations": ["Provide specific numbers for achievements"]
      }
    }
  }
}
```

### 📝 Analyze Text (Raw Text)

**POST** `/api/resume/analyze-text`

Analyze raw resume text without PDF upload (useful for testing).

**Request**:

```json
{
  "text": "John Doe\\nSoftware Engineer\\n\\nEXPERIENCE\\nSenior Developer at Tech Corp (2020-2023)\\n• Led team of 5 developers\\n• Improved performance by 40%"
}
```

**Example**:

```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"text":"Your resume text here..."}' \
  http://localhost:3000/api/resume/analyze-text
```

### 📋 Sample Test Data

**GET** `/api/resume/sample-prompts`

Get sample resume texts for testing the analysis endpoints.

### 🏥 Health Check

**GET** `/health` or `/api/resume/health`

Check service status and Gemini API connectivity.

## Analysis Features

### 🔍 What Gets Analyzed

- **Experience Claims**: Job titles, responsibilities, achievements, timeframes
- **Education**: Degrees, institutions, graduation dates, GPAs
- **Skills**: Technical skills vs. experience level alignment
- **Achievements**: Realistic vs. exaggerated accomplishments
- **Timeline Consistency**: Logical career progression
- **Industry Standards**: Role-appropriate responsibilities

### 🚩 Red Flags Detected

- Impossible timeframes or overlapping positions
- Inflated metrics and achievements
- Inconsistent skill levels vs. experience
- Unrealistic job responsibilities for the level
- Missing or vague details in critical areas
- Claims that don't align with industry standards

### 📊 Analysis Output

Each resume receives:

- **Overall Authenticity Score** (0-100%)
- **Confidence Level** for the analysis
- **Chunk-by-chunk breakdown** of issues
- **Specific flagged content** with reasoning
- **Improvement suggestions**
- **Verified facts** that seem credible

## Configuration

### Environment Variables

```bash
# Server
NODE_ENV=development
PORT=3000

# Gemini AI
GEMINI_API_KEY=your_gemini_api_key

# File Upload
MAX_FILE_SIZE=5242880  # 5MB
ALLOWED_FILE_TYPES=application/pdf

# Security
RATE_LIMIT_WINDOW_MS=900000  # 15 minutes
RATE_LIMIT_MAX_REQUESTS=100
CORS_ORIGIN=http://localhost:3000
```

### Customization

**Text Chunking**:

```typescript
// Modify in src/routes/resumeRoutes.ts
const textChunker = new TextChunker(
  1000, // Max characters per chunk
  200 // Overlap characters
);
```

**Gemini Model Settings**:

```typescript
// Modify in src/services/geminiService.ts
this.generationConfig = {
  temperature: 0.1, // Lower = more consistent
  topP: 0.8,
  topK: 40,
  maxOutputTokens: 2048,
};
```

## Development

### Project Structure

```
src/
├── server.ts              # Main application entry
├── config/
│   └── upload.ts         # File upload configuration
├── middleware/
│   └── errorHandler.ts   # Error handling middleware
├── routes/
│   └── resumeRoutes.ts   # API route handlers
├── services/
│   └── geminiService.ts  # Gemini AI integration
└── utils/
    ├── pdfProcessor.ts   # PDF text extraction
    ├── textChunker.ts    # Intelligent text chunking
    └── validateEnv.ts    # Environment validation
```

### Available Scripts

```bash
npm run dev        # Development with auto-reload
npm run build      # TypeScript compilation
npm start          # Run production build
npm run clean      # Clean dist folder
```

### Adding Features

1. **New Analysis Types**: Extend `GeminiFactChecker` class
2. **Custom Chunking**: Modify `TextChunker` algorithms
3. **Additional File Types**: Update `upload.ts` configuration
4. **New Endpoints**: Add routes in `resumeRoutes.ts`

## Production Deployment

### Environment Setup

```bash
# Production environment variables
NODE_ENV=production
PORT=8080
GEMINI_API_KEY=your_production_api_key

# Security settings
RATE_LIMIT_MAX_REQUESTS=50
CORS_ORIGIN=https://yourdomain.com
```

### Docker Deployment

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY dist/ ./dist/
EXPOSE 3000
CMD ["node", "dist/server.js"]
```

### Performance Considerations

- **Rate Limiting**: Gemini API has usage limits
- **File Size**: Larger PDFs take longer to process
- **Batch Processing**: Chunks are processed in batches to avoid rate limits
- **Memory**: PDF processing and AI calls use significant memory

## Security Features

- ✅ **File Validation**: PDF signature verification
- ✅ **Size Limits**: Configurable upload size limits
- ✅ **Rate Limiting**: Prevent API abuse
- ✅ **CORS**: Configurable cross-origin settings
- ✅ **Helmet**: Security headers
- ✅ **Input Validation**: Sanitized inputs
- ✅ **Error Handling**: No sensitive data in error responses

## Troubleshooting

### Common Issues

**"Cannot find module" errors**:

```bash
npm install  # Install dependencies
```

**Gemini API errors**:

- Verify API key in `.env`
- Check API quota and billing
- Ensure proper network connectivity

**PDF parsing fails**:

- Ensure file is a valid PDF
- Check file size limits
- Try with different PDF files

**High memory usage**:

- Reduce `MAX_FILE_SIZE`
- Process smaller chunks
- Monitor server resources

### Debug Mode

Enable detailed logging:

```bash
NODE_ENV=development npm run dev
```

## API Rate Limits

The Gemini 2.5 Flash model has generous free tier limits:

- **15 RPM** (requests per minute)
- **1 million TPM** (tokens per minute)
- **1,500 RPD** (requests per day)

The application handles rate limiting automatically with delays between batch processing.

## License

MIT License - see LICENSE file for details.

## Support

For issues and questions:

1. Check the troubleshooting section
2. Review API documentation
3. Check Gemini API status and limits

---

**Note**: This is a development tool for resume analysis. Results should be reviewed by human recruiters as AI analysis may have limitations and biases.
