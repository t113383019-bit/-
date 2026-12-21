/**
 * ============================================================================
 * Jump Scare 驚嚇音效產生器 (scareAudio.ts)
 * ----------------------------------------------------------------------------
 * 使用 Web Audio API 即時合成，無須額外音檔：
 *   - 尖銳失真的高頻噪音（白噪音＋帶通濾波＋WaveShaper 破音）
 *   - 刺耳不和諧高頻金屬尖嘯（失調鋸齒波／方波雙振盪器）
 *   - 沉重低頻重擊聲（115Hz 快速下潛至 32Hz 衝擊感）
 * 總長度約 1 秒（由 JUMP_SCARE_CONFIG.AUDIO_DURATION_SEC 控制）。
 * ============================================================================
 */

import { ENDING_STAGE3_CONFIG, JUMP_SCARE_CONFIG } from '../config/monitorConfig';
import { bgmEngine } from './bgmEngine';

let sharedAudioCtx: AudioContext | null = null;
let activeNodes: AudioNode[] = [];

/** 取得或建立共用 AudioContext */
function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * 在使用者點擊／互動時預先解鎖 AudioContext，
 * 避免瀏覽器自動播放政策阻擋 03:00:00 的驚嚇音效。
 */
export function unlockScareAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {
      // 忽略瀏覽器未允許解鎖時的錯誤
    });
  }
}

/** 建立失真破音曲線（WaveShaper） */
function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 256;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

/** 立即中斷任何正在播放的驚嚇音效 */
export function stopScareAudio(): void {
  activeNodes.forEach((node) => {
    try {
      if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
        (node as OscillatorNode).stop();
      }
      node.disconnect();
    } catch {
      // 已停止或中斷連接時略過
    }
  });
  activeNodes = [];
}

/** 播放刺耳高頻失真噪音＋低頻重擊聲（長度約 1 秒） */
export function playJumpScareSound(): void {
  if (bgmEngine.isMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  stopScareAudio();

  const now = ctx.currentTime;
  const duration = JUMP_SCARE_CONFIG.AUDIO_DURATION_SEC;
  const masterVolume = JUMP_SCARE_CONFIG.AUDIO_MASTER_VOLUME;

  // 主音量輸出
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.001, now);
  masterGain.gain.linearRampToValueAtTime(masterVolume, now + 0.012);
  masterGain.gain.setValueAtTime(masterVolume * 0.88, now + duration * 0.45);
  masterGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  masterGain.connect(ctx.destination);

  // 1. 高頻失真白噪音
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const output = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) {
    output[i] = Math.random() * 2 - 1;
  }

  const noiseSource = ctx.createBufferSource();
  noiseSource.buffer = noiseBuffer;

  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(1400, now);

  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(3200, now);
  bandpass.frequency.exponentialRampToValueAtTime(4800, now + 0.25);
  bandpass.Q.setValueAtTime(2.6, now);

  const shaper = ctx.createWaveShaper();
  shaper.curve = makeDistortionCurve(360);
  shaper.oversample = '2x';

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.85, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  noiseSource.connect(highpass);
  highpass.connect(bandpass);
  bandpass.connect(shaper);
  shaper.connect(noiseGain);
  noiseGain.connect(masterGain);

  // 2. 刺耳不和諧雙頻金屬尖嘯（製造驚悚刮耳感）
  const shriekOscA = ctx.createOscillator();
  shriekOscA.type = 'sawtooth';
  shriekOscA.frequency.setValueAtTime(2480, now);
  shriekOscA.frequency.linearRampToValueAtTime(2720, now + 0.14);
  shriekOscA.frequency.exponentialRampToValueAtTime(1920, now + duration);

  const shriekOscB = ctx.createOscillator();
  shriekOscB.type = 'square';
  shriekOscB.frequency.setValueAtTime(2637, now); // 故意微失調造成劇烈拍音
  shriekOscB.frequency.linearRampToValueAtTime(3110, now + 0.18);
  shriekOscB.frequency.exponentialRampToValueAtTime(2150, now + duration);

  const shriekShaper = ctx.createWaveShaper();
  shriekShaper.curve = makeDistortionCurve(240);

  const shriekGain = ctx.createGain();
  shriekGain.gain.setValueAtTime(0.42, now);
  shriekGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.96);

  shriekOscA.connect(shriekShaper);
  shriekOscB.connect(shriekShaper);
  shriekShaper.connect(shriekGain);
  shriekGain.connect(masterGain);

  // 3. 低頻重擊聲（Sub-bass impact boom）
  const bassOsc = ctx.createOscillator();
  bassOsc.type = 'sine';
  bassOsc.frequency.setValueAtTime(135, now);
  bassOsc.frequency.exponentialRampToValueAtTime(32, now + 0.36);

  const bassGain = ctx.createGain();
  bassGain.gain.setValueAtTime(1.15, now);
  bassGain.gain.exponentialRampToValueAtTime(0.001, now + Math.min(0.85, duration));

  bassOsc.connect(bassGain);
  bassGain.connect(masterGain);

  // 啟動所有聲部
  noiseSource.start(now);
  shriekOscA.start(now);
  shriekOscB.start(now);
  bassOsc.start(now);

  noiseSource.stop(now + duration);
  shriekOscA.stop(now + duration);
  shriekOscB.stop(now + duration);
  bassOsc.stop(now + duration);

  activeNodes = [noiseSource, shriekOscA, shriekOscB, bassOsc, masterGain];
}

/**
 * 播放緩慢、低沉的開門吱呀摩擦聲（使用 Web Audio API 即時合成）
 * 模擬老舊木門／鐵絞鏈緩慢推開時的斷續摩擦震動與木箱共鳴。
 */
export function playDoorCreakSound(): void {
  if (bgmEngine.isMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  stopScareAudio();

  const now = ctx.currentTime;
  const duration = ENDING_STAGE3_CONFIG.CREAK_DURATION_SEC;
  const volume = ENDING_STAGE3_CONFIG.CREAK_VOLUME;

  // 主音量包絡線：緩慢推開 → 中段摩擦加劇 → 慢慢停住
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.0001, now);
  masterGain.gain.linearRampToValueAtTime(volume * 0.45, now + 0.35);
  masterGain.gain.linearRampToValueAtTime(volume, now + duration * 0.42);
  masterGain.gain.linearRampToValueAtTime(volume * 0.72, now + duration * 0.72);
  masterGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  masterGain.connect(ctx.destination);

  // 木門共鳴低通＋帶通濾波器（營造低沉、老舊、悶悶的摩擦感）
  const bodyFilter = ctx.createBiquadFilter();
  bodyFilter.type = 'bandpass';
  bodyFilter.frequency.setValueAtTime(195, now);
  bodyFilter.frequency.linearRampToValueAtTime(280, now + duration * 0.35);
  bodyFilter.frequency.linearRampToValueAtTime(145, now + duration * 0.7);
  bodyFilter.frequency.linearRampToValueAtTime(215, now + duration);
  bodyFilter.Q.setValueAtTime(5.2, now);
  bodyFilter.connect(masterGain);

  const lowShelf = ctx.createBiquadFilter();
  lowShelf.type = 'lowpass';
  lowShelf.frequency.setValueAtTime(720, now);
  lowShelf.connect(bodyFilter);

  // 1. 絞鏈「卡卡」低頻鋸齒波（搭配不規則頻率曲線模擬緩慢阻力）
  const creakOsc = ctx.createOscillator();
  creakOsc.type = 'sawtooth';
  creakOsc.frequency.setValueAtTime(58, now);
  creakOsc.frequency.linearRampToValueAtTime(76, now + 0.45);
  creakOsc.frequency.linearRampToValueAtTime(49, now + 0.95);
  creakOsc.frequency.linearRampToValueAtTime(84, now + 1.48);
  creakOsc.frequency.linearRampToValueAtTime(52, now + 2.05);
  creakOsc.frequency.linearRampToValueAtTime(42, now + duration);

  // 不規則脈衝調變（Stick-slip 斷續摩擦感）
  const slipGain = ctx.createGain();
  slipGain.gain.setValueAtTime(0.45, now);

  const lfo = ctx.createOscillator();
  lfo.type = 'triangle';
  lfo.frequency.setValueAtTime(11, now);
  lfo.frequency.linearRampToValueAtTime(18, now + duration * 0.45);
  lfo.frequency.linearRampToValueAtTime(7, now + duration * 0.85);
  lfo.frequency.linearRampToValueAtTime(4.5, now + duration);

  const lfoDepth = ctx.createGain();
  lfoDepth.gain.setValueAtTime(0.38, now);
  lfo.connect(lfoDepth);
  lfoDepth.connect(slipGain.gain);

  creakOsc.connect(slipGain);
  slipGain.connect(lowShelf);

  // 2. 細碎低中頻摩擦噪音（增加真實木門／生鏽鐵片刮擦質感）
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) {
    // 稍微粗糙化的噪音取樣
    data[i] = (Math.random() * 2 - 1) * (0.65 + 0.35 * Math.sin(i * 0.008));
  }

  const frictionNoise = ctx.createBufferSource();
  frictionNoise.buffer = noiseBuffer;

  const frictionFilter = ctx.createBiquadFilter();
  frictionFilter.type = 'bandpass';
  frictionFilter.frequency.setValueAtTime(340, now);
  frictionFilter.frequency.linearRampToValueAtTime(480, now + duration * 0.4);
  frictionFilter.frequency.linearRampToValueAtTime(240, now + duration);
  frictionFilter.Q.setValueAtTime(3.6, now);

  const frictionGain = ctx.createGain();
  frictionGain.gain.setValueAtTime(0.28, now);
  frictionGain.gain.linearRampToValueAtTime(0.42, now + duration * 0.45);
  frictionGain.gain.exponentialRampToValueAtTime(0.01, now + duration);

  frictionNoise.connect(frictionFilter);
  frictionFilter.connect(frictionGain);
  frictionGain.connect(masterGain);

  // 啟動與排程結束
  creakOsc.start(now);
  lfo.start(now);
  frictionNoise.start(now);

  creakOsc.stop(now + duration);
  lfo.stop(now + duration);
  frictionNoise.stop(now + duration);

  activeNodes = [creakOsc, lfo, frictionNoise, masterGain];
}
