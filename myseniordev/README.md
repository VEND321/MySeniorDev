# MySeniorDev

MySeniorDev is a local-first AI code reviewer powered by Gemma running via Ollama. Paste any file or snippet, pick a review mode, and get a senior-style PR review locally on your machine (nothing is sent anywhere unless you enable the optional Google AI Studio fallback).

## Prerequisites

- Node.js installed
- Ollama installed

## Setup

1. Install dependencies:
   - `npm install` (run in the repo root)
2. Pull the model:
   - `ollama pull gemma4:e2b`
3. (Optional fallback) Add your Google AI Studio key:
   - Copy `backend/.env.example` to `backend/.env`
   - Set `GOOGLE_AI_KEY=...`
4. Start Ollama:
   - `ollama serve`
5. Start the app:
   - `npm run dev`
6. Open:
   - `http://localhost:5173`

## Review modes

- **Security**: finds vulnerabilities (secrets, unsafe patterns, missing validation, CORS issues, etc.)
- **Architecture**: reviews structure and separation of concerns
- **General**: full review (security + architecture + code quality), ends with “Top 3 things to fix first”

