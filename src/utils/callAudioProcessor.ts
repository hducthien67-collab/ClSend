import type { RnnoiseWorkletNode } from '@sapphi-red/web-noise-suppressor';

const RNNOISE_WASM_URL = '/rnnoise/rnnoise.wasm';
const RNNOISE_SIMD_WASM_URL = '/rnnoise/rnnoise_simd.wasm';
const RNNOISE_WORKLET_URL = '/rnnoise/workletProcessor.js';

let cachedWasmPromise: Promise<ArrayBuffer> | null = null;
let cachedNoiseModPromise: Promise<typeof import('@sapphi-red/web-noise-suppressor')> | null = null;

function loadNoiseSuppressorModule() {
  if (!cachedNoiseModPromise) {
    cachedNoiseModPromise = import('@sapphi-red/web-noise-suppressor').catch((err) => {
      cachedNoiseModPromise = null;
      throw err;
    });
  }
  return cachedNoiseModPromise;
}

function getRnnoiseWasm(): Promise<ArrayBuffer> {
  if (!cachedWasmPromise) {
    cachedWasmPromise = loadNoiseSuppressorModule()
      .then(({ loadRnnoise }) =>
        loadRnnoise({
          url: RNNOISE_WASM_URL,
          simdUrl: RNNOISE_SIMD_WASM_URL,
        })
      )
      .catch((err) => {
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

export class CallAudioProcessor {
  private readonly ctx: AudioContext;
  private readonly rawTrack: MediaStreamTrack;
  private readonly source: MediaStreamAudioSourceNode;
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
    destination: MediaStreamAudioDestinationNode
  ) {
    this.ctx = ctx;
    this.rawTrack = rawTrack;
    this.source = source;
    this.destination = destination;
  }

  static async create(
    rawTrack: MediaStreamTrack,
    options: { aiNoiseSuppression: boolean }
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
    const destination = ctx.createMediaStreamDestination();

    // IMPORTANT: Never connect to ctx.destination to avoid local mic echo/feedback.
    source.connect(destination);

    const processor = new CallAudioProcessor(ctx, rawTrack, source, destination);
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
      const [{ RnnoiseWorkletNode: WorkletNodeCtor }, wasmBinary] = await Promise.all([
        loadNoiseSuppressorModule(),
        getRnnoiseWasm(),
      ]);
      if (this.destroyed) return null;
      const node = new WorkletNodeCtor(this.ctx, {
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
      this.rnnoiseNode.connect(this.destination);
    } else {
      this.source.connect(this.destination);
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
    this.destination.stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {}
    });
    this.ctx.close().catch(() => {});
  }
}
