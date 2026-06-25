# 🚀 InterviewOS

InterviewOS is an advanced, full-stack AI-powered technical interviewing simulator and Python algorithm workspace. It integrates in-browser Python execution, voice dictation/synthesis, real-time AI streaming, and secure Supabase authentication into a sleek split-pane dashboard.

---

## ✨ Features

- **💻 Viewport-Locked Split-IDE Grid**: A modern grid dashboard consisting of:
  - **Header**: Supabase Auth session controls (Sign Out) and raw LinkedIn text paste area.
  - **Left Panel (Coding Canvas)**: Python editor area with real-time dynamic line numbers.
  - **Right Panel (AI Assistant)**: Scrollable, real-time streaming chat logs for assessment.
- **🤖 Gemini AI Integration**: Streaming server-sent events (SSE) powered by Google's Generative AI SDK, calibrated with a Staff Software Engineer persona and optimized for `gemini-2.5-flash` to support Google's new `AQ.` key structure.
- **🐍 Browser-Native Python Execution**: Temporary sandbox Python code compiler powered by **Pyodide** loaded in browser RAM via WebAssembly (WASM).
- **🎙️ Web Speech API (Voice Assistant)**:
  - **Speech-to-Text**: Voice input recognition to dictate chat messages hands-free.
  - **Text-to-Speech**: Speech synthesis voicing interviewer feedback sentence-by-sentence in real-time.
- **🔒 Secure Authentication**: Real-time email validation (OTP verification) and Google OAuth provider credentials powered natively by **Supabase**.
- **🚦 In-Memory Rate Limiting**: Backend security filter limiting clients to **15 requests per minute** per IP. Reaching limits triggers a ticking 60-second cooldown block on the frontend.

---

## 📁 Repository Structure

```tree
InterviewOS/
├── backend/                  # Express.js Server
│   ├── .env                  # Backend credentials (git-ignored)
│   ├── .gitignore            # Git rules
│   ├── package.json          # Node scripts and dependencies
│   ├── server.js             # Express app, SSE stream router, Rate Limiter
│   └── test-gemini.js        # API Key diagnostic script
│
├── frontend/                 # Vite + React Client
│   ├── .env                  # Frontend backend URL config (git-ignored)
│   ├── .gitignore            # Git rules
│   ├── index.html            # Loads Pyodide WASM CDN
│   ├── package.json          # Vite scripts and dependencies
│   ├── vite.config.js        # Vite compiler settings
│   └── src/
│       ├── App.jsx           # Core application logic and component tree
│       ├── index.css         # Styling system (Glassmorphism & animations)
│       └── main.jsx          # React mounting layer
└── README.md                 # Project Documentation
```

---

## ⚙️ Configuration Setup

### 1. Backend Environment Setup
Create a file named `.env` in the `backend/` directory:

```ini
# Gemini API Key (Google AI Studio Key starting with AQ.)
GEMINI_API_KEY=your-gemini-api-key-here

# Express Server Port
PORT=5000

# Supabase Credentials
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_ANON_KEY=your-anon-public-key-here

# Supabase DB Admin Password (Required for reference only)
supabase_Passowrd_givenbyme=your-db-password-here
```

### 2. Frontend Environment Setup
Create a file named `.env` in the `frontend/` directory:

```ini
# Backend API Base URL
VITE_API_URL=http://localhost:5000
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** (version `>= 18` recommended)
- **Supabase** account (and an active project with Email Auth/Google Auth configured)
- **Google AI Studio** account (to generate a Gemini API key)

### Running Locally

1. **Install Backend Dependencies and Run Server**:
   ```bash
   cd backend
   npm install
   npm run start
   ```
   *The server will start running on port `5000`.*

2. **Install Frontend Dependencies and Start Client**:
   ```bash
   cd ../frontend
   npm install
   npm run dev
   ```
   *Open `http://localhost:5173/` in your browser.*

---

## 🧪 Development & Diagnostic Testing

To verify if your environment configurations and Gemini API keys are fully functional, you can run the diagnostic script located in the backend folder:

```bash
cd backend
node test-gemini.js
```

---

## 🛡️ License

This project is configured for private development and assessment testing.
