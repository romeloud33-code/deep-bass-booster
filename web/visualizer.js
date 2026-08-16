/**
 * visualizer.js - DeepBass Studio Real-Time Visual Diagnostics
 * Renders 60 FPS FFT Spectrum with Sub-Bass / Bass / Mud Zone highlighting,
 * Mathematical Live Bode EQ Response Curve, Oscilloscope, and Dynamic VU Meters.
 */

class StudioVisualizer {
  constructor(dspEngine, spectrumCanvas, scopeCanvas, vuLeftBar, vuRightBar, grBar) {
    this.dsp = dspEngine;
    this.specCanvas = spectrumCanvas;
    this.scopeCanvas = scopeCanvas;
    this.vuLeftBar = vuLeftBar;
    this.vuRightBar = vuRightBar;
    this.grBar = grBar;

    this.specCtx = spectrumCanvas ? spectrumCanvas.getContext('2d') : null;
    this.scopeCtx = scopeCanvas ? scopeCanvas.getContext('2d') : null;

    this.fftSize = 2048;
    this.freqData = new Uint8Array(this.fftSize / 2);
    this.timeData = new Uint8Array(this.fftSize);

    this.peakLevels = new Float32Array(this.fftSize / 2);
    this.isRunning = false;
    this.animationFrameId = null;

    this._resizeCanvases();
    window.addEventListener('resize', () => this._resizeCanvases());
  }

  _resizeCanvases() {
    if (this.specCanvas) {
      const rect = this.specCanvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      this.specCanvas.width = rect.width * dpr;
      this.specCanvas.height = rect.height * dpr;
      if (this.specCtx) this.specCtx.scale(dpr, dpr);
    }
    if (this.scopeCanvas) {
      const rect = this.scopeCanvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      this.scopeCanvas.width = rect.width * dpr;
      this.scopeCanvas.height = rect.height * dpr;
      if (this.scopeCtx) this.scopeCtx.scale(dpr, dpr);
    }
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this._drawLoop();
  }

  stop() {
    this.isRunning = false;
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  _drawLoop() {
    if (!this.isRunning) return;
    this.drawSpectrum();
    this.drawOscilloscope();
    this.updateVUMeters();
    this.animationFrameId = requestAnimationFrame(() => this._drawLoop());
  }

  drawSpectrum() {
    if (!this.specCanvas || !this.specCtx) return;
    const ctx = this.specCtx;
    const width = this.specCanvas.offsetWidth;
    const height = this.specCanvas.offsetHeight;
    const analyser = this.dsp.isBypassed ? this.dsp.rawAnalyser : this.dsp.processedAnalyser;

    analyser.getByteFrequencyData(this.freqData);

    // Clear background
    ctx.fillStyle = '#080b11';
    ctx.fillRect(0, 0, width, height);

    // 1. Draw Frequency Zone Background Shades
    this._drawFrequencyZones(ctx, width, height);

    // 2. Draw Frequency Grid & Labels
    this._drawGrid(ctx, width, height);

    // 3. Draw FFT Spectrum Bars / Gradient Fill
    const sampleRate = this.dsp.ctx.sampleRate;
    const minFreq = 20;
    const maxFreq = 20000;
    const logMin = Math.log10(minFreq);
    const logMax = Math.log10(maxFreq);

    const grad = ctx.createLinearGradient(0, height, 0, 0);
    grad.addColorStop(0.0, 'rgba(0, 242, 254, 0.05)');
    grad.addColorStop(0.3, 'rgba(79, 70, 229, 0.45)');
    grad.addColorStop(0.7, 'rgba(168, 85, 247, 0.85)');
    grad.addColorStop(1.0, 'rgba(236, 72, 153, 0.95)');

    ctx.beginPath();
    ctx.moveTo(0, height);

    const binCount = this.freqData.length;
    let prevX = 0;

    for (let i = 1; i < binCount; i++) {
      const freq = (i * sampleRate) / (2 * binCount);
      if (freq < minFreq) continue;
      if (freq > maxFreq) break;

      const logFreq = Math.log10(freq);
      const x = ((logFreq - logMin) / (logMax - logMin)) * width;
      const val = this.freqData[i] / 255;
      const y = height - val * (height - 20) - 10;

      // Peak decay
      if (val > this.peakLevels[i]) {
        this.peakLevels[i] = val;
      } else {
        this.peakLevels[i] = Math.max(0, this.peakLevels[i] - 0.015);
      }

      ctx.lineTo(x, y);
      prevX = x;
    }

    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // FFT Stroke Line
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#00f2fe';
    ctx.stroke();

    // 4. Draw Live Bode EQ Curve
    this._drawBodeCurve(ctx, width, height, sampleRate, minFreq, maxFreq, logMin, logMax);
  }

  _drawFrequencyZones(ctx, width, height) {
    const minFreq = 20;
    const maxFreq = 20000;
    const logMin = Math.log10(minFreq);
    const logMax = Math.log10(maxFreq);

    const getX = (f) => ((Math.log10(f) - logMin) / (logMax - logMin)) * width;

    // Sub-Bass (20Hz - 60Hz) - Cyan Glow
    const x20 = getX(20);
    const x60 = getX(60);
    ctx.fillStyle = 'rgba(0, 242, 254, 0.07)';
    ctx.fillRect(x20, 0, x60 - x20, height);

    // Bass (60Hz - 250Hz) - Deep Purple Glow
    const x250 = getX(250);
    ctx.fillStyle = 'rgba(129, 140, 248, 0.05)';
    ctx.fillRect(x60, 0, x250 - x60, height);

    // Mud Zone (250Hz - 500Hz) - Amber / Red tint
    const x500 = getX(500);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.04)';
    ctx.fillRect(x250, 0, x500 - x250, height);
  }

  _drawGrid(ctx, width, height) {
    const minFreq = 20;
    const maxFreq = 20000;
    const logMin = Math.log10(minFreq);
    const logMax = Math.log10(maxFreq);
    const getX = (f) => ((Math.log10(f) - logMin) / (logMax - logMin)) * width;

    const markers = [
      { f: 20, l: '20 Hz (Sub)' },
      { f: 60, l: '60 Hz' },
      { f: 100, l: '100 Hz' },
      { f: 200, l: '200 Hz' },
      { f: 400, l: '400 Hz (Mud)' },
      { f: 1000, l: '1 kHz' },
      { f: 5000, l: '5 kHz' },
      { f: 10000, l: '10 kHz' },
      { f: 20000, l: '20 kHz' }
    ];

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 1;
    ctx.font = '10px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';

    for (const m of markers) {
      const x = getX(m.f);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();

      ctx.fillText(m.l, x + 4, height - 8);
    }

    // Zone Headers at top
    ctx.font = 'bold 9px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('SUB-BASS (20-60Hz)', getX(22), 14);
    ctx.fillStyle = '#a78bfa';
    ctx.fillText('BASS / BODY (60-250Hz)', getX(65), 14);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('MUD (400Hz)', getX(260), 14);
  }

  _drawBodeCurve(ctx, width, height, sampleRate, minFreq, maxFreq, logMin, logMax) {
    // Generate frequency array for filter response calculation
    const numPoints = 256;
    const freqArray = new Float32Array(numPoints);
    for (let i = 0; i < numPoints; i++) {
      const logF = logMin + (i / (numPoints - 1)) * (logMax - logMin);
      freqArray[i] = Math.pow(10, logF);
    }

    // Allocate magnitude and phase response arrays
    const magHPF = new Float32Array(numPoints);
    const phaseHPF = new Float32Array(numPoints);
    const magBass = new Float32Array(numPoints);
    const phaseBass = new Float32Array(numPoints);
    const magMud = new Float32Array(numPoints);
    const phaseMud = new Float32Array(numPoints);
    const magHigh = new Float32Array(numPoints);
    const phaseHigh = new Float32Array(numPoints);

    this.dsp.hpfFilter.getFrequencyResponse(freqArray, magHPF, phaseHPF);
    this.dsp.bassBoostFilter.getFrequencyResponse(freqArray, magBass, phaseBass);
    this.dsp.mudCutFilter.getFrequencyResponse(freqArray, magMud, phaseMud);
    this.dsp.highShelfFilter.getFrequencyResponse(freqArray, magHigh, phaseHigh);

    ctx.beginPath();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#f43f5e'; // Bright Coral / Neon Rose EQ curve

    const midY = height / 2; // 0 dB line
    const dbScale = (height * 0.4) / 24; // 24 dB range map

    for (let i = 0; i < numPoints; i++) {
      const f = freqArray[i];
      const logFreq = Math.log10(f);
      const x = ((logFreq - logMin) / (logMax - logMin)) * width;

      // Combined linear gain product
      const totalMag = magHPF[i] * magBass[i] * magMud[i] * magHigh[i];
      const totalDb = 20 * Math.log10(Math.max(0.0001, totalMag));
      const y = midY - totalDb * dbScale;

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    // 0 dB dashed reference line
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.moveTo(0, midY);
    ctx.lineTo(width, midY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.fillText('0 dB EQ', width - 45, midY - 4);
  }

  drawOscilloscope() {
    if (!this.scopeCanvas || !this.scopeCtx) return;
    const ctx = this.scopeCtx;
    const width = this.scopeCanvas.offsetWidth;
    const height = this.scopeCanvas.offsetHeight;
    const analyser = this.dsp.isBypassed ? this.dsp.rawAnalyser : this.dsp.processedAnalyser;

    analyser.getByteTimeDomainData(this.timeData);

    ctx.fillStyle = '#06080d';
    ctx.fillRect(0, 0, width, height);

    // Center baseline
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();

    // Draw waveform
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#22d3ee'; // Neon Cyan Waveform
    ctx.beginPath();

    const sliceWidth = width / this.timeData.length;
    let x = 0;

    for (let i = 0; i < this.timeData.length; i++) {
      const v = this.timeData[i] / 128.0;
      const y = (v * height) / 2;

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
      x += sliceWidth;
    }

    ctx.lineTo(width, height / 2);
    ctx.stroke();
  }

  updateVUMeters() {
    const analyser = this.dsp.isBypassed ? this.dsp.rawAnalyser : this.dsp.processedAnalyser;
    analyser.getByteTimeDomainData(this.timeData);

    let sum = 0;
    let peak = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      const val = (this.timeData[i] - 128) / 128.0;
      const absVal = Math.abs(val);
      if (absVal > peak) peak = absVal;
      sum += val * val;
    }

    const rms = Math.sqrt(sum / this.timeData.length);
    const peakPct = Math.min(100, Math.round(peak * 100));
    const rmsPct = Math.min(100, Math.round(rms * 140));

    if (this.vuLeftBar) {
      this.vuLeftBar.style.height = `${peakPct}%`;
      if (peak >= 0.98) {
        this.vuLeftBar.classList.add('clip');
      } else {
        this.vuLeftBar.classList.remove('clip');
      }
    }

    if (this.vuRightBar) {
      this.vuRightBar.style.height = `${rmsPct}%`;
    }

    // Dynamic Gain Reduction Meter
    if (this.grBar) {
      const grDb = Math.abs(this.dsp.getGainReduction());
      const grPct = Math.min(100, (grDb / 18) * 100);
      this.grBar.style.width = `${grPct}%`;
      const grText = document.getElementById('gr-value-display');
      if (grText) {
        grText.textContent = `-${grDb.toFixed(1)} dB`;
      }
    }
  }
}

if (typeof window !== 'undefined') {
  window.StudioVisualizer = StudioVisualizer;
}
