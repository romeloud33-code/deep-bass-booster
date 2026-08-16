/**
 * app.js - DeepBass Studio Application Controller
 * Manages UI interactions, Web Audio context lifecycle, Preset routing,
 * File I/O, Microphone recording, and Master WAV export.
 */

document.addEventListener('DOMContentLoaded', () => {
  let audioCtx = null;
  let dsp = null;
  let visualizer = null;
  let generator = null;
  let currentSampleType = '808-kick';
  let currentTrackTitle = 'Heavy 808 Sub Kick';
  let isRecording = false;
  let mediaRecorder = null;
  let recordedChunks = [];
  let recordTimer = null;
  let recordSeconds = 0;
  let lastRenderedBlob = null;
  let lastRenderedUrl = null;
  let lastRenderedFilename = 'deepbass_modified_master.wav';

  // Initialize Web Audio Context on first user gesture
  function initAudio() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      return;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContextClass({ latencyHint: 'interactive', sampleRate: 48000 });
    window.audioCtx = audioCtx;

    dsp = new DeepBassDSP(audioCtx);
    window.dsp = dsp;
    generator = new AudioSampleGenerator(audioCtx);

    const specCanvas = document.getElementById('spectrum-canvas');
    const scopeCanvas = document.getElementById('scope-canvas');
    const vuLeft = document.getElementById('vu-left-fill');
    const vuRight = document.getElementById('vu-right-fill');
    const grBar = document.getElementById('gr-meter-fill');

    visualizer = new StudioVisualizer(dsp, specCanvas, scopeCanvas, vuLeft, vuRight, grBar);
    visualizer.start();

    // Load initial sample
    loadSyntheticSample('808-kick');
  }

  // Load synthetic samples into DSP
  function loadSyntheticSample(type) {
    initAudio();
    currentSampleType = type;
    let buffer = null;

    if (type === '808-kick') {
      buffer = generator.create808Kick(2.2);
    } else if (type === 'acoustic-kick') {
      buffer = generator.createAcousticKick(1.2);
    } else if (type === 'bassline') {
      buffer = generator.createBasslineLoop(4.36);
    } else if (type === 'vocal-synth') {
      buffer = generator.createVocalNarration(3.5);
    } else if (type === 'cinematic-impact') {
      buffer = generator.createCinematicSubImpact(3.0);
    }

    if (buffer) {
      dsp.setBuffer(buffer);
      currentTrackTitle = getSampleName(type);
      updateTrackInfo(`${currentTrackTitle} (Synthesized 48kHz Stereo)`);
      updateScrubberDuration(buffer.duration);
      hideRenderCard();
    }
  }

  function getSampleName(type) {
    switch (type) {
      case '808-kick': return '💥 Heavy 808 Kick';
      case 'acoustic-kick': return '🥁 Acoustic Kick Drum';
      case 'bassline': return '🎸 Funk Bassline Loop';
      case 'vocal-synth': return '🎙️ Deep Vocal Narration';
      case 'cinematic-impact': return '🔊 Cinematic Sub Impact';
      default: return 'Custom Audio';
    }
  }

  function updateTrackInfo(text) {
    const el = document.getElementById('current-track-name');
    if (el) el.textContent = text;
  }

  function updateScrubberDuration(duration) {
    const durEl = document.getElementById('time-total');
    if (durEl) durEl.textContent = formatTime(duration);
    const scrubber = document.getElementById('scrubber-bar');
    if (scrubber) {
      scrubber.max = duration;
      scrubber.value = 0;
    }
  }

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 10);
    return `${m}:${s < 10 ? '0' : ''}${s}.${ms}`;
  }

  // --- Transport Controls ---
  const playBtn = document.getElementById('btn-play-pause');
  const stopBtn = document.getElementById('btn-stop');
  const scrubber = document.getElementById('scrubber-bar');
  const timeCurrent = document.getElementById('time-current');

  function togglePlay() {
    initAudio();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    if (dsp.isPlaying) {
      dsp.pause();
      playBtn.innerHTML = '▶';
      playBtn.setAttribute('title', 'Play Audio');
    } else {
      dsp.play(() => {
        playBtn.innerHTML = '▶';
      });
      playBtn.innerHTML = '⏸';
      playBtn.setAttribute('title', 'Pause Audio');
    }
  }

  if (playBtn) playBtn.addEventListener('click', togglePlay);

  if (stopBtn) {
    stopBtn.addEventListener('click', () => {
      if (dsp) {
        dsp.stop();
        if (playBtn) playBtn.innerHTML = '▶';
        if (scrubber) scrubber.value = 0;
        if (timeCurrent) timeCurrent.textContent = '0:00.0';
      }
    });
  }

  // Playhead scrubber loop
  setInterval(() => {
    if (dsp && dsp.isPlaying && dsp.currentBuffer) {
      const pos = dsp.getCurrentPosition();
      if (scrubber) scrubber.value = pos;
      if (timeCurrent) timeCurrent.textContent = formatTime(pos);
    }
  }, 50);

  if (scrubber) {
    scrubber.addEventListener('input', (e) => {
      if (dsp && dsp.currentBuffer) {
        const target = parseFloat(e.target.value);
        dsp.pauseOffset = target;
        if (dsp.isPlaying) {
          dsp.play();
        }
      }
    });
  }

  // --- A/B Bypass & Reset ---
  const bypassBtn = document.getElementById('btn-ab-bypass');
  if (bypassBtn) {
    bypassBtn.addEventListener('click', () => {
      initAudio();
      const bypassed = !dsp.isBypassed;
      dsp.setBypass(bypassed);
      bypassBtn.classList.toggle('active', bypassed);
      bypassBtn.innerHTML = bypassed ? '🔴 ORIGINAL (BYPASS)' : '⚡ DEEP BASS ACTIVE';
      const statusPill = document.getElementById('dsp-status-text');
      if (statusPill) {
        statusPill.textContent = bypassed ? 'BYPASSED' : 'DSP ACTIVE';
      }
    });
  }

  // --- Source Selection Chips ---
  const sourceChips = document.querySelectorAll('.source-chip');
  sourceChips.forEach(chip => {
    chip.addEventListener('click', () => {
      sourceChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      const sample = chip.getAttribute('data-sample');
      loadSyntheticSample(sample);
    });
  });

  // --- File Browsing and Drag-and-Drop ---
  const fileDrop = document.getElementById('file-dropzone');
  const fileInput = document.getElementById('audio-file-input');
  const browseBtn = document.getElementById('btn-browse-files');

  function openFilePicker() {
    initAudio();
    // If inside native macOS Cocoa App, trigger native NSOpenPanel bridge
    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeBridge) {
      window.webkit.messageHandlers.nativeBridge.postMessage({ action: 'openFileDialog' });
      return;
    }
    // Browser fallback
    if (fileInput) {
      fileInput.click();
    }
  }

  if (browseBtn) {
    browseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openFilePicker();
    });
  }

  if (fileDrop) {
    fileDrop.addEventListener('click', (e) => {
      if (e.target !== browseBtn && e.target !== fileInput) {
        openFilePicker();
      }
    });

    fileDrop.addEventListener('dragover', (e) => {
      e.preventDefault();
      fileDrop.classList.add('dragover');
    });

    fileDrop.addEventListener('dragleave', () => {
      fileDrop.classList.remove('dragover');
    });

    fileDrop.addEventListener('drop', (e) => {
      e.preventDefault();
      fileDrop.classList.remove('dragover');
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handleAudioFile(e.dataTransfer.files[0]);
      }
    });
  }

  if (fileInput) {
    fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleAudioFile(e.target.files[0]);
      }
    });
  }

  // Global window drag-and-drop
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleAudioFile(e.dataTransfer.files[0]);
    }
  });

  async function handleAudioFile(file) {
    initAudio();
    try {
      const arrayBuffer = await file.arrayBuffer();
      const decoded = await audioCtx.decodeAudioData(arrayBuffer);
      dsp.setBuffer(decoded);
      currentSampleType = 'custom-file';
      currentTrackTitle = file.name.replace(/\.[^/.]+$/, '');
      sourceChips.forEach(c => c.classList.remove('active'));
      updateTrackInfo(`📁 ${file.name} (${Math.round(decoded.duration)}s)`);
      updateScrubberDuration(decoded.duration);
      hideRenderCard();
    } catch (err) {
      alert(`Could not decode audio file: ${err.message}`);
    }
  }

  // Bridge method called from Cocoa native macOS app
  window.loadAudioFromBase64 = function(filename, base64Data) {
    initAudio();
    fetch(`data:audio/wav;base64,${base64Data}`)
      .then(r => r.arrayBuffer())
      .then(buf => audioCtx.decodeAudioData(buf))
      .then(decoded => {
        dsp.setBuffer(decoded);
        currentSampleType = 'custom-file';
        currentTrackTitle = filename.replace(/\.[^/.]+$/, '');
        sourceChips.forEach(c => c.classList.remove('active'));
        updateTrackInfo(`📁 ${filename} (${Math.round(decoded.duration)}s)`);
        updateScrubberDuration(decoded.duration);
        hideRenderCard();
      })
      .catch(err => {
        alert(`Error loading native file: ${err.message}`);
      });
  };

  // --- Microphone Recording ---
  const micRecordBtn = document.getElementById('btn-mic-record');
  const micDrawer = document.getElementById('mic-recording-drawer');
  const micTimeDisplay = document.getElementById('mic-time-display');

  if (micRecordBtn) {
    micRecordBtn.addEventListener('click', async () => {
      initAudio();
      if (!isRecording) {
        // Start recording
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          mediaRecorder = new MediaRecorder(stream);
          recordedChunks = [];

          mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) recordedChunks.push(e.data);
          };

          mediaRecorder.onstop = async () => {
            const blob = new Blob(recordedChunks, { type: 'audio/webm' });
            const arrayBuf = await blob.arrayBuffer();
            const decoded = await audioCtx.decodeAudioData(arrayBuf);
            dsp.setBuffer(decoded);
            currentSampleType = 'voice-recording';
            currentTrackTitle = 'Voice Recording';
            updateTrackInfo(`🎙️ Microphone Voice Recording (${decoded.duration.toFixed(1)}s)`);
            updateScrubberDuration(decoded.duration);
            stream.getTracks().forEach(track => track.stop());
            hideRenderCard();
          };

          mediaRecorder.start();
          isRecording = true;
          micRecordBtn.textContent = '⏹️ Stop Recording';
          micRecordBtn.classList.add('recording');
          if (micDrawer) micDrawer.classList.remove('hidden');

          recordSeconds = 0;
          recordTimer = setInterval(() => {
            recordSeconds++;
            if (micTimeDisplay) micTimeDisplay.textContent = `Recording... 0:0${recordSeconds}`;
          }, 1000);

        } catch (err) {
          alert(`Microphone access error: ${err.message}`);
        }
      } else {
        // Stop recording
        isRecording = false;
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
          mediaRecorder.stop();
        }
        clearInterval(recordTimer);
        micRecordBtn.textContent = '🎙️ Record Voice / Mic';
        micRecordBtn.classList.remove('recording');
        if (micDrawer) micDrawer.classList.add('hidden');
      }
    });
  }

  // --- DSP UI Controls Binding ---

  // 1. Pitch Controls & Piano Visualizer
  const pitchSlider = document.getElementById('pitch-semitones-slider');
  const pitchVal = document.getElementById('pitch-semitones-val');
  const centsSlider = document.getElementById('pitch-cents-slider');
  const centsVal = document.getElementById('pitch-cents-val');
  const pitchModeVarispeed = document.getElementById('mode-varispeed');
  const pitchModeGranular = document.getElementById('mode-granular');
  const pitchedNoteName = document.getElementById('pitched-note-name');
  const pitchedNoteHz = document.getElementById('pitched-note-hz');

  function updatePitch() {
    initAudio();
    const st = parseInt(pitchSlider.value, 10);
    const cents = parseInt(centsSlider.value, 10);
    pitchVal.textContent = `${st > 0 ? '+' : ''}${st} st`;
    centsVal.textContent = `${cents > 0 ? '+' : ''}${cents} ¢`;

    dsp.setPitch(st, cents);
    updatePianoVisualizer(st, cents);
  }

  function updatePianoVisualizer(semitones, cents) {
    const baseFreq = 130.81; // C3
    const ratio = Math.pow(2, (semitones + cents / 100) / 12);
    const targetFreq = baseFreq * ratio;

    const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const midiTarget = Math.round(48 + semitones + cents / 100);
    const octave = Math.floor(midiTarget / 12) - 1;
    const noteIdx = ((midiTarget % 12) + 12) % 12;
    const noteStr = `${noteNames[noteIdx]}${octave}`;

    if (pitchedNoteName) pitchedNoteName.textContent = noteStr;
    if (pitchedNoteHz) pitchedNoteHz.textContent = `${targetFreq.toFixed(1)} Hz`;
  }

  if (pitchSlider) pitchSlider.addEventListener('input', updatePitch);
  if (centsSlider) centsSlider.addEventListener('input', updatePitch);

  if (pitchModeVarispeed && pitchModeGranular) {
    pitchModeVarispeed.addEventListener('click', () => {
      initAudio();
      pitchModeVarispeed.classList.add('active');
      pitchModeGranular.classList.remove('active');
      dsp.setPitchMode('varispeed');
    });
    pitchModeGranular.addEventListener('click', () => {
      initAudio();
      pitchModeGranular.classList.add('active');
      pitchModeVarispeed.classList.remove('active');
      dsp.setPitchMode('granular');
    });
  }

  // 2. EQ Controls
  const hpfToggle = document.getElementById('hpf-toggle-btn');
  const hpfSlider = document.getElementById('hpf-freq-slider');
  const hpfVal = document.getElementById('hpf-freq-val');

  const bassGainSlider = document.getElementById('bass-gain-slider');
  const bassGainVal = document.getElementById('bass-gain-val');
  const bassFreqSlider = document.getElementById('bass-freq-slider');
  const bassFreqVal = document.getElementById('bass-freq-val');

  const mudGainSlider = document.getElementById('mud-gain-slider');
  const mudGainVal = document.getElementById('mud-gain-val');
  const mudFreqSlider = document.getElementById('mud-freq-slider');
  const mudFreqVal = document.getElementById('mud-freq-val');

  const highGainSlider = document.getElementById('high-gain-slider');
  const highGainVal = document.getElementById('high-gain-val');

  function updateEQ() {
    initAudio();
    if (hpfSlider && hpfVal) {
      const hpfF = parseInt(hpfSlider.value, 10);
      hpfVal.textContent = `${hpfF} Hz`;
      dsp.setHPF(dsp.hpfEnabled, hpfF);
    }
    if (bassGainSlider && bassGainVal && bassFreqSlider && bassFreqVal) {
      const bGain = parseFloat(bassGainSlider.value);
      const bFreq = parseInt(bassFreqSlider.value, 10);
      bassGainVal.textContent = `+${bGain} dB`;
      bassFreqVal.textContent = `${bFreq} Hz`;
      dsp.setBassBoost(bGain, bFreq);
    }
    if (mudGainSlider && mudGainVal && mudFreqSlider && mudFreqVal) {
      const mGain = parseFloat(mudGainSlider.value);
      const mFreq = parseInt(mudFreqSlider.value, 10);
      mudGainVal.textContent = `${mGain} dB`;
      mudFreqVal.textContent = `${mFreq} Hz`;
      dsp.setMudCut(mGain, mFreq);
    }
    if (highGainSlider && highGainVal) {
      const hGain = parseFloat(highGainSlider.value);
      highGainVal.textContent = `${hGain > 0 ? '+' : ''}${hGain} dB`;
      dsp.setHighShelf(hGain);
    }
  }

  if (hpfToggle) {
    hpfToggle.addEventListener('click', () => {
      initAudio();
      const active = !dsp.hpfEnabled;
      dsp.setHPF(active, parseInt(hpfSlider.value, 10));
      hpfToggle.classList.toggle('active', active);
      hpfToggle.textContent = active ? 'HPF ON (20Hz Rumble Cut)' : 'HPF OFF';
    });
  }

  if (hpfSlider) hpfSlider.addEventListener('input', updateEQ);
  if (bassGainSlider) bassGainSlider.addEventListener('input', updateEQ);
  if (bassFreqSlider) bassFreqSlider.addEventListener('input', updateEQ);
  if (mudGainSlider) mudGainSlider.addEventListener('input', updateEQ);
  if (mudFreqSlider) mudFreqSlider.addEventListener('input', updateEQ);
  if (highGainSlider) highGainSlider.addEventListener('input', updateEQ);

  // 3. Saturation Controls
  const satDriveSlider = document.getElementById('sat-drive-slider');
  const satDriveVal = document.getElementById('sat-drive-val');
  const satMixSlider = document.getElementById('sat-mix-slider');
  const satMixVal = document.getElementById('sat-mix-val');
  const satTypeBtns = document.querySelectorAll('.sat-type-btn');

  function updateSaturation() {
    initAudio();
    const drive = parseInt(satDriveSlider.value, 10);
    const mix = parseInt(satMixSlider.value, 10) / 100;
    satDriveVal.textContent = `${drive}%`;
    satMixVal.textContent = `${Math.round(mix * 100)}%`;
    dsp.setSaturation(drive, dsp.saturationType, mix);
  }

  if (satDriveSlider) satDriveSlider.addEventListener('input', updateSaturation);
  if (satMixSlider) satMixSlider.addEventListener('input', updateSaturation);

  satTypeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      initAudio();
      satTypeBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const type = btn.getAttribute('data-type');
      dsp.saturationType = type;
      updateSaturation();
    });
  });

  // 4. Dynamics Compressor Controls
  const compThreshSlider = document.getElementById('comp-thresh-slider');
  const compThreshVal = document.getElementById('comp-thresh-val');
  const compRatioSlider = document.getElementById('comp-ratio-slider');
  const compRatioVal = document.getElementById('comp-ratio-val');
  const compAttackSlider = document.getElementById('comp-attack-slider');
  const compAttackVal = document.getElementById('comp-attack-val');

  function updateCompressor() {
    initAudio();
    const thresh = parseFloat(compThreshSlider.value);
    const ratio = parseFloat(compRatioSlider.value);
    const attackMs = parseFloat(compAttackSlider.value);
    compThreshVal.textContent = `${thresh} dB`;
    compRatioVal.textContent = `${ratio}:1`;
    compAttackVal.textContent = `${attackMs} ms`;
    dsp.setCompressor(thresh, ratio, attackMs / 1000, 0.100);
  }

  if (compThreshSlider) compThreshSlider.addEventListener('input', updateCompressor);
  if (compRatioSlider) compRatioSlider.addEventListener('input', updateCompressor);
  if (compAttackSlider) compAttackSlider.addEventListener('input', updateCompressor);

  // 5. Limiter & Loudness Maximizer
  const loudnessSlider = document.getElementById('loudness-drive-slider');
  const loudnessVal = document.getElementById('loudness-drive-val');
  const masterVolumeSlider = document.getElementById('master-volume-slider');
  const masterVolumeVal = document.getElementById('master-volume-val');

  function updateLoudness() {
    initAudio();
    const drive = parseFloat(loudnessSlider.value);
    loudnessVal.textContent = `+${drive} dB`;
    dsp.setLoudnessDrive(drive);
  }

  if (loudnessSlider) loudnessSlider.addEventListener('input', updateLoudness);

  if (masterVolumeSlider) {
    masterVolumeSlider.addEventListener('input', () => {
      initAudio();
      const val = parseFloat(masterVolumeSlider.value) / 100;
      masterVolumeVal.textContent = `${Math.round(val * 100)}%`;
      dsp.setMasterGain(val);
    });
  }

  // --- Preset Bank Selection ---
  const presetContainer = document.getElementById('presets-grid');
  if (presetContainer && window.STUDIO_PRESETS) {
    presetContainer.innerHTML = '';
    window.STUDIO_PRESETS.forEach(p => {
      const chip = document.createElement('button');
      chip.className = 'preset-chip-btn';
      chip.innerHTML = `
        <div class="preset-chip-title">${p.name}</div>
        <div class="preset-chip-desc">${p.description}</div>
      `;
      chip.addEventListener('click', () => {
        applyPreset(p);
        document.querySelectorAll('.preset-chip-btn').forEach(b => b.classList.remove('active'));
        chip.classList.add('active');
      });
      presetContainer.appendChild(chip);
    });
  }

  function applyPreset(preset) {
    initAudio();
    const s = preset.settings;

    // Pitch
    pitchSlider.value = s.pitchSemitones;
    centsSlider.value = s.pitchCents;
    updatePitch();

    // EQ
    hpfSlider.value = s.hpfFreq;
    bassGainSlider.value = s.bassBoostGain;
    bassFreqSlider.value = s.bassBoostFreq;
    mudGainSlider.value = s.mudCutGain;
    mudFreqSlider.value = s.mudCutFreq;
    highGainSlider.value = s.highShelfGain;
    updateEQ();

    // Saturation
    satDriveSlider.value = s.saturationDrive;
    satMixSlider.value = Math.round(s.saturationMix * 100);
    dsp.saturationType = s.saturationType;
    satTypeBtns.forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-type') === s.saturationType);
    });
    updateSaturation();

    // Compressor
    compThreshSlider.value = s.compThreshold;
    compRatioSlider.value = s.compRatio;
    compAttackSlider.value = Math.round(s.compAttack * 1000);
    updateCompressor();

    // Limiter
    loudnessSlider.value = s.loudnessDrive;
    updateLoudness();
    hideRenderCard();
  }

  // --- Master Rendering and Download Pipeline ---
  const renderHeaderBtn = document.getElementById('btn-render-action');
  const renderNowBtn = document.getElementById('btn-render-now');
  const rerenderBtn = document.getElementById('btn-rerender-settings');
  const renderProgressBox = document.getElementById('render-progress-box');
  const renderedOutputCard = document.getElementById('rendered-output-card');
  const renderedFilenameEl = document.getElementById('rendered-filename');
  const renderedDurationTag = document.getElementById('rendered-duration-tag');
  const renderedFilesizeTag = document.getElementById('rendered-filesize-tag');
  const renderedAudioPlayer = document.getElementById('rendered-audio-player');
  const downloadRenderedBtn = document.getElementById('btn-download-rendered-wav');
  const saveToast = document.getElementById('save-status-toast');

  function hideRenderCard() {
    if (renderedOutputCard) renderedOutputCard.classList.add('hidden');
    if (renderProgressBox) renderProgressBox.classList.add('hidden');
    if (saveToast) saveToast.classList.add('hidden');
  }

  async function startAudioRender() {
    initAudio();
    if (!dsp.currentBuffer) {
      alert('Please select or upload an audio file first.');
      return;
    }

    if (renderProgressBox) renderProgressBox.classList.remove('hidden');
    if (renderedOutputCard) renderedOutputCard.classList.add('hidden');
    if (renderNowBtn) renderNowBtn.disabled = true;
    if (renderHeaderBtn) renderHeaderBtn.disabled = true;

    try {
      const wavBlob = await dsp.exportToWav();
      lastRenderedBlob = wavBlob;

      if (lastRenderedUrl) {
        URL.revokeObjectURL(lastRenderedUrl);
      }
      lastRenderedUrl = URL.createObjectURL(wavBlob);

      const pitchRatio = (dsp.pitchMode === 'varispeed') ? Math.pow(2, (dsp.pitchSemitones + dsp.pitchCents / 100) / 12) : 1.0;
      const finalDuration = dsp.currentBuffer.duration / pitchRatio;
      const sizeMb = (wavBlob.size / (1024 * 1024)).toFixed(2);
      
      const cleanTitle = currentTrackTitle.replace(/[^a-zA-Z0-9_-]/g, '_');
      lastRenderedFilename = `deepbass_${cleanTitle}_${Math.abs(dsp.pitchSemitones)}st_${Date.now()}.wav`;

      // Update Rendered Card
      if (renderedFilenameEl) renderedFilenameEl.textContent = lastRenderedFilename;
      if (renderedDurationTag) renderedDurationTag.textContent = `⏱️ ${formatTime(finalDuration)}`;
      if (renderedFilesizeTag) renderedFilesizeTag.textContent = `📦 ${sizeMb} MB`;

      if (renderedAudioPlayer) {
        renderedAudioPlayer.src = lastRenderedUrl;
        renderedAudioPlayer.load();
      }

      if (renderProgressBox) renderProgressBox.classList.add('hidden');
      if (renderedOutputCard) renderedOutputCard.classList.remove('hidden');

      // Scroll smoothly to render card
      renderedOutputCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    } catch (err) {
      alert(`Render failed: ${err.message}`);
      if (renderProgressBox) renderProgressBox.classList.add('hidden');
    } finally {
      if (renderNowBtn) renderNowBtn.disabled = false;
      if (renderHeaderBtn) renderHeaderBtn.disabled = false;
    }
  }

  if (renderHeaderBtn) renderHeaderBtn.addEventListener('click', startAudioRender);
  if (renderNowBtn) renderNowBtn.addEventListener('click', startAudioRender);
  if (rerenderBtn) rerenderBtn.addEventListener('click', startAudioRender);

  // Trigger file download / save
  if (downloadRenderedBtn) {
    downloadRenderedBtn.addEventListener('click', async () => {
      if (!lastRenderedBlob) {
        await startAudioRender();
        if (!lastRenderedBlob) return;
      }

      // 1. Check if running inside native macOS Cocoa app
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeBridge) {
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64Data = reader.result.split(',')[1];
          window.webkit.messageHandlers.nativeBridge.postMessage({
            action: 'saveFileDialog',
            filename: lastRenderedFilename,
            base64: base64Data
          });
        };
        reader.readAsDataURL(lastRenderedBlob);
        return;
      }

      // 2. Standard Web Browser Download
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = lastRenderedUrl;
      a.download = lastRenderedFilename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
      }, 500);

      if (saveToast) {
        saveToast.classList.remove('hidden');
        saveToast.textContent = `✅ Download started: ${lastRenderedFilename} has been saved to your Downloads folder!`;
      }
    });
  }

  // Callback when macOS native app successfully saves the file
  window.onNativeSaveSuccess = function(savedPath) {
    if (saveToast) {
      saveToast.classList.remove('hidden');
      saveToast.textContent = `✅ File saved successfully to: ${savedPath}`;
    }
  };

  // Keyboard Shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'b' || e.key === 'B') {
      if (bypassBtn) bypassBtn.click();
    } else if (e.key === 'e' || e.key === 'E') {
      startAudioRender();
    }
  });
});
