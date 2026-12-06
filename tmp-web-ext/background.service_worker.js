/**
 * AudioReader - Service Worker Principal
 * Gère le moteur TTS, la lecture et les notifications (avec support PDF amélioré)
 */

// ============================================================
// Configuration par défaut (persistée en IndexedDB)
// ============================================================

// Manifest V3 - Service Worker API Pattern
const api = globalThis.browser ?? globalThis.chrome;

// Configuration par défaut (persistée en IndexedDB)
const DEFAULT_SETTINGS = {
  voice: 'auto',        // 'system' ou une voix spécifique
  speed: 1.0,            // 0.5 à 2.0
  tone: 'normal',       // 'grave' | 'doux' | 'neutre'
  volume: 0.8,          // 0.0 à 1.0
};

// ============================================================
// Moteur TTS par système d'exploitation
// ============================================================
function getAvailableVoices() {
  const voices = [];

  if (navigator.platform === 'Linux') {
    try {
      return ['pipeditch', 'espeak'];
    } catch (e) {
      console.warn('Speech Dispatcher non trouvé sur Linux');
      return ['pipeditch'];
    }
  } else if (navigator.platform === 'MacOS') {
    try {
      return ['default', 'female', 'male'];
    } catch (e) {
      console.warn('Apple Speak non trouvé sur macOS');
      return ['default'];
    }
  } else if (navigator.platform === 'Windows') {
    try {
      return ['en-US', 'fr-FR', 'de-DE', 'zh-CN'];
    } catch (e) {
      console.warn('SAPI/Web Speech API non trouvé sur Windows');
      return [];
    }
  }

  // Fallback Web Speech API
  try {
    if ('webkitSpeechSynthesis' in window || 'speechSynthesis' in window) {
      return ['en-US', 'fr-FR', 'de-DE'];
    }
  } catch (e) {
    console.warn('Web Speech API non disponible');
  }

  return [];
}

// ============================================================
// État de lecture
// ============================================================
let currentSpeech = null;
let isReading = false;
let currentIndex = 0;
let segments = [];
let pdfPageIndex = 0;   // Page actuelle du PDF en cours de lecture
let pdfTotalPages = 0;  // Nombre total de pages du PDF
let isPDFMode = false;  // Mode PDF ou lecture web

// ============================================================
// Initialisation du moteur TTS selon le système d'exploitation
// ============================================================
function initializeTTSEngine(settings) {
  const platform = navigator.platform;
  
  console.log(`[AudioReader] Moteur initialisé pour: ${platform}`);

  // Configuration globale basée sur l'OS et les settings
  if (currentSpeech) {
    currentSpeech.rate = settings.speed || 1.0;
    currentSpeech.volume = settings.volume || 0.8;
  }
}

// ============================================================
// Gestion de la lecture (lecture web ou PDF)
// ============================================================
function startReading(text, options = {}) {
  if (isReading && !options.forceRestart) return;

  const settings = getSettings();
  
  // Initialiser le moteur TTS selon le système
  initializeTTSEngine(settings);

  currentSpeech = new SpeechSynthesis();
  currentSpeech.rate = settings.speed || 1.0;
  currentSpeech.volume = settings.volume || 0.8;

  isReading = true;
  
  if (options.pdfMode && text instanceof Array) {
    // Mode PDF : array de pages [text_page_1, text_page_2, ...]
    pdfPageIndex = options.pageIndex || 0;
    pdfTotalPages = text.length;
    isPDFMode = true;
    segments = text.filter(page => page.trim());
    currentIndex = 0;
  } else {
    // Mode web : texte unique
    pdfPageIndex = 0;
    pdfTotalPages = 1;
    isPDFMode = false;
    
    // Diviser le texte en segments intelligemment (paragraphes, phrases)
    const textBlocks = text.split(/[.!?]+ /);
    segments = textBlocks.filter(s => s.trim().length > 0).map(t => ({
      text: t.trim(),
      page: 1
    }));
    currentIndex = 0;
  }

  emitEvent('reading-started', { isPDFMode: isPDFMode });

  // Commencer la lecture du premier segment
  readSegment();
}

function stopReading() {
  if (currentSpeech) {
    currentSpeech.stop();
  }
  
  isReading = false;
  currentIndex = 0;
  segments = [];
  pdfPageIndex = 0;
  pdfTotalPages = 0;
  isPDFMode = false;

  emitEvent('reading-stopped', {});
}

// ============================================================
// Lecture segment par segment (avec gestion PDF)
// ============================================================
function readSegment() {
  if (!currentSpeech || currentIndex >= segments.length) return;

  const segment = segments[currentIndex];
  if (!segment) return;

  isReading = true;

  try {
    currentSpeech.speak(segment.text);

    // Gérer les événements de lecture
    let speechFinished = false;

    currentSpeech.onend = () => {
      speechFinished = true;
      currentIndex++;

      if (currentIndex < segments.length) {
        // Attendre un peu avant le segment suivant
        setTimeout(() => readSegment(), (1 - settings.speed) * 50);
      } else {
        isReading = false;
        
        // Fin de lecture complète
        emitEvent('reading-end', { 
          totalSegments: segments.length,
          wasPDFMode: isPDFMode,
          totalPagesRead: pdfTotalPages
        });

        if (pdfTotalPages > 0) {
          createNotification(
            'Lecture terminée',
            `PDF terminé : ${currentIndex}/${pdfTotalPages} pages lues`,
            { bodyFont: 'bold' }
          );
        } else {
          createNotification(
            'Lecture terminée',
            `${segments.length} segments lus en total`
          );
        }
      }
    };

    currentSpeech.onerror = (error) => {
      console.error('[AudioReader] Erreur de lecture:', error);
      isReading = false;
      
      emitEvent('reading-error', { 
        message: error.message || 'Erreur inconnue',
        segmentIndex: currentIndex
      });

      createNotification(
        'Erreur de lecture',
        `Erreur à partir du segment ${currentIndex}: ${error.message}`
      );
    };

    // Gérer les interruptions (pause/reprise)
    currentSpeech.oncancel = () => {
      isReading = false;
      emitEvent('reading-cancelled', {});
    };

  } catch (error) {
    console.error('[AudioReader] Erreur lors de l\'initialisation:', error);
    isReading = false;
    emitEvent('reading-error', { message: 'Erreur d\'initialisation' });
  }
}

// ============================================================
// Lecture PDF : gestion avancée par pages
// ============================================================
async function readPDF(pdfText, options = {}) {
  /**
   * Lit un contenu PDF (array de pages ou URL).
   * 
   * @param {string|Array} pdfText - Texte brut du PDF ou array [page1, page2, ...]
   * @param {object} options - Options de lecture
   * @param {number} options.pageIndex - Page à commencer (par défaut: 0)
   * @param {boolean} options.autoNext - Avancer automatiquement aux pages suivantes
   */
  
  pdfPageIndex = options.pageIndex || 0;
  isPDFMode = true;

  // Normaliser l'entrée : si c'est un array, utiliser directement ; sinon traiter le texte unique
  let textArray;
  if (Array.isArray(pdfText)) {
    textArray = pdfText.filter(page => page && page.trim());
  } else {
    // Splitter par double ligne (paragraphes de PDF)
    textArray = pdfText.split('\n\n').filter(p => p && p.trim());
  }

  if (textArray.length === 0) {
    emitEvent('pdf-empty', { message: 'Aucun texte trouvé dans le PDF' });
    return;
  }

  pdfTotalPages = textArray.length;
  
  // Vérifier que la page demandée est valide
  if (pdfPageIndex >= pdfTotalPages) {
    pdfPageIndex = pdfTotalPages - 1;
    emitEvent('pdf-page-out-of-range', { message: 'Page hors limite, correction automatique' });
  }

  segments = textArray.map((text, idx) => ({
    text: text.trim(),
    page: idx + 1,
    totalPages: pdfTotalPages
  }));

  currentIndex = pdfPageIndex;

  if (currentIndex >= segments.length) {
    emitEvent('pdf-empty', { message: 'Aucun texte trouvé à la page demandée' });
    return;
  }

  console.log(`[AudioReader] Lecture PDF : page ${currentIndex + 1}/${pdfTotalPages} / ${pdfTotalPages}`);
  
  // Commencer la lecture depuis le segment courant
  readSegment();

  if (options.autoNext) {
    // Pour les lectures PDF, on peut ajouter un automatisme pour lire toutes les pages
    setTimeout(() => {
      if (currentIndex < segments.length - 1) {
        currentIndex++;
        readSegment();
      } else {
        isReading = false;
        emitEvent('reading-end', { 
          totalSegments: segments.length,
          wasPDFMode: true,
          totalPagesRead: pdfTotalPages
        });
      }
    }, 500);
  }
}

// ============================================================
// Lecture de segment spécifique (pour les sauts)
// ============================================================
function jumpToSegment(segmentIndex) {
  if (!isReading || !segments.length) return;

  const target = Math.min(Math.max(0, segmentIndex), segments.length - 1);
  
  // Arrêter la lecture actuelle
  stopReading();

  // Reinitialiser l'état à partir du segment cible
  currentIndex = target;
  pdfPageIndex = target;
  
  if (segments[target]) {
    readSegment();
  }
}

// ============================================================
// Gestion des notifications
// ============================================================
function createNotification(title, body, options = {}) {
  const notificationOptions = {
    icon: '/icons/icon16.png',
    bodyFont: 'bold',
    ...options,
    // Sur mobile, utiliser un sound pour la notification
  };

  if (typeof Notification !== 'undefined') {
    try {
      return new Notification(title, body, notificationOptions);
    } catch (e) {
      console.warn('[AudioReader] Erreur de notification:', e);
      return null;
    }
  } else {
    // Fallback : logging en console pour les environnements sans notifications
    console.log(`[Notification] ${title}: ${body}`);
    return null;
  }
}

// ============================================================
// Émission d'événements entre scripts
// ============================================================
function emitEvent(event, data = {}) {
  const message = JSON.stringify({ event: event, data: data, timestamp: Date.now() });

  if (api.runtime.onMessage) {
    try {
      api.runtime.onMessage.postMessage(message);
    } catch (error) {
      console.error('[AudioReader] Erreur d'émission d\'événement:', error);
    }
  }
}

// ============================================================
// Lecture PDF à partir d'une URL ou d'un fichier
// ============================================================
async function loadPDFFromURL(pdfUrl, options = {}) {
  /**
   * Charge un PDF depuis une URL et commence la lecture.
   * 
   * @param {string} pdfUrl - URL du fichier PDF
   * @param {object} options - Options de lecture
   */
  
  try {
    // Pour les URLs locales, on utilise fetch avec CORS considerations
    const response = await fetch(pdfUrl);
    
    if (!response.ok) {
      throw new Error(`Erreur au chargement du PDF: ${response.status}`);
    }

    // Vérifier le type de contenu
    const contentType = response.headers.get('content-type') || '';
    
    if (contentType.includes('application/pdf')) {
      console.log('[AudioReader] Chargé un fichier PDF valide');
      
      // Note: Le traitement du format PDF binaire nécessite une bibliothèque.
      // Pour cette implémentation, nous supposons que le contenu est déjà en texte
      // ou qu'il a été pré-traité côté client via une bibliothèque comme pdfjs-dist
      
      const textContent = await response.text();
      
      return readPDF(textContent, options);
    } else {
      throw new Error(`Non pas un fichier PDF attendu. Type: ${contentType}`);
    }
  } catch (error) {
    console.error('[AudioReader] Erreur au chargement du PDF:', error.message);
    
    emitEvent('pdf-load-error', { message: error.message, url: pdfUrl });
    
    createNotification(
      'Erreur de chargement',
      `Impossible de charger le PDF:\n${error.message}`
    );
    
    return null;
  }
}

// ============================================================
// Gestion des préférences (IndexedDB)
// ============================================================
async function getSettings() {
  const db = await openDatabase('audioreader-settings');
  
  try {
    let settings;
    if (db.objectStoreNames.contains('settings')) {
      const store = db.getObjectStore('settings');
      const result = await store.get('default');
      
      if (result) {
        settings = result.value;
      } else {
        settings = DEFAULT_SETTINGS;
      }
    } else {
      settings = DEFAULT_SETTINGS;
    }

    return settings || DEFAULT_SETTINGS;
  } catch (error) {
    console.error('[AudioReader] Erreur lors du chargement des settings:', error);
    return DEFAULT_SETTINGS;
  }
}

async function saveSettings(settings, updateOnly = false) {
  const db = await openDatabase('audioreader-settings');
  
  try {
    let store;
    if (db.objectStoreNames.contains('settings')) {
      store = db.getObjectStore('settings');
      
      // Supprimer l'entry existante si elle existe et doit être mise à jour
      if (!updateOnly) {
        await store.remove('default');
      }
      
      await store.put({
        id: 'default',
        ...settings,
        lastUpdated: Date.now()
      });

      emitEvent('settings-saved', settings);
    } else {
      // Initialisation de la base de données
      const transaction = db.transaction('settings', 'readwrite');
      
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'id' });
      }
      
      await store.put({ id: 'default', ...settings, lastUpdated: Date.now() });
    }
  } catch (error) {
    console.error('[AudioReader] Erreur lors de la sauvegarde des settings:', error);
  }
}

// ============================================================
// Gestion du database IndexedDB
// ============================================================
function openDatabase(name) {
  return new Promise((resolve, reject) => {
    if (!('IDBDatabase' in window)) {
      reject(new Error('IndexedDB non disponible dans ce contexte'));
      return;
    }

    const request = indexedDB.open(name);

    request.onupgradeneeded = function (event) {
      const db = event.target.result;

      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'id' });
      }

      // Index pour le dernier accès
      if (!db.objectStoreNames.contains('settingsIndex')) {
        const store = db.createObjectStore('settings');
        const index = db.createIndex('lastUpdated', 'lastUpdated', { unique: false, ascending: true });
        store.indexCreateComplete.addEventListener(() => {
          // Index created
        });
      }
    };

    request.onsuccess = function (event) {
      resolve(event.target.result);
    };

    request.onerror = function (event) {
      reject(new Error(event.error || "IndexedDB error"));
    };
  });
}

// ============================================================
// Gestion des événements externes du popup (refactoring: alarm scheduler)
// ============================================================
const AlarmScheduler = (() => {
  // État de l'alarm scheduler (minimale, uniquement pour le fonctionnement interne)
  let _timers = new Map();

  /**
   * Enregistre une_alarm à exécuter après un délai.
   * @param {string} key - Clé unique pour l'alarm
   * @param {number} delayMs - Délai en millisecondes
   * @param {Function} callback - Fonction à exécuter
   * @returns {string} - La clé de l'alarm (pour la suppression)
   */
  function schedule(key, delayMs, callback) {
    if (_timers.has(key)) return key;

    const timerId = setTimeout(() => {
      _timers.delete(key);
      try {
        callback();
      } catch (error) {
        console.error('[AlarmScheduler] Erreur d'exécution:', error);
      }
    }, delayMs);

    _timers.set(key, timerId);
    return key;
  }

  /**
   * Annule une alarm par clé.
   * @param {string} key - Clé de l'alarm à annuler
   */
  function cancel(key) {
    if (_timers.has(key)) {
      const timerId = _timers.get(key);
      clearTimeout(timerId);
      _timers.delete(key);
    }
  }

  /**
   * Nettoie tous les timers actifs.
   */
  function clearAll() {
    for (const [key, timerId] of _timers) {
      clearTimeout(timerId);
      _timers.set(key, null);
    }
    _timers.clear();
  }

  return { schedule, cancel, clearAll };
})();

// ============================================================
// Gestion des événements externes du popup (refactoring: alarm scheduler)
// ============================================================
api.runtime.onMessage = async function (event) {
  if (!event.data || !event.data.type) return;

  try {
    switch (event.data.type) {
      case 'start-reading':
        const text = event.data.text;

        // Vérifier si c'est un texte PDF (array ou URL)
        if (Array.isArray(text)) {
          await readPDF(text, event.data.options || {});
        } else if (typeof text === 'string' && /\.pdf/i.test(text)) {
          // C'est une URL ou un chemin de fichier
          await loadPDFFromURL(text, event.data.options || {});
        } else {
          startReading(text, event.data.options || {});
        }

        break;

      case 'stop-reading':
        stopReading();
        emitEvent('reading-stopped', { type: 'stopped-by-popup' });
        break;

      case 'update-settings':
        const newSettings = event.data.settings || {};
        
        // Fusionner avec les settings existants (préférence utilisateur)
        const currentSettings = await getSettings();
        const mergedSettings = { ...currentSettings, ...newSettings };

        await saveSettings(mergedSettings);

        if (currentSpeech && mergedSettings.speed !== undefined) {
          currentSpeech.rate = mergedSettings.speed;
        }
        if (currentSpeech && mergedSettings.volume !== undefined) {
          currentSpeech.volume = mergedSettings.volume;
        }

        emitEvent('settings-updated', mergedSettings);
        break;

      case 'get-settings':
        const settings = await getSettings();
        api.runtime.sendMessage({ type: 'settings-response', data: settings });
        break;

      case 'get-voices':
        const voices = getAvailableVoices();
        api.runtime.sendMessage({ type: 'available-voices', data: voices });
        break;

      case 'play-pause':
        if (isReading) {
          stopReading();
          emitEvent('reading-stopped', {});
        } else {
          // La lecture sera reprise par le content script
          api.runtime.sendMessage({ type: 'resume-requested' });
        }
        break;

      case 'jump-to-segment':
        const segmentIndex = event.data.index || 0;
        jumpToSegment(segmentIndex);
        emitEvent('segment-jump', { to: segmentIndex });
        break;

      case 'pdf-read-next-page':
        if (isPDFMode && pdfPageIndex < pdfTotalPages - 1) {
          pdfPageIndex++;
          currentIndex = pdfPageIndex;
          readSegment();
          emitEvent('pdf-page-advanced', { from: pdfPageIndex, to: pdfPageIndex + 1 });
        }
        break;

      case 'pdf-read-prev-page':
        if (isPDFMode && pdfPageIndex > 0) {
          pdfPageIndex--;
          currentIndex = pdfPageIndex;
          readSegment();
          emitEvent('pdf-page-regressed', { from: pdfPageIndex + 1, to: pdfPageIndex });
        }
        break;

      default:
        console.warn('[AudioReader] Type d\'événement inconnu:', event.data.type);
    }
  } catch (error) {
    console.error('[AudioReader] Erreur dans le handler de message:', error);
  }
};

// ============================================================
// Initialisation automatique au démarrage du service worker
// ============================================================
api.runtime.onActivate = function (event) {
  // Reclamer les clients pour pouvoir en envoyer des messages
  api.runtime.clients.claim();

  console.log('[AudioReader] Service worker activé');

  // Charger et afficher les notifications pending si elles existent
  const notification = Notification.requestPermission || (() => {
    console.warn('[AudioReader] Notifications non supportées dans ce contexte');
    return Promise.resolve(null);
  })();

  if (notification) {
    notification.then(permission => {
      if (permission === 'granted') {
        emitEvent('notifications-enabled', {});
      } else {
        console.warn('[AudioReader] Notifications refusées par l\'utilisateur');
      }
    });
  }

  // Chargement des settings au démarrage
  if ('onmessage' in self) {
    getSettings().then(settings => {
      emitEvent('database-initialized', { settings, timestamp: Date.now() });
    }).catch(error => {
      console.error('[AudioReader] Erreur lors de l\'initialisation:', error);
    });
  }
});

// ============================================================
// Gestion des messages entrants du content script
// ============================================================
self.addEventListener('message', (event) => {
  // Gérer les événements venant du content.js
  if (!event.data || !event.data.type) return;

  switch (event.data.type) {
    case 'page-content':
      const { fullText, segments } = event.data;
      
      // Si le contenu est en array (PDF), utiliser le mode PDF
      if (Array.isArray(segments)) {
        readPDF(segments);
      } else {
        startReading(fullText);
      }

      emitEvent('page-content-loaded', { segmentCount: segments.length, isPDFMode: Array.isArray(segments) });
      break;

    case 'read-prompt':
      const text = event.data.text || '';
      
      if (text && !isReading) {
        startReading(text);
        emitEvent('reading-started-by-content', {});
      } else if (!text) {
        // Lire tout le contenu de la page current
        stopReading();
      }

      break;

    case 'read-prompt-pdf':
      const pdfText = event.data.pdfText || '';
      
      if (pdfText && !isPDFMode) {
        readPDF(pdfText);
        emitEvent('reading-started-by-content');
      } else if (!pdfText) {
        stopReading();
      }

      break;

    case 'toggle-audioreader':
      // Toggle la lecture active/inactive
      const isActive = isReading || pdfPageIndex > 0;
      
      if (isActive && !event.data.forceRestart) {
        stopReading();
        emitEvent('audioreader-toggled-off');
      } else {
        if (!isReading && !pdfPageIndex > 0) {
          // Demander au content script d'extraire le contenu
          self.clients.forEach(client => {
            client.postMessage({ type: 'read-prompt' });
          });
          
          emitEvent('audioreader-toggled-on');
        }
      }

      break;

    default:
      console.warn('[AudioReader] Type d\'événement inconnu (content script):', event.data.type);
  }
});

// ============================================================
// Gestion des événements de pause/reprise depuis le content script
// ============================================================
self.addEventListener('message', (event) => {
  if (!event.data || !event.data.type) return;

  switch (event.data.type) {
    case 'pause-requested':
      stopReading();
      emitEvent('reading-paused-by-content');
      break;

    case 'resume-requested':
      // La lecture sera reprise automatiquement par le segment suivant
      if (!isReading && segments.length > 0 && currentIndex < segments.length) {
        readSegment();
      } else {
        emitEvent('reading-resume-requested');
      }
      break;

    case 'next-page':
      if (isPDFMode && pdfPageIndex < pdfTotalPages - 1) {
        pdfPageIndex++;
        currentIndex = pdfPageIndex;
        readSegment();
      }
      break;

    case 'prev-page':
      if (isPDFMode && pdfPageIndex > 0) {
        pdfPageIndex--;
        currentIndex = pdfPageIndex;
        readSegment();
      }
      break;

    default:
      console.warn('[AudioReader] Type d\'événement inconnu (content script):', event.data.type);
  }
});
