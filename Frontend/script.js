// script.js — Final merged version with improved TTS and voice selection
document.addEventListener('DOMContentLoaded', function() {
  // Configuration
  const CONFIG = {
    API_BASE_URL: 'http://localhost:3001/api',
    MAX_HISTORY: 20,
    AUTO_SPEAK: false
  };

  // DOM Elements
  const factDisplay = document.getElementById('fact-display');
  const typingIndicator = document.getElementById('typing-indicator');
  const newFactBtn = document.getElementById('new-fact');
  const speakFactBtn = document.getElementById('speak-fact');
  const favoriteFactBtn = document.getElementById('favorite-fact');
  const clearHistoryBtn = document.getElementById('clear-history');
  const exportHistoryBtn = document.getElementById('export-history');
  const resetBtn = document.getElementById('reset-all');
  const factHistoryList = document.getElementById('fact-history-list');
  const currentTopicTag = document.getElementById('current-topic-tag');
  // Optional voice selector (create in HTML if you want it visible)
  const voiceSelect = document.getElementById('voice-select');

  // State
  let currentTopic = null;
  let currentFact = null;
  let factHistory = [];
  let favoriteFacts = [];
  // Speech-related
  let speechSynthesis = window.speechSynthesis;
  let isSpeaking = false;
  let preferredVoice = null;
  let availableVoices = [];

  // Initialize
  loadState();
  setupSpeech();
  checkAPIHealth();
  setupEventListeners();

  // ======================
  // EVENT LISTENERS SETUP
  // ======================
  function setupEventListeners() {
    // Topic buttons
    document.querySelectorAll('.fun-fact-btn, .topic-tag-btn').forEach(button => {
      button.addEventListener('click', function() {
        const topic = this.getAttribute('data-topic');
        if (topic) {
          getFunFact(topic);
          animateButton(this);
        }
      });
    });

    // Control buttons
    newFactBtn && newFactBtn.addEventListener('click', () => {
      if (currentTopic) {
        getFunFact(currentTopic);
        animateButton(newFactBtn);
      }
    });

    speakFactBtn && speakFactBtn.addEventListener('click', toggleSpeech);
    favoriteFactBtn && favoriteFactBtn.addEventListener('click', toggleFavorite);
    clearHistoryBtn && clearHistoryBtn.addEventListener('click', clearHistory);
    exportHistoryBtn && exportHistoryBtn.addEventListener('click', exportHistory);
    resetBtn && resetBtn.addEventListener('click', resetAll);

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.key === ' ' && currentTopic && !e.target.matches('input, textarea')) {
        e.preventDefault();
        getFunFact(currentTopic);
      }
      if (e.key === 's' && e.ctrlKey && currentFact) {
        e.preventDefault();
        toggleSpeech();
      }
    });
  }

  // ======================
  // FAVORITE BUTTON
  // ======================
  function toggleFavorite() {
    if (!currentFact) {
      showNotification('No fact to save! Generate a fact first.', 'warning');
      return;
    }

    if (!currentFact.id) {
      currentFact.id = Date.now() + Math.random().toString(36).substr(2, 9);
    }

    const isFavorited = favoriteFacts.some(f => f.id === currentFact.id);

    if (isFavorited) {
      favoriteFacts = favoriteFacts.filter(f => f.id !== currentFact.id);
      favoriteFactBtn.innerHTML = '<i class="far fa-heart"></i> Save';
      showNotification('Removed from favorites', 'info');

      const historyIndex = factHistory.findIndex(f => f.id === currentFact.id);
      if (historyIndex !== -1) {
        factHistory[historyIndex].isFavorite = false;
      }
    } else {
      const factToSave = {
        ...currentFact,
        isFavorite: true,
        favoritedAt: new Date().toISOString()
      };

      favoriteFacts.push(factToSave);
      favoriteFactBtn.innerHTML = '<i class="fas fa-heart"></i> Saved';
      showNotification('Saved to favorites! ❤️', 'success');

      const historyIndex = factHistory.findIndex(f => f.id === currentFact.id);
      if (historyIndex !== -1) {
        factHistory[historyIndex].isFavorite = true;
      }
    }

    updateFavoriteButton();
    saveState();
  }

  function updateFavoriteButton() {
    if (!currentFact || !favoriteFactBtn) return;

    const isFavorited = favoriteFacts.some(f => f.id === currentFact.id);
    if (isFavorited) {
      favoriteFactBtn.innerHTML = '<i class="fas fa-heart"></i> Saved';
      favoriteFactBtn.classList.add('favorited');
    } else {
      favoriteFactBtn.innerHTML = '<i class="far fa-heart"></i> Save';
      favoriteFactBtn.classList.remove('favorited');
    }
  }

  // ======================
  // CLEAR HISTORY
  // ======================
  function clearHistory() {
    if (factHistory.length === 0) {
      showNotification('History is already empty!', 'info');
      return;
    }

    const confirmation = confirm('Are you sure you want to clear all history? This cannot be undone!');
    if (confirmation) {
      factHistory = [];
      updateHistoryDisplay();
      saveState();
      showNotification('History cleared successfully! 🗑️', 'success');
      if (currentFact) updateFavoriteButton();
    }
  }

  // ======================
  // EXPORT HISTORY
  // ======================
  function exportHistory() {
    if (factHistory.length === 0) {
      showNotification('No history to export!', 'warning');
      return;
    }

    const exportData = {
      exportedAt: new Date().toISOString(),
      totalFacts: factHistory.length,
      totalFavorites: favoriteFacts.length,
      facts: factHistory,
      favorites: favoriteFacts
    };

    const dataStr = JSON.stringify(exportData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });

    const downloadLink = document.createElement('a');
    downloadLink.download = `ai-fun-facts-${new Date().toISOString().slice(0, 10)}.json`;
    downloadLink.href = URL.createObjectURL(dataBlob);
    downloadLink.click();

    showNotification('History exported successfully! 📥', 'success');
  }

  // ======================
  // RESET ALL
  // ======================
  function resetAll() {
    const confirmation = confirm('Are you sure you want to reset everything? This will clear ALL history and favorites!');
    if (confirmation) {
      factHistory = [];
      favoriteFacts = [];
      currentFact = null;
      currentTopic = null;

      factDisplay.innerHTML = `
        <div class="welcome-message">
          <div class="welcome-icon">🤖</div>
          <h3>Welcome to AI Fun Facts!</h3>
          <p>Click any topic to generate a cool AI fact for teens!</p>
        </div>
      `;
      currentTopicTag.textContent = 'SELECT A TOPIC';
      updateHistoryDisplay();
      updateFavoriteButton();
      newFactBtn.disabled = true;
      speakFactBtn.disabled = true;
      favoriteFactBtn.disabled = true;

      localStorage.removeItem('aiFunFactState');
      showNotification('All data reset successfully! 🔄', 'success');
    }
  }

  // ======================
  // SPEECH SETUP & UTILITIES
  // ======================
  function setupSpeech() {
    if (!speechSynthesis) {
      console.warn('TTS not supported in this browser.');
      if (speakFactBtn) speakFactBtn.style.display = 'none';
      return;
    }

    const preferredNames = [
      'Google US English',
      'Microsoft David - English (United States)',
      'Daniel',
      'Samantha',
      'Alex'
    ];

    function loadVoices() {
      availableVoices = speechSynthesis.getVoices() || [];

      for (const pref of preferredNames) {
        const v = availableVoices.find(voice => voice.name && voice.name.includes(pref));
        if (v) {
          preferredVoice = v;
          break;
        }
      }

      if (!preferredVoice) {
        preferredVoice = availableVoices.find(v => v.lang && v.lang.startsWith('en')) || availableVoices[0] || null;
      }

      if (voiceSelect && availableVoices.length > 0) {
        voiceSelect.innerHTML = '';
        availableVoices.forEach((v, idx) => {
          const opt = document.createElement('option');
          opt.value = idx;
          opt.textContent = `${v.name} — ${v.lang}${v.default ? ' (default)' : ''}`;
          if (preferredVoice && v.name === preferredVoice.name) opt.selected = true;
          voiceSelect.appendChild(opt);
        });

        voiceSelect.addEventListener('change', () => {
          const idx = parseInt(voiceSelect.value, 10);
          preferredVoice = availableVoices[idx] || preferredVoice;
          showNotification(`Voice changed to ${preferredVoice.name}`, 'info');
        });
      }

      console.log('TTS voices loaded:', availableVoices.map(v => v.name));
      console.log('Selected preferred voice:', preferredVoice && preferredVoice.name);
    }

    loadVoices();
    if (speechSynthesis.onvoiceschanged !== undefined) {
      speechSynthesis.onvoiceschanged = loadVoices;
    }
  }

  // ======================
  // SPEAK / STOP / TOGGLE
  // ======================
  function toggleSpeech() {
    if (!currentFact) {
      showNotification('No fact to read!', 'warning');
      return;
    }
    if (isSpeaking) {
      stopSpeaking();
    } else {
      speakFact();
    }
  }

  function speakFact() {
    if (!speechSynthesis) {
      showNotification('Text-to-speech not supported', 'warning');
      return;
    }

    stopSpeaking();

    let textToSpeak = (currentFact && (currentFact.fact || '')) + '';
    textToSpeak = textToSpeak
      .replace(/\//g, ' or ')
      .replace(/\bAI\b/g, 'A I')
      .replace(/\bGPU\b/g, 'G P U')
      .replace(/\bCPU\b/g, 'C P U')
      .replace(/\bFPS\b/g, 'F P S')
      .replace(/\.{2,}/g, '.')
      .replace(/\s+/g, ' ')
      .trim();

    // Remove characters that break TTS (keep basic punctuation)
    textToSpeak = textToSpeak.replace(/[^\w\s.,!?\-']/g, ' ');

    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    if (preferredVoice) {
      try {
        utterance.voice = preferredVoice;
      } catch (err) {
        console.warn('Could not set preferred voice:', err);
      }
    } else {
      const fallback = (speechSynthesis.getVoices() || []).find(v => v.lang && v.lang.startsWith('en'));
      if (fallback) utterance.voice = fallback;
    }

    utterance.onstart = () => {
      isSpeaking = true;
      if (speakFactBtn) {
        speakFactBtn.innerHTML = '<i class="fas fa-stop"></i> Stop';
        speakFactBtn.classList.add('speaking');
      }
      factDisplay.classList.add('speaking');
    };

    utterance.onend = () => {
      isSpeaking = false;
      if (speakFactBtn) {
        speakFactBtn.innerHTML = '<i class="fas fa-volume-up"></i> Read Aloud';
        speakFactBtn.classList.remove('speaking');
      }
      factDisplay.classList.remove('speaking');
    };

    utterance.onerror = (e) => {
      console.error('Speech error:', e);
      isSpeaking = false;
      if (speakFactBtn) {
        speakFactBtn.innerHTML = '<i class="fas fa-volume-up"></i> Read Aloud';
        speakFactBtn.classList.remove('speaking');
      }
      factDisplay.classList.remove('speaking');
      showNotification('Could not read aloud. Try again.', 'warning');
    };

    speechSynthesis.speak(utterance);
  }

  function stopSpeaking() {
    if (speechSynthesis && isSpeaking) {
      speechSynthesis.cancel();
      isSpeaking = false;
      if (speakFactBtn) {
        speakFactBtn.innerHTML = '<i class="fas fa-volume-up"></i> Read Aloud';
        speakFactBtn.classList.remove('speaking');
      }
      factDisplay.classList.remove('speaking');
    }
  }

  // ======================
  // API FUNCTIONS
  // ======================
  async function checkAPIHealth() {
    try {
      const response = await fetch(`${CONFIG.API_BASE_URL}/health`, {
        signal: AbortSignal.timeout(5000)
      });

      if (response.ok) {
        console.log('✅ API connected');
        return true;
      }
    } catch (error) {
      console.log('⚠️ API offline - using fallback mode');
    }
    return false;
  }

  async function getFunFact(topic) {
    if (!topic) {
      showNotification('Please select a topic first!', 'warning');
      return;
    }

    currentTopic = topic;
    updateTopicTag(topic);
    showTypingIndicator();
    disableButtons(true);
    stopSpeaking();

    try {
      const response = await fetch(`${CONFIG.API_BASE_URL}/fun-fact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic }),
        signal: AbortSignal.timeout(10000)
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const result = await response.json();

      if (result.success && result.data) {
        currentFact = {
          ...result.data,
          id: Date.now() + Math.random().toString(36).substr(2, 9),
          isFavorite: false
        };

        const isFavorited = favoriteFacts.some(f =>
          f.fact === currentFact.fact || f.id === currentFact.id
        );

        if (isFavorited) {
          currentFact.isFavorite = true;
          const existingFavorite = favoriteFacts.find(f => f.fact === currentFact.fact);
          if (existingFavorite) currentFact.id = existingFavorite.id;
        }

        displayFact(currentFact);
        addToHistory(currentFact);
        updateFavoriteButton();
        showNotification('Got a new fact! 🔥', 'success');
      } else {
        // In some API designs, success may be false — fallback to local
        useFallbackFact(topic);
      }
    } catch (error) {
      console.error('API error:', error);
      useFallbackFact(topic);
    } finally {
      hideTypingIndicator();
      disableButtons(false);
    }
  }

  // ======================
  // UI FUNCTIONS
  // ======================
  function displayFact(fact) {
    let emojiDisplay = '';
    if (fact.emojis && Array.isArray(fact.emojis) && fact.emojis.length > 0) {
      emojiDisplay = `<div class="fact-emojis">${fact.emojis.join(' ')}</div>`;
    } else if (fact.emoji) {
      emojiDisplay = `<div class="fact-emojis">${fact.emoji}</div>`;
    }

    const factHtml = `
      <div class="fact-content">
        <div class="fact-text">${fact.fact}</div>
        ${emojiDisplay}
      </div>
    `;

    factDisplay.innerHTML = factHtml;

    // Animation
    factDisplay.style.animation = 'none';
    setTimeout(() => {
      factDisplay.style.animation = 'fadeIn 0.5s ease';
    }, 10);
  }

  function useFallbackFact(topic) {
    const fallbackFacts = {
      'neural-networks-intro': [
        "AI can now generate photorealistic faces of people who don't exist. Check out 'This Person Does Not Exist' - it's mind-blowing! 👤",
        "Neural networks can analyze your writing style and write new text that sounds just like you. Your digital twin! ✍️",
        "Some AI models have read every Wikipedia article 100 times. They're the ultimate know-it-alls! 📚"
      ],
      'default': [
        "The AI in your phone can recognize objects, translate text in real-time, and even suggest replies to messages. It's like having a mini genius in your pocket! 📱",
        "Some AI can predict stock market trends with 60% accuracy - better than most human experts! 📈",
        "AI can compose original music in the style of any artist. Beethoven remixes, anyone? 🎵"
      ]
    };

    const facts = fallbackFacts[topic] || fallbackFacts.default;
    const randomFact = facts[Math.floor(Math.random() * facts.length)];

    currentFact = {
      fact: randomFact,
      topic: topic,
      source: 'Local Cache',
      timestamp: new Date().toISOString(),
      isAI: false,
      id: Date.now() + Math.random().toString(36).substr(2, 9),
      isFavorite: false
    };

    const isFavorited = favoriteFacts.some(f => f.fact === randomFact);
    if (isFavorited) {
      currentFact.isFavorite = true;
      const existingFavorite = favoriteFacts.find(f => f.fact === randomFact);
      if (existingFavorite) currentFact.id = existingFavorite.id;
    }

    displayFact(currentFact);
    addToHistory(currentFact);
    updateFavoriteButton();

    showNotification('Using offline fact 📚', 'info');
  }

  function updateTopicTag(topic) {
    const topicNames = {
      'neural-networks-intro': 'NEURAL NETWORKS',
      'activation-functions': 'ACTIVATION FUNCTIONS',
      'backpropagation': 'BACKPROPAGATION',
      'machine-learning': 'MACHINE LEARNING',
      'robotics': 'ROBOTICS',
      'default': 'AI FACTS'
    };

    const displayName = topicNames[topic] || topic.toUpperCase();
    currentTopicTag.textContent = displayName;

    currentTopicTag.classList.add('updating');
    setTimeout(() => currentTopicTag.classList.remove('updating'), 500);
  }

  function showTypingIndicator() {
    typingIndicator && typingIndicator.classList.remove('hidden');

    const messages = [
      "Thinking of something cool...",
      "Finding a dope fact...",
      "Generating mind-blowing content...",
      "Consulting the AI brain..."
    ];

    const message = messages[Math.floor(Math.random() * messages.length)];
    typingIndicator && (typingIndicator.querySelector('p').textContent = message);
  }

  function hideTypingIndicator() {
    typingIndicator && typingIndicator.classList.add('hidden');
  }

  function disableButtons(disabled) {
    if (newFactBtn) newFactBtn.disabled = disabled || !currentTopic;
    if (speakFactBtn) speakFactBtn.disabled = disabled || !currentFact;
    if (favoriteFactBtn) favoriteFactBtn.disabled = disabled || !currentFact;
  }

  function animateButton(button) {
    if (!button) return;
    button.style.transform = 'scale(0.95)';
    setTimeout(() => {
      button.style.transform = 'scale(1)';
    }, 150);
  }

  // ======================
  // HISTORY FUNCTIONS
  // ======================
  function addToHistory(fact) {
    const isDuplicate = factHistory.some(existingFact =>
      existingFact.fact === fact.fact &&
      existingFact.topic === fact.topic
    );

    if (isDuplicate) return;

    factHistory.unshift(fact);

    if (factHistory.length > CONFIG.MAX_HISTORY) {
      factHistory.pop();
    }

    updateHistoryDisplay();
    saveState();
  }

  function updateHistoryDisplay() {
    factHistoryList.innerHTML = '';

    if (factHistory.length === 0) {
      factHistoryList.innerHTML = `
        <li class="empty-history">
          <i class="fas fa-history"></i>
          <span>No facts yet. Generate your first!</span>
        </li>
      `;
      return;
    }

    factHistory.forEach((fact, index) => {
      const li = document.createElement('li');
      li.className = fact.isFavorite ? 'favorited' : '';

      li.innerHTML = `
        <div class="history-item">
          <div class="history-header">
            <span class="history-topic">${fact.topic || 'AI Facts'}</span>
            ${fact.isFavorite ? '<i class="fas fa-heart favorite-indicator"></i>' : ''}
          </div>
          <p class="history-preview">${fact.fact.substring(0, 70)}...</p>
          <div class="history-footer">
            <span class="history-source">${fact.source}</span>
            <span class="history-time">${formatTime(fact.timestamp)}</span>
          </div>
        </div>
      `;

      li.addEventListener('click', () => {
        currentFact = fact;
        currentTopic = fact.topic;
        displayFact(fact);
        updateTopicTag(fact.topic);
        updateFavoriteButton();
        if (newFactBtn) newFactBtn.disabled = false;
        if (speakFactBtn) speakFactBtn.disabled = false;
      });

      factHistoryList.appendChild(li);
    });
  }

  // ======================
  // UTILITY FUNCTIONS
  // ======================
  function formatTime(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;

    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function showNotification(message, type = 'info') {
    document.querySelectorAll('.notification').forEach(n => n.remove());

    const notification = document.createElement('div');
    notification.className = `notification ${type}`;

    const icons = {
      success: 'fas fa-check-circle',
      error: 'fas fa-exclamation-circle',
      warning: 'fas fa-exclamation-triangle',
      info: 'fas fa-info-circle'
    };

    notification.innerHTML = `
      <i class="${icons[type] || icons.info}"></i>
      <span>${message}</span>
    `;

    document.body.appendChild(notification);

    setTimeout(() => {
      notification.style.opacity = '1';
      notification.style.transform = 'translateY(0)';
    }, 10);

    setTimeout(() => {
      notification.style.opacity = '0';
      notification.style.transform = 'translateY(-20px)';
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  }

  // ======================
  // STATE MANAGEMENT
  // ======================
  function saveState() {
    const state = {
      factHistory: factHistory.slice(0, CONFIG.MAX_HISTORY),
      favoriteFacts: favoriteFacts,
      currentTopic: currentTopic,
      currentFact: currentFact,
      lastUpdated: new Date().toISOString()
    };

    try {
      localStorage.setItem('aiFunFactState', JSON.stringify(state));
    } catch (error) {
      console.error('Error saving state:', error);
    }
  }

  function loadState() {
    try {
      const saved = localStorage.getItem('aiFunFactState') || localStorage.getItem('funFactState');
      if (saved) {
        const state = JSON.parse(saved);

        factHistory = state.factHistory || [];
        favoriteFacts = state.favoriteFacts || [];
        currentTopic = state.currentTopic;
        currentFact = state.currentFact;

        factHistory.forEach(fact => {
          fact.isFavorite = favoriteFacts.some(f => f.id === fact.id);
        });

        updateHistoryDisplay();

        if (currentFact) {
          displayFact(currentFact);
          updateTopicTag(currentTopic);
          updateFavoriteButton();
          if (newFactBtn) newFactBtn.disabled = false;
          if (speakFactBtn) speakFactBtn.disabled = false;
        }
      }
    } catch (error) {
      console.error('Error loading state:', error);
      factHistory = [];
      favoriteFacts = [];
      saveState();
    }
  }
});
