/**
 * generator.js - DeepBass Studio Synthetic Audio Generators
 * Generates rich, authentic audio samples in real time using Web Audio API synthesis
 * for instant testing without needing external audio files.
 */

class AudioSampleGenerator {
  constructor(audioContext) {
    this.ctx = audioContext;
  }

  /**
   * Generates a heavy 808 Sub Kick Drum
   * (Pitch sweep from 150 Hz down to 42 Hz with exponential decay and subtle saturation)
   */
  create808Kick(duration = 2.0) {
    const sampleRate = this.ctx.sampleRate;
    const numFrames = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(2, numFrames, sampleRate);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);

    for (let i = 0; i < numFrames; i++) {
      const t = i / sampleRate;
      
      // Pitch drop: starts high (160 Hz) and dives rapidly to 42 Hz (F1/E1 sub)
      const pitchDecay = Math.exp(-t * 18.0);
      const freq = 42 + 118 * pitchDecay;
      const phase = 2 * Math.PI * (42 * t - (118 / 18.0) * Math.exp(-18.0 * t));

      // Amplitude envelope: instant attack, long sub decay
      const amp = Math.exp(-t * 2.2);

      // Add click transient for first 8ms
      const click = (t < 0.008) ? (Math.random() * 2 - 1) * (1.0 - t / 0.008) * 0.4 : 0;

      // Pure sub-bass sine wave with mild 2nd harmonic
      let sample = Math.sin(phase) * 0.85 + Math.sin(phase * 2) * 0.15;
      
      // Soft saturation
      sample = Math.tanh(sample * 1.3) * amp + click;

      left[i] = sample * 0.85;
      right[i] = sample * 0.85;
    }
    return buffer;
  }

  /**
   * Generates a punchy acoustic kick drum (punchy transient + 60Hz body)
   */
  createAcousticKick(duration = 1.2) {
    const sampleRate = this.ctx.sampleRate;
    const numFrames = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(2, numFrames, sampleRate);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);

    for (let i = 0; i < numFrames; i++) {
      const t = i / sampleRate;
      
      // Fast pitch dive: 220 Hz down to 55 Hz in 40ms
      const freq = 55 + 165 * Math.exp(-t * 35.0);
      const phase = 2 * Math.PI * (55 * t - (165 / 35.0) * Math.exp(-35.0 * t));

      // Body amplitude envelope (tight punch, decays faster than 808)
      const amp = Math.exp(-t * 5.5);

      // Beater click / transient slap
      const click = (t < 0.015) ? (Math.sin(2 * Math.PI * 1800 * t) + (Math.random() * 2 - 1) * 0.5) * (1 - t / 0.015) * 0.5 : 0;

      // Shell resonance (sub fundamental + 2nd overtone)
      let sample = (Math.sin(phase) * 0.75 + Math.sin(phase * 2) * 0.25) * amp + click;
      sample = Math.tanh(sample * 1.4);

      left[i] = sample * 0.8;
      right[i] = sample * 0.8;
    }
    return buffer;
  }

  /**
   * Generates a groovy repeating Bassline loop (Funk / Reese Bass at 110 BPM)
   */
  createBasslineLoop(duration = 4.36) { // ~2 bars at 110 BPM
    const sampleRate = this.ctx.sampleRate;
    const numFrames = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(2, numFrames, sampleRate);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);

    // Notes: E1 (41.2 Hz), G1 (49.0 Hz), A1 (55.0 Hz), D2 (73.4 Hz), E2 (82.4 Hz)
    const notes = [
      { note: 41.2, start: 0.0, dur: 0.5 },
      { note: 41.2, start: 0.55, dur: 0.4 },
      { note: 49.0, start: 1.09, dur: 0.45 },
      { note: 55.0, start: 1.63, dur: 0.5 },
      { note: 41.2, start: 2.18, dur: 0.5 },
      { note: 73.4, start: 2.72, dur: 0.35 },
      { note: 82.4, start: 3.10, dur: 0.35 },
      { note: 55.0, start: 3.50, dur: 0.7 }
    ];

    for (let i = 0; i < numFrames; i++) {
      const t = i / sampleRate;
      let totalL = 0;
      let totalR = 0;

      for (const n of notes) {
        if (t >= n.start && t < n.start + n.dur + 0.15) {
          const nt = t - n.start;
          const amp = nt < 0.02 ? (nt / 0.02) : Math.exp(-(nt - 0.02) * 3.5);
          
          // Sawtooth + Sub-triangle with slight stereo chorus detune
          const f = n.note;
          const s1 = Math.sin(2 * Math.PI * f * nt) * 0.5;
          const s2 = Math.sin(2 * Math.PI * (f * 1.003) * nt + 0.3) * 0.3;
          const sub = Math.sin(2 * Math.PI * (f / 2) * nt) * 0.4;
          const harmonic = Math.sin(2 * Math.PI * (f * 3) * nt) * 0.15;

          const raw = (s1 + s2 + sub + harmonic) * amp;
          const driven = Math.tanh(raw * 1.5);
          totalL += driven * 0.45;
          totalR += driven * 0.45;
        }
      }

      left[i] = Math.max(-0.95, Math.min(0.95, totalL));
      right[i] = Math.max(-0.95, Math.min(0.95, totalR));
    }
    return buffer;
  }

  /**
   * Generates synthetic speech narration / vocal phrase for deep-voice tuning
   * ("In a world of deep low frequency sound")
   */
  createVocalNarration(duration = 3.5) {
    const sampleRate = this.ctx.sampleRate;
    const numFrames = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(2, numFrames, sampleRate);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);

    // Formant frequencies for vowels: F1, F2, F3
    // Syllables sequence with varied fundamental pitch (~120 Hz standard baritone)
    const syllables = [
      { start: 0.1, dur: 0.35, f0: 125, f1: 300, f2: 2100 }, // "In"
      { start: 0.5, dur: 0.25, f0: 120, f1: 700, f2: 1200 }, // "a"
      { start: 0.8, dur: 0.45, f0: 115, f1: 450, f2: 900 },  // "world"
      { start: 1.35, dur: 0.25, f0: 122, f1: 500, f2: 1000 }, // "of"
      { start: 1.7, dur: 0.45, f0: 110, f1: 300, f2: 2200 }, // "deep"
      { start: 2.25, dur: 0.35, f0: 105, f1: 450, f2: 800 },  // "low"
      { start: 2.7, dur: 0.65, f0: 95, f1: 600, f2: 1300 }   // "bass"
    ];

    for (let i = 0; i < numFrames; i++) {
      const t = i / sampleRate;
      let val = 0;

      for (const s of syllables) {
        if (t >= s.start && t < s.start + s.dur) {
          const st = t - s.start;
          // Glottal pulse train
          const glottalPeriod = 1.0 / s.f0;
          const phase = (st % glottalPeriod) / glottalPeriod;
          // Rosenberg glottal pulse approximation
          const pulse = (phase < 0.6) ? (3 * phase * phase - 2 * phase * phase * phase) : 0;
          
          // Formant resonance filtering
          const f1Res = Math.sin(2 * Math.PI * s.f1 * st) * Math.exp(-st * 12);
          const f2Res = Math.sin(2 * Math.PI * s.f2 * st) * Math.exp(-st * 18);
          
          // Envelope
          const env = Math.sin((st / s.dur) * Math.PI);
          val += (pulse * 0.4 + f1Res * 0.35 + f2Res * 0.25) * env;
        }
      }

      const sample = Math.tanh(val * 1.8) * 0.7;
      left[i] = sample;
      right[i] = sample;
    }
    return buffer;
  }

  /**
   * Generates a massive Cinematic Sub Impact / Explosion Drop
   */
  createCinematicSubImpact(duration = 3.0) {
    const sampleRate = this.ctx.sampleRate;
    const numFrames = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(2, numFrames, sampleRate);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);

    for (let i = 0; i < numFrames; i++) {
      const t = i / sampleRate;
      
      // Infrasonic drop: 90 Hz down to 28 Hz
      const f = 28 + 62 * Math.exp(-t * 2.0);
      const phase = 2 * Math.PI * (28 * t - (62 / 2.0) * Math.exp(-2.0 * t));
      
      const sub = Math.sin(phase);
      const sub2 = Math.sin(phase * 0.5) * 0.5; // sub-octave rumble

      // Impact noise explosion
      const noise = (Math.random() * 2 - 1) * Math.exp(-t * 8.0) * 0.6;
      
      const env = Math.exp(-t * 1.2);
      let sample = (sub * 0.7 + sub2 * 0.3 + noise) * env;
      sample = Math.tanh(sample * 1.6);

      left[i] = sample * 0.85;
      right[i] = sample * 0.85;
    }
    return buffer;
  }
}

if (typeof window !== 'undefined') {
  window.AudioSampleGenerator = AudioSampleGenerator;
}
