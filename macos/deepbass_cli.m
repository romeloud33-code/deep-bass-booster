#import <Foundation/Foundation.h>
#import <AVFoundation/AVFoundation.h>
#import <AudioToolbox/AudioToolbox.h>

void printUsage() {
    printf("🔊 DeepBass Studio CLI (macOS AVFoundation DSP Processor)\n");
    printf("=========================================================\n");
    printf("Transforms audio to be deep, punchy, and loud (kicks, 808s, basslines, voices).\n\n");
    printf("Usage:\n");
    printf("  deepbass-cli <input_audio_file> -o <output_wav_file> [options]\n\n");
    printf("Options:\n");
    printf("  --semitones <float>       Pitch shift down in semitones (e.g. -5 for deep tuning, default: -5.0)\n");
    printf("  --cents <float>           Fine tuning cents (-100 to +100, default: 0)\n");
    printf("  --bass-gain <float>       Low-end / Sub-bass boost in dB (default: +12.0 dB)\n");
    printf("  --bass-freq <float>       Bass boost center frequency in Hz (default: 80 Hz)\n");
    printf("  --mud-cut <float>         Mud-scoop filter cut in dB (default: -6.0 dB @ 400 Hz)\n");
    printf("  --hpf <float>             Subsonic High-Pass Filter cutoff in Hz (default: 20 Hz)\n");
    printf("  --loudness-gain <float>   Limiter / Maximizer make-up gain in dB (default: +6.0 dB)\n");
    printf("  -h, --help                Display this help documentation\n\n");
    printf("Example:\n");
    printf("  ./deepbass-cli kick.wav -o kick_deep_loud.wav --semitones -5 --bass-gain 15 --bass-freq 60\n");
    printf("  ./deepbass-cli voice.mp3 -o voice_movie_trailer.wav --semitones -4 --mud-cut -8\n\n");
}

int main(int argc, const char * argv[]) {
    @autoreleasepool {
        if (argc < 2) {
            printUsage();
            return 1;
        }

        NSString *inputFile = nil;
        NSString *outputFile = nil;
        float semitones = -5.0f;
        float cents = 0.0f;
        float bassGain = 12.0f;
        float bassFreq = 80.0f;
        float mudCut = -6.0f;
        float hpfFreq = 20.0f;
        float loudnessGain = 6.0f;

        int i = 1;
        while (i < argc) {
            NSString *arg = [NSString stringWithUTF8String:argv[i]];
            if ([arg isEqualToString:@"-h"] || [arg isEqualToString:@"--help"]) {
                printUsage();
                return 0;
            } else if ([arg isEqualToString:@"-o"] && i + 1 < argc) {
                outputFile = [NSString stringWithUTF8String:argv[++i]];
            } else if ([arg isEqualToString:@"--semitones"] && i + 1 < argc) {
                semitones = atof(argv[++i]);
            } else if ([arg isEqualToString:@"--cents"] && i + 1 < argc) {
                cents = atof(argv[++i]);
            } else if ([arg isEqualToString:@"--bass-gain"] && i + 1 < argc) {
                bassGain = atof(argv[++i]);
            } else if ([arg isEqualToString:@"--bass-freq"] && i + 1 < argc) {
                bassFreq = atof(argv[++i]);
            } else if ([arg isEqualToString:@"--mud-cut"] && i + 1 < argc) {
                mudCut = atof(argv[++i]);
            } else if ([arg isEqualToString:@"--hpf"] && i + 1 < argc) {
                hpfFreq = atof(argv[++i]);
            } else if ([arg isEqualToString:@"--loudness-gain"] && i + 1 < argc) {
                loudnessGain = atof(argv[++i]);
            } else if (!inputFile && ![arg hasPrefix:@"-"]) {
                inputFile = arg;
            }
            i++;
        }

        if (!inputFile) {
            printf("❌ Error: No input audio file specified.\n");
            return 1;
        }

        if (!outputFile) {
            outputFile = [inputFile.stringByDeletingPathExtension stringByAppendingString:@"_deep_loud.wav"];
        }

        NSURL *inputUrl = [NSURL fileURLWithPath:inputFile];
        NSURL *outputUrl = [NSURL fileURLWithPath:outputFile];

        if (![[NSFileManager defaultManager] fileExistsAtPath:inputFile]) {
            printf("❌ Error: Input file does not exist at '%s'\n", [inputFile UTF8String]);
            return 1;
        }

        printf("🎵 Processing '%s'...\n", [[inputUrl lastPathComponent] UTF8String]);
        printf("   • Pitch Shift: %+.1f Semitones (%+.1f cents)\n", semitones, cents);
        printf("   • Sub-Bass Boost: +%.1f dB @ %.0f Hz\n", bassGain, bassFreq);
        printf("   • Mud-Scoop Cut: %.1f dB @ 400 Hz\n", mudCut);
        printf("   • Subsonic HPF: %.0f Hz\n", hpfFreq);
        printf("   • Loudness Gain: +%.1f dB\n", loudnessGain);

        NSError *error = nil;
        AVAudioFile *inFile = [[AVAudioFile alloc] initForReading:inputUrl error:&error];
        if (error) {
            printf("❌ Error reading input audio file: %s\n", [[error localizedDescription] UTF8String]);
            return 1;
        }

        AVAudioFormat *format = [inFile processingFormat];
        AVAudioFrameCount totalFrames = (AVAudioFrameCount)[inFile length];

        // 1. Build Audio Engine Graph
        AVAudioEngine *engine = [[AVAudioEngine alloc] init];
        AVAudioPlayerNode *player = [[AVAudioPlayerNode alloc] init];
        [engine attachNode:player];

        // 2. Pitch Unit (AVAudioUnitTimePitch)
        AVAudioUnitTimePitch *timePitch = [[AVAudioUnitTimePitch alloc] init];
        timePitch.pitch = (semitones * 100.0f) + cents; // pitch in cents (-1200 = -1 octave)
        [engine attachNode:timePitch];

        // 3. Precision Parametric EQ (AVAudioUnitEQ)
        AVAudioUnitEQ *eq = [[AVAudioUnitEQ alloc] initWithNumberOfBands:3];
        
        // Band 0: Subsonic HPF Filter
        AVAudioUnitEQFilterParameters *hpfBand = eq.bands[0];
        hpfBand.filterType = AVAudioUnitEQFilterTypeHighPass;
        hpfBand.frequency = hpfFreq;
        hpfBand.bypass = NO;

        // Band 1: Sub-Bass / Body Boost
        AVAudioUnitEQFilterParameters *bassBand = eq.bands[1];
        bassBand.filterType = AVAudioUnitEQFilterTypeParametric;
        bassBand.frequency = bassFreq;
        bassBand.bandwidth = 1.0f;
        bassBand.gain = bassGain;
        bassBand.bypass = NO;

        // Band 2: Mud-Scoop Clean Notch
        AVAudioUnitEQFilterParameters *mudBand = eq.bands[2];
        mudBand.filterType = AVAudioUnitEQFilterTypeParametric;
        mudBand.frequency = 400.0f;
        mudBand.bandwidth = 1.4f;
        mudBand.gain = mudCut;
        mudBand.bypass = NO;

        [engine attachNode:eq];

        // 4. Dynamics Peak Limiter Effect
        AudioComponentDescription limiterDesc;
        limiterDesc.componentType = kAudioUnitType_Effect;
        limiterDesc.componentSubType = kAudioUnitSubType_PeakLimiter;
        limiterDesc.componentManufacturer = kAudioUnitManufacturer_Apple;
        limiterDesc.componentFlags = 0;
        limiterDesc.componentFlagsMask = 0;

        AVAudioUnitEffect *limiter = [[AVAudioUnitEffect alloc] initWithAudioComponentDescription:limiterDesc];
        [engine attachNode:limiter];

        // 5. Volume / Loudness Gain Mixer Node
        AVAudioMixerNode *gainNode = [[AVAudioMixerNode alloc] init];
        gainNode.outputVolume = powf(10.0f, loudnessGain / 20.0f);
        [engine attachNode:gainNode];

        // Connect DSP Node Chain
        [engine connect:player to:timePitch format:format];
        [engine connect:timePitch to:eq format:format];
        [engine connect:eq to:gainNode format:format];
        [engine connect:gainNode to:limiter format:format];
        [engine connect:limiter to:engine.mainMixerNode format:format];

        // 6. Offline Render Setup
        AVAudioFrameCount maxFrames = 4096;
        error = nil;
        [engine enableManualRenderingMode:AVAudioEngineManualRenderingModeOffline
                                   format:format
                        maximumFrameCount:maxFrames
                                    error:&error];
        if (error) {
            printf("❌ Error configuring offline rendering: %s\n", [[error localizedDescription] UTF8String]);
            return 1;
        }

        [engine startAndReturnError:&error];
        if (error) {
            printf("❌ Error starting DSP engine: %s\n", [[error localizedDescription] UTF8String]);
            return 1;
        }

        [player scheduleFile:inFile atTime:nil completionHandler:nil];
        [player play];

        // Output Audio File Setup (16-bit PCM WAV)
        NSDictionary *settings = @{
            AVFormatIDKey: @(kAudioFormatLinearPCM),
            AVSampleRateKey: @(format.sampleRate),
            AVNumberOfChannelsKey: @(format.channelCount),
            AVLinearPCMBitDepthKey: @16,
            AVLinearPCMIsFloatKey: @NO,
            AVLinearPCMIsBigEndianKey: @NO,
            AVLinearPCMIsNonInterleavedKey: @NO
        };

        AVAudioFile *outFile = [[AVAudioFile alloc] initForWriting:outputUrl
                                                           settings:settings
                                                       commonFormat:AVAudioPCMFormatFloat32
                                                        interleaved:format.isInterleaved
                                                              error:&error];
        if (error) {
            printf("❌ Error creating output file: %s\n", [[error localizedDescription] UTF8String]);
            return 1;
        }

        AVAudioPCMBuffer *renderBuffer = [[AVAudioPCMBuffer alloc] initWithPCMFormat:engine.manualRenderingFormat
                                                                       frameCapacity:engine.manualRenderingMaximumFrameCount];

        AVAudioFrameCount framesRendered = 0;
        AVAudioFrameCount tailFrames = (AVAudioFrameCount)(format.sampleRate * 0.5);
        AVAudioFrameCount targetFrames = totalFrames + tailFrames;

        printf("⚙️  Rendering deep audio graph...\n");

        while (framesRendered < targetFrames) {
            AVAudioFrameCount framesToRender = MIN(maxFrames, targetFrames - framesRendered);
            AVAudioEngineManualRenderingStatus status = [engine renderOffline:framesToRender toBuffer:renderBuffer error:&error];

            if (status == AVAudioEngineManualRenderingStatusSuccess) {
                [outFile writeFromBuffer:renderBuffer error:&error];
                framesRendered += renderBuffer.frameLength;
                
                int progress = (int)((float)framesRendered / targetFrames * 100.0f);
                printf("\r   Progress: [%3d%%] (%u / %u frames)", progress, framesRendered, targetFrames);
                fflush(stdout);
            } else {
                printf("\n❌ Offline render error: %s\n", [[error localizedDescription] UTF8String]);
                break;
            }
        }

        [player stop];
        [engine stop];

        printf("\n✅ DeepBass Processing Complete!\n");
        printf("📁 Saved output to: %s\n", [outputFile UTF8String]);
    }
    return 0;
}
