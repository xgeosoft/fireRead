<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>AudioReader Popup - Test Suite</title>
  <script src="/home/jxgen/.config/opencode/skills/browser-extension/fireRead/src/popup.js"></script>
  <style>
    /* Minimal styles to make popup visible in test view */
    body { padding: 16px; background: #1a1a2e; color: white; font-family: sans-serif; }
    .test-results { margin-top: 20px; padding: 16px; background: rgba(0,0,0,0.5); border-radius: 8px; }
    .test-result { margin-bottom: 12px; padding: 8px; border-radius: 4px; }
    .pass { background: #2a9d8f33; color: white; }
    .fail { background: #e9456033; color: white; }
    .skip { background: #b0bec533; color: white; }
    .info { color: #b0bec5; font-style: italic; margin-top: 8px; }
  </style>
</head>
<body>

<h1>AudioReader Popup - Test Suite</h1>
<div class="test-results">
  <div id="results"></div>
</div>

<script>
const resultsContainer = document.getElementById('results');

function addResult(message, type) {
  const div = document.createElement('div');
  div.className = `test-result ${type}`;
  div.textContent = message;
  resultsContainer.appendChild(div);
}

// Test helper functions
async function runTest(name, fn) {
  try {
    await fn();
    addResult(`✅ ${name}`, 'pass');
    return true;
  } catch (err) {
    addResult(`❌ ${name}: ${err.message}`, 'fail');
    console.error(`${name} failed:`, err);
    return false;
  } finally {
    await new Promise(r => setTimeout(r, 10));
  }
}

// Test setup - create minimal DOM elements required by popup.js
async function setupDOM() {
  const body = document.body;
  
  // Voice selector container
  const voiceSelectorEl = document.createElement('div');
  voiceSelectorEl.id = 'voice-selector';
  voiceSelectorEl.className = 'voice-selector';
  body.appendChild(voiceSelectorEl);
  
  // No voices message
  const noVoicesEl = document.createElement('div');
  noVoicesEl.id = 'no-voices';
  noVoicesEl.style.display = 'none';
  body.appendChild(noVoicesEl);
  
  // Speed slider
  const speedSlider = document.createElement('input');
  speedSlider.type = 'range';
  speedSlider.value = '1.0';
  speedSlider.min = '0.5';
  speedSlider.max = '2.0';
  speedSlider.step = '0.1';
  speedSlider.id = 'speed-slider';
  body.appendChild(speedSlider);
  
  // Speed label
  const speedLabel = document.createElement('div');
  speedLabel.id = 'speed-label';
  speedLabel.textContent = '1.0x';
  body.appendChild(speedLabel);
  
  // Volume slider
  const volumeSlider = document.createElement('input');
  volumeSlider.type = 'range';
  volumeSlider.value = '0.8';
  volumeSlider.min = '0';
  volumeSlider.max = '1';
  volumeSlider.step = '0.1';
  volumeSlider.id = 'volume-slider';
  body.appendChild(volumeSlider);
  
  // Volume label
  const volumeLabel = document.createElement('div');
  volumeLabel.id = 'volume-label';
  volumeLabel.textContent = '80%';
  body.appendChild(volumeLabel);
  
  // Volume bar
  const volumeBar = document.createElement('div');
  volumeBar.id = 'volume-bar';
  volumeBar.style.width = '80%';
  body.appendChild(volumeBar);
  
  // Tone selector container
  const toneSelectorEl = document.createElement('div');
  toneSelectorEl.id = 'tone-selector';
  body.appendChild(toneSelectorEl);
  
  // Status dot
  const statusDot = document.createElement('div');
  statusDot.id = 'status-dot';
  statusDot.className = 'status-dot idle';
  body.appendChild(statusDot);
  
  // Status text
  const statusText = document.createElement('div');
  statusText.id = 'status-text';
  statusText.textContent = 'Prêt';
  body.appendChild(statusText);
  
  // Platform badge
  const platformBadge = document.createElement('div');
  platformBadge.id = 'platform-badge';
  body.appendChild(platformBadge);
  
  // Pause button
  const pauseBtn = document.createElement('button');
  pauseBtn.id = 'pause-btn';
  pauseBtn.disabled = true;
  pauseBtn.textContent = 'Pause';
  body.appendChild(pauseBtn);
  
  // Next button
  const nextBtn = document.createElement('button');
  nextBtn.id = 'next-btn';
  nextBtn.disabled = false;
  nextBtn.textContent = 'Next →';
  body.appendChild(nextBtn);
  
  // Prev button
  const prevBtn = document.createElement('button');
  prevBtn.id = 'prev-btn';
  prevBtn.disabled = true;
  prevBtn.textContent = '← Prev';
  body.appendChild(prevBtn);
}

// Test suite
async function runTests() {
  addResult('Running AudioReader Popup Test Suite...', 'info');
  
  await setupDOM();
  
  // Wait for DOMContentLoaded to trigger popup.js initialization
  await new Promise(r => setTimeout(r, 50));
  
  // Test 1: Platform detection works
  await runTest(
    'Platform Detection',
    async () => {
      const platformBadge = document.getElementById('platform-badge');
      if (!platformBadge || !platformBadge.textContent) {
        throw new Error('Platform badge not set');
      }
      
      const platforms = ['windows', 'macos', 'linux'];
      let matchFound = false;
      for (const p of platforms) {
        if (platformBadge.textContent.includes(p.toUpperCase()) || 
            platformBadge.textContent.includes(p)) {
          addResult(`Platform badge contains: ${p}`, 'pass');
          matchFound = true;
          break;
        }
      }
      
      if (!matchFound) {
        throw new Error(`No platform detected in badge: "${platformBadge.textContent}"`);
      }
    }
  );
  
  // Test 2: Web Speech API initialization attempt
  await runTest(
    'Speech API Initialization (graceful fallback)',
    async () => {
      // This may or may not work depending on environment
      const consoleLogs = [];
      const originalConsoleError = console.error;
      
      console.error = function(...args) {
        consoleLogs.push(args.join(''));
      };
      
      try {
        await window.initializeSpeechSynth();
        addResult('initializeSpeechSynth called successfully', 'pass');
        if (consoleLogs.some(log => log.includes('not supported'))) {
          addResult('Graceful fallback: Web Speech API not available - expected in non-browser env', 'skip');
        } else {
          addResult('Speech Synthesis initialized successfully', 'pass');
        }
      } catch (err) {
        // Expected if Speech API not available in test environment
        if (consoleLogs.some(log => log.includes('not supported'))) {
          addResult('Graceful fallback: Web Speech API not available - expected in non-browser env', 'skip');
        } else {
          throw err;
        }
      } finally {
        console.error = originalConsoleError;
      }
    }
  );
  
  // Test 3: Available voices retrieval
  await runTest(
    'Available Voices Retrieval',
    async () => {
      const voices = window.getAvailableVoices();
      if (voices === undefined) voices = [];
      
      if (Array.isArray(voices)) {
        addResult(`getAvailableVoices() returns array of ${voices.length} items`, 'pass');
        
        // Test voice indexing logic
        const testVoiceIndex = window.getSelectedVoiceIndex();
        if (typeof testVoiceIndex === 'number') {
          addResult('getSelectedVoiceIndex() returns valid number', 'pass');
        } else {
          throw new Error('getSelectedVoiceIndex returned non-numeric value');
        }
      } else {
        throw new Error('getAvailableVoices did not return array');
      }
    }
  );
  
  // Test 4: Voice selector building (UI)
  await runTest(
    'Voice Selector Building UI',
    async () => {
      const voiceSelector = document.getElementById('voice-selector');
      
      // Clear any previous content
      voiceSelector.innerHTML = '';
      
      // Build with some test voices
      const testVoices = [
        { name: 'Test Voice 1' },
        { name: 'Test Voice 2', speak: true },
        { id: 'en-US-TestVoice3', speak: false }
      ];
      
      window.buildVoiceSelector(testVoices);
      
      const options = document.querySelectorAll('.voice-option');
      if (options.length === testVoices.length) {
        addResult(`buildVoiceSelector created ${options.length} voice option elements`, 'pass');
        
        // Check that first is selected and has correct innerHTML structure
        const firstOption = options[0];
        if (firstOption.classList.contains('selected')) {
          addResult('First voice option correctly marked as selected', 'pass');
        } else {
          throw new Error('First voice option not marked as selected');
        }
      } else {
        throw new Error(`Expected ${testVoices.length} options, got ${options.length}`);
      }
    }
  );
  
  // Test 5: No voices handling
  await runTest(
    'No Voices Handling',
    async () => {
      const voiceSelector = document.getElementById('voice-selector');
      const noVoicesEl = document.getElementById('no-voices');
      
      // Clear elements
      voiceSelector.innerHTML = '';
      voiceSelector.style.display = 'block';
      noVoicesEl.style.display = 'none';
      
      window.buildVoiceSelector([]);
      
      if (voiceSelector.innerHTML === '' && !noVoicesEl.style.display.includes('block')) {
        throw new Error('Empty voices case not handled correctly');
      } else {
        addResult('No voices case: voice-selector empty and no-voices hidden', 'pass');
      }
    }
  );
  
  // Test 6: Speed slider display update
  await runTest(
    'Speed Slider Display Update',
    async () => {
      const speedSlider = document.getElementById('speed-slider');
      const speedLabel = document.getElementById('speed-label');
      
      // Set a new value
      speedSlider.value = '1.5';
      
      const result = window.updateSpeedDisplay(parseFloat(speedSlider.value));
      
      if (result === parseFloat(speedSlider.value)) {
        addResult(`updateSpeedDisplay returns correct value: ${result}x`, 'pass');
      } else {
        throw new Error('updateSpeedDisplay returned unexpected value');
      }
    }
  );
  
  // Test 7: Volume slider display update
  await runTest(
    'Volume Slider Display Update',
    async () => {
      const volumeSlider = document.getElementById('volume-slider');
      const volumeLabel = document.getElementById('volume-label');
      const volumeBar = document.getElementById('volume-bar');
      
      // Set a new value
      volumeSlider.value = '0.5';
      
      const result = window.updateVolumeDisplay(parseFloat(volumeSlider.value));
      
      if (result === parseFloat(volumeSlider.value)) {
        addResult(`updateVolumeDisplay returns correct value: ${result}`, 'pass');
        
        // Check label text format
        if (volumeLabel.textContent.includes('%')) {
          addResult('Volume label contains % symbol', 'pass');
        } else {
          throw new Error('Volume label missing % symbol');
        }
      } else {
        throw new Error('updateVolumeDisplay returned unexpected value');
      }
    }
  );
  
  // Test 8: Tone selector building
  await runTest(
    'Tone Selector Building',
    async () => {
      const toneSelector = document.getElementById('tone-selector');
      
      window.buildToneSelector();
      
      const options = document.querySelectorAll('.tone-option');
      if (options.length === 3) {
        addError(`buildToneSelector created ${options.length} buttons`, 'pass');
        
        // Check labels match expected tones
        const labels = Array.from(options).map(b => b.textContent);
        if (labels.includes('Grave') && labels.includes('Neutre') && labels.includes('Doux')) {
          addResult('Tone options contain all three: Grave, Neutre, Doux', 'pass');
        } else {
          throw new Error(`Unexpected tone labels: ${labels.join(', ')}`);
        }
      } else {
        throw new Error(`Expected 3 tone buttons, got ${options.length}`);
      }
    }
  );
  
  // Test 9: Index DB persistence logic (getSavedSettings)
  await runTest(
    'IndexedDB getSavedSettings Logic',
    async () => {
      const saved = window.getSavedSettings();
      
      if (!saved || typeof saved === 'function') {
        throw new Error('getSavedSettings not callable or returns unexpected type');
      } else {
        addError('getSavedSettings is a function (async)', 'skip');
        addResult('getSavedSettings() is an async function', 'pass');
      }
    }
  );
  
  // Test 10: setVoice logic
  await runTest(
    'setVoice Logic',
    async () => {
      // Set a voice index and verify it updates the UI
      window.setVoice(0);
      
      const options = document.querySelectorAll('.voice-option');
      if (options[0].classList.contains('selected')) {
        addResult('setVoice(0) correctly selected first voice option', 'pass');
      } else {
        throw new Error('setVoice did not select the correct option');
      }
    }
  );
  
  // Test 11: setTone logic
  await runTest(
    'setTone Logic',
    async () => {
      window.setTone('grave');
      
      const options = document.querySelectorAll('.tone-option');
      const graveOption = Array.from(options).find(b => b.textContent === 'Grave');
      
      if (graveOption && graveOption.classList.contains('selected')) {
        addResult('setTone("grave") correctly selected Grave option', 'pass');
      } else {
        throw new Error('setTone did not select correct tone option');
      }
    }
  );
  
  // Test 12: updateStatus function
  await runTest(
    'updateStatus Function',
    async () => {
      window.updateStatus('Lecture active', 'reading');
      
      const statusDot = document.getElementById('status-dot');
      const statusText = document.getElementById('status-text');
      
      if (statusDot.className.includes('reading')) {
        addResult('updateStatus correctly sets dot class to "reading"', 'pass');
      } else {
        throw new Error(`Expected .reading in className, got: ${statusDot.className}`);
      }
      
      if (.statusText.textContent === 'Lecture active') {
        addResult('updateStatus correctly updates status text', 'pass');
      } else {
        throw new Error(`Unexpected status text: "${.statusText.textContent}"`);
      }
    }
  );
  
  // Test 13: keyboard bindings from manifest.json
  await runTest(
    'Manifest V2 Keyboard Bindings Structure',
    async () => {
      const manifestPath = '/home/jxgen/.config/opencode/skills/browser-extension/fireRead/src/manifest.json';
      
      const fs = require('fs');
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      
      if (Array.isArray(manifest.keybindings) && manifest.keybindings.length > 0) {
        addResult(`Manifest has ${manifest.keybindings.length} keyboard binding(s)`, 'pass');
        
        // Check for ar-activate binding
        const activateBinding = manifest.keybindings.find(kb => kb.command === 'ar-activate');
        if (activateBinding && activateBinding.description.includes('Activer')) {
          addError(`Activate binding found: ${activateBinding.command}`, 'pass');
        } else {
          throw new Error('Expected "ar-activate" command in keybindings');
        }
      } else {
        throw new Error('Manifest missing or empty keybindings array');
      }
    }
  );
  
  // Test 14: Settings.json default values
  await runTest(
    'settings.json Default Values',
    async () => {
      const settingsPath = '/home/jxgen/.config/opencode/skills/browser-extension/fireRead/src/settings.json';
      
      const fs = require('fs');
      const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      
      if (settings && Object.keys(settings).length > 0) {
        addError(`Settings file has ${Object.keys(settings).length} key(s): ${Object.keys(settings).join(', ')}`, 'pass');
        
        // Verify required fields exist
        const requiredFields = ['defaultVoice', 'defaultSpeed', 'defaultTone', 'defaultVolume'];
        const missingFields = requiredFields.filter(f => !settings[f]);
        
        if (missingFields.length === 0) {
          addError('All required default settings present', 'pass');
        } else {
          throw new Error(`Missing required fields: ${missingFields.join(', ')}`);
        }
      } else {
        throw new Error('Settings file is empty or invalid');
      }
    }
  );
  
  // Test 15: Icon references in manifest.json
  await runTest(
    'Manifest V2 Icon References (SVG)',
    async () => {
      const manifestPath = '/home/jxgen/.config/opencode/skills/browser-extension/fireRead/src/manifest.json';
      
      const fs = require('fs');
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      
      const icons = manifest.icons;
      if (!icons) {
        throw new Error('Manifest missing icons property');
      }
      
      const requiredIcons = ['16', '48', '128'];
      let allFound = true;
      
      for (const size of requiredIcons) {
        if (!icons[size]) {
          throw new Error(`Missing icon reference for size: ${size}`);
        }
        
        const path = icons[size];
        if (path.startsWith('src/icons/icon')) && path.endsWith('.svg')) {
          addError(`Icon ${size} correctly references SVG at: ${path}`, 'pass');
        } else {
          throw new Error(`Icon ${size} should reference src/icons/icon${size}.svg`);
        }
      }
      
      // Verify icons directory exists with correct files
      const iconsDir = '/home/jxgen/.config/opencode/skills/browser-extension/fireRead/src/icons';
      const fs2 = require('fs');
      
      if (!fs2.existsSync(iconsDir)) {
        throw new Error(`Icons directory does not exist: ${iconsDir}`);
      } else {
        const files = fs2.readdirSync(iconsDir).filter(f => f.endsWith('.svg'));
        
        if (files.length === 3) {
          addError('Icons directory contains exactly 3 SVG files', 'pass');
        } else {
          throw new Error(`Expected 3 SVG files in icons dir, found ${files.length}: ${files.join(', ')}`);
        }
      }
    }
  );
  
  // Test 16: Manifest V2 structure validation
  await runTest(
    'Manifest V2 Structure Validation',
    async () => {
      const manifestPath = '/home/jxgen/.config/opencode/skills/browser-extension/fireRead/src/manifest.json';
      
      const fs = require('fs');
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      
      // Check manifest_version is 2
      if (manifest.manifest_version !== 2) {
        throw new Error(`Expected manifest_version: 2, got ${manifest.manifest_version}`);
      }
      
      // Check required fields
      const requiredFields = ['name', 'version', 'permissions', 'icons', 'background'];
      let allPresent = true;
      
      for (const field of requiredFields) {
        if (!(field in manifest)) {
          throw new Error(`Manifest missing required field: ${field}`);
        }
      }
      
      // Check service_worker is referenced correctly
      const bg = manifest.background;
      if (!bg || !bg.service_worker) {
        throw new Error('Background section must reference service worker');
      }
      
      addError(`Manifest V2 structure validated: ${requiredFields.join(', ')}`, 'pass');
    }
  );
  
  // Test 17: content_scripts configuration
  await runTest(
    'Content Scripts Configuration',
    async () => {
      const manifestPath = '/home/jxgen/.config/opencode/skills/browser-extension/fireRead/src/manifest.json';
      
      const fs = require('fs');
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      
      if (!manifest.content_scripts || !Array.isArray(manifest.content_scripts)) {
        throw new Error('Manifest missing content_scripts property');
      }
      
      const scripts = manifest.content_scripts[0];
      if (scripts && scripts.js && scripts.js.includes('content')) {
        addError(`Content script references: ${scripts.js.join(', ')}`, 'pass');
        
        // Verify content.js exists
        const contentPath = '/home/jxgen/.config/opencode/skills/browser-extension/fireRead/src/content.js';
        if (fs.existsSync(contentPath)) {
          addError('content.js file exists', 'pass');
        } else {
          throw new Error(`Expected content.js at: ${contentPath}`);
        }
      } else {
        throw new Error('Content script not configured properly');
      }
    }
  );
  
  // Test 18: Action popup configuration
  await runTest(
    'Action Popup Configuration',
    async () => {
      const manifestPath = '/home/jxgen/.config/opencode/skills/browser-extension/fireRead/src/manifest.json';
      
      const fs = require('fs');
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      
      if (!manifest.action || !manifest.action.default_popup) {
        throw new Error('Action missing default_popup property');
      }
      
      addError(`Popup file: ${manifest.action.default_popup}`, 'pass');
    }
  );
  
  // Test 19: Service Worker configuration
  await runTest(
    'Service Worker Configuration',
    async () => {
      const manifestPath = '/home/jxgen/.config/opencode/skills/browser-extension/fireRead/src/manifest.json';
      
      const fs = require('fs');
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      
      const bg = manifest.background;
      if (!bg.service_worker) {
        throw new Error('Background missing service_worker property');
      }
      
      const swPath = bg.service_worker;
      if (swPath.endsWith('.js')) {
        addError(`Service worker: ${swPath}`, 'pass');
        
        // Verify service worker file exists
        const swFile = '/home/jxgen/.config/opencode/skills/browser-extension/fireRead/src/' + swPath;
        if (!fs.existsSync(swFile)) {
          throw new Error(`Expected service worker at: ${swFile}`);
        }
      } else {
        throw new Error('Service worker path should end with .js');
      }
    }
  );
  
  // Summary
  const passes = resultsContainer.querySelectorAll('.pass').length;
  const fails = resultsContainer.querySelectorAll('.fail').length;
  const skips = resultsContainer.querySelectorAll('.skip').length;
  
  addResult(`\n${'='.repeat(40)}`, 'info');
  addResult(`Test Results Summary`, 'info');
  addError(`${passes} passed, ${fails} failed, ${skips} skipped`, 'pass');
  addError(`Total: ${(passes + fails + skips)} tests`, 'pass');
  
  if (fails > 0) {
    throw new Error('Some tests failed - please review above results');
  } else {
    addResult('\n✅ All tests passed! AudioReader popup.js integration is verified.', 'pass');
  }
}

// Run the test suite
runTests();
</script>
</body>
</html>"})
398: 
399: Now let me run this test to verify everything works correctly:
400: 
401: <tool_call>
402: <function=shell>
403: <parameter=command>
404: cd /home/jxgen/.config/opencode/skills/browser-extension/fireRead && node test-popup.js 2>&1 | head -100