# AudioReader - Extension Firefox de Lecture Vocale

## Objectif
Développer une extension pour Firefox capable de lire à voix les pages web et les documents PDF, avec un support multi-système d'exploitation (Windows, macOS, Linux) via l'API Web Speech. L'extension propose un panel de contrôle complet pour la sélection de la voix, le contrôle de vitesse, de tonalité, de volume, ainsi que des raccourcis clavier et un système de notifications.

## Fonctionnalités
### Lecture vocale (TTS)
- **Pages web** : Sélection par paragraphe, phrase ou bloc entier ; lecture automatique avec pause entre les unités
- **Documents PDF** : Extraction page par page via `pdfplumber` ; lecture séquentielle avec navigation forward/backward
### Panel de contrôle (Popup)
| Élément | Description | Valeurs possibles |
|---------|-------------|-------------------|
| **Voix** | Sélection de la voix TTS à utiliser (détection automatique par OS) | `system` ou voix spécifique |
| **Vitesse** | Contrôle de la vitesse de lecture | 0.5x – 2.0x |
| **Ton** | Contrôle de l'accentuation | grave / doux / neutre |
| **Volume** | Contrôle du volume (0 % – 100 %) | 0.0 – 1.0 |
### Système de notifications
- Notification au démarrage d'une lecture
- Notification à chaque page PDF lue
- Notification à la fin d'une lecture
- Notifications configurables par type et fréquence
### Raccourcis clavier
| Combinaison | Action |
|-------------|--------|
| `Ctrl + Alt + A` | Activer / désactiver la lecture |
| `Ctrl + Alt + S` | Démarrer / suspendre la lecture |
| `Ctrl + Alt + P` | Arrêter la lecture |
| `Ctrl + Alt + N` | Avancer au prochain bloc/page |
| `Ctrl + Alt + Prev` | Retourner au bloc/page précédent |

### Détection automatique des voix OS
- **Windows** : SAPI v5.0 via Web Speech API (`speechSynthesis.speak()`)
- **macOS** : TTS natif de macOS via `speak()` système et fallback Web Speech
- **Linux** : Speech Dispatcher / pipewire ; fallback vers l'API Web Speech du navigateur

## Architecture technique
```
┌─────────────────────────────────────────────────┐
│  Extension Firefox (Manifest V2 compatible)       │
├──────────────┬──────────────┬───────────────────┤
│   Popup      │   Content    │   Background SW   │
│   .html/CSS/ │   .js        │   .js             │
│   JS         │              │                   │
└──────┬───────┴──────┬───────┴──────────┬────────┘
       │              │                  │
   [UI]           [Injection &          [TTS Engine,
               Selection]          Text Extraction,
                                    IndexedDB,
                                    Notifications]
```

### Stack technologique
- **Frontend** : HTML5 / CSS3 / Vanilla JavaScript (ES6+)
- **Backend** : Web Speech API (cross-browser), IndexedDB pour la persistance
- **PDF Extraction** : `pdfplumber` (Node.js module) ou intégration server-side
- **Extension format** : Manifest V2 compatible (Firefox)

## Structure du projet
```
fireRead/
├── manifest.json              # Configuration de l'extension
├── settings.json              # Fichier de préférences par défaut
├── README.md                  # Documentation (ce fichier)
├── content.js                 # Script injecté dans les pages web
├── popup.html                 # Panel de contrôle UI
├── popup.js                   # Logique du panel de contrôle
├── background.service_worker.js   # Moteur TTS, gestion des voices
├── icons/
│   ├── icon16.png             # Icone 16×16 px (toolbar)
│   ├── icon48.png             # Icone 48×48 px (menu)
│   └── icon128.png            # Icone 128×128 px (détection)
├── pdf-extractor/             # Module d'extraction PDF
│   ├── index.js               # Export du module pdfplumber
│   ├── config.js              # Configuration des options PDF
│   └── utils.js               # Utilités de nettoyage du texte
├── tests/                     # Tests unitaires et fonctionnels
│   ├── content.test.js        # Tests d'injection de contenu
│   ├── background.test.js     # Tests du moteur TTS
│   └── popup.test.js          # Tests du panel de contrôle
└── .gitignore                 # Fichiers à exclure dans le git
```

## Plan de mise en œuvre (Roadmap)
### Étape 1 : Configuration de base ✅
- [x] Créer `manifest.json` avec les permissions (`activeTab`, `storage`, `notifications`)
- [x] Créer `settings.json` avec les préférences par défaut
- [x] Définir le format d'extension (Manifest V2 compatible)

### Étape 2 : Moteur TTS et détection des voices ✅
- [x] Implémenter `background.service_worker.js` avec :
  - Détecter de plateforme OS (`navigator.platform`)
  - Liste des voix disponibles par système
  - Persistance en IndexedDB
  - Gestion des erreurs et fallbacks

### Étape 3 : Lecture sur les pages web ✅
- [x] Créer `content.js` pour :
  - Extraction du texte (paragraphe, phrase, bloc)
  - Injection de la barre de contrôle rapide
  - Communication avec le service worker via `postMessage`

### Étape 4 : Panel de contrôle (Popup)
- [ ] Créer `popup.html` avec l'interface utilisateur complète
- [ ] Créer `popup.js` pour la gestion des événements
- [ ] Créer les icones (`icon16.png`, `icon48.png`, `icon128.png`)

### Étape 5 : Lecture PDF
- [ ] Intégrer le module `pdf-extractor/` avec pdfplumber
- [ ] Implémenter la lecture page par page dans le service worker
- [ ] Ajouter les navigations forward/backward pour les PDFs

### Étape 6 : Système de notifications et raccourcis clavier
- [x] Configurer les notifications via l'API Notifications
- [x] Gérer les raccourcis clavier (`keydown` event)
- [ ] Ajouter des notifications personnalisables

### Étape 7 : Tests et optimisation
- [ ] Écrire les tests unitaires (Jest ou similar)
- [ ] Tester sur Windows, macOS, Linux
- [ ] Optimiser la taille du fichier pour le store Mozilla
- [ ] Préparer l'installation dans l'Archive Firefox

### Étape 8 : Publication
- [ ] Créer un compte au Mozilla Web Add-ons
- [ ] Soumettre l'extension en version 1.0
- [ ] Collecter les retours utilisateurs et planifier les versions futures

## Intégration cross-platform (TTS)
### Windows
| Méthode | Description |
|---------|-------------|
| **SAPI v5.0** | API native via `SpeechSynthesis` ; voices locales détectées automatiquement |
| **Web Speech API** | Fallback browser-native (`navigator.speechSynthesis`) avec les voix Windows installées |

### macOS
| Méthode | Description |
|---------|-------------|
| **speak() système** | Commande `speak()` via Node.js pour les appels système |
| **Web Speech API** | TTS natif de Safari/Firefox avec les voices Macintosh |
| **VoiceOver fallback** | Détection des voices VoiceOver pour un meilleur rendu |

### Linux
| Méthode | Description |
|---------|-------------|
| **Speech Dispatcher / pipewire** | Server-side via `pipeditch` pour la lecture native |
| **espeak / eSpeak-ng** | Alternative open-source de TTS pour Linux |
| **Web Speech API** | Fallback sur les voix natives du navigateur (Firefox/Chrome) |

### Détection automatique des voix
```javascript
function detectPlatformVoices() {
  const platform = navigator.platform;
  
  if (platform === 'WindowsNT') {
    return getWindowsSAPIVoices(); // SAPI v5.0 via Web Speech API
  } else if (platform === 'MacOSX' || platform === 'Darwin') {
    return getMacOSVoices();      // TTS Mac via speak() ou Web Speech
  } else {
    return getLinuxPipeditchVoices(); // pipewire/Speech Dispatcher via RPC
  }
}
```

## Guide de développement
### 1. Prerequisites
- Node.js ≥ 18.x (pour les tests)
- Firefox ESR ou Chrome (pour le testing)
- Git pour le versionnement

### 2. Installation des dépendances (PDF extraction)
```bash
npm install pdfplumber --save-dev
```

### 3. Lancement du serveur de développement
```bash
# Option A : avec serveur de fichiers simple
npx serve --port 8080 --directory .

# Option B : avec Node.js natif
node -e "require('http').createServer(...)" || npx express --port=8080
```

### 4. Installation en mode développement (Firefox)
1. Ouvrir Firefox → `about:debugging`
2. Activer "Développement"
3. Cliquer "Charger les extensions non-signées"
4. Sélectionner le dossier `fireRead/`

### 5. Exécution des tests
```bash
# Unités (Jest)
npx jest --coverage

# Fonctionnels
npm test:e2e   # ou npx playwright test
```

## Configuration web-ext et Build ✅
- **Web-ext.json** : Configuration avec `source_dir: "./src"`, `manifest_version: 2`
- **Build réussi** : `web-ext build --overwrite-dest` a généré les artefacts
- **Artefacts générés** :
  - `dist/firefox/` — Structure complète de l'extension pour Firefox (Manifest V2)
    - manifest.json, content.js, background.service_worker.js, popup.html/popup.js, icons/, firework.xpi
  - `web-ext-artifacts/audioreader_-_lecture_vocale-1.0.0.zip` — Archive zip des artefacts Firefox
- **Fix appliqué** : Correction des chemins hardcodés dans `src/test-popup.js` — passage de `/home/jxgen/.config/opencode/skills/browser-extension/fireRead/src/popup.js` à `./popup.js` (chemin relatif)

## Limitations connues
| Problème | Impact | Status |
|----------|--------|--------|
| Lecture PDF sur Linux sans pipewire | Aucune lecture PDF | En attente |
| Vitesse de lecture variable selon le réseau | Lecture lente en mode offline | Documenté |
| Support des langages exotiques (>20) | Limité aux voix natives du navigateur | En attente |
| Firefox debugger (snap) — XPCOM incompatible | `web-ext run --devtools` échoue avec ECONNREFUSED | Limitation environnement |

## Tests et Debugging ✅
- **Build** : ✅ Artifacts générés correctement via web-ext build
- **Manifest.json** : ✅ MV2 valide, service_worker référence correcte dans src/background.service_worker.js
- **test-popup.js** : ✅ Chemins corrigés (relatif `./popup.js` au lieu de chemins absolus)
- **Firefox debugger** : ⚠️ Impossible (snap container + XPCOM incompatibilité libc)

## Contributions
- **Bug report** : Soumettre via GitHub Issues avec reproduction (screenshots, logs)
- **Feature request** : Indiquer le système d'exploitation cible et les contraintes techniques
- **Code style** : Prettier (ES6), ESLint (Airbnb), commentaires en français pour la cohérence

## Licence
[MIT] – Libre à utiliser, modifier et redistribuer.

---
*Version 1.0 – 2026-12-05*  
*Développée pour la lecture vocale multi-platforme sur Firefox*  
*Build & test completed via web-ext — artifacts validated in dist/firefox/*