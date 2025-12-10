const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;

// ======================
// MIDDLEWARE
// ======================
app.use(helmet({
  contentSecurityPolicy: false,
}));
app.use(cors({
  origin: ['http://127.0.0.1:5500', 'http://localhost:5500', 'http://localhost:3000', '*'],
  credentials: true
}));
app.use(express.json());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    error: 'Rate limit exceeded',
    message: 'Please wait before requesting more facts! ⏳'
  }
});
app.use('/api/', limiter);

// ======================
// IMPROVED PROMPT TEMPLATES FOR TEENS (Grades 8-12)
// ======================
const PROMPT_TEMPLATES = {
  'neural-networks-intro': `Generate a cool, mind-blowing fact about neural networks for teenagers (13-18 years old).
  
  Requirements:
  1. Make it sound like a secret hack or superpower
  2. Connect it to gaming, social media, or tech they use
  3. Use teen slang but keep it educational
  4. No cringey jokes - just genuinely cool facts
  5. Include relevant emojis
  
  Example style: "Yo, did you know neural networks can beat world champions at games like DOTA 2? They practice millions of times in simulation! 🤯🎮"
  
  Fact:`,
  
  'activation-functions': `Create a dope fact about activation functions for high school students learning AI.
  
  Guidelines:
  1. Compare to something they know (like Instagram filters or game settings)
  2. Explain why it matters for AI they use daily
  3. Skip the boring math - focus on real-world impact
  4. Make them feel like they're learning a tech insider secret
  
  Example: "Activation functions decide what part of an AI 'sees' your selfie and makes filters work. No activation = no cool TikTok effects! 📸⚡"
  
  Fact:`,
  
  'backpropagation': `Explain backpropagation in a way that would impress a 10th grader.
  
  Must:
  1. Make it sound like a pro gaming strategy
  2. Connect to learning from failures in real life
  3. Use gaming/streaming analogies
  4. Keep it under 2 sentences
  
  Example: "Backpropagation is how AI learns from mistakes faster than you learn from failed TikTok dances. It analyzes every wrong move! 💃🔄"
  
  Fact:`,
  
  'machine-learning': `Drop a fire fact about machine learning that will make teens go "whoa".
  
  Essentials:
  1. Mention specific apps/tech they use (Spotify, Netflix, Snapchat)
  2. Make it sound futuristic but real
  3. Include surprising stats or comparisons
  4. No boring corporate examples
  
  Example: "Spotify's AI analyzes 600+ attributes of each song to create your Discover Weekly. It's like a DJ that studies your soul! 🎵🔮"
  
  Fact:`,
  
  'robotics': `Share an insane robotics fact that sounds like sci-fi but is real.
  
  Requirements:
  1. Mention specific robots (Boston Dynamics, drones, Mars rovers)
  2. Include crazy stats (speed, precision, etc.)
  3. Make it sound like upcoming tech they'll use
  4. Avoid "robot will take your job" clichés
  
  Example: "Some surgical robots can stitch a grape back together. They're more precise than the world's best surgeons! 🍇🤖"
  
  Fact:`,
  
  'default': `Generate a lit tech fact for Gen Z that's actually educational.
  
  Criteria:
  1. Relatable to their digital lives
  2. Surprisingly true
  3. Makes them want to share it with friends
  4. Includes 1-2 relevant emojis
  
  Example: "AI can now deepfake voices so well it can clone your voice from a 3-second clip. Voice authentication needs an upgrade! 🎤👥"
  
  Fact:`
};

// ======================
// AI GENERATION FUNCTION
// ======================
async function generateWithHuggingFace(topic) {
  const prompt = PROMPT_TEMPLATES[topic] || PROMPT_TEMPLATES.default;
  const model = process.env.HUGGINGFACE_MODEL || 'microsoft/DialoGPT-medium';
  
  try {
    const headers = {
      'Content-Type': 'application/json',
    };
    
    if (process.env.HUGGINGFACE_TOKEN) {
      headers['Authorization'] = `Bearer ${process.env.HUGGINGFACE_TOKEN}`;
    }
    
    const response = await fetch(
      `https://api-inference.huggingface.co/models/${model}`,
      {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          inputs: prompt,
          parameters: {
            max_new_tokens: 100,
            temperature: 0.95, // Higher for more variety
            top_p: 0.9,
            repetition_penalty: 1.5, // Higher to avoid repetition
            do_sample: true,
            num_return_sequences: 3, // Generate 3, pick best
            return_full_text: false
          }
        }),
        signal: AbortSignal.timeout(30000)
      }
    );
    
    if (!response.ok) {
      throw new Error(`API Error: ${response.status}`);
    }
    
    const data = await response.json();
    
    // Get the best response from multiple sequences
    let bestFact = '';
    
    if (Array.isArray(data) && data.length > 0) {
      // Extract all generated texts
      const facts = data.map(item => {
        if (item.generated_text) {
          return item.generated_text.trim();
        }
        return '';
      }).filter(fact => fact.length > 20);
      
      // Pick the most engaging one
      if (facts.length > 0) {
        // Score facts based on engagement criteria
        const scoredFacts = facts.map(fact => {
          let score = 0;
          
          // Higher score for facts that sound cool
          if (/yo|lit|dope|fire|insane|crazy|whoa/i.test(fact)) score += 2;
          if (/\d+/.test(fact)) score += 1; // Contains numbers
          if (/like|similar to|as if/i.test(fact)) score += 1; // Contains analogies
          if (fact.includes('!')) score += 1; // Exclamation shows excitement
          
          return { fact, score };
        });
        
        // Sort by score and pick highest
        scoredFacts.sort((a, b) => b.score - a.score);
        bestFact = scoredFacts[0].fact;
      }
    }
    
    // Clean up the fact
    if (bestFact) {
      bestFact = cleanFactText(bestFact);
    }
    
    return bestFact;
    
  } catch (error) {
    console.error('Hugging Face error:', error.message);
    throw new Error('AI generation failed');
  }
}

// ======================
// IMPROVED LOCAL FACTS DATABASE (Teen-friendly)
// ======================
const LOCAL_FACTS = {
  'neural-networks-intro': [
    "Neural networks can beat professional gamers at complex games like StarCraft II. They analyze thousands of games per second - that's next-level gaming! 🎮⚡",
    "Your favorite social media feeds are powered by neural networks that learn what keeps you scrolling. They're basically digital psychologists! 📱🧠",
    "Some neural networks have more 'neurons' than a cat's brain. They're getting smarter than pets! 🐱🤖",
    "DeepMind's neural networks taught themselves to walk in simulation. They learned physics better than most of us! 🤸‍♂️💻",
    "AI can generate photorealistic faces of people who don't exist. Check out 'This Person Does Not Exist' - it's mind-blowing! 👤🎨"
  ],
  'activation-functions': [
    "Activation functions are like the EQ settings on your music app - they adjust which 'frequencies' the AI pays attention to! 🎧⚡",
    "Without activation functions, AI would be as creative as a calculator. They're what make neural networks actually smart! 🧮✨",
    "ReLU is the most popular activation function because it helps AI learn 6x faster. It's like giving your brain energy drinks! ⚡🧠",
    "Different activation functions give AI different 'personalities' - some are better at images, others at text. It's like choosing a character class in a game! 🎮👾"
  ],
  'backpropagation': [
    "Backpropagation lets AI learn from mistakes in milliseconds - faster than you can delete a cringey TikTok! 🎬🔄",
    "This algorithm is why AI gets better with practice, just like you level up in games. It's XP for machines! 🎯📈",
    "Backpropagation was discovered in the 80s but became huge with modern GPUs. It's vintage tech that powers the future! 📼🚀",
    "Without backpropagation, AI would need human teachers for every mistake. It's the ultimate self-learning hack! 👨‍🏫🤖"
  ],
  'machine-learning': [
    "Netflix's recommendation system saves them $1 billion per year by reducing subscriber turnover. Your binge-watching habits are worth money! 🍿💰",
    "TikTok's algorithm learns your preferences in under 2 hours. That's faster than most humans figure out their friends! ⏱️📱",
    "Self-driving cars use machine learning to predict pedestrian movements with 99.9% accuracy. They're better at anticipating humans than humans are! 🚶‍♂️🚗",
    "Spotify's AI creates personalized playlists by analyzing the audio features of 60 million songs. It's the world's biggest music nerd! 🎵🔍"
  ],
  'robotics': [
    "Boston Dynamics robots can do parkour flips that would break human bones. They're basically robot ninjas! 🤸‍♂️🤖",
    "Surgical robots can operate with 0.1mm precision - that's thinner than a human hair! Imagine the steady hands! 🧵👨‍⚕️",
    "Some drones can fly through forests at 40mph avoiding every branch. They have better reflexes than pro gamers! 🌳🚁",
    "Robot dogs can open doors, climb stairs, and carry packages. They're basically delivery people who never get tired! 🐕📦"
  ],
  'default': [
    "The AI that beat world champions at Go discovered new strategies humans hadn't found in 2,500 years. It's rewriting game theory! 🎲🤯",
    "Some AIs can detect diseases from medical images with 95% accuracy - sometimes better than trained doctors! 🏥🔍",
    "AI-generated art pieces have sold for over $400,000 at Christie's auctions. The art world is going digital! 🎨💸",
    "Language models can now write code, essays, and even poetry that sounds human. Your future homework helper? 📝🤖",
    "AI can analyze satellite images to find illegal fishing, deforestation, and even archaeological sites from space! 🛰️🔭"
  ]
};

// Function to get a non-repeating fact
let usedFacts = new Set();

function getUniqueLocalFact(topic) {
  const facts = LOCAL_FACTS[topic] || LOCAL_FACTS.default;
  const availableFacts = facts.filter(fact => !usedFacts.has(fact));
  
  if (availableFacts.length === 0) {
    // Reset if all facts have been used
    usedFacts.clear();
    return facts[Math.floor(Math.random() * facts.length)];
  }
  
  const fact = availableFacts[Math.floor(Math.random() * availableFacts.length)];
  usedFacts.add(fact);
  
  // Keep only recent 20 facts to avoid memory issues
  if (usedFacts.size > 20) {
    const array = Array.from(usedFacts);
    usedFacts = new Set(array.slice(-20));
  }
  
  return fact;
}

// ======================
// TTS OPTIMIZATION FUNCTIONS
// ======================
function cleanFactText(fact) {
  if (!fact) return '';
  
  // 1. Remove emojis (they'll be stored separately)
  const emojiRegex = /(\p{Emoji_Presentation}|\p{Emoji}\uFE0F)/gu;
  const emojis = fact.match(emojiRegex) || [];
  const textWithoutEmojis = fact.replace(emojiRegex, '').trim();
  
  // 2. Fix common TTS issues
  let cleanedText = textWithoutEmojis
    .replace(/\//g, ' or ')  // on/off -> on or off
    .replace(/AI/g, 'A I')   // AI -> A I (prevents "ay")
    .replace(/GPU/g, 'G P U') // GPU -> G P U
    .replace(/CPU/g, 'C P U') // CPU -> C P U
    .replace(/\.{2,}/g, '.') // Remove multiple periods
    .replace(/!/g, '! ')     // Add space after exclamation
    .replace(/\?/g, '? ')    // Add space after question
    .replace(/\s+/g, ' ')    // Remove extra spaces
    .trim();
  
  // 3. Fix number formatting for TTS
  cleanedText = cleanedText
    .replace(/\$1 billion/g, 'one billion dollars')
    .replace(/\$400,000/g, 'four hundred thousand dollars')
    .replace(/40mph/g, 'forty miles per hour')
    .replace(/0\.1mm/g, 'zero point one millimeters')
    .replace(/95%/g, 'ninety five percent')
    .replace(/99\.9%/g, 'ninety nine point nine percent')
    .replace(/6x/g, 'six times')
    .replace(/2\.5/g, 'two point five');
  
  // 4. Return both cleaned text and emojis
  return {
    text: cleanedText,
    emojis: emojis.slice(0, 2) // Max 2 emojis
  };
}

// ======================
// SMART FACT GENERATOR
// ======================
let factCache = new Map();
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

async function generateFunFact(topic) {
  const now = Date.now();
  const cacheKey = `${topic}_${Math.floor(now / (60 * 1000))}`; // New cache key every minute
  
  // Try cache first
  if (factCache.has(cacheKey)) {
    const cached = factCache.get(cacheKey);
    if (now - cached.timestamp < CACHE_DURATION) {
      console.log(`Using cached fact for ${topic}`);
      return cached.data;
    }
  }
  
  try {
    // Try AI generation
    const aiFact = await generateWithHuggingFace(topic);
    
    if (aiFact && aiFact.text && aiFact.text.length > 20) {
      const result = {
        fact: aiFact.text,
        emojis: aiFact.emojis,
        source: 'AI Generated',
        isAI: true,
        timestamp: now
      };
      
      // Cache the result
      factCache.set(cacheKey, { data: result, timestamp: now });
      
      // Limit cache size
      if (factCache.size > 50) {
        const firstKey = factCache.keys().next().value;
        factCache.delete(firstKey);
      }
      
      return result;
    }
  } catch (error) {
    console.log('AI generation failed, using local fact');
  }
  
  // Fallback to local fact
  const localFact = getUniqueLocalFact(topic);
  const cleaned = cleanFactText(localFact);
  
  const result = {
    fact: cleaned.text,
    emojis: cleaned.emojis,
    source: 'Local Fact Library',
    isAI: false,
    timestamp: now
  };
  
  return result;
}

// ======================
// API ENDPOINTS
// ======================

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'Teen AI Fun Facts',
    version: '2.0',
    audience: 'Grades 8-12',
    features: ['AI Generation', 'TTS Optimized', 'Non-repeating Facts'],
    stats: {
      local_facts: Object.values(LOCAL_FACTS).reduce((sum, arr) => sum + arr.length, 0),
      cache_size: factCache.size,
      topics: Object.keys(LOCAL_FACTS).length
    }
  });
});

// Generate fun fact
app.post('/api/fun-fact', async (req, res) => {
  try {
    const { topic } = req.body;
    
    if (!topic) {
      return res.status(400).json({
        success: false,
        error: 'Topic required',
        suggestion: 'Try: neural-networks-intro, activation-functions, backpropagation, machine-learning, robotics'
      });
    }
    
    const result = await generateFunFact(topic);
    
    res.json({
      success: true,
      data: {
        fact: result.fact,
        emojis: result.emojis,
        topic: topic.replace(/-/g, ' ').toUpperCase(),
        source: result.source,
        isAI: result.isAI,
        timestamp: new Date().toISOString(),
        tts_optimized: true
      }
    });
    
  } catch (error) {
    console.error('Error:', error);
    
    // Ultimate fallback
    const localFact = getUniqueLocalFact(req.body?.topic || 'default');
    const cleaned = cleanFactText(localFact);
    
    res.json({
      success: true,
      data: {
        fact: cleaned.text,
        emojis: cleaned.emojis,
        topic: 'COOL TECH FACTS',
        source: 'Local Collection',
        isAI: false,
        timestamp: new Date().toISOString(),
        tts_optimized: true,
        note: 'AI unavailable - here\'s a dope fact from our collection!'
      }
    });
  }
});

// Get local facts
app.get('/api/facts/local/:topic?', (req, res) => {
  const topic = req.params.topic || 'default';
  const facts = LOCAL_FACTS[topic] || LOCAL_FACTS.default;
  
  if (!facts) {
    return res.status(404).json({
      success: false,
      error: 'Topic not found'
    });
  }
  
  res.json({
    success: true,
    topic: topic,
    count: facts.length,
    facts: facts.map(fact => {
      const cleaned = cleanFactText(fact);
      return {
        fact: cleaned.text,
        emojis: cleaned.emojis,
        tts_ready: true
      };
    })
  });
});

// List topics
app.get('/api/topics', (req, res) => {
  const topics = Object.keys(LOCAL_FACTS)
    .filter(t => t !== 'default')
    .map(topic => ({
      id: topic,
      name: topic.replace(/-/g, ' ').toUpperCase(),
      description: getTopicDescription(topic),
      fact_count: LOCAL_FACTS[topic].length
    }));
  
  res.json({
    success: true,
    topics: topics
  });
});

function getTopicDescription(topic) {
  const descriptions = {
    'neural-networks-intro': 'Brain-inspired AI that powers everything from games to social media',
    'activation-functions': 'The decision-makers inside AI - like switches for neural networks',
    'backpropagation': 'How AI learns from mistakes and improves itself',
    'machine-learning': 'AI that learns from data to predict and recommend',
    'robotics': 'Intelligent machines that can move, sense, and interact'
  };
  
  return descriptions[topic] || 'AI and technology facts';
}

// Batch facts
app.post('/api/fun-facts/batch', async (req, res) => {
  const { topic, count = 3 } = req.body;
  
  if (!topic) {
    return res.status(400).json({ error: 'Topic required' });
  }
  
  const facts = [];
  const maxCount = Math.min(count, 5);
  
  for (let i = 0; i < maxCount; i++) {
    try {
      const result = await generateFunFact(topic);
      facts.push({
        number: i + 1,
        fact: result.fact,
        emojis: result.emojis,
        source: result.source,
        isAI: result.isAI
      });
      
      // Small delay to avoid repetition
      await new Promise(resolve => setTimeout(resolve, 500));
    } catch (error) {
      // Skip failed facts
      continue;
    }
  }
  
  res.json({
    success: true,
    count: facts.length,
    facts: facts
  });
});

// Error handling
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found',
    available: ['/api/health', '/api/fun-fact', '/api/facts/local/:topic', '/api/topics']
  });
});

// ======================
// START SERVER
// ======================
app.listen(PORT, () => {
  console.log(`
🎯 TEEN AI FUN FACT SERVER
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✅ Server: http://localhost:${PORT}
✅ API: http://localhost:${PORT}/api
✅ Audience: Grades 8-12
✅ Facts: ${Object.values(LOCAL_FACTS).reduce((sum, arr) => sum + arr.length, 0)} local facts
✅ TTS: Optimized for speech
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Ready for cool AI facts! 🚀
`);
});

module.exports = app;