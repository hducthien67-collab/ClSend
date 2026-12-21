import { loadRnnoise, RnnoiseWorkletNode } from '@sapphi-red/web-noise-suppressor';

export type VoiceEffectId = 'normal' | 'radio' | 'warm' | 'muffled';

export interface VoiceEffectOption {
  id: VoiceEffectId;
  filterType: BiquadFilterType;
  frequency: number;
  Q: number;
  gain: number;
}

export const VOICE_EFFECT_PRESETS: Record<VoiceEffectId, VoiceEffectOption> = {
  normal: {
    id: 'normal',
    filterType: 'allpass',
    frequency: 1000,
    Q: 1,
    gain: 0,
  },
  radio: {
    id: 'radio',
    filterType: 'bandpass',
    frequency: 1100,
    Q: 1.8,
    gain: 0,
  },
  warm: {
    id: 'warm',
    filterType: 'peaking',
    frequency: 160,
    Q: 1.0,
    gain: 12,
  },
  muffled: {
    id: 'muffled',
    filterType: 'lowpass',
    frequency: 450,
    Q: 1.0,
    gain: 0,
  },
};

const RNNOISE_WASM_URL = '/rnnoise/rnnoise.wasm';
const RNNOISE_SIMD_WASM_URL = '/rnnoise/rnnoise_simd.wasm';
const RNNOISE_WORKLET_URL = '/rnnoise/workletProcessor.js';

let cachedWasmPromise: Promise<ArrayBuffer> | null = null;

function getRnnoiseWasm(): Promise<ArrayBuffer> {
  if (!cachedWasmPromise) {
    cachedWasmPromise = loadRnnoise({
      url: RNNOISE_WASM_URL,
      simdUrl: RNNOISE_SIMD_WASM_URL,
    }).catch((err) => {
      cachedWasmPromise = null;
      throw err;
    });
  }
  return cachedWasmPromise;
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function applyBiquadPreset(filter: BiquadFilterNode, ctx: AudioContext, effect: VoiceEffectId): void {
  const preset = VOICE_EFFECT_PRESETS[effect] || VOICE_EFFECT_PRESETS.normal;
  const now = ctx.currentTime;
  filter.type = preset.filterType;
  try {
    filter.frequency.cancelScheduledValues(now);
    filter.Q.cancelScheduledValues(now);
    filter.gain.cancelScheduledValues(now);
    filter.frequency.setTargetAtTime(preset.frequency, now, 0.015);
    filter.Q.setTargetAtTime(preset.Q, now, 0.015);
    filter.gain.setTargetAtTime(preset.gain, now, 0.015);
  } catch {
    filter.frequency.value = preset.frequency;
    filter.Q.value = preset.Q;
    filter.gain.value = preset.gain;
  }
}

export class CallAudioProcessor {
  private readonly ctx: AudioContext;
  private readonly rawTrack: MediaStreamTrack;
  private readonly source: MediaStreamAudioSourceNode;
  private readonly filter: BiquadFilterNode;
  private readonly destination: MediaStreamAudioDestinationNode;
  private rnnoiseNode: RnnoiseWorkletNode | null = null;
  private workletLoaded = false;
  private aiEnabled = false;
  private aiAvailable = false;
  private destroyed = false;

  private constructor(
    ctx: AudioContext,
    rawTrack: MediaStreamTrack,
    source: MediaStreamAudioSourceNode,
    filter: BiquadFilterNode,
    destination: MediaStreamAudioDestinationNode
  ) {
    this.ctx = ctx;
    this.rawTrack = rawTrack;
    this.source = source;
    this.filter = filter;
    this.destination = destination;
  }

  static async create(
    rawTrack: MediaStreamTrack,
    options: { aiNoiseSuppression: boolean; voiceEffect: VoiceEffectId }
  ): Promise<CallAudioProcessor | null> {
    const AC = getAudioContextConstructor();
    if (!AC) return null;

    let ctx: AudioContext;
    try {
      ctx = new AC({ sampleRate: 48000, latencyHint: 'interactive' });
    } catch {
      ctx = new AC({ latencyHint: 'interactive' });
    }

    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }

    const inputStream = new MediaStream([rawTrack]);
    const source = ctx.createMediaStreamSource(inputStream);
    const filter = ctx.createBiquadFilter();
    const destination = ctx.createMediaStreamDestination();

    // IMPORTANT: Never connect to ctx.destination to avoid local mic echo/feedback.
    applyBiquadPreset(filter, ctx, options.voiceEffect);
    source.connect(filter);
    filter.connect(destination);

    const processor = new CallAudioProcessor(ctx, rawTrack, source, filter, destination);
    await processor.setAiNoiseSuppression(options.aiNoiseSuppression);
    return processor;
  }

  get processedTrack(): MediaStreamTrack | null {
    return this.destination.stream.getAudioTracks()[0] || null;
  }

  get isAiActive(): boolean {
    return this.aiEnabled && Boolean(this.rnnoiseNode);
  }

  get isAiSupported(): boolean {
    return this.aiAvailable;
  }

  private async ensureRnnoiseNode(): Promise<RnnoiseWorkletNode | null> {
    if (this.destroyed) return null;
    if (this.rnnoiseNode) return this.rnnoiseNode;
    if (!this.ctx.audioWorklet) return null;

    try {
      if (!this.workletLoaded) {
        await this.ctx.audioWorklet.addModule(RNNOISE_WORKLET_URL);
        this.workletLoaded = true;
      }
      const wasmBinary = await getRnnoiseWasm();
      if (this.destroyed) return null;
      const node = new RnnoiseWorkletNode(this.ctx, {
        maxChannels: 1,
        wasmBinary,
      });
      this.rnnoiseNode = node;
      this.aiAvailable = true;
      return node;
    } catch (err) {
      console.warn('[callAudioProcessor] RNNoise init failed, using browser fallback:', err);
      this.aiAvailable = false;
      return null;
    }
  }

  private rewireGraph(useRnnoise: boolean): void {
    try {
      this.source.disconnect();
    } catch {}
    if (this.rnnoiseNode) {
      try {
        this.rnnoiseNode.disconnect();
      } catch {}
    }

    if (useRnnoise && this.rnnoiseNode) {
      this.source.connect(this.rnnoiseNode);
      this.rnnoiseNode.connect(this.filter);
    } else {
      this.source.connect(this.filter);
    }
  }

  async setAiNoiseSuppression(enabled: boolean): Promise<boolean> {
    if (this.destroyed) return false;
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }

    if (enabled) {
      const node = await this.ensureRnnoiseNode();
      if (this.destroyed) return false;
      if (node) {
        this.aiEnabled = true;
        this.rewireGraph(true);
        // Disable browser built-in noiseSuppression when AI RNNoise is active to avoid double-filtering distortion
        await this.rawTrack
          .applyConstraints({
            echoCancellation: true,
            autoGainControl: true,
            noiseSuppression: false,
          })
          .catch(() => {});
        return true;
      }
      // Fallback: keep browser native noise suppression enabled
      this.aiEnabled = false;
      this.rewireGraph(false);
      await this.rawTrack
        .applyConstraints({
          echoCancellation: true,
          autoGainControl: true,
          noiseSuppression: true,
        })
        .catch(() => {});
      return false;
    }

    this.aiEnabled = false;
    this.rewireGraph(false);
    // Restore browser default noiseSuppression when AI filter is turned off
    await this.rawTrack
      .applyConstraints({
        echoCancellation: true,
        autoGainControl: true,
        noiseSuppression: true,
      })
      .catch(() => {});
    return false;
  }

  setVoiceEffect(effect: VoiceEffectId): void {
    if (this.destroyed) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    applyBiquadPreset(this.filter, this.ctx, effect);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    try {
      this.source.disconnect();
    } catch {}
    if (this.rnnoiseNode) {
      try {
        this.rnnoiseNode.disconnect();
      } catch {}
      try {
        this.rnnoiseNode.destroy();
      } catch {}
      this.rnnoiseNode = null;
    }
    try {
      this.filter.disconnect();
    } catch {}
    this.destination.stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {}
    });
    this.ctx.close().catch(() => {});
  }
}
