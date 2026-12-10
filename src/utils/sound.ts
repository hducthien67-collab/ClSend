// Web Audio API synthesized sounds (no external files needed)
export const VOLUME_STEP_SIZE = 5;
export const VOLUME_NORMAL_MAX = 100;
export const AUDIO_OVERCLOCK_MIN = 500;
export const AUDIO_OVERCLOCK_MAX = 1000;
export const AUDIO_OVERCLOCK_DEFAULT_MAX = 500;

export const VOLUME_STEP_NOTCHES = [
  0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50,
  55, 60, 65, 70, 75, 80, 85, 90, 95, 100,
] as const;
export const VOLUME_QUICK_NOTCHES = [0, 25, 50, 75, 100] as const;

export interface AudioOverclockConfig {
  enabled: boolean;
  maxPercent: number; // 500..1000
}

export interface SoundVolumeSettings {
  master: number; // 0..maxVolume (scales all categories independently of their slider positions)
  transfer: number; // 0..maxVolume (snapped to steps of 5)
  chat: number;
  click: number;
  alert: number;
}

export function clampAudioOverclockPercent(value: unknown, fallback = AUDIO_OVERCLOCK_DEFAULT_MAX): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.max(AUDIO_OVERCLOCK_MIN, Math.min(AUDIO_OVERCLOCK_MAX, num)));
}

function readInitialAudioOverclock(): AudioOverclockConfig {
  if (typeof window === 'undefined') {
    return { enabled: false, maxPercent: AUDIO_OVERCLOCK_DEFAULT_MAX };
  }
  try {
    const raw = localStorage.getItem('clsend_local_dev_settings_v1');
    if (!raw) return { enabled: false, maxPercent: AUDIO_OVERCLOCK_DEFAULT_MAX };
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed?.audioOverclockEnabled),
      maxPercent: clampAudioOverclockPercent(parsed?.audioOverclockMax, AUDIO_OVERCLOCK_DEFAULT_MAX),
    };
  } catch {
    return { enabled: false, maxPercent: AUDIO_OVERCLOCK_DEFAULT_MAX };
  }
}

let audioOverclockConfig: AudioOverclockConfig = readInitialAudioOverclock();

export function getAudioOverclockConfig(): AudioOverclockConfig {
  return { ...audioOverclockConfig };
}

export function getMaxSoundVolume(override?: AudioOverclockConfig): number {
  const cfg = override || audioOverclockConfig;
  return cfg.enabled ? clampAudioOverclockPercent(cfg.maxPercent, AUDIO_OVERCLOCK_DEFAULT_MAX) : VOLUME_NORMAL_MAX;
}

export function snapVolumeStep(value: unknown, fallback = 100, maxVolume?: number): number {
  const effectiveMax =
    typeof maxVolume === 'number' && Number.isFinite(maxVolume)
      ? Math.max(VOLUME_NORMAL_MAX, maxVolume)
      : getMaxSoundVolume();
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const clamped = Math.max(0, Math.min(effectiveMax, num));
  if (effectiveMax % VOLUME_STEP_SIZE !== 0 && clamped >= effectiveMax - VOLUME_STEP_SIZE / 2) {
    return effectiveMax;
  }
  return Math.min(effectiveMax, Math.round(clamped / VOLUME_STEP_SIZE) * VOLUME_STEP_SIZE);
}

export function getVolumeTrackTicks(maxVolume: number): number[] {
  const safeMax = Math.max(VOLUME_NORMAL_MAX, Math.round(maxVolume));
  if (safeMax <= VOLUME_NORMAL_MAX) {
    return [...VOLUME_STEP_NOTCHES];
  }
  const ticks: number[] = [];
  const segments = 20;
  for (let i = 0; i <= segments; i++) {
    ticks.push(Math.round((i / segments) * safeMax));
  }
  return ticks;
}

export function getVolumeQuickNotches(maxVolume: number): number[] {
  const safeMax = Math.max(VOLUME_NORMAL_MAX, Math.round(maxVolume));
  if (safeMax <= VOLUME_NORMAL_MAX) {
    return [...VOLUME_QUICK_NOTCHES];
  }
  const span = safeMax - 100;
  const rawMid1 = 100 + span * 0.33;
  const rawMid2 = 100 + span * 0.67;
  const mid1 = Math.round(rawMid1 / 25) * 25;
  const mid2 = Math.round(rawMid2 / 25) * 25;
  const rawList = [0, 100, mid1, mid2, safeMax];
  const unique: number[] = [];
  for (const n of rawList) {
    if (n >= 0 && n <= safeMax && !unique.includes(n)) {
      unique.push(n);
    }
  }
  return unique.sort((a, b) => a - b);
}

function readInitialSoundState(): { enabled: boolean; volumes: SoundVolumeSettings } {
  const maxVol = getMaxSoundVolume();
  const defaults: SoundVolumeSettings = {
    master: 100,
    transfer: 100,
    chat: 100,
    click: 100,
    alert: 100,
  };
  if (typeof window === 'undefined') return { enabled: true, volumes: defaults };
  try {
    const raw = localStorage.getItem('cloudsend_settings');
    if (!raw) return { enabled: true, volumes: defaults };
    const parsed = JSON.parse(raw);
    return {
      enabled: parsed?.soundEnabled !== false,
      volumes: {
        master: snapVolumeStep(parsed?.masterSoundVolume, 100, maxVol),
        transfer: snapVolumeStep(parsed?.transferSoundVolume, 100, maxVol),
        chat: snapVolumeStep(parsed?.chatSoundVolume, 100, maxVol),
        click: snapVolumeStep(parsed?.clickSoundVolume, 100, maxVol),
        alert: snapVolumeStep(parsed?.alertSoundVolume, 100, maxVol),
      },
    };
  } catch {
    return { enabled: true, volumes: defaults };
  }
}

const initialSoundState = readInitialSoundState();
let audioCtx: AudioContext | null = null;
let limiterNode: DynamicsCompressorNode | null = null;
let soundEffectsEnabled = initialSoundState.enabled;
let soundVolumes: SoundVolumeSettings = initialSoundState.volumes;

export function setAudioOverclockConfig(next: Partial<AudioOverclockConfig>) {
  audioOverclockConfig = {
    enabled: next.enabled !== undefined ? Boolean(next.enabled) : audioOverclockConfig.enabled,
    maxPercent:
      next.maxPercent !== undefined
        ? clampAudioOverclockPercent(next.maxPercent, audioOverclockConfig.maxPercent)
        : audioOverclockConfig.maxPercent,
  };
  const maxVol = getMaxSoundVolume();
  soundVolumes = {
    master: snapVolumeStep(Math.min(soundVolumes.master, maxVol), 100, maxVol),
    transfer: snapVolumeStep(Math.min(soundVolumes.transfer, maxVol), 100, maxVol),
    chat: snapVolumeStep(Math.min(soundVolumes.chat, maxVol), 100, maxVol),
    click: snapVolumeStep(Math.min(soundVolumes.click, maxVol), 100, maxVol),
    alert: snapVolumeStep(Math.min(soundVolumes.alert, maxVol), 100, maxVol),
  };
}

export function setSoundEffectsEnabled(enabled: boolean) {
  soundEffectsEnabled = Boolean(enabled);
}

export function isSoundEffectsEnabled(): boolean {
  return soundEffectsEnabled;
}

export function setSoundVolumes(next: Partial<SoundVolumeSettings>) {
  const maxVol = getMaxSoundVolume();
  soundVolumes = {
    master: next.master !== undefined ? snapVolumeStep(next.master, soundVolumes.master, maxVol) : soundVolumes.master,
    transfer: next.transfer !== undefined ? snapVolumeStep(next.transfer, soundVolumes.transfer, maxVol) : soundVolumes.transfer,
    chat: next.chat !== undefined ? snapVolumeStep(next.chat, soundVolumes.chat, maxVol) : soundVolumes.chat,
    click: next.click !== undefined ? snapVolumeStep(next.click, soundVolumes.click, maxVol) : soundVolumes.click,
    alert: next.alert !== undefined ? snapVolumeStep(next.alert, soundVolumes.alert, maxVol) : soundVolumes.alert,
  };
}

export function getSoundVolumes(): SoundVolumeSettings {
  return { ...soundVolumes };
}

function getMasterMultiplier(): number {
  const maxMult = getMaxSoundVolume() / 100;
  return Math.max(0, Math.min(maxMult, soundVolumes.master / 100));
}

function getCategoryMultiplier(category: Exclude<keyof SoundVolumeSettings, 'master'>, overridePercent?: number): number {
  const maxMult = getMaxSoundVolume() / 100;
  const masterMult = getMasterMultiplier();
  const catPct = overridePercent !== undefined ? overridePercent : soundVolumes[category];
  const catMult = Math.max(0, Math.min(maxMult, catPct / 100));
  return masterMult * catMult;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getOutputNode(ctx: AudioContext, mult: number): AudioNode {
  if (mult <= 1) return ctx.destination;
  if (!limiterNode || limiterNode.context !== ctx) {
    limiterNode = ctx.createDynamicsCompressor();
    limiterNode.threshold.setValueAtTime(-1.5, ctx.currentTime);
    limiterNode.knee.setValueAtTime(4, ctx.currentTime);
    limiterNode.ratio.setValueAtTime(16, ctx.currentTime);
    limiterNode.attack.setValueAtTime(0.001, ctx.currentTime);
    limiterNode.release.setValueAtTime(0.08, ctx.currentTime);
    limiterNode.connect(ctx.destination);
  }
  return limiterNode;
}

let lastSendSoundTime = 0;
let lastReceiveSoundTime = 0;
let lastClickSoundTime = 0;
let lastDeleteSoundTime = 0;

export function playMasterVolumePreview(volumePercent: number) {
  const maxMult = getMaxSoundVolume() / 100;
  const mult = Math.max(0, Math.min(maxMult, volumePercent / 100));
  if (mult <= 0) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const out = getOutputNode(ctx, mult);
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now); // D5
    gain1.gain.setValueAtTime(Math.max(0.002, 0.08 * mult), now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc1.connect(gain1);
    gain1.connect(out);
    osc1.start(now);
    osc1.stop(now + 0.13);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880.0, now + 0.065); // A5
    gain2.gain.setValueAtTime(0.001, now);
    gain2.gain.setValueAtTime(Math.max(0.002, 0.095 * mult), now + 0.065);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc2.connect(gain2);
    gain2.connect(out);
    osc2.start(now + 0.065);
    osc2.stop(now + 0.29);
  } catch {
    // Ignore
  }
}

export function playClickSound(force = false, volumeOverride?: number) {
  if (!force && !soundEffectsEnabled) return;
  const mult = getCategoryMultiplier('click', volumeOverride);
  if (mult <= 0) return;

  const nowMs = Date.now();
  if (!force && nowMs - lastClickSoundTime < 45) return;
  lastClickSoundTime = nowMs;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';

    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(1080, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.036);

    gain.gain.setValueAtTime(Math.max(0.002, 0.14 * mult), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.044);

    osc.connect(gain);
    gain.connect(getOutputNode(ctx, mult));

    osc.start(now);
    osc.stop(now + 0.046);
  } catch {
    // Graceful fallback if audio is blocked before first user gesture
  }
}

export function playSendSound(force = false, volumeOverride?: number) {
  if (!force && !soundEffectsEnabled) return;
  const mult = getCategoryMultiplier('transfer', volumeOverride);
  if (mult <= 0) return;

  const nowMs = Date.now();
  if (!force && nowMs - lastSendSoundTime < 180) return;
  lastSendSoundTime = nowMs;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';

    // Crisp cheerful upward pop-chime for sending
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(587.33, now); // D5
    osc.frequency.exponentialRampToValueAtTime(932.33, now + 0.11); // A#5

    gain.gain.setValueAtTime(Math.max(0.002, 0.08 * mult), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

    osc.connect(gain);
    gain.connect(getOutputNode(ctx, mult));

    osc.start(now);
    osc.stop(now + 0.22);
  } catch {
    // Graceful fallback if audio is blocked by browser autoplay policy
  }
}

export function playChatSendSound(force = false, volumeOverride?: number) {
  if (!force && !soundEffectsEnabled) return;
  const mult = getCategoryMultiplier('chat', volumeOverride);
  if (mult <= 0) return;

  const nowMs = Date.now();
  if (!force && nowMs - lastSendSoundTime < 120) return;
  lastSendSoundTime = nowMs;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';

    // Crisp soft message send whoosh-bloop
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(523.25, now); // C5
    osc.frequency.exponentialRampToValueAtTime(987.77, now + 0.09); // B5

    gain.gain.setValueAtTime(Math.max(0.002, 0.075 * mult), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(getOutputNode(ctx, mult));

    osc.start(now);
    osc.stop(now + 0.17);
  } catch {
    // Ignore
  }
}

export function playChatReceiveSound(force = false, volumeOverride?: number) {
  if (!force && !soundEffectsEnabled) return;
  const mult = getCategoryMultiplier('chat', volumeOverride);
  if (mult <= 0) return;

  const nowMs = Date.now();
  if (!force && nowMs - lastReceiveSoundTime < 180) return;
  lastReceiveSoundTime = nowMs;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Distinct warm two-note incoming message chime
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(659.25, now); // E5
    gain1.gain.setValueAtTime(Math.max(0.002, 0.075 * mult), now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc1.connect(gain1);
    gain1.connect(getOutputNode(ctx, mult));
    osc1.start(now);
    osc1.stop(now + 0.15);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880.0, now + 0.065); // A5
    gain2.gain.setValueAtTime(0.001, now);
    gain2.gain.setValueAtTime(Math.max(0.002, 0.085 * mult), now + 0.065);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc2.connect(gain2);
    gain2.connect(getOutputNode(ctx, mult));
    osc2.start(now + 0.065);
    osc2.stop(now + 0.29);
  } catch {
    // Ignore
  }
}

export function playReceiveSound(force = false, volumeOverride?: number) {
  if (!force && !soundEffectsEnabled) return;
  const mult = getCategoryMultiplier('transfer', volumeOverride);
  if (mult <= 0) return;

  const nowMs = Date.now();
  if (!force && nowMs - lastReceiveSoundTime < 320) return;
  lastReceiveSoundTime = nowMs;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';

    // Warm gentle notification chime
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(659.25, now); // E5
    osc.frequency.setValueAtTime(783.99, now + 0.08); // G5

    gain.gain.setValueAtTime(Math.max(0.002, 0.095 * mult), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(getOutputNode(ctx, mult));

    osc.start(now);
    osc.stop(now + 0.31);
  } catch {
    // Ignore
  }
}

export function playDeleteSound(force = false, volumeOverride?: number) {
  if (!force && !soundEffectsEnabled) return;
  const mult = getCategoryMultiplier('click', volumeOverride);
  if (mult <= 0) return;

  const nowMs = Date.now();
  if (!force && nowMs - lastDeleteSoundTime < 110) return;
  lastDeleteSoundTime = nowMs;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';

    // Smooth downward erase/trash swoosh
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.14);

    gain.gain.setValueAtTime(Math.max(0.002, 0.075 * mult), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(getOutputNode(ctx, mult));

    osc.start(now);
    osc.stop(now + 0.17);
  } catch {
    // Ignore
  }
}

export function playPopSound(force = false, volumeOverride?: number) {
  if (!force && !soundEffectsEnabled) return;
  const mult = getCategoryMultiplier('click', volumeOverride);
  if (mult <= 0) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';

    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.05);

    gain.gain.setValueAtTime(Math.max(0.002, 0.055 * mult), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(getOutputNode(ctx, mult));

    osc.start(now);
    osc.stop(now + 0.1);
  } catch {
    // Ignore
  }
}

export function playDestructSound(force = false, volumeOverride?: number) {
  if (!force && !soundEffectsEnabled) return;
  const mult = getCategoryMultiplier('alert', volumeOverride);
  if (mult <= 0) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';

    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.22);

    gain.gain.setValueAtTime(Math.max(0.002, 0.08 * mult), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain);
    gain.connect(getOutputNode(ctx, mult));

    osc.start(now);
    osc.stop(now + 0.26);
  } catch {
    // Ignore
  }
}

export function playShieldAlertSound(force = false, volumeOverride?: number) {
  if (!force && !soundEffectsEnabled) return;
  const mult = getCategoryMultiplier('alert', volumeOverride);
  if (mult <= 0) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';

    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.setValueAtTime(330, now + 0.08);

    gain.gain.setValueAtTime(Math.max(0.002, 0.085 * mult), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(gain);
    gain.connect(getOutputNode(ctx, mult));

    osc.start(now);
    osc.stop(now + 0.21);
  } catch {
    // Ignore
  }
}

let incomingRingTimer: ReturnType<typeof setInterval> | null = null;
let outgoingDialTimer: ReturnType<typeof setInterval> | null = null;

function playSingleRingBurst() {
  if (!soundEffectsEnabled) return;
  const mult = Math.max(getCategoryMultiplier('alert'), getCategoryMultiplier('chat'));
  if (mult <= 0) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const out = getOutputNode(ctx, mult);
    const now = ctx.currentTime;

    const notes = [
      { freq: 659.25, start: 0, dur: 0.18 }, // E5
      { freq: 830.61, start: 0.14, dur: 0.18 }, // G#5
      { freq: 987.77, start: 0.28, dur: 0.34 }, // B5
      { freq: 830.61, start: 0.56, dur: 0.16 }, // G#5
      { freq: 987.77, start: 0.70, dur: 0.38 }, // B5
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.linearRampToValueAtTime(Math.max(0.002, 0.12 * mult), now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
  } catch {}
}

function playSingleDialBurst() {
  if (!soundEffectsEnabled) return;
  const mult = getCategoryMultiplier('alert');
  if (mult <= 0) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const out = getOutputNode(ctx, mult);
    const now = ctx.currentTime;

    for (const freq of [440, 480]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(Math.max(0.002, 0.045 * mult), now + 0.03);
      gain.gain.setValueAtTime(Math.max(0.002, 0.045 * mult), now + 0.75);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.92);
    }
  } catch {}
}

export function startIncomingRingtone() {
  stopIncomingRingtone();
  stopOutgoingDialTone();
  playSingleRingBurst();
  incomingRingTimer = setInterval(() => {
    playSingleRingBurst();
  }, 2200);
}

export function stopIncomingRingtone() {
  if (incomingRingTimer !== null) {
    clearInterval(incomingRingTimer);
    incomingRingTimer = null;
  }
}

export function startOutgoingDialTone() {
  stopOutgoingDialTone();
  stopIncomingRingtone();
  playSingleDialBurst();
  outgoingDialTimer = setInterval(() => {
    playSingleDialBurst();
  }, 2500);
}

export function stopOutgoingDialTone() {
  if (outgoingDialTimer !== null) {
    clearInterval(outgoingDialTimer);
    outgoingDialTimer = null;
  }
}

export function playCallConnectedSound() {
  if (!soundEffectsEnabled) return;
  const mult = getCategoryMultiplier('chat');
  if (mult <= 0) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const out = getOutputNode(ctx, mult);
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.1);
    gain.gain.setValueAtTime(Math.max(0.002, 0.08 * mult), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.2);
  } catch {}
}

export function playCallEndedSound() {
  if (!soundEffectsEnabled) return;
  const mult = getCategoryMultiplier('chat');
  if (mult <= 0) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const out = getOutputNode(ctx, mult);
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.18);
    gain.gain.setValueAtTime(Math.max(0.002, 0.085 * mult), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.24);
  } catch {}
}

