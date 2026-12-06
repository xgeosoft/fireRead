/* ============================================================
 * content.js - Script injecté dans les pages web pour l'extraction
 * de contenu textuel et contrôle de lecture
 * ============================================================ */

// ============================================================
// Configuration par défaut (peut être mis à jour depuis le popup)
// ============================================================
const api = globalThis.browser ?? globalThis.chrome;

let currentSettings = {
  voice: 'default',
  rate: 1.0,
  volume: 1.0,
  isReading: false
};

// ============================================================
// Éléments d'injection dans la page (barre de contrôle rapide)
// ============================================================
let toolbar = null;
let progressBar = null;
let pauseButton = null;
let nextButton = null;
let prevButton = null;

// ============================================================
// Initialisation du service worker
// ============================================================
function init() {
  console.log('[AudioReader] Content script initialisé');
  
  // Attendez le message de configuration depuis le popup
  self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'load-settings') {
      currentSettings = event.data.settings;
      updateToolbar();
      console.log('[AudioReader] Configuration chargée:', JSON.stringify(currentSettings));
    }
    
    // Démarrage de lecture depuis le popup
    if (event.data && event.data.type === 'start-reading') {
      startReading(event.data.text, currentSettings);
    }
    
    // Mise à jour des paramètres
    if (event.data && event.data.type === 'update-settings') {
      updateCurrentSettings(event.data.settings);
    }
  });
  
  // Détection automatique du contenu textuel
  detectAndExtractContent();
}

// ============================================================
// Extraction intelligente du contenu textuel de la page
// ============================================================
function extractPageText() {
  const elements = document.querySelectorAll(
    'h1, h2, h3, h4, p, li, td, blockquote'
  );
  
  let allText = '';
  const segments = [];
  
  elements.forEach((element) => {
    // Suppression des éléments non textuels et suppression de scripts/styles
    if (['script', 'style', 'nav', 'footer', 'header', 'aside'].includes(element.tagName.toLowerCase())) {
      return;
    }
    
    const text = element.textContent.trim();
    if (text.length > 0) {
      segments.push(text);
      allText += text + ' ';
    }
  });
  
  return {
    fullText: allText,
    segments: segments,
    segmentCount: segments.length
  };
}

// ============================================================
// Détection automatique du contenu et injection de la barre de contrôle
// ============================================================
function detectAndExtractContent() {
  setTimeout(() => {
    const content = extractPageText();
    
    if (content.segmentCount > 0) {
      console.log(`[AudioReader] Contenu détecté: ${content.segmentCount} segments, ${content.fullText.length} caractères`);
      
      // Injection de la barre de contrôle dans le document
      injectToolbar(content.fullText);
      
      // Stockage du texte pour lecture future (section par section)
      window._audioReader = {
        fullText: content.fullText,
        segments: content.segments,
        currentIndex: 0,
        isReading: false
      };
    } else {
      console.log('[AudioReader] Aucun contenu textuel détecté');
    }
    
    // Envoi du texte extrait au service worker
    self.postMessage({
      type: 'page-content',
      fullText: content.fullText,
      segments: content.segments
    });
  }, 500);
}

// ============================================================
// Injection de la barre de contrôle dans le document (UI rapide)
// ============================================================
function injectToolbar(fullText) {
  // Suppression des barres précédentes si elles existent
  const existingToolbar = document.querySelector('.audioreader-toolbar');
  if (existingToolbar) {
    existingToolbar.remove();
  }
  
  // Création de la barre de contrôle
  toolbar = document.createElement('div');
  toolbar.className = 'audioreader-toolbar';
  toolbar.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    background: rgba(30, 30, 40, 0.95);
    border-radius: 12px;
    padding: 16px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
    z-index: 2147483647;
    color: white;
    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
    width: 350px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    transition: opacity 0.3s ease, transform 0.3s ease;
    max-height: 90vh;
    overflow-y: auto;
    opacity: 0;
    transform: translateY(50px);
  `;
  
  // Progress bar
  progressBar = document.createElement('div');
  progressBar.className = 'audioreader-progress';
  progressBar.style.cssText = `
    width: 100%;
    height: 4px;
    background: rgba(255, 255, 255, 0.3);
    border-radius: 2px;
    overflow: hidden;
  `;
  
  const progressFill = document.createElement('div');
  progressFill.className = 'audioreader-progress-fill';
  progressFill.style.cssText = `
    height: 100%;
    background: linear-gradient(90deg, #4CAF50, #66BB6A);
    width: 0%;
    transition: width 0.3s ease;
  `;
  
  progressBar.appendChild(progressFill);
  
  // Bouton pause/reprise
  pauseButton = document.createElement('button');
  pauseButton.id = 'audioreader-pause';
  pauseButton.className = 'audioreader-button';
  pauseButton.style.cssText = `
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 16px;
    background: rgba(255, 255, 255, 0.1);
    border: none;
    border-radius: 8px;
    color: white;
    cursor: pointer;
    font-size: 14px;
    transition: all 0.2s ease;
  `;
  pauseButton.innerHTML = '<span id="pause-icon">⏸</span> <span>Pause</span>';
  pauseButton.addEventListener('click', () => togglePause());
  
  // Bouton next/previous
  const nextBtn = document.createElement('button');
  nextBtn.id = 'audioreader-next';
  nextBtn.className = 'audioreader-button secondary';
  nextBtn.style.cssText = `
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    background: rgba(255, 255, 255, 0.08);
    border: none;
    border-radius: 6px;
    color: white;
    cursor: pointer;
    font-size: 12px;
    transition: all 0.2s ease;
  `;
  nextBtn.innerHTML = '<span>⏭</span>';
  nextBtn.addEventListener('click', () => skipToNextSegment());
  
  const prevBtn = document.createElement('button');
  prevBtn.id = 'audioreader-prev';
  prevBtn.className = 'audioreader-button secondary';
  prevBtn.style.cssText = `
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    background: rgba(255, 255, 255, 0.08);
    border: none;
    border-radius: 6px;
    color: white;
    cursor: pointer;
    font-size: 12px;
    transition: all 0.2s ease;
  `;
  prevBtn.innerHTML = '<span>⏮</span>';
  prevBtn.addEventListener('click', () => skipToPrevSegment());
  
  // Ajouter tous les éléments à la toolbar
  toolbar.appendChild(toolbar);
  toolbar.appendChild(progressBar);
  toolbar.appendChild(pauseButton);
  toolbar.appendChild(nextBtn);
  toolbar.appendChild(prevBtn);
  
  document.body.appendChild(toolbar);
  
  updateToolbar();
}

// ============================================================
// Mise à jour de l'état de la barre de contrôle
// ============================================================
function updateToolbar() {
  const isReading = currentSettings.isReading;
  const progressBarFill = toolbar.querySelector('.audioreader-progress-fill');
  const pauseBtn = toolbar.querySelector('#audioreader-pause');
  
  if (isReading) {
    pauseBtn.innerHTML = '<span>⏸</span> <span>Pause</span>';
  } else {
    pauseBtn.innerHTML = '<span>▶</span> <span>Lancer</span>';
  }
}

// ============================================================
// Gestion de la lecture (déclenchée par le service worker)
// ============================================================
function startReading(text, settings) {
  if (!text || !settings) return;
  
  window._audioReader.fullText = text;
  currentSettings.isReading = true;
  updateToolbar();
  
  // Utilisation de la Web Speech API pour la lecture
  const utterance = new speechSynthesis.speechSynthesizer.speak(text);
  
  if (utterance) {
    utterance.rate = settings.rate || 1.0;
    utterance.volume = settings.volume || 1.0;
    
    utterance.onstart = () => {
      console.log('[AudioReader] Lecture iniciée');
      self.postMessage({ type: 'reading-started' });
    };
    
    utterance.onerror = (e) => {
      console.error('[AudioReader] Erreur de lecture:', e);
      currentSettings.isReading = false;
      updateToolbar();
    };
  } else {
    console.warn('[AudioReader] Web Speech API non disponible');
  }
}

function pause() {
  if (window._audioReader) {
    window._audioReader.isReading = false;
    currentSettings.isReading = false;
    updateToolbar();
    
    // Arrêt de la lecture actuelle
    speechSynthesis.speechSynthesizer.cancelSpeech();
    
    self.postMessage({ type: 'reading-paused' });
  }
}

function resume() {
  if (window._audioReader && window._audioReader.segments.length > 0) {
    const segment = window._audioReader.segments[window._audioReader.currentIndex];
    if (segment) {
      startReading(segment, currentSettings);
    } else {
      pause();
    }
  }
}

function skipToNextSegment() {
  if (!pause()) return;
  
  if (window._audioReader && window._audioReader.currentIndex < window._audioReader.segments.length - 1) {
    window._audioReader.currentIndex++;
    resume();
  } else {
    pause();
    self.postMessage({ type: 'reading-complete' });
  }
}

function skipToPrevSegment() {
  if (!pause()) return;
  
  if (window._audioReader && window._audioReader.currentIndex > 0) {
    window._audioReader.currentIndex--;
    resume();
  } else {
    pause();
  }
}

// ============================================================
// Gestion des événements de lecture
// ============================================================
speechSynthesis.speechSynthesizer.onend = () => {
  if (window._audioReader) {
    window._audioReader.isReading = false;
    currentSettings.isReading = false;
    updateToolbar();
    
    // Avancer automatiquement au prochain segment
    skipToNextSegment();
  } else {
    pause();
  }
};

// ============================================================
// Démarrage de l'extension (appelé par le popup)
// ============================================================
function activateAudioReader() {
  console.log('[AudioReader] Extension activée');
  
  // Extraction du contenu actuel
  detectAndExtractContent();
}

// ============================================================
// Gestion des raccourcis clavier (via inject.js ou message)
// ============================================================
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
    e.preventDefault();
    activateAudioReader();
    self.postMessage({ type: 'activate-audioreader' });
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    
    const isReading = window._audioReader && window._audioReader.isReading;
    if (isReading) {
      pause();
    } else {
      activateAudioReader();
    }
  }
});

// ============================================================
// Gestion des messages entrants du popup
// ============================================================
self.addEventListener('message', (event) => {
  const data = event.data;
  
  switch (data.type) {
    case 'load-settings':
      if (data.settings) {
        currentSettings = { ...currentSettings, ...data.settings };
        updateToolbar();
      }
      break;
    
    case 'get-available-voices':
      // La détection des voix est gérée dans le service worker
      self.postMessage({ type: 'available-voices', voices: getAvailableVoices() });
      break;
    
    default:
      console.warn(`Message inconnu reçu: ${data.type}`);
  }
});

// ============================================================
// Initialisation du script
// ============================================================
init();
