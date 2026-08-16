# 🔊 DeepBass Studio (macOS Native App, Web DSP Studio & CLI)

A studio-grade audio engineering suite and DSP workstation designed to make low sounds **deeper**, **punchier**, and **louder** (such as low bass drums, 808 subs, basslines, deep vocal narration, and cinematic impacts).

Available in three deployment targets:
1. **Web Studio Workstation**: High-performance in-browser Web Audio DSP suite with real-time 60 FPS spectrum analyzer, dynamic Bode EQ curve, oscilloscope, built-in sound generators, microphone voice recorder, and 32-bit float offline master WAV exporter.
2. **Native macOS Desktop App**: Standalone Cocoa `.app` bundle (`DeepBassStudio.app`) with custom dark obsidian titlebar, native menu bar, file drop bridge, and keyboard accelerators.
3. **Native macOS CLI Tool**: High-performance AVFoundation command-line DSP utility (`deepbass-cli`) for headless batch processing.

---

## 🔬 The Science: Why Sounds Are Low, Deep & Loud

### 1. Low Pitch & Frequency (Hz)
- **Slow Vibrations**: Sound pitch is determined by the oscillation frequency of the sound wave, measured in Hertz (cycles per second).
- **Sub-Bass (20 Hz – 60 Hz)**: The physical rumble you feel in your chest.
- **Bass & Body (60 Hz – 250 Hz)**: The musical pitch foundation that gives bass drums and bass guitars their weight.
- **Low-Mid Overtones (100 Hz – 250 Hz)**: The harmonic resonances that define a deep, warm vocal tone.

### 2. The 5-Stage Deep & Loud Signal Chain

```
[ Input Audio ]
       │
       ▼
┌─────────────────────────┐
│ 1. Pitch Shifter        │  Shift down (-1 to -24 semitones)
└──────────┬──────────────┘
       │
       ▼
┌─────────────────────────┐
│ 2. 3-Band Low EQ        │  • 20 Hz Subsonic HPF (removes inaudible rumble)
│    & Mud Scoop          │  • 40–200 Hz Sub/Bass Boost (+0 to +24 dB)
└──────────┬──────────────┘  • 400 Hz Mud Scoop (-3 to -15 dB boxiness cut)
       │
       ▼
┌─────────────────────────┐
│ 3. Harmonic Saturation  │  Tape & Tube non-linear drive creates 2nd/3rd harmonics
│    & Overtones          │  (100–250 Hz) so deep sub cuts through phone speakers
└──────────┬──────────────┘
       │
       ▼
┌─────────────────────────┐
│ 4. Punchy Compressor    │  Fast 10ms attack (preserves transient punch) &
│    (10ms / 100ms)       │  100ms release for dense, thick sustain
└──────────┬──────────────┘
       │
       ▼
┌─────────────────────────┐
│ 5. Peak Limiter &       │  Lookahead soft-knee ceiling at -0.2 dBFS with loudness
│    Loudness Maximizer   │  gain push for maximum volume without digital clipping
└──────────┬──────────────┘
       │
       ▼
[ Output: Deep, Punchy & Loud Master Audio ]
```

---

## 🚀 Quick Start Guide

### 1. Launching the Web App
Run the local launcher in your terminal:
```bash
cd /Users/romeloud/.gemini/antigravity/scratch/deep-bass-booster
./run_web_app.sh
```
Or open [web/index.html](file:///Users/romeloud/.gemini/antigravity/scratch/deep-bass-booster/web/index.html) directly in any modern web browser.

### 2. Launching the Native macOS App
```bash
cd /Users/romeloud/.gemini/antigravity/scratch/deep-bass-booster/macos
./run_macos_app.sh
```
Or double-click [DeepBassStudio.app](file:///Users/romeloud/.gemini/antigravity/scratch/deep-bass-booster/macos/DeepBassStudio.app) in macOS Finder.

### 3. Using the Native macOS CLI (`deepbass-cli`)
```bash
cd /Users/romeloud/.gemini/antigravity/scratch/deep-bass-booster/macos

# 1. Transform a Kick Drum (shift down 5 semitones, +14 dB sub-bass boost @ 60Hz, +8 dB loudness):
./deepbass-cli kick.wav -o kick_deep_loud.wav --semitones -5 --bass-gain 14 --bass-freq 60 --loudness-gain 8

# 2. Transform Voice into Movie Trailer Narration (shift down 4 semitones, scoop 400Hz mud by -8dB):
./deepbass-cli voice.mp3 -o voice_movie_trailer.wav --semitones -4 --bass-gain 10 --bass-freq 110 --mud-cut -8

# View all CLI options:
./deepbass-cli --help
```

---

## 🎛️ Feature Matrix & DSP Modules

| Module | Physics Property | Description |
| :--- | :--- | :--- |
| **Pitch Shifter & Transposer** | Frequency (Hz) | Lowers pitch down by **-1 to -24 semitones** (2 full octaves) & fine cents. Supports both **Varispeed** (analog tape slow-down) and **Granular Time-Stretch** (preserves tempo). |
| **Interactive Piano Transpose** | Note & Fundamental Hz | Real-time note visualizer displaying original key (e.g. C3 130.8 Hz) &rarr; transposed deep key (e.g. G2 98.0 Hz or C1 32.7 Hz). |
| **Subsonic HPF (Rumble Cut)** | Dynamic Headroom | 20 Hz / 30 Hz high-pass filter that removes sub-audible infrasound noise, reclaiming critical power for the amplifier and limiter. |
| **Sub-Bass & Body Boost** | Amplitude (dB) | Parametric peaking filter between **40 Hz and 200 Hz** with up to **+24 dB** boost and adjustable Q resonance for chest-thumping punch. |
| **Mud-Scoop Filter** | Clarity & Separation | Parametric notch at **300 Hz – 500 Hz (default 400 Hz)** cutting boxy muddiness by up to **-15 dB**. |
| **Harmonic Tape & Tube Saturation** | Harmonic Overtones | Non-linear polynomial & hyperbolic waveshaping adding 2nd & 3rd harmonic overtones (100–250 Hz) so low bass translates onto mobile devices and earbuds. |
| **Punchy Bass Dynamics Compressor** | Dynamic Range | Fast **10 ms attack** (lets transient kick attack slap through) and **100 ms release** (smooth sustain) with live Gain Reduction meter. |
| **Anti-Clip Peak Limiter** | True Peak Safety | Brickwall soft-knee ceiling at **-0.2 dBFS** guaranteeing zero digital clipping while maximizing perceived RMS loudness. |
| **Real-Time Visual Diagnostics** | FFT & Time Domain | 60 FPS **FFT Spectrum Analyzer** with highlighted frequency zones + **Dynamic Bode EQ Curve** overlay + **Live Oscilloscope**. |
| **Instant A/B Bypass** | Calibration | 1-click seamless crossfading toggle between raw original input and deep boosted output. |
| **Built-in Sound Generators** | Instant Testing | Includes synthetic real-time generators for *Heavy 808 Kick*, *Acoustic Kick Drum*, *Funk Bassline*, *Baritone Voice Narration*, and *Cinematic Sub Impact*. |
| **Microphone Voice Recorder** | Live Input | Record user speech directly through the browser/macOS mic and instantly apply deep movie trailer vocal pitch processing. |
| **Master WAV Exporter** | Offline Mastering | Renders full 32-bit float offline DSP audio graph to standard 16-bit PCM stereo WAV. |

---

## 📁 Directory Structure

```
deep-bass-booster/
├── web/
│   ├── index.html            # Studio workstation UI & visualizer canvases
│   ├── styles.css            # Dark studio obsidian design system
│   ├── dsp.js                # Web Audio API 5-stage DSP pipeline & WAV exporter
│   ├── visualizer.js         # 60 FPS FFT Spectrum, Bode EQ curve & Oscilloscope
│   ├── presets.js            # Factory studio presets (808 Boom, Movie Voice, etc.)
│   ├── generator.js          # Synthetic test audio generator (Kicks, 808s, Bass, Vocals)
│   └── app.js                # App state, file handling, mic recording & UI sync
├── macos/
│   ├── DeepBassStudio.app    # Standalone compiled native macOS application bundle
│   ├── deepbass-cli          # Native AVFoundation command-line audio processor
│   ├── main.m                # Cocoa & WebKit native desktop source code
│   ├── deepbass_cli.m        # AVFoundation AVAudioEngine CLI source code
│   ├── Info.plist            # macOS bundle configuration & permissions
│   ├── build_app.sh          # Automated build & compilation script
│   └── run_macos_app.sh      # Direct native desktop app launcher
├── shared/
│   ├── test_kick.wav         # Reference synthetic kick sample
│   └── test_kick_deep_loud.wav # Rendered deep-bass processed sample
├── run_web_app.sh            # One-click local web server runner
└── README.md                 # Documentation
```
