#!/bin/bash

# Enhanced test script for the Resume Fact-Check API with configurable chunking
# Make sure the server is running with: npm run dev

BASE_URL="http://localhost:3000"

echo "🏥 Testing API Health..."
curl -s "$BASE_URL/health" | python3 -m json.tool

echo -e "\n\n📋 Getting sample prompts..."
curl -s "$BASE_URL/api/resume/sample-prompts" | python3 -m json.tool

echo -e "\n\n📝 Testing chunked score analysis (3 chunks, 800 chars each)..."
curl -X POST \
-H "Content-Type: application/json" \
-d '{
    "text": "John Doe\nSoftware Engineer\njohn.doe@email.com | (555) 123-4567\n\nEXPERIENCE\nSenior Software Engineer | Tech Corp | 2020-2023\n• Led development of microservices architecture serving 1M+ users\n• Improved system performance by 40% through optimization\n• Mentored 5 junior developers on best practices\n\nSoftware Engineer | StartupXYZ | 2018-2020\n• Built scalable web applications using React and Node.js\n• Implemented CI/CD pipelines reducing deployment time by 60%\n\nEDUCATION\nBachelor of Science in Computer Science | University of Technology | 2014-2018\nGPA: 3.8/4.0\n\nSKILLS\nProgramming: JavaScript, Python, Java, TypeScript\nFrameworks: React, Node.js, Express, Spring Boot\nDatabases: PostgreSQL, MongoDB, Redis",
    "chunkSize": 800,
    "maxChunks": 3,
    "useChunking": true
}' \
"$BASE_URL/api/resume/analyze-text" | python3 -m json.tool

echo -e "\n\n🚀 Testing single analysis (no chunking)..."
curl -X POST \
-H "Content-Type: application/json" \
-d '{
    "text": "Jane Smith - CEO & Founder | Multiple Fortune 500 Companies | Generated $1B revenue in first year | Won Nobel Prize at age 25 | NASA Astronaut part-time while in college",
    "useChunking": false
}' \
"$BASE_URL/api/resume/analyze-text" | python3 -m json.tool

echo -e "\n\n🔍 Testing detailed analysis (small chunks)..."
curl -X POST \
-H "Content-Type: application/json" \
-d '{
    "text": "Dr. John Smith\nCEO of 5 Fortune 500 companies simultaneously\nInvented AI that solved world hunger\nHarvard MD at age 16\nNobel Prize winner in Physics, Chemistry, and Economics\nOlympic gold medalist while running companies\n\nEXPERIENCE\n• CEO Apple Inc (2020-2023) - Increased revenue by 5000%\n• CEO Google (2020-2023) - Revolutionized search\n• CEO Microsoft (2020-2023) - Created new programming language\n• Part-time NASA astronaut\n• Professional surgeon with 100% success rate",
    "chunkSize": 400,
    "maxChunks": 5,
    "useChunking": true
}' \
"$BASE_URL/api/resume/analyze-text" | python3 -m json.tool

echo -e "\n\n✅ Chunking tests completed!"
echo -e "\n📊 Configuration Options:"
echo "- chunkSize: 400-1500 (characters per chunk)"
echo "- maxChunks: 1-10 (total chunks to analyze)"
echo "- useChunking: true/false"
echo -e "\n📄 To test PDF upload:"
echo "curl -X POST -F 'resume=@/path/to/resume.pdf' '$BASE_URL/api/resume/analyze?chunkSize=1000&maxChunks=3'"
echo -e "\n⚙️ Environment variables in .env:"
echo "CHUNK_SIZE=800, MAX_CHUNKS=5, USE_CHUNKING=true"