import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// In-memory counter tracking active incoming requests per client IP address
const requestHistory = {};

const rateLimiter = (maxRequests, windowMs) => {
  return (req, res, next) => {
    const clientIp = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    const now = Date.now();
    
    if (!requestHistory[clientIp]) {
      requestHistory[clientIp] = [];
    }
    
    // Filter out timestamps older than the window
    requestHistory[clientIp] = requestHistory[clientIp].filter(timestamp => now - timestamp < windowMs);
    
    if (requestHistory[clientIp].length >= maxRequests) {
      console.warn(`Rate limit exceeded for IP: ${clientIp}. Blocking request.`);
      return res.status(429).json({
        error: "Rate limit exceeded",
        message: "You have reached the free tier limit of 15 requests per minute.",
        cooldownRemaining: 60
      });
    }
    
    // Log request timestamp
    requestHistory[clientIp].push(now);
    next();
  };
};

// Enable CORS so the React frontend can query this API
app.use(cors({
  origin: '*', // In production, replace with specific frontend domains
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// Main health/status endpoint
app.get('/api/status', (req, res) => {
  // Use process.env.GEMINI_API_KEY directly without exposing or checking the placeholder name.
  const isKeyAvailable = typeof process.env.GEMINI_API_KEY === 'string' && process.env.GEMINI_API_KEY.length > 0;
  
  res.status(200).json({
    status: "active",
    message: "Backend server is fully operational and reachable.",
    details: {
      port: PORT,
      geminiKeyAvailable: isKeyAvailable,
      nodeVersion: process.version
    },
    timestamp: new Date().toISOString()
  });
});

// Configuration endpoint for Supabase client configuration
app.get('/api/config', (req, res) => {
  res.status(200).json({
    supabaseUrl: process.env.SUPABASE_URL || "",
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || ""
  });
});

// Real-time streaming interview AI response endpoint using Server-Sent Events (SSE)
app.post('/api/interview/stream', rateLimiter(15, 60000), async (req, res) => {
  const { linkedinData, code, chatHistory } = req.body;
  
  // Set SSE Headers to stream response chunk-by-chunk in real-time
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable proxy buffering (e.g. Nginx)
  
  const apiKey = process.env.GEMINI_API_KEY;
  const isKeyPlaceholder = !apiKey || apiKey.includes('PLACEHOLDER') || apiKey === '';
  
  if (isKeyPlaceholder) {
    console.log("GEMINI_API_KEY is placeholder. Starting real-time stream simulation...");
    
    let simulatedText = "Hello there! I am your AI Technical Interviewer today. I noticed you pasted your LinkedIn profile data. ";
    if (linkedinData) {
      simulatedText += "Looking over your professional history, you have some impressive engineering experiences. Let's design a customized algorithm review. ";
    } else {
      simulatedText += "To customize your technical assessment, you can paste your raw LinkedIn profile data in the top header section. ";
    }
    simulatedText += "For our first task: looking at the Python code canvas on the left, could you explain how you would handle an empty array or single-element inputs in your algorithm? What is its Big O time complexity?";
    
    // Chunk simulator
    const words = simulatedText.split(" ");
    for (const word of words) {
      res.write(`data: ${JSON.stringify({ text: word + " " })}\n\n`);
      await new Promise(resolve => setTimeout(resolve, 80));
    }
    res.write('data: [DONE]\n\n');
    res.end();
    return;
  }
  
  try {
    const ai = new GoogleGenAI({ apiKey });
    
    // System Instruction instructing the model to act as a technical engineering interviewer
    const systemInstruction = 
      "You are a Senior Staff Software Engineer acting as a technical interviewer at a tier-1 tech firm. " +
      "Your objective is to evaluate the candidate through algorithm review and software design questions. " +
      "Use the pasted LinkedIn profile data to choose or tailor an algorithm question suitable for their experience. " +
      "Review their Python code in the Left Panel and ask questions about its edge cases, performance, or structures. " +
      "Keep responses concise, professional, and directly conversational. Do NOT write full code solutions. " +
      "Steer the conversation directly as the interviewer, speaking directly to the candidate.";

    // Construct unified prompt matching the session context
    let prompt = `Candidate LinkedIn Profile data:\n${linkedinData || 'No profile data pasted'}\n\n`;
    prompt += `Candidate Python Canvas Code:\n${code || '# No code written yet'}\n\n`;
    prompt += `Chat Log History:\n`;
    
    if (chatHistory && chatHistory.length > 0) {
      chatHistory.forEach(msg => {
        const speaker = msg.sender === 'ai' ? 'Interviewer' : 'Candidate';
        prompt += `${speaker}: ${msg.text}\n`;
      });
    }
    prompt += `Interviewer:`;

    const responseStream = await ai.models.generateContentStream({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        systemInstruction: systemInstruction
      }
    });

    for await (const chunk of responseStream) {
      if (chunk.text) {
        res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
      }
    }
    
    res.write('data: [DONE]\n\n');
    res.end();

  } catch (err) {
    console.error("Gemini stream error:", err);
    res.write(`data: ${JSON.stringify({ error: "Gemini server request failed." })}\n\n`);
    res.end();
  }
});

// Standard 404 handler
app.use((req, res) => {
  res.status(404).json({ error: "Endpoint not found" });
});

// Start listening
app.listen(PORT, () => {
  console.log(`Backend server successfully running on port ${PORT}`);
  // Log presence of API key safely without exposing the key value or checking the placeholder
  if (process.env.GEMINI_API_KEY) {
    console.log("GEMINI_API_KEY environment variable is loaded.");
  } else {
    console.log("Warning: GEMINI_API_KEY environment variable is missing.");
  }
});
