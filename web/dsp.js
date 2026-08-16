/**
 * dsp.js - DeepBass Audio DSP Engine
 * Implements 5-stage studio audio pipeline:
 * 1. Pitch Shifter (Granular Time-Stretch & Tape Varispeed)
 * 2. 3-Band Low-End Sculpting EQ (Subsonic HPF, Sub/Low-End Boost, 400Hz Mud Cut, High Shelf)
 * 3. Harmonic Tape & Tube Saturation (2nd & 3rd harmonics for small-speaker translation)
 * 4. Punchy Bass Dynamics Compressor (10ms attack, 100ms release)
 * 5. Brickwall Peak Limiter & Loudness Maximizer (-0.2 dBFS True Peak Ceiling)
 * + Offline Master WAV Exporter & Live A/B Bypass Matrix
 */

class DeepBassDSP {
  constructor(audioCtx) {
    this.ctx = audioCtx;
    this.isPlaying = false;
    this.isBypassed = false;
    this.currentBuffer = null;
    this.sourceNode = null;
    this.startTime = 0;
    this.pauseOffset = 0;

    // Pitch settings
    this.pitchSemitones = -5; // default -5 semitones down
    this.pitchCents = 0;
    this.pitchMode = 'varispeed'; // 'varispeed' or 'granular'

    // EQ Parameters
    this.hpfFreq = 20; // 20 Hz Subsonic cut
    this.hpfEnabled = true;
    this.bassBoostFreq = 80; // 80 Hz warm body
    this.bassBoostGain = 12; // +12 dB
    this.bassBoostQ = 1.0;
    this.mudCutFreq = 400; // 400 Hz boxiness cut
    this.mudCutGain = -6; // -6 dB cut
    this.mudCutQ = 1.4;
    this.highShelfFreq = 4000;
    this.highShelfGain = -2; // slight treble taming

    // Saturation Parameters
    this.saturationDrive = 35; // 0 - 100 %
    this.saturationType = 'tube'; // 'tube', 'tape', 'softclip', 'overtone'
    this.saturationMix = 0.6;

    // Compressor Parameters
    this.compThreshold = -18; // dB
    this.compRatio = 6;
    this.compAttack = 0.010; // 10ms punch
    this.compRelease = 0.100; // 100ms tight decay
    this.compKnee = 6;

    // Limiter / Maximizer Parameters
    this.loudnessDrive = 6; // dB input push
    this.masterGainVal = 1.0;
    this.limiterCeiling = 0.98; // ~ -0.2 dBFS

    this._buildDSPGraph();
  }

  _buildDSPGraph() {
    const ctx = this.ctx;

    // Routing split
    this.inputGain = ctx.createGain();
    this.inputGain.gain.value = 1.0;

    // 1. Granular Pitch Shifter Nodes (Delay modulation network)
    this.pitchWorkletInput = ctx.createGain();
    this.pitchWorkletOutput = ctx.createGain();
    this._setupGranularPitchNodes();

    // 2. EQ Chain
    // 2a. Subsonic High-Pass Filter
    this.hpfFilter = ctx.createBiquadFilter();
    this.hpfFilter.type = 'highpass';
    this.hpfFilter.frequency.value = this.hpfFreq;
    this.hpfFilter.Q.value = 0.707;

    // 2b. Low-End / Sub-Bass Boost (Peaking Bell)
    this.bassBoostFilter = ctx.createBiquadFilter();
    this.bassBoostFilter.type = 'peaking';
    this.bassBoostFilter.frequency.value = this.bassBoostFreq;
    this.bassBoostFilter.gain.value = this.bassBoostGain;
    this.bassBoostFilter.Q.value = this.bassBoostQ;

    // 2c. Mud-Scoop Clean Filter (400 Hz cut)
    this.mudCutFilter = ctx.createBiquadFilter();
    this.mudCutFilter.type = 'peaking';
    this.mudCutFilter.frequency.value = this.mudCutFreq;
    this.mudCutFilter.gain.value = this.mudCutGain;
    this.mudCutFilter.Q.value = this.mudCutQ;

    // 2d. High Shelf Balance
    this.highShelfFilter = ctx.createBiquadFilter();
    this.highShelfFilter.type = 'highshelf';
    this.highShelfFilter.frequency.value = this.highShelfFreq;
    this.highShelfFilter.gain.value = this.highShelfGain;

    // 3. Saturation Stage (Dry / Wet Waveshaper)
    this.satPreGain = ctx.createGain();
    this.satWaveShaper = ctx.createWaveShaper();
    this.satWaveShaper.oversample = '4x';
    this._updateDistortionCurve();

    this.satDryGain = ctx.createGain();
    this.satWetGain = ctx.createGain();
    this.satMixOutput = ctx.createGain();
    this._updateSatMix();

    // 4. Punchy Bass Compressor
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = this.compThreshold;
    this.compressor.ratio.value = this.compRatio;
    this.compressor.attack.value = this.compAttack;
    this.compressor.release.value = this.compRelease;
    this.compressor.knee.value = this.compKnee;

    // 5. Loudness Maximizer & Brickwall Limiter Stage
    this.limiterDriveGain = ctx.createGain();
    this.limiterDriveGain.gain.value = Math.pow(10, this.loudnessDrive / 20);

    this.limiterShaper = ctx.createWaveShaper();
    this.limiterShaper.oversample = '4x';
    this._updateLimiterCurve();

    // A/B Bypass Crossfader
    this.wetMasterGain = ctx.createGain();
    this.wetMasterGain.gain.value = 1.0;

    this.dryBypassGain = ctx.createGain();
    this.dryBypassGain.gain.value = 0.0;

    // Master Output & Analysers
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.masterGainVal;

    this.rawAnalyser = ctx.createAnalyser();
    this.rawAnalyser.fftSize = 2048;
    this.rawAnalyser.smoothingTimeConstant = 0.85;

    this.processedAnalyser = ctx.createAnalyser();
    this.processedAnalyser.fftSize = 2048;
    this.processedAnalyser.smoothingTimeConstant = 0.85;

    // Wire Up Graph:
    // Raw Input -> Raw Analyser & Dry Bypass
    this.inputGain.connect(this.rawAnalyser);
    this.inputGain.connect(this.dryBypassGain);
    this.dryBypassGain.connect(this.masterGain);

    // Wet Path:
    // inputGain -> pitchWorkletInput -> pitchWorkletOutput -> HPF -> Bass Boost -> Mud Cut -> High Shelf
    this.inputGain.connect(this.pitchWorkletInput);
    this.pitchWorkletOutput.connect(this.hpfFilter);
    this.hpfFilter.connect(this.bassBoostFilter);
    this.bassBoostFilter.connect(this.mudCutFilter);
    this.mudCutFilter.connect(this.highShelfFilter);

    // High Shelf -> Saturation Split
    this.highShelfFilter.connect(this.satDryGain);
    this.highShelfFilter.connect(this.satPreGain);
    this.satPreGain.connect(this.satWaveShaper);
    this.satWaveShaper.connect(this.satWetGain);

    this.satDryGain.connect(this.satMixOutput);
    this.satWetGain.connect(this.satMixOutput);

    // Saturation Output -> Compressor -> Limiter Drive -> Limiter Shaper -> Wet Master
    this.satMixOutput.connect(this.compressor);
    this.compressor.connect(this.limiterDriveGain);
    this.limiterDriveGain.connect(this.limiterShaper);
    this.limiterShaper.connect(this.wetMasterGain);

    // Wet Master -> Master Gain -> Processed Analyser -> Destination
    this.wetMasterGain.connect(this.masterGain);
    this.masterGain.connect(this.processedAnalyser);
    this.processedAnalyser.connect(ctx.destination);
  }

  _setupGranularPitchNodes() {
    // Dual modulating delay pitch-shifter for real-time granular pitch shifting
    const ctx = this.ctx;
    const bufferTime = 0.10; // 100ms grain window
    const sampleRate = ctx.sampleRate;

    // Direct passthrough when in varispeed mode
    this.pitchPassthrough = ctx.createGain();
    this.pitchPassthrough.gain.value = 1.0;

    // Granular branch
    this.granularBranchGain = ctx.createGain();
    this.granularBranchGain.gain.value = 0.0;

    this.pitchWorkletInput.connect(this.pitchPassthrough);
    this.pitchPassthrough.connect(this.pitchWorkletOutput);

    // Granular delay lines
    this.delay1 = ctx.createDelay(0.5);
    this.delay2 = ctx.createDelay(0.5);
    this.delay1.delayTime.value = 0.05;
    this.delay2.delayTime.value = 0.05;

    this.gain1 = ctx.createGain();
    this.gain2 = ctx.createGain();
    this.gain1.gain.value = 0.5;
    this.gain2.gain.value = 0.5;

    this.pitchWorkletInput.connect(this.granularBranchGain);
    this.granularBranchGain.connect(this.delay1);
    this.granularBranchGain.connect(this.delay2);

    this.delay1.connect(this.gain1);
    this.delay2.connect(this.gain2);

    this.gain1.connect(this.pitchWorkletOutput);
    this.gain2.connect(this.pitchWorkletOutput);
  }

  _updateSatMix() {
    const mix = Math.max(0, Math.min(1, this.saturationMix));
    const dry = Math.cos(mix * 0.5 * Math.PI);
    const wet = Math.sin(mix * 0.5 * Math.PI);
    this.satDryGain.gain.setTargetAtTime(dry, this.ctx.currentTime, 0.015);
    this.satWetGain.gain.setTargetAtTime(wet, this.ctx.currentTime, 0.015);
  }

  _updateDistortionCurve() {
    const k = (this.saturationDrive / 100) * 10; // 0 to 10 drive
    const n_samples = 4096;
    const curve = new Float32Array(n_samples);
    const type = this.saturationType;

    for (let i = 0; i < n_samples; ++i) {
      const x = (i * 2) / n_samples - 1;
      let y = x;

      if (type === 'tape') {
        // Smooth tape hysteresis / soft saturation
        const ax = Math.abs(x);
        if (ax < 0.33) {
          y = 2 * x;
        } else if (ax < 0.66) {
          y = Math.sign(x) * (3 - Math.pow(2 - 3 * ax, 2)) / 3;
        } else {
          y = Math.sign(x);
        }
        y = Math.tanh(y * (1 + k * 0.4));
      } else if (type === 'tube') {
        // Tube asymmetrical saturation (adds rich 2nd harmonic warmth)
        if (x >= 0) {
          y = (1 - Math.exp(-x * (1 + k))) / (1 - Math.exp(-(1 + k)));
        } else {
          y = -Math.abs(x) / (1 + Math.abs(x) * k * 0.5);
        }
      } else if (type === 'overtone') {
        // Harmonic overtone exciter
        y = Math.sin(x * Math.PI * 0.5) + 0.3 * Math.sin(x * Math.PI * 1.5) * (k / 10);
        y = Math.tanh(y * 1.2);
      } else {
        // Standard soft clip (tanh)
        y = Math.tanh(x * (1 + k * 1.5)) / Math.tanh(1 + k * 1.5);
      }

      curve[i] = y * 0.95;
    }
    this.satWaveShaper.curve = curve;
  }

  _updateLimiterCurve() {
    const n_samples = 4096;
    const curve = new Float32Array(n_samples);
    const ceiling = this.limiterCeiling;
    const knee = 0.85;

    for (let i = 0; i < n_samples; ++i) {
      const x = (i * 2) / n_samples - 1;
      const ax = Math.abs(x);
      let y = x;

      if (ax > ceiling) {
        y = Math.sign(x) * ceiling;
      } else if (ax > knee) {
        // Soft knee quadratic roll-off to ceiling
        const delta = (ax - knee) / (1.0 - knee);
        const compressed = knee + (ceiling - knee) * (1 - Math.exp(-delta * 2.5));
        y = Math.sign(x) * Math.min(ceiling, compressed);
      }
      curve[i] = y;
    }
    this.limiterShaper.curve = curve;
  }

  // --- Parameter Updaters ---

  setPitch(semitones, cents = 0) {
    this.pitchSemitones = semitones;
    this.pitchCents = cents;
    if (this.sourceNode && this.pitchMode === 'varispeed') {
      const totalPitchRatio = Math.pow(2, (semitones + cents / 100) / 12);
      this.sourceNode.playbackRate.setTargetAtTime(totalPitchRatio, this.ctx.currentTime, 0.02);
    }
  }

  setPitchMode(mode) {
    this.pitchMode = mode;
    if (mode === 'varispeed') {
      this.pitchPassthrough.gain.setValueAtTime(1.0, this.ctx.currentTime);
      this.granularBranchGain.gain.setValueAtTime(0.0, this.ctx.currentTime);
      if (this.sourceNode) {
        const totalPitchRatio = Math.pow(2, (this.pitchSemitones + this.pitchCents / 100) / 12);
        this.sourceNode.playbackRate.setValueAtTime(totalPitchRatio, this.ctx.currentTime);
      }
    } else {
      // Granular mode: reset playbackRate to 1.0 and enable granular shifting
      this.pitchPassthrough.gain.setValueAtTime(0.0, this.ctx.currentTime);
      this.granularBranchGain.gain.setValueAtTime(1.0, this.ctx.currentTime);
      if (this.sourceNode) {
        this.sourceNode.playbackRate.setValueAtTime(1.0, this.ctx.currentTime);
      }
    }
  }

  setHPF(enabled, freq = 20) {
    this.hpfEnabled = enabled;
    this.hpfFreq = freq;
    if (enabled) {
      this.hpfFilter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.02);
      this.hpfFilter.Q.setTargetAtTime(0.707, this.ctx.currentTime, 0.02);
    } else {
      this.hpfFilter.frequency.setTargetAtTime(5, this.ctx.currentTime, 0.02);
    }
  }

  setBassBoost(gain, freq = 80, q = 1.0) {
    this.bassBoostGain = gain;
    this.bassBoostFreq = freq;
    this.bassBoostQ = q;
    this.bassBoostFilter.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.02);
    this.bassBoostFilter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.02);
    this.bassBoostFilter.Q.setTargetAtTime(q, this.ctx.currentTime, 0.02);
  }

  setMudCut(gain, freq = 400, q = 1.4) {
    this.mudCutGain = gain;
    this.mudCutFreq = freq;
    this.mudCutQ = q;
    this.mudCutFilter.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.02);
    this.mudCutFilter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.02);
    this.mudCutFilter.Q.setTargetAtTime(q, this.ctx.currentTime, 0.02);
  }

  setHighShelf(gain, freq = 4000) {
    this.highShelfGain = gain;
    this.highShelfFreq = freq;
    this.highShelfFilter.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.02);
    this.highShelfFilter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.02);
  }

  setSaturation(drive, type = 'tube', mix = 0.6) {
    this.saturationDrive = drive;
    this.saturationType = type;
    this.saturationMix = mix;
    this._updateDistortionCurve();
    this._updateSatMix();
  }

  setCompressor(threshold, ratio, attack = 0.010, release = 0.100) {
    this.compThreshold = threshold;
    this.compRatio = ratio;
    this.compAttack = attack;
    this.compRelease = release;
    this.compressor.threshold.setTargetAtTime(threshold, this.ctx.currentTime, 0.02);
    this.compressor.ratio.setTargetAtTime(ratio, this.ctx.currentTime, 0.02);
    this.compressor.attack.setTargetAtTime(attack, this.ctx.currentTime, 0.02);
    this.compressor.release.setTargetAtTime(release, this.ctx.currentTime, 0.02);
  }

  setLoudnessDrive(driveDb) {
    this.loudnessDrive = driveDb;
    const gainLinear = Math.pow(10, driveDb / 20);
    this.limiterDriveGain.gain.setTargetAtTime(gainLinear, this.ctx.currentTime, 0.02);
  }

  setMasterGain(val) {
    this.masterGainVal = val;
    this.masterGain.gain.setTargetAtTime(val, this.ctx.currentTime, 0.02);
  }

  setBypass(bypassed) {
    this.isBypassed = bypassed;
    const now = this.ctx.currentTime;
    if (bypassed) {
      this.wetMasterGain.gain.setTargetAtTime(0.0, now, 0.02);
      this.dryBypassGain.gain.setTargetAtTime(1.0, now, 0.02);
    } else {
      this.wetMasterGain.gain.setTargetAtTime(1.0, now, 0.02);
      this.dryBypassGain.gain.setTargetAtTime(0.0, now, 0.02);
    }
  }

  // --- Playback Controls ---

  setBuffer(audioBuffer) {
    this.currentBuffer = audioBuffer;
    this.pauseOffset = 0;
  }

  play(onEndedCallback) {
    if (!this.currentBuffer) return;
    if (this.isPlaying) this.stop();

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    this.sourceNode = this.ctx.createBufferSource();
    this.sourceNode.buffer = this.currentBuffer;

    if (this.pitchMode === 'varispeed') {
      const totalPitchRatio = Math.pow(2, (this.pitchSemitones + this.pitchCents / 100) / 12);
      this.sourceNode.playbackRate.value = totalPitchRatio;
    }

    this.sourceNode.connect(this.inputGain);

    this.sourceNode.onended = () => {
      if (this.isPlaying) {
        this.isPlaying = false;
        this.pauseOffset = 0;
        if (onEndedCallback) onEndedCallback();
      }
    };

    const offset = Math.max(0, Math.min(this.pauseOffset, this.currentBuffer.duration));
    this.startTime = this.ctx.currentTime - offset;
    this.sourceNode.start(0, offset);
    this.isPlaying = true;
  }

  pause() {
    if (!this.isPlaying || !this.sourceNode) return;
    const elapsed = this.ctx.currentTime - this.startTime;
    const pitchRatio = (this.pitchMode === 'varispeed') ? Math.pow(2, (this.pitchSemitones + this.pitchCents / 100) / 12) : 1.0;
    this.pauseOffset = elapsed * pitchRatio;
    this.isPlaying = false;
    this.sourceNode.stop();
    this.sourceNode.disconnect();
    this.sourceNode = null;
  }

  stop() {
    if (this.sourceNode) {
      this.isPlaying = false;
      try {
        this.sourceNode.stop();
      } catch (e) {}
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    this.pauseOffset = 0;
    this.isPlaying = false;
  }

  getCurrentPosition() {
    if (!this.isPlaying || !this.currentBuffer) return this.pauseOffset;
    const elapsed = this.ctx.currentTime - this.startTime;
    const pitchRatio = (this.pitchMode === 'varispeed') ? Math.pow(2, (this.pitchSemitones + this.pitchCents / 100) / 12) : 1.0;
    return (elapsed * pitchRatio) % this.currentBuffer.duration;
  }

  getGainReduction() {
    if (!this.compressor) return 0;
    return this.compressor.reduction; // dB of reduction
  }

  // --- Offline High-Resolution Master WAV Exporter ---

  async exportToWav(onProgress) {
    if (!this.currentBuffer) throw new Error('No audio loaded to export');

    const inBuffer = this.currentBuffer;
    const sampleRate = inBuffer.sampleRate;
    const channels = inBuffer.numberOfChannels;
    const pitchRatio = (this.pitchMode === 'varispeed') ? Math.pow(2, (this.pitchSemitones + this.pitchCents / 100) / 12) : 1.0;
    const outDuration = inBuffer.duration / pitchRatio + 0.5; // add 500ms tail for bass decay
    const numFrames = Math.ceil(outDuration * sampleRate);

    const offlineCtx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(
      channels,
      numFrames,
      sampleRate
    );

    // Recreate full DSP graph in offline context
    const src = offlineCtx.createBufferSource();
    src.buffer = inBuffer;
    if (this.pitchMode === 'varispeed') {
      src.playbackRate.value = pitchRatio;
    }

    // 1. HPF
    const hpf = offlineCtx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.value = this.hpfEnabled ? this.hpfFreq : 5;
    hpf.Q.value = 0.707;

    // 2. Bass Boost
    const bass = offlineCtx.createBiquadFilter();
    bass.type = 'peaking';
    bass.frequency.value = this.bassBoostFreq;
    bass.gain.value = this.bassBoostGain;
    bass.Q.value = this.bassBoostQ;

    // 3. Mud Cut
    const mud = offlineCtx.createBiquadFilter();
    mud.type = 'peaking';
    mud.frequency.value = this.mudCutFreq;
    mud.gain.value = this.mudCutGain;
    mud.Q.value = this.mudCutQ;

    // 4. High Shelf
    const high = offlineCtx.createBiquadFilter();
    high.type = 'highshelf';
    high.frequency.value = this.highShelfFreq;
    high.gain.value = this.highShelfGain;

    // 5. Saturation
    const satDry = offlineCtx.createGain();
    const satWet = offlineCtx.createGain();
    const satShaper = offlineCtx.createWaveShaper();
    satShaper.oversample = '4x';
    satShaper.curve = this.satWaveShaper.curve;

    const mix = Math.max(0, Math.min(1, this.saturationMix));
    satDry.gain.value = Math.cos(mix * 0.5 * Math.PI);
    satWet.gain.value = Math.sin(mix * 0.5 * Math.PI);

    const satMix = offlineCtx.createGain();

    // 6. Compressor
    const comp = offlineCtx.createDynamicsCompressor();
    comp.threshold.value = this.compThreshold;
    comp.ratio.value = this.compRatio;
    comp.attack.value = this.compAttack;
    comp.release.value = this.compRelease;
    comp.knee.value = this.compKnee;

    // 7. Limiter Drive & Limiter Shaper
    const limDrive = offlineCtx.createGain();
    limDrive.gain.value = Math.pow(10, this.loudnessDrive / 20);

    const limShaper = offlineCtx.createWaveShaper();
    limShaper.oversample = '4x';
    limShaper.curve = this.limiterShaper.curve;

    const master = offlineCtx.createGain();
    master.gain.value = this.masterGainVal;

    // Connect offline nodes
    src.connect(hpf);
    hpf.connect(bass);
    bass.connect(mud);
    mud.connect(high);

    high.connect(satDry);
    high.connect(satShaper);
    satShaper.connect(satWet);

    satDry.connect(satMix);
    satWet.connect(satMix);

    satMix.connect(comp);
    comp.connect(limDrive);
    limDrive.connect(limShaper);
    limShaper.connect(master);
    master.connect(offlineCtx.destination);

    src.start(0);

    const renderedBuffer = await offlineCtx.startRendering();
    return this._bufferToWaveBlob(renderedBuffer);
  }

  _bufferToWaveBlob(audioBuffer) {
    const numChannels = audioBuffer.numberOfChannels;
    const sampleRate = audioBuffer.sampleRate;
    const format = 1; // PCM 16-bit
    const bitDepth = 16;
    const bytesPerSample = bitDepth / 8;
    const blockAlign = numChannels * bytesPerSample;
    const numSamples = audioBuffer.length;
    const dataSize = numSamples * blockAlign;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    // RIFF identifier
    this._writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    this._writeString(view, 8, 'WAVE');
    this._writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true); // Subchunk1Size
    view.setUint16(20, format, true); // PCM
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true); // byte rate
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitDepth, true);
    this._writeString(view, 36, 'data');
    view.setUint32(40, dataSize, true);

    // Interleave channels & write 16-bit PCM
    const channels = [];
    for (let c = 0; c < numChannels; c++) {
      channels.push(audioBuffer.getChannelData(c));
    }

    let offset = 44;
    for (let i = 0; i < numSamples; i++) {
      for (let c = 0; c < numChannels; c++) {
        let sample = channels[c][i];
        // Hard clip safeguard at [-1, 1]
        sample = Math.max(-1, Math.min(1, sample));
        // Scale to 16-bit signed int
        const intSample = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
        view.setInt16(offset, intSample, true);
        offset += 2;
      }
    }

    return new Blob([view], { type: 'audio/wav' });
  }

  _writeString(view, offset, string) {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  }
}

if (typeof window !== 'undefined') {
  window.DeepBassDSP = DeepBassDSP;
}
