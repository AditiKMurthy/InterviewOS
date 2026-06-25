import { useState, useEffect, useRef } from 'react'
import { createClient } from '@supabase/supabase-js'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

function App() {
  // Authentication State (Live Supabase Client Only)
  const [supabaseClient, setSupabaseClient] = useState(null)
  const [session, setSession] = useState(null)
  const [authError, setAuthError] = useState(null)
  const [authLoading, setAuthLoading] = useState(false)
  
  // Auth Form State
  const [email, setEmail] = useState('')
  const [verificationCode, setVerificationCode] = useState('')
  const [otpSent, setOtpSent] = useState(false)

  // Dashboard Data States
  const [linkedinData, setLinkedinData] = useState('')
  const [pythonCode, setPythonCode] = useState(
`# InterviewOS Python coding canvas
# Write your Python algorithm here

def find_second_largest(numbers):
    if len(numbers) < 2:
        return None
    
    first = second = float('-inf')
    for num in numbers:
        if num > first:
            second = first
            first = num
        elif num > second and num != first:
            second = num
            
    return second if second != float('-inf') else None

# Test your solution
nums = [12, 35, 1, 10, 34, 1]
print("Second largest:", find_second_largest(nums))
`
  )
  const [chatHistory, setChatHistory] = useState([
    { 
      sender: 'ai', 
      text: 'Greetings! I am your AI interviewer today. Whenever you are ready, please paste your LinkedIn profile data into the top header text area so I can customize our session.', 
      timestamp: '03:00 PM' 
    },
    {
      sender: 'ai',
      text: 'To begin, let\'s implement a function in the Python Canvas on the left that finds the second largest element in a list of integers. Try handling edge cases as well.',
      timestamp: '03:01 PM'
    }
  ])
  const [chatInput, setChatInput] = useState('')
  
  // Auto-scroll ref for chat log
  const chatEndRef = useRef(null)

  // Auto-scroll chat to bottom
  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [chatHistory])

  // Browser-Native Tools States
  const pyodideRef = useRef(null)
  const [pyodideState, setPyodideState] = useState('loading')
  const [consoleOutput, setConsoleOutput] = useState('')
  const [executionTime, setExecutionTime] = useState(null)
  const [isRunningCode, setIsRunningCode] = useState(false)

  const recognitionRef = useRef(null)
  const [isListening, setIsListening] = useState(false)
  const [speakEnabled, setSpeakEnabled] = useState(true)
  const spokenIndexRef = useRef(0)

  const [cooldownActive, setCooldownActive] = useState(false)
  const [cooldownTime, setCooldownTime] = useState(0)

  // Initialize Pyodide on mount inside browser RAM (after logging in)
  useEffect(() => {
    const initPyodide = async () => {
      if (!session) return
      try {
        if (window.loadPyodide) {
          setPyodideState('loading')
          const pyo = await window.loadPyodide({
            indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.26.1/full/'
          })
          pyodideRef.current = pyo
          setPyodideState('ready')
          console.log('Pyodide loaded in RAM successfully.')
        } else {
          setPyodideState('error')
        }
      } catch (err) {
        console.error('Pyodide loading error:', err)
        setPyodideState('error')
      }
    }
    initPyodide()
  }, [session])

  // Initialize Web Speech API - Recognition
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (SpeechRecognition) {
      const rec = new SpeechRecognition()
      rec.continuous = true
      rec.interimResults = false
      rec.lang = 'en-US'

      rec.onstart = () => setIsListening(true)
      rec.onend = () => setIsListening(false)
      rec.onerror = (e) => {
        console.error('Recognition error:', e.error)
        setIsListening(false)
      }
      rec.onresult = (event) => {
        let finalTranscript = ''
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript
          }
        }
        if (finalTranscript) {
          setChatInput(prev => prev + (prev.endsWith(' ') || prev === '' ? '' : ' ') + finalTranscript)
        }
      }
      recognitionRef.current = rec
    }
  }, [])

  // Web Speech API - Synthesis Sentence Vocalization
  useEffect(() => {
    if (!speakEnabled || !session) return

    const lastMsg = chatHistory[chatHistory.length - 1]
    if (!lastMsg || lastMsg.sender !== 'ai') return

    // Reset position index on new AI stream init
    if (lastMsg.isStreaming && lastMsg.text.length === 0) {
      window.speechSynthesis?.cancel()
      spokenIndexRef.current = 0
    }

    const fullText = lastMsg.text
    const textToSpeak = fullText.slice(spokenIndexRef.current)

    // Match full sentences (ends with . or ? or !)
    const sentences = textToSpeak.match(/[^.!?]+[.!?]+/g)

    if (sentences && sentences.length > 0) {
      sentences.forEach(sentence => {
        const cleaned = sentence.trim()
        if (cleaned && window.speechSynthesis) {
          const utterance = new SpeechSynthesisUtterance(cleaned)
          window.speechSynthesis.speak(utterance)
        }
        spokenIndexRef.current += sentence.length
      })
    }

    // Speak remaining if completed streaming
    if (!lastMsg.isStreaming && spokenIndexRef.current < fullText.length) {
      const remaining = fullText.slice(spokenIndexRef.current).trim()
      if (remaining && window.speechSynthesis) {
        const utterance = new SpeechSynthesisUtterance(remaining)
        window.speechSynthesis.speak(utterance)
      }
      spokenIndexRef.current = fullText.length
    }
  }, [chatHistory, speakEnabled, session])

  // Stop speech if toggled off
  useEffect(() => {
    if (!speakEnabled) {
      window.speechSynthesis?.cancel()
    }
  }, [speakEnabled])

  // Rate Limiter countdown ticking effect
  useEffect(() => {
    let timer;
    if (cooldownActive && cooldownTime > 0) {
      timer = setInterval(() => {
        setCooldownTime(prev => {
          if (prev <= 1) {
            setCooldownActive(false)
            clearInterval(timer)
            return 0
          }
          return prev - 1
        })
      }, 1000)
    }
    return () => clearInterval(timer)
  }, [cooldownActive, cooldownTime])

  // Fetch config and initialize live Supabase client from backend
  useEffect(() => {
    const initAuth = async () => {
      setAuthError(null)
      try {
        const response = await fetch(`${API_URL}/api/config`)
        if (!response.ok) throw new Error('API server returned error status')
        
        const config = await response.json()
        
        if (!config.supabaseUrl || !config.supabaseAnonKey) {
          throw new Error('Supabase configurations are missing. Check backend .env file.')
        }

        // Initialize actual Supabase client
        const client = createClient(config.supabaseUrl, config.supabaseAnonKey)
        setSupabaseClient(client)

        const { data: { session: currentSession } } = await client.auth.getSession()
        setSession(currentSession)

        const { data: { subscription } } = client.auth.onAuthStateChange((_event, newSession) => {
          setSession(newSession)
        })

        return () => subscription.unsubscribe()
      } catch (err) {
        console.error('Initialization error:', err)
        setAuthError('Backend Connection Error: Make sure node server.js is running and backend/.env contains Supabase URL/Key.')
      }
    }

    initAuth()
  }, [])

  // Local python execution logic
  const handleRunPython = async () => {
    if (!pyodideRef.current || pyodideState !== 'ready') {
      alert("Local Pyodide compiler is not ready yet.")
      return
    }

    setIsRunningCode(true)
    setConsoleOutput("Running Python script in sandbox...")
    setExecutionTime(null)

    const startTime = performance.now()
    let stdoutBuffer = ""

    try {
      pyodideRef.current.setStdout({
        write: (text) => {
          stdoutBuffer += text
          return text.length
        }
      })
      pyodideRef.current.setStderr({
        write: (text) => {
          stdoutBuffer += text
          return text.length
        }
      })

      await pyodideRef.current.runPythonAsync(pythonCode)
      const endTime = performance.now()
      setExecutionTime(`${(endTime - startTime).toFixed(1)}ms`)
      setConsoleOutput(stdoutBuffer || "Executed successfully (no standard stdout output).")
    } catch (err) {
      const endTime = performance.now()
      setExecutionTime(`${(endTime - startTime).toFixed(1)}ms`)
      setConsoleOutput(`Error: ${err.message}`)
    } finally {
      setIsRunningCode(false)
    }
  }

  // Toggle voice recognition recording
  const toggleListening = () => {
    if (!recognitionRef.current) {
      alert("Speech recognition is not supported in this browser.")
      return
    }
    if (isListening) {
      recognitionRef.current.stop()
    } else {
      recognitionRef.current.start()
    }
  }

  // Live Supabase OTP Request
  const handleSendOTP = async (e) => {
    e.preventDefault()
    if (!email) return
    if (!supabaseClient) {
      setAuthError('Supabase client is not initialized. Verify backend is running.')
      return
    }
    
    setAuthLoading(true)
    setAuthError(null)

    try {
      const { error } = await supabaseClient.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: true
        }
      })
      if (error) throw error
      setOtpSent(true)
    } catch (error) {
      setAuthError(error.message || 'Failed to request OTP.')
    } finally {
      setAuthLoading(false)
    }
  }

  // Live Supabase OTP Verification
  const handleVerifyOTP = async (e) => {
    e.preventDefault()
    if (!verificationCode) return
    if (!supabaseClient) {
      setAuthError('Supabase client is not initialized.')
      return
    }

    setAuthLoading(true)
    setAuthError(null)

    try {
      const { data, error } = await supabaseClient.auth.verifyOtp({
        email,
        token: verificationCode,
        type: 'email'
      })
      if (error) throw error
      setSession(data.session)
    } catch (error) {
      setAuthError(error.message || 'Verification failed.')
    } finally {
      setAuthLoading(false)
    }
  }

  // Live Supabase Google OAuth Redirect
  const handleGoogleSignIn = async () => {
    if (!supabaseClient) {
      setAuthError('Supabase client is not initialized. Run the backend and add valid credentials.')
      return
    }

    setAuthLoading(true)
    setAuthError(null)

    try {
      const { error } = await supabaseClient.auth.signInWithOAuth({
        provider: 'google'
      })
      if (error) throw error
    } catch (error) {
      setAuthError(error.message || 'Google authentication failed.')
      setAuthLoading(false)
    }
  }

  // Live Sign Out
  const handleSignOut = async () => {
    try {
      if (supabaseClient) {
        await supabaseClient.auth.signOut()
      }
    } catch (err) {
      console.error('Sign out error:', err)
    } finally {
      setSession(null)
      setOtpSent(false)
      setEmail('')
      setVerificationCode('')
      setAuthError(null)
    }
  }

  // Chat message submission with real-time SSE stream reader
  const handleSendMessage = async (e) => {
    e.preventDefault()
    if (!chatInput.trim()) return

    const userMessageText = chatInput
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

    const userMessage = {
      sender: 'user',
      text: userMessageText,
      timestamp
    }

    const updatedHistoryToSend = [...chatHistory, userMessage]

    setChatHistory(prev => [...prev, userMessage, {
      sender: 'ai',
      text: '',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isStreaming: true
    }])
    setChatInput('')

    try {
      const response = await fetch(`${API_URL}/api/interview/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          linkedinData: linkedinData,
          code: pythonCode,
          chatHistory: updatedHistoryToSend
        })
      })

      if (!response.ok) {
        if (response.status === 429) {
          const limitData = await response.json()
          setChatHistory(prev => prev.filter(msg => !msg.isStreaming))
          setCooldownTime(limitData.cooldownRemaining || 60)
          setCooldownActive(true)
          return
        }
        throw new Error('API server connection error')
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')

        buffer = lines.pop()

        for (const line of lines) {
          const cleanLine = line.trim()
          if (!cleanLine.startsWith('data: ')) continue
          
          const rawData = cleanLine.substring(6).trim()
          if (rawData === '[DONE]') {
            setChatHistory(prev => {
              const updated = [...prev]
              const aiMsg = updated[updated.length - 1]
              if (aiMsg && aiMsg.sender === 'ai') {
                aiMsg.isStreaming = false
              }
              return updated
            })
            break
          }

          try {
            const parsed = JSON.parse(rawData)
            if (parsed.text) {
              setChatHistory(prev => {
                const updated = [...prev]
                const aiMsg = updated[updated.length - 1]
                if (aiMsg && aiMsg.sender === 'ai') {
                  aiMsg.text += parsed.text
                }
                return updated
              })
            } else if (parsed.error) {
              throw new Error(parsed.error)
            }
          } catch (jsonErr) {
            console.error('Error parsing stream chunk:', jsonErr)
          }
        }
      }
    } catch (error) {
      console.error('Failed to read response stream:', error)
      setChatHistory(prev => {
        const updated = [...prev]
        const aiMsg = updated[updated.length - 1]
        if (aiMsg && aiMsg.sender === 'ai') {
          aiMsg.text = `Error: ${error.message || 'Failed to establish streaming gateway connection. Verify backend is running.'}`
          aiMsg.isStreaming = false
        }
        return updated
      })
    }
  }

  // Render Login screen if no session
  if (!session) {
    return (
      <div className="auth-container">
        <header className="auth-header">
          <div className="logo-badge">Secure Gateway</div>
          <h1 className="auth-title">InterviewOS</h1>
          <p className="auth-subtitle">Verify your identity to access the terminal</p>
        </header>

        <div className="auth-card">
          {authError && <div className="auth-alert error">{authError}</div>}

          {!otpSent ? (
            <form onSubmit={handleSendOTP} className="auth-form">
              <div className="input-group">
                <label htmlFor="email">Email Address</label>
                <input
                  id="email"
                  type="email"
                  required
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={authLoading}
                />
              </div>
              <button type="submit" className="btn-primary" disabled={authLoading || !email || !supabaseClient}>
                {authLoading ? <div className="spinner"></div> : 'Send Verification OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOTP} className="auth-form">
              <div className="input-group">
                <label htmlFor="code">Verification Code</label>
                <input
                  id="code"
                  type="text"
                  required
                  maxLength={6}
                  placeholder="123456"
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value)}
                  disabled={authLoading}
                />
                <span className="input-helper">Sent to {email}</span>
              </div>
              <div className="btn-row">
                <button type="submit" className="btn-primary" disabled={authLoading || !verificationCode}>
                  {authLoading ? <div className="spinner"></div> : 'Verify Code'}
                </button>
                <button
                  type="button"
                  className="btn-text"
                  onClick={() => setOtpSent(false)}
                  disabled={authLoading}
                >
                  Back to Email
                </button>
              </div>
            </form>
          )}

          <div className="auth-separator">
            <span>or</span>
          </div>

          <button 
            type="button" 
            className="btn-google" 
            onClick={handleGoogleSignIn}
            disabled={authLoading || !supabaseClient}
          >
            <svg className="google-icon" viewBox="0 0 24 24" width="18" height="18" xmlns="http://www.w3.org/2000/svg">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335"/>
            </svg>
            <span>Sign in with Google</span>
          </button>
        </div>
        <footer className="footer-section">
          <p>Powered by Supabase Guard Protection</p>
        </footer>
      </div>
    )
  }

  // 7. Authenticated Layout: Single-Page Split Layout
  return (
    <div className="dashboard-layout">
      {/* AREA 1: Top Header Area */}
      <header className="dashboard-header">
        <div className="brand-group">
          <div className="brand-dot"></div>
          <span className="brand-name">InterviewOS</span>
        </div>
        
        {/* LinkedIn Text Frame */}
        <div className="linkedin-frame">
          <textarea
            className="linkedin-textarea"
            placeholder="Paste raw LinkedIn profile data here..."
            value={linkedinData}
            onChange={(e) => setLinkedinData(e.target.value)}
          />
        </div>

        {/* Profile Tag & Sign Out */}
        <div className="profile-controls">
          <div className="user-tag">
            <span className="user-dot"></span>
            <span className="user-email-text">{session.user.email}</span>
          </div>
          <button className="btn-signout-premium" onClick={handleSignOut}>
            Account Sign Out
          </button>
        </div>
      </header>

      {/* Panels Container (Flex/Grid Split Layout) */}
      <div className="dashboard-panels">
        {/* AREA 2: Left Panel - Python Coding Canvas */}
        <section className="python-canvas-panel">
          <div className="panel-header">
            <div className="file-tabs">
              <div className="tab active">
                <span className="tab-icon">🐍</span>
                <span className="tab-name">main.py</span>
                {/* Pyodide Loading status tag */}
                <span className={`pyodide-status-badge ${pyodideState}`}>
                  {pyodideState === 'ready' && 'Ready'}
                  {pyodideState === 'loading' && 'Loading compiler...'}
                  {pyodideState === 'error' && 'Compiler Error'}
                </span>
              </div>
            </div>
            <button 
              className="btn-run" 
              onClick={handleRunPython}
              disabled={isRunningCode || pyodideState !== 'ready'}
            >
              {isRunningCode ? (
                <>
                  <div className="spinner mini"></div>
                  <span>Running...</span>
                </>
              ) : (
                '▶ Run Code'
              )}
            </button>
          </div>
          <div className="editor-container">
            <div className="line-numbers">
              {Array.from({ length: pythonCode.split('\n').length || 1 }, (_, i) => (
                <div key={i} className="line-num">{i + 1}</div>
              ))}
            </div>
            <textarea
              className="code-textarea"
              value={pythonCode}
              onChange={(e) => setPythonCode(e.target.value)}
              spellCheck="false"
              disabled={isRunningCode}
            />
          </div>
          {/* Local in-RAM Console Output Screen */}
          <div className="python-console">
            <div className="console-title-bar">
              <span className="console-title-text">Terminal Console stdout Output</span>
              {executionTime && <span className="time-badge">Elapsed: {executionTime}</span>}
            </div>
            <pre className="console-output">
              {consoleOutput || 'Local Pyodide console output will appear here after code execution...'}
            </pre>
          </div>
        </section>

        {/* AREA 3: Right Panel - Scrollable AI Conversation History Log */}
        <section className="conversation-panel">
          <div className="panel-header">
            <span className="panel-title">🤖 AI Interviewer Health & Chat Log</span>
            <div className="header-controls">
              {/* Speech Synthesis Mute/Unmute Toggle */}
              <button 
                type="button" 
                className={`btn-speaker ${speakEnabled ? 'active' : ''}`}
                onClick={() => setSpeakEnabled(!speakEnabled)}
                title={speakEnabled ? "Mute Speech Synthesis" : "Unmute Speech Synthesis"}
              >
                {speakEnabled ? '🔊 Vocalizing' : '🔇 Muted'}
              </button>
              <div className="badge-channel">
                {session?.user?.app_metadata?.provider || 'Supabase Active'}
              </div>
            </div>
          </div>

          {/* Conversation History Log Box */}
          <div className="chat-messages-container">
            {chatHistory.map((msg, index) => (
              <div key={index} className={`message-bubble ${msg.sender} ${msg.isStreaming ? 'streaming' : ''}`}>
                <div className="message-header">
                  <span className="sender-name">
                    {msg.sender === 'ai' ? 'Interviewer' : 'Candidate'}
                  </span>
                  <span className="message-time">{msg.timestamp}</span>
                </div>
                <p className="message-text">{msg.text}</p>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {/* Cooldown Alert Banner */}
          {cooldownActive && (
            <div className="cooldown-banner">
              <span className="cooldown-caution-dot"></span>
              <span className="cooldown-message">
                Rate Limit Exceeded: Free tier cooldown active. Please wait <strong>{cooldownTime}s</strong> before sending your next request.
              </span>
            </div>
          )}

          {/* Interactive Chat Input Bar */}
          <form onSubmit={handleSendMessage} className="chat-input-bar">
            {/* Microphone Web Speech Recognition Button */}
            <button 
              type="button" 
              className={`btn-mic ${isListening ? 'listening' : ''}`} 
              onClick={toggleListening}
              disabled={cooldownActive}
              title={isListening ? "Stop Voice Input" : "Start Voice Input"}
            >
              <svg className="mic-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/>
                <path d="M19 10v1a7 7 0 0 1-14 0v-1M12 19v4M8 23h8"/>
              </svg>
            </button>
            <input
              type="text"
              placeholder={
                cooldownActive 
                  ? `Cooldown active (${cooldownTime}s remaining)...` 
                  : isListening 
                    ? "Listening... Speak now" 
                    : "Discuss your solution with the AI Interviewer..."
              }
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              disabled={cooldownActive}
            />
            <button type="submit" className="btn-send" disabled={cooldownActive || !chatInput.trim()}>
              Send Message
            </button>
          </form>
        </section>
      </div>
    </div>
  )
}

export default App
