const api = globalThis.browser ?? globalThis.chrome;

// ============================================================
// AudioReader Popup - Contrôle de la voix
// ============================================================
// All browser API calls go through `api` singleton.
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
  // ============================================================
  // Configuration par défaut
  // ============================================================
  const settings = {
    defaultVoice: 'auto',
    defaultSpeed: 1.0,
    defaultTone: 'neutre',
    defaultVolume: 0.8
  };

  // ============================================================
  // Messaging with Background Service Worker
  // ============================================================
  let bgMessageQueue = [];

  function sendToBackground(message) {
    api.runtime.sendMessage(message).then((response) => {
      if (response && response.status === 'received') {
        bgMessageQueue.shift();
        if (bgMessageQueue.length > 0) {
          const nextMsg = bgMessageQueue[0];
          api.runtime.sendMessage(nextMsg);
        }
      }
    });
  }

  function onBackgroundMessage(message, sendResponse) {
    switch (message.type) {
      case 'getSettings':
        if (sendResponse) {
          sendResponse({ status: 'ok', data: getSavedSettings() });
        } else {
          // Fire-and-forget
          api.storage.local.get('settings', (result) => {
            result && (api.runtime.sendToPopup({ type: 'settingsUpdated', ...result }, true));
          });
        }
        return sendResponse ? true : false;
      case 'updateSettings':
        if (sendResponse) {
          api.storage.local.set('settings', message.data, () => {
            api.runtime.sendToPopup({ type: 'settingsUpdated', ...message.data }, true);
          });
          sendResponse({ status: 'ok' });
        } else {
          api.storage.local.set('settings', message.data, (result) => {
            if (result.error) console.warn('Storage error:', result.error);
          });
        }
        return sendResponse ? true : false;
      case 'updateUI':
        if (sendResponse) {
          sendResponse({ status: 'ok' });
          applyUpdate(message.update);
        } else {
          api.runtime.sendToPopup({ type: 'settingsUpdated', ...message.data }, true);
        }
        return sendResponse ? true : false;
      case 'getAvailableVoices':
        if (sendResponse) {
          const voices = speechSynth?.speechVoices || [];
          sendResponse({ status: 'ok', data: { count: voices.length }});
        } else {
          api.runtime.sendToPopup({ type: 'voicesUpdated', data: { count: voices.length } }, true);
        }
        return sendResponse ? true : false;
      default:
        if (sendResponse) {
          sendResponse({ status: 'error', error: 'unknown' });
        } else {
          api.runtime.sendToPopup({ type: 'msg', message: message.text }, true);
        }
        return sendResponse ? true : false;
    }
  }

  // ============================================================
  // IndexedDB Persistence (Background Service Worker handles this)
  // ============================================================
  const DB_NAME = 'AudioReaderDB';
  const STORE_NAME = 'settings';

  async function getSavedSettings() {
    return await api.storage.local.get('settings');
  }

  async function setSavedSettings(data) {
    await api.storage.local.set('settings', data);
  }

  // ============================================================
  // Platform Detection - Cross-platform TTS voice detection
  // ============================================================
  function detectPlatform() {
    if (navigator.platform === 'Macintosh') return 'macos';
    if (navigator.platform === 'Linux' || navigator.osType === 'linux') return 'linux';
    if (navigator.platform === 'Windows NT') return 'windows';
    return 'unknown';
  }

  function getPlatformBadge() {
    const platform = detectPlatform();
    const badges = {
      windows: { label: 'Windows', icon: '🪟' },
      macos: { label: 'macOS', icon: '🍎' },
      linux: { label: 'Linux', icon: '💻' }
    };
    return { ...badges[platform] || badges.unknown, platform };
  }

  // ============================================================
  // Web Speech API - Cross-platform voice detection and management
  // ============================================================
  let speechSynth = null;

  async function initializeSpeechSynth() {
    try {
      if (!('speechSynthesis' in window)) {
        console.error('[popup] Web Speech API not supported');
        return false;
      }

      const voices = await speechSynth.getVoicesPromise();

      // Detect OS and auto-select appropriate default voice
      let selectedVoiceIndex = 0;
      if (voices.length === 0) {
        console.warn('[popup] No TTS voices detected');
        return false;
      }

      const platform = detectPlatform();
      if (platform === 'windows') {
        for (let i = 0; i < voices.length; i++) {
          if (voices[i].id.startsWith('en-US-')) {
            selectedVoiceIndex = i;
            break;
          }
        }
      } else if (platform === 'macos') {
        for (let i = 0; i < voices.length; i++) {
          if (voices[i].id.startsWith('en-MC-') || voices[i].name.includes('Natural')) {
            selectedVoiceIndex = i;
            break;
          }
        }
      } else if (platform === 'linux') {
        for (let i = 0; i < voices.length; i++) {
          if (voices[i].id.startsWith('en-US-')) {
            selectedVoiceIndex = i;
            break;
          }
        }
      }

      speechSynth.speechVoices[selectedVoiceIndex];
      return true;
    } catch (err) {
      console.error('[popup] Speech initialization failed:', err);
      return false;
    }
  }

  function getAvailableVoices() {
    if (!speechSynth) return [];
    return speechSynth.speechVoices || [];
  }

  // ============================================================
  // UI - Build Voice Selector
  // ============================================================
  function buildVoiceSelector(voices) {
    const selector = document.getElementById('voice-selector');
    const noVoices = document.getElementById('no-voices');

    if (!selector) return;

    selector.innerHTML = '';

    if (voices.length === 0) {
      if (noVoices) noVoices.style.display = 'block';
      return;
    }

    if (noVoices) noVoices.style.display = 'none';

    voices.forEach((voice, index) => {
      const option = document.createElement('div');
      option.className = `voice-option ${index === 0 ? 'selected' : ''}`;
      option.innerHTML = `
        <div class="label">
          <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
            <path d="M19.53 7.68l-4.66-4.76c-.22-.24-.46-.38s-.37.03-.59.08C14.95 4.88 14 6.36 14 7.95V13h-1v-5.05c0-1.22-.07-1.93-.2-2.63L10.15 4.64C8.95 3.36 6.95 3.2 4.72 3.2H1.4c-.78 0-1.48.6-1.48 1.4v14c0 .8.6 1.4 1.4 1.4h3.29l1.59 1.59C6.46 21.57 8.02 21.78 9.77 21.58C11.51 21.37 13.08 20.71 14.15 19.47L16.29 17.34c.22-.24.46-.38s.37.03.59.08C18.55 19.1 19.39 17.62 19.53 16.32z"/>
          </svg>
          <span>${voice.name || voice.id}</span>
        </div>
        <div class="voice-status ${voice.speak ? 'available' : 'unavailable'}"></div>
      `;

      option.addEventListener('click', () => {
        sendToBackground({ type: 'selectVoice', index });
      });

      selector.appendChild(option);
    });
  }

  function getSelectedVoiceIndex() {
    const selected = document.querySelector('.voice-option.selected');
    return selected ? Array.from(selector).indexOf(selected) : 0;
  }

  // ============================================================
  // UI - Sliders (Speed, Volume)
  // ============================================================
  const speedSlider = document.getElementById('speed-slider');
  const volumeSlider = document.getElementById('volume-slider');
  const speedLabel = document.getElementById('speed-label');
  const volumeLabel = document.getElementById('volume-label');
  const volumeBar = document.getElementById('volume-bar');

  function updateSpeedDisplay(value) {
    speedLabel.textContent = value.toFixed(1) + 'x';
    return value;
  }

  function updateVolumeDisplay(value) {
    volumeLabel.textContent = Math.round(value * 100) + '%';
    volumeBar.style.width = (value * 100) + '%';
    return value;
  }

  speedSlider.addEventListener('input', () => {
    const value = updateSpeedDisplay(speedSlider.value);
    sendToBackground({ type: 'updateSettings', data: { speed: value }});
  });

  volumeSlider.addEventListener('input', () => {
    const value = updateVolumeDisplay(volumeSlider.value);
    sendToBackground({ type: 'updateSettings', data: { volume: value}});
  });

  // ============================================================
  // UI - Tone Selector (grave, doux, neutre)
  // ============================================================
  function buildToneSelector() {
    const selector = document.getElementById('tone-selector');
    if (!selector) return;

    selector.innerHTML = '';

    const tones = [
      { value: 'grave', label: 'Grave' },
      { value: 'neutre', label: 'Neutre' },
      { value: 'doux', label: 'Doux' }
    ];

    tones.forEach(tone => {
      const option = document.createElement('button');
      option.className = `tone-option ${tone.value === settings.defaultTone ? 'selected' : ''}`;
      option.textContent = tone.label;
      option.addEventListener('click', () => sendToBackground({ type: 'updateSettings', data: { tone: tone.value }}));
      selector.appendChild(option);
    });
  }

  // ============================================================
  // UI - Status Indicator
  // ============================================================
  function updateStatus(text, statusType) {
    const dot = document.getElementById('status-dot');
    const textEl = document.getElementById('status-text');

    if (dot) dot.className = `status-dot ${statusType}`;
    if (textEl) textEl.textContent = text;
  }

  // ============================================================
  // Actions - Play/Pause/Next/Previous
  // ============================================================
  let isPlaying = false;

  function startReading() {
    sendToBackground({ type: 'startReading', data: { voiceIndex: getSelectedVoiceIndex() }});
  }

  function pauseReading() {
    sendToBackground({ type: 'pauseReading' });
  }

  function nextReading() {
    sendToBackground({ type: 'nextReading' });
  }

  function prevReading() {
    sendToBackground({ type: 'prevReading' });
  }

  document.getElementById('start-btn').addEventListener('click', startReading);
  document.getElementById('pause-btn').addEventListener('click', pauseReading);
  document.getElementById('next-btn').addEventListener('click', nextReading);
  document.getElementById('prevBtn').addEventListener('click', prevReading);

  // ============================================================
  // Initialization
  // ============================================================
  async function init() {
    // Detect platform and update badge
    const platform = getPlatformBadge();
    document.getElementById('platform-badge').textContent = `${platform.icon} ${platform.label}`;

    // Initialize speech synthesis
    await initializeSpeechSynth();

    // Build voice selector
    buildVoiceSelector(getAvailableVoices());

    // Build tone selector
    buildToneSelector();

    // Load saved settings
    const savedSettings = (await getSavedSettings()).data || { ...settings };
    
    if (savedSettings) {
      speedSlider.value = savedSettings.speed;
      volumeSlider.value = savedSettings.volume;
      updateSpeedDisplay(savedSettings.speed);
      updateVolumeDisplay(savedSettings.volume);

      const voiceIndex = Math.min(Math.floor(savedSettings.voiceIndex), getAvailableVoices().length - 1);
      if (voiceIndex >= 0) {
        sendToBackground({ type: 'selectVoice', index: voiceIndex });
      }

      document.getElementById('volume-bar').style.width = (savedSettings.volume * 100) + '%';
    }

    updateStatus('Prêt', 'idle');

    // Listen for messages from background service worker
    api.runtime.onMessage(onBackgroundMessage);
  }

  // Initialize on load
  init();