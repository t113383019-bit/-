/**
 * ============================================================================
 * 背景音樂與老舊收音機即時音效引擎 (bgmEngine.ts)
 * ----------------------------------------------------------------------------
 * 獨立於任何 React 元件之外的單例（Singleton）Web Audio API 播放器：
 *   1. 雙音軌（Dual-Deck）無縫循環播放清單，於曲尾 3 秒自動交叉淡化切換
 *   2. 自動估算並平衡不同音檔的 RMS 響度，切換時音量一致
 *   3. 切換畫面絕不中斷或重播，只以平滑包絡線調整目標音量
 *   4. 即時施加老舊收音機效果（失真、慢速音高飄移、帶通底噪、隨機爆裂、
 *      訊號斷訊＋回復爆音、轉台掃頻），且在 crossfade 期間持續不中斷
 *   5. radioNoiseLevel = 0 時完全繞過失真／音高飄移／雜訊，呈現乾淨音樂
 *   6. 支援瞬間完全靜音（Jump Scare 與結局切斷）及全域靜音開關持久化
 * ============================================================================
 */

import { BGM_CONFIG } from '../config/bgmConfig';

interface LoadedTrack {
  buffer: AudioBuffer;
  normGain: number;
}

interface ActiveDeck {
  source: AudioBufferSourceNode;
  gain: GainNode;
  trackIndex: number;
  /** 已播放的音檔內部秒數（會隨 playbackRate 浮動累加） */
  positionSec: number;
  durationSec: number;
  crossfadeStarted: boolean;
}

type MuteListener = (muted: boolean) => void;

/** 從 localStorage 讀取全域靜音設定 */
function readSavedMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(BGM_CONFIG.MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** 寫入全域靜音設定至 localStorage */
function writeSavedMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BGM_CONFIG.MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // 忽略隱私模式或權限限制例外
  }
}

/** 建立柔和破音（WaveShaper）失真曲線 */
function createDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 512;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const k = Math.max(0.001, amount);
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

/** 計算音檔整體 RMS 能量，用來平衡不同歌曲的聽感音量 */
function computeBufferRms(buffer: AudioBuffer): number {
  const channelCount = buffer.numberOfChannels;
  const length = buffer.length;
  if (length === 0 || channelCount === 0) return BGM_CONFIG.AUTO_NORMALIZE.TARGET_RMS;

  // 以固定步長抽樣估算，兼顧準確度與低啟動延遲
  const step = Math.max(1, Math.floor(length / 60000));
  let sumSq = 0;
  let sampleCount = 0;

  for (let ch = 0; ch < channelCount; ch += 1) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i += step) {
      const v = data[i];
      sumSq += v * v;
      sampleCount += 1;
    }
  }

  if (sampleCount === 0) return BGM_CONFIG.AUTO_NORMALIZE.TARGET_RMS;
  return Math.sqrt(sumSq / sampleCount);
}

/** 產生範圍內隨機浮點數 */
function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

class BgmRadioEngine {
  private ctx: AudioContext | null = null;
  private isMutedState: boolean = readSavedMuted();
  private muteListeners: Set<MuteListener> = new Set();

  // 音檔緩衝與載入狀態
  private tracks: Array<LoadedTrack | null> = BGM_CONFIG.PLAYLIST.map(() => null);
  private trackPromises: Array<Promise<LoadedTrack | null> | null> = BGM_CONFIG.PLAYLIST.map(
    () => null
  );
  private currentTrackIndex: number = 0;

  // 音訊圖節點
  private masterMuteGain: GainNode | null = null;
  private musicMixBus: GainNode | null = null;
  private dropoutGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private distortionNode: WaveShaperNode | null = null;
  private radioHighpass: BiquadFilterNode | null = null;
  private radioLowpass: BiquadFilterNode | null = null;
  private bgmVolumeGain: GainNode | null = null;

  // 收音機雜訊匯流排（會同步跟隨音樂音量與瞬間靜音）
  private radioNoiseMasterGain: GainNode | null = null;
  private radioNoiseLevelGain: GainNode | null = null;
  private hissSource: AudioBufferSourceNode | null = null;
  private hissGain: GainNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private popBurstBuffer: AudioBuffer | null = null;
  private popFilter: BiquadFilterNode | null = null;

  // 雙音軌與狀態追蹤
  private activeDeck: ActiveDeck | null = null;
  private fadingOutDecks: ActiveDeck[] = [];
  private hasStartedPlayback: boolean = false;
  private isStartingDeck: boolean = false;
  private pendingStart: boolean = false;
  private currentTargetVolume: number = 0;
  private currentTargetFadeSec: number = BGM_CONFIG.TIMING.INITIAL_FADE_IN_SEC;
  private currentRadioNoiseLevel: number = BGM_CONFIG.RADIO_NOISE.INTRO_AND_MENU;
  private instantMuted: boolean = false;

  // 排程與動態計時
  private tickTimerId: number | null = null;
  private lastTickPerfMs: number = 0;
  private driftPhaseTimeSec: number = 0;
  private nextCrackleAtSec: number = 0;
  private nextBigPopAtSec: number = 0;
  private nextDropoutAtSec: number = 0;
  private nextSweepAtSec: number = 0;
  private dropoutActiveUntilSec: number = 0;
  private dropoutRecoverPending: boolean = false;
  private unlockBound: boolean = false;

  constructor() {
    this.bindUserGestureUnlock();
  }

  /** 監聽首次使用者互動以解鎖瀏覽器 AudioContext 自動播放限制 */
  private bindUserGestureUnlock(): void {
    if (typeof window === 'undefined' || this.unlockBound) return;
    this.unlockBound = true;

    const unlock = () => {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().then(() => {
          this.onAudioContextReady();
        }).catch(() => {});
      } else {
        this.onAudioContextReady();
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true, capture: true });
    window.addEventListener('keydown', unlock, { passive: true, capture: true });
    window.addEventListener('touchstart', unlock, { passive: true, capture: true });
  }

  /** 當 AudioContext 解除暫停時，補播待啟動的背景音樂 */
  private onAudioContextReady(): void {
    if (this.pendingStart && !this.hasStartedPlayback && !this.isStartingDeck) {
      void this.beginPlayback(this.currentTargetVolume, this.currentTargetFadeSec);
    } else if (this.hasStartedPlayback && !this.activeDeck && !this.isStartingDeck) {
      void this.spawnTrackDeck(this.currentTrackIndex, false);
    }
  }

  /** 確保 AudioContext 與共用收音機音效鏈已建立 */
  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // 總靜音開關節點（影響背景音樂與收音機雜訊）
    const masterMuteGain = ctx.createGain();
    masterMuteGain.gain.setValueAtTime(this.isMutedState ? 0 : 1, ctx.currentTime);
    masterMuteGain.connect(ctx.destination);
    this.masterMuteGain = masterMuteGain;

    // ===== 音樂訊號鏈：雙音軌 → 斷訊衰減 → 乾／濕失真 → 老收音機濾波 → 音樂音量 → 總靜音 =====
    const musicMixBus = ctx.createGain();
    musicMixBus.gain.setValueAtTime(1, ctx.currentTime);
    this.musicMixBus = musicMixBus;

    const dropoutGain = ctx.createGain();
    dropoutGain.gain.setValueAtTime(1, ctx.currentTime);
    this.dropoutGain = dropoutGain;

    const dryGain = ctx.createGain();
    const wetGain = ctx.createGain();
    this.dryGain = dryGain;
    this.wetGain = wetGain;

    const distortionNode = ctx.createWaveShaper();
    distortionNode.curve = createDistortionCurve(BGM_CONFIG.RADIO_FX.DISTORTION_AMOUNT_MAX * 0.3);
    distortionNode.oversample = '2x';
    this.distortionNode = distortionNode;

    const radioHighpass = ctx.createBiquadFilter();
    radioHighpass.type = 'highpass';
    radioHighpass.frequency.setValueAtTime(10, ctx.currentTime);
    this.radioHighpass = radioHighpass;

    const radioLowpass = ctx.createBiquadFilter();
    radioLowpass.type = 'lowpass';
    radioLowpass.frequency.setValueAtTime(BGM_CONFIG.RADIO_FX.VOICE_LOWPASS_CLEAN_HZ, ctx.currentTime);
    this.radioLowpass = radioLowpass;

    const bgmVolumeGain = ctx.createGain();
    bgmVolumeGain.gain.setValueAtTime(0, ctx.currentTime);
    this.bgmVolumeGain = bgmVolumeGain;

    musicMixBus.connect(dropoutGain);
    dropoutGain.connect(dryGain);
    dropoutGain.connect(distortionNode);
    distortionNode.connect(wetGain);
    dryGain.connect(radioHighpass);
    wetGain.connect(radioHighpass);
    radioHighpass.connect(radioLowpass);
    radioLowpass.connect(bgmVolumeGain);
    bgmVolumeGain.connect(masterMuteGain);

    // ===== 老收音機雜訊匯流排（會隨音樂音量與瞬間靜音同步關閉） =====
    const radioNoiseMasterGain = ctx.createGain();
    radioNoiseMasterGain.gain.setValueAtTime(0, ctx.currentTime);
    radioNoiseMasterGain.connect(masterMuteGain);
    this.radioNoiseMasterGain = radioNoiseMasterGain;

    const radioNoiseLevelGain = ctx.createGain();
    radioNoiseLevelGain.gain.setValueAtTime(this.currentRadioNoiseLevel, ctx.currentTime);
    radioNoiseLevelGain.connect(radioNoiseMasterGain);
    this.radioNoiseLevelGain = radioNoiseLevelGain;

    // 預先產生可重複使用的白噪音緩衝區
    const hissBufferLen = Math.floor(ctx.sampleRate * BGM_CONFIG.RADIO_FX.HISS.BUFFER_DURATION_SEC);
    const whiteNoiseBuffer = ctx.createBuffer(1, hissBufferLen, ctx.sampleRate);
    const hissData = whiteNoiseBuffer.getChannelData(0);
    for (let i = 0; i < hissBufferLen; i += 1) {
      hissData[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = whiteNoiseBuffer;

    // 預先產生短促爆裂聲緩衝區（35ms）
    const popBufferLen = Math.floor(ctx.sampleRate * 0.035);
    const popBurstBuffer = ctx.createBuffer(1, popBufferLen, ctx.sampleRate);
    const popData = popBurstBuffer.getChannelData(0);
    for (let i = 0; i < popBufferLen; i += 1) {
      const env = Math.pow(1 - i / popBufferLen, 2.1);
      popData[i] = (Math.random() * 2 - 1) * env;
    }
    this.popBurstBuffer = popBurstBuffer;

    // 連續底噪：白噪音 → 帶通濾波 → 底噪增益
    const hissSource = ctx.createBufferSource();
    hissSource.buffer = whiteNoiseBuffer;
    hissSource.loop = true;

    const hissFilter = ctx.createBiquadFilter();
    hissFilter.type = 'bandpass';
    hissFilter.frequency.setValueAtTime(BGM_CONFIG.RADIO_FX.HISS.BANDPASS_HZ, ctx.currentTime);
    hissFilter.Q.setValueAtTime(BGM_CONFIG.RADIO_FX.HISS.BANDPASS_Q, ctx.currentTime);

    const hissGain = ctx.createGain();
    hissGain.gain.setValueAtTime(BGM_CONFIG.RADIO_FX.HISS.LEVEL_RATIO_TO_MUSIC, ctx.currentTime);
    this.hissGain = hissGain;

    hissSource.connect(hissFilter);
    hissFilter.connect(hissGain);
    hissGain.connect(radioNoiseLevelGain);
    hissSource.start(ctx.currentTime);
    this.hissSource = hissSource;

    // 爆裂聲專用高帶通濾波器
    const popFilter = ctx.createBiquadFilter();
    popFilter.type = 'bandpass';
    popFilter.frequency.setValueAtTime(BGM_CONFIG.RADIO_FX.CRACKLE.FILTER_HZ, ctx.currentTime);
    popFilter.Q.setValueAtTime(1.2, ctx.currentTime);
    popFilter.connect(radioNoiseLevelGain);
    this.popFilter = popFilter;

    // 套用目前雜訊等級與初始化排程
    this.applyRadioNoiseParameters(this.currentRadioNoiseLevel, 0.05);
    this.resetRadioEffectSchedules(ctx.currentTime);
    this.startEngineTicker();

    return ctx;
  }

  /** 預先載入並解碼指定索引的背景音樂 */
  private loadTrack(index: number): Promise<LoadedTrack | null> {
    const safeIndex =
      ((index % BGM_CONFIG.PLAYLIST.length) + BGM_CONFIG.PLAYLIST.length) %
      BGM_CONFIG.PLAYLIST.length;

    const cached = this.tracks[safeIndex];
    if (cached) return Promise.resolve(cached);

    const existingPromise = this.trackPromises[safeIndex];
    if (existingPromise) return existingPromise;

    const ctx = this.ensureContext();
    if (!ctx) return Promise.resolve(null);

    const item = BGM_CONFIG.PLAYLIST[safeIndex];
    const promise = fetch(item.src)
      .then((res) => {
        if (!res.ok) throw new Error(`無法載入背景音樂：${item.src}`);
        return res.arrayBuffer();
      })
      .then((arr) => ctx.decodeAudioData(arr))
      .then((buffer) => {
        let autoScale = 1.0;
        if (BGM_CONFIG.AUTO_NORMALIZE.ENABLED) {
          const rms = computeBufferRms(buffer);
          if (rms > 0.0001) {
            autoScale = Math.max(
              BGM_CONFIG.AUTO_NORMALIZE.MIN_GAIN,
              Math.min(
                BGM_CONFIG.AUTO_NORMALIZE.MAX_GAIN,
                BGM_CONFIG.AUTO_NORMALIZE.TARGET_RMS / rms
              )
            );
          }
        }
        const loaded: LoadedTrack = {
          buffer,
          normGain: autoScale * item.gain,
        };
        this.tracks[safeIndex] = loaded;
        return loaded;
      })
      .catch(() => {
        this.trackPromises[safeIndex] = null;
        return null;
      });

    this.trackPromises[safeIndex] = promise;
    return promise;
  }

  /** 預先載入播放清單中的所有歌曲，確保交叉淡化毫無延遲 */
  public preloadAll(): void {
    if (!this.ensureContext()) return;
    BGM_CONFIG.PLAYLIST.forEach((_, idx) => {
      void this.loadTrack(idx);
    });
  }

  /** 啟動並連接一組新的音軌，可選擇是否從 0 淡入交叉淡化 */
  private async spawnTrackDeck(index: number, crossfadeIn: boolean): Promise<void> {
    if (this.isStartingDeck && !crossfadeIn) return;
    this.isStartingDeck = true;

    const safeIndex =
      ((index % BGM_CONFIG.PLAYLIST.length) + BGM_CONFIG.PLAYLIST.length) %
      BGM_CONFIG.PLAYLIST.length;

    const ctx = this.ensureContext();
    if (!ctx || !this.musicMixBus) {
      this.isStartingDeck = false;
      return;
    }

    const loaded = await this.loadTrack(safeIndex);
    this.isStartingDeck = false;
    if (!loaded || !this.ctx || !this.musicMixBus) return;

    const now = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    source.buffer = loaded.buffer;
    source.playbackRate.setValueAtTime(this.computeCurrentPlaybackRate(), now);

    const gain = this.ctx.createGain();
    const peakGain = loaded.normGain;

    if (crossfadeIn) {
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + BGM_CONFIG.TIMING.CROSSFADE_SEC);
    } else {
      gain.gain.setValueAtTime(peakGain, now);
    }

    source.connect(gain);
    gain.connect(this.musicMixBus);

    const deck: ActiveDeck = {
      source,
      gain,
      trackIndex: safeIndex,
      positionSec: 0,
      durationSec: loaded.buffer.duration,
      crossfadeStarted: false,
    };

    source.onended = () => {
      try {
        source.disconnect();
        gain.disconnect();
      } catch {
        // 已斷開連線時略過
      }
      this.fadingOutDecks = this.fadingOutDecks.filter((d) => d !== deck);
      // 若異常提早結束且無接續音軌，立即銜接下一首
      if (this.activeDeck === deck) {
        this.activeDeck = null;
        if (this.hasStartedPlayback) {
          const nextIdx = (safeIndex + 1) % BGM_CONFIG.PLAYLIST.length;
          void this.spawnTrackDeck(nextIdx, false);
        }
      }
    };

    // 若前一個音軌仍在播放，將其平滑交叉淡出 3 秒
    if (this.activeDeck && crossfadeIn) {
      const outgoing = this.activeDeck;
      outgoing.gain.gain.cancelScheduledValues(now);
      outgoing.gain.gain.setValueAtTime(outgoing.gain.gain.value, now);
      outgoing.gain.gain.linearRampToValueAtTime(0, now + BGM_CONFIG.TIMING.CROSSFADE_SEC);
      this.fadingOutDecks.push(outgoing);
      window.setTimeout(() => {
        try {
          outgoing.source.stop();
        } catch {
          // 忽略已停止的音軌
        }
      }, BGM_CONFIG.TIMING.CROSSFADE_SEC * 1000 + 250);
    }

    this.activeDeck = deck;
    this.currentTrackIndex = safeIndex;
    source.start(now);

    // 預載下一首歌，確保交叉淡化前已解碼完畢
    const nextIdx = (safeIndex + 1) % BGM_CONFIG.PLAYLIST.length;
    void this.loadTrack(nextIdx);
  }

  /** 計算當下的慢速轉速／音高飄移值（radioNoiseLevel = 0 時固定為 1.0） */
  private computeCurrentPlaybackRate(): number {
    if (this.currentRadioNoiseLevel <= 0.001) return 1.0;

    const { PITCH_DRIFT_MIN, PITCH_DRIFT_MAX, PITCH_DRIFT_PERIOD_SEC, PITCH_DRIFT_SECONDARY_PERIOD_SEC } =
      BGM_CONFIG.RADIO_FX;
    const halfSpan = (PITCH_DRIFT_MAX - PITCH_DRIFT_MIN) / 2;
    const primary = Math.sin((this.driftPhaseTimeSec / PITCH_DRIFT_PERIOD_SEC) * Math.PI * 2);
    const secondary = Math.sin(
      (this.driftPhaseTimeSec / PITCH_DRIFT_SECONDARY_PERIOD_SEC) * Math.PI * 2 + 1.3
    );
    const wobble = (primary * 0.72 + secondary * 0.28) * halfSpan;
    // 隨雜訊等級線性調整飄移幅度（0 為完全準音）
    const strength = Math.min(1, 0.4 + this.currentRadioNoiseLevel * 0.6);
    return 1.0 + wobble * strength;
  }

  /** 根據 radioNoiseLevel 即時調整失真、濾波器與底噪強度 */
  private applyRadioNoiseParameters(level: number, rampSec: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const clamped = Math.max(0, Math.min(1, level));
    const now = ctx.currentTime;
    const end = now + Math.max(0.01, rampSec);

    if (this.radioNoiseLevelGain) {
      this.radioNoiseLevelGain.gain.cancelScheduledValues(now);
      this.radioNoiseLevelGain.gain.setValueAtTime(this.radioNoiseLevelGain.gain.value, now);
      this.radioNoiseLevelGain.gain.linearRampToValueAtTime(clamped, end);
    }

    if (this.dryGain && this.wetGain && this.distortionNode) {
      if (clamped <= 0.001) {
        this.dryGain.gain.cancelScheduledValues(now);
        this.wetGain.gain.cancelScheduledValues(now);
        this.dryGain.gain.setValueAtTime(this.dryGain.gain.value, now);
        this.wetGain.gain.setValueAtTime(this.wetGain.gain.value, now);
        this.dryGain.gain.linearRampToValueAtTime(1.0, end);
        this.wetGain.gain.linearRampToValueAtTime(0.0, end);
      } else {
        const wet = BGM_CONFIG.RADIO_FX.DISTORTION_WET_MAX * (0.28 + clamped * 0.72);
        const dry = Math.sqrt(Math.max(0, 1 - wet * 0.65));
        this.distortionNode.curve = createDistortionCurve(
          BGM_CONFIG.RADIO_FX.DISTORTION_AMOUNT_MAX * (0.3 + clamped * 0.7)
        );
        this.dryGain.gain.cancelScheduledValues(now);
        this.wetGain.gain.cancelScheduledValues(now);
        this.dryGain.gain.setValueAtTime(this.dryGain.gain.value, now);
        this.wetGain.gain.setValueAtTime(this.wetGain.gain.value, now);
        this.dryGain.gain.linearRampToValueAtTime(dry, end);
        this.wetGain.gain.linearRampToValueAtTime(wet, end);
      }
    }

    if (this.radioHighpass && this.radioLowpass) {
      const targetHp = clamped <= 0.001 ? 10 : BGM_CONFIG.RADIO_FX.VOICE_HIGHPASS_HZ;
      const targetLp =
        clamped <= 0.001
          ? BGM_CONFIG.RADIO_FX.VOICE_LOWPASS_CLEAN_HZ
          : BGM_CONFIG.RADIO_FX.VOICE_LOWPASS_CLEAN_HZ -
            (BGM_CONFIG.RADIO_FX.VOICE_LOWPASS_CLEAN_HZ - BGM_CONFIG.RADIO_FX.VOICE_LOWPASS_DIRTY_HZ) *
              Math.min(1, 0.35 + clamped * 0.65);

      this.radioHighpass.frequency.cancelScheduledValues(now);
      this.radioLowpass.frequency.cancelScheduledValues(now);
      this.radioHighpass.frequency.setValueAtTime(this.radioHighpass.frequency.value, now);
      this.radioLowpass.frequency.setValueAtTime(this.radioLowpass.frequency.value, now);
      this.radioHighpass.frequency.linearRampToValueAtTime(targetHp, end);
      this.radioLowpass.frequency.linearRampToValueAtTime(targetLp, end);
    }

    if (clamped <= 0.001 && this.dropoutGain) {
      // 進入完全乾淨尾聲時確保立刻恢復音樂訊號不留斷訊殘留
      this.dropoutActiveUntilSec = 0;
      this.dropoutRecoverPending = false;
      this.dropoutGain.gain.cancelScheduledValues(now);
      this.dropoutGain.gain.setValueAtTime(this.dropoutGain.gain.value, now);
      this.dropoutGain.gain.linearRampToValueAtTime(1.0, end);
    }
  }

  /** 初始化隨機雜訊事件排程 */
  private resetRadioEffectSchedules(nowSec: number): void {
    const { CRACKLE, DROPOUT, SWEEP } = BGM_CONFIG.RADIO_FX;
    this.nextCrackleAtSec = nowSec + 0.3;
    this.nextBigPopAtSec = nowSec + randRange(CRACKLE.BIG_POP_MIN_INTERVAL_SEC, CRACKLE.BIG_POP_MAX_INTERVAL_SEC);
    this.nextDropoutAtSec = nowSec + randRange(DROPOUT.MIN_INTERVAL_SEC, DROPOUT.MAX_INTERVAL_SEC);
    this.nextSweepAtSec =
      nowSec + SWEEP.BASE_INTERVAL_SEC + randRange(-SWEEP.INTERVAL_JITTER_SEC, SWEEP.INTERVAL_JITTER_SEC);
  }

  /** 播放單次收音機爆裂聲（pop / crackle） */
  private triggerPop(gainAmount: number, durationMs: number): void {
    if (!this.ctx || !this.popBurstBuffer || !this.popFilter) return;
    if (this.currentRadioNoiseLevel <= 0.001 || this.instantMuted || this.currentTargetVolume <= 0.001) {
      return;
    }

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.popBurstBuffer;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainAmount, now);

    // 隨機微調爆裂頻率，避免聽感重複
    this.popFilter.frequency.setValueAtTime(randRange(1800, 4600), now);

    src.connect(g);
    g.connect(this.popFilter);
    src.start(now);
    src.stop(now + Math.min(0.035, Math.max(0.005, durationMs / 1000)));
  }

  /** 觸發一次訊號斷訊（音樂於 0.1 秒內壓低只剩雜訊，回復時帶一聲爆音） */
  private triggerDropout(nowSec: number): void {
    if (!this.ctx || !this.dropoutGain || !this.hissGain) return;
    const { DROPOUT, HISS } = BGM_CONFIG.RADIO_FX;
    const level = this.currentRadioNoiseLevel;

    // 雜訊越強，斷訊持續時間略長
    const minDur = DROPOUT.MIN_DURATION_SEC;
    const maxDur = DROPOUT.MIN_DURATION_SEC + (DROPOUT.MAX_DURATION_SEC - DROPOUT.MIN_DURATION_SEC) * (0.4 + level * 0.6);
    const dur = randRange(minDur, Math.min(DROPOUT.MAX_DURATION_SEC, maxDur));

    this.dropoutActiveUntilSec = nowSec + dur;
    this.dropoutRecoverPending = true;

    this.dropoutGain.gain.cancelScheduledValues(nowSec);
    this.dropoutGain.gain.setValueAtTime(this.dropoutGain.gain.value, nowSec);
    this.dropoutGain.gain.linearRampToValueAtTime(DROPOUT.DUCK_LEVEL, nowSec + DROPOUT.DUCK_RAMP_SEC);

    this.hissGain.gain.cancelScheduledValues(nowSec);
    this.hissGain.gain.setValueAtTime(this.hissGain.gain.value, nowSec);
    this.hissGain.gain.linearRampToValueAtTime(
      HISS.LEVEL_RATIO_TO_MUSIC * DROPOUT.NOISE_BOOST_MULTIPLIER,
      nowSec + DROPOUT.DUCK_RAMP_SEC
    );
  }

  /** 觸發一次老收音機轉台掃頻雜音（1～2 秒） */
  private triggerTuningSweep(): void {
    if (!this.ctx || !this.whiteNoiseBuffer || !this.radioNoiseLevelGain) return;
    if (this.currentRadioNoiseLevel <= 0.001 || this.instantMuted || this.currentTargetVolume <= 0.001) {
      return;
    }

    const { SWEEP } = BGM_CONFIG.RADIO_FX;
    const now = this.ctx.currentTime;
    const duration = randRange(SWEEP.MIN_DURATION_SEC, SWEEP.MAX_DURATION_SEC);

    // 1. 寬帶雜訊掃頻
    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = this.whiteNoiseBuffer;
    noiseSrc.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(3.8, now);
    filter.frequency.setValueAtTime(SWEEP.FREQ_LOW_HZ, now);
    filter.frequency.exponentialRampToValueAtTime(SWEEP.FREQ_HIGH_HZ, now + duration * 0.48);
    filter.frequency.exponentialRampToValueAtTime(SWEEP.FREQ_LOW_HZ * 1.4, now + duration);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(SWEEP.NOISE_GAIN, now + duration * 0.2);
    nGain.gain.linearRampToValueAtTime(SWEEP.NOISE_GAIN * 0.85, now + duration * 0.72);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noiseSrc.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.radioNoiseLevelGain);

    // 2. 微弱外差干擾哨音（模擬類比收音機轉台時的「啾—」）
    const whistle = this.ctx.createOscillator();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(SWEEP.WHISTLE_HIGH_HZ, now);
    whistle.frequency.exponentialRampToValueAtTime(SWEEP.WHISTLE_LOW_HZ, now + duration * 0.45);
    whistle.frequency.exponentialRampToValueAtTime(SWEEP.WHISTLE_HIGH_HZ * 0.75, now + duration);

    const wGain = this.ctx.createGain();
    wGain.gain.setValueAtTime(0.0001, now);
    wGain.gain.linearRampToValueAtTime(SWEEP.WHISTLE_GAIN, now + duration * 0.25);
    wGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    whistle.connect(wGain);
    wGain.connect(this.radioNoiseLevelGain);

    noiseSrc.start(now);
    whistle.start(now);
    noiseSrc.stop(now + duration);
    whistle.stop(now + duration);
  }

  /** 主循環排程器：驅動音高飄移、交叉淡化偵測、爆裂音、斷訊與掃頻 */
  private startEngineTicker(): void {
    if (this.tickTimerId !== null) return;
    this.lastTickPerfMs = performance.now();

    this.tickTimerId = window.setInterval(() => {
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') {
        this.lastTickPerfMs = performance.now();
        return;
      }

      const perfNow = performance.now();
      const dtSec = Math.min(0.35, Math.max(0.01, (perfNow - this.lastTickPerfMs) / 1000));
      this.lastTickPerfMs = perfNow;

      this.driftPhaseTimeSec += dtSec;
      const rate = this.computeCurrentPlaybackRate();
      const nowSec = ctx.currentTime;

      // 1. 持續平滑更新播放速度／音高飄移，並追蹤目前音軌進度以啟動 3 秒交叉淡化
      if (this.activeDeck) {
        this.activeDeck.source.playbackRate.setTargetAtTime(rate, nowSec, 0.08);
        this.activeDeck.positionSec += dtSec * rate;

        const remainingSec = this.activeDeck.durationSec - this.activeDeck.positionSec;
        if (
          !this.activeDeck.crossfadeStarted &&
          remainingSec <= BGM_CONFIG.TIMING.CROSSFADE_SEC + 0.12
        ) {
          this.activeDeck.crossfadeStarted = true;
          const nextIdx = (this.activeDeck.trackIndex + 1) % BGM_CONFIG.PLAYLIST.length;
          void this.spawnTrackDeck(nextIdx, true);
        }
      }

      this.fadingOutDecks.forEach((deck) => {
        deck.source.playbackRate.setTargetAtTime(rate, nowSec, 0.08);
      });

      // 2. 斷訊回復檢查（需確保在任何情況下都能回復音量）
      if (this.dropoutRecoverPending && nowSec >= this.dropoutActiveUntilSec) {
        this.dropoutRecoverPending = false;
        if (this.dropoutGain && this.hissGain) {
          this.dropoutGain.gain.cancelScheduledValues(nowSec);
          this.dropoutGain.gain.setValueAtTime(this.dropoutGain.gain.value, nowSec);
          this.dropoutGain.gain.linearRampToValueAtTime(
            1.0,
            nowSec + BGM_CONFIG.RADIO_FX.DROPOUT.RECOVER_RAMP_SEC
          );

          this.hissGain.gain.cancelScheduledValues(nowSec);
          this.hissGain.gain.setValueAtTime(this.hissGain.gain.value, nowSec);
          this.hissGain.gain.linearRampToValueAtTime(
            BGM_CONFIG.RADIO_FX.HISS.LEVEL_RATIO_TO_MUSIC,
            nowSec + BGM_CONFIG.RADIO_FX.DROPOUT.RECOVER_RAMP_SEC
          );
        }
        // 回復瞬間伴隨一聲爆裂聲
        this.triggerPop(BGM_CONFIG.RADIO_FX.CRACKLE.BIG_POP_GAIN, 24);
      }

      // 3. 隨機老舊收音機雜訊事件（僅在非靜音且 radioNoiseLevel > 0 時觸發）
      const fxActive =
        !this.instantMuted &&
        !this.isMutedState &&
        this.currentTargetVolume > 0.001 &&
        this.currentRadioNoiseLevel > 0.001;

      if (!fxActive) return;

      const { CRACKLE, DROPOUT, SWEEP } = BGM_CONFIG.RADIO_FX;
      const noiseFactor = Math.max(0.15, this.currentRadioNoiseLevel);

      // 小爆裂／劈啪聲（2～6 次／秒，隨 radioNoiseLevel 變密集）
      if (nowSec >= this.nextCrackleAtSec) {
        const burstsPerSec =
          CRACKLE.MIN_BURSTS_PER_SEC +
          (CRACKLE.MAX_BURSTS_PER_SEC - CRACKLE.MIN_BURSTS_PER_SEC) * noiseFactor;
        const avgInterval = 1 / burstsPerSec;
        this.nextCrackleAtSec = nowSec + randRange(avgInterval * 0.45, avgInterval * 1.55);
        this.triggerPop(
          CRACKLE.SMALL_POP_GAIN * randRange(0.45, 1.0),
          randRange(CRACKLE.BURST_MIN_MS, CRACKLE.BURST_MAX_MS)
        );
      }

      // 較大爆裂聲（每 5～15 秒）
      if (nowSec >= this.nextBigPopAtSec) {
        const scale = Math.max(0.55, 1.25 - noiseFactor * 0.55);
        this.nextBigPopAtSec =
          nowSec +
          randRange(CRACKLE.BIG_POP_MIN_INTERVAL_SEC, CRACKLE.BIG_POP_MAX_INTERVAL_SEC) * scale;
        this.triggerPop(CRACKLE.BIG_POP_GAIN, randRange(18, CRACKLE.BURST_MAX_MS));
      }

      // 訊號斷訊（每 10～25 秒，雜訊越高越頻繁）
      if (nowSec >= this.nextDropoutAtSec && !this.dropoutRecoverPending) {
        const intervalScale = Math.max(0.65, 1.15 - noiseFactor * 0.4);
        this.nextDropoutAtSec =
          nowSec +
          randRange(DROPOUT.MIN_INTERVAL_SEC, DROPOUT.MAX_INTERVAL_SEC) * intervalScale;
        this.triggerDropout(nowSec);
      }

      // 轉台掃頻雜音（約每 30 秒一次）
      if (nowSec >= this.nextSweepAtSec) {
        this.nextSweepAtSec =
          nowSec +
          SWEEP.BASE_INTERVAL_SEC +
          randRange(-SWEEP.INTERVAL_JITTER_SEC, SWEEP.INTERVAL_JITTER_SEC);
        this.triggerTuningSweep();
      }
    }, 90);
  }

  /**
   * 開始播放背景音樂（初次從 bgm1 開始，預設用 2 秒慢慢淡入）。
   * 若已在播放中，則僅平滑調整至目標音量與雜訊等級，絕不中斷或重播。
   */
  public async beginPlayback(
    targetVolume: number = BGM_CONFIG.VOLUMES.INTRO_AND_MENU,
    fadeSec: number = BGM_CONFIG.TIMING.INITIAL_FADE_IN_SEC,
    radioNoiseLevel: number = BGM_CONFIG.RADIO_NOISE.INTRO_AND_MENU
  ): Promise<void> {
    this.currentTargetVolume = targetVolume;
    this.currentTargetFadeSec = fadeSec;
    this.currentRadioNoiseLevel = radioNoiseLevel;
    this.instantMuted = false;

    const ctx = this.ensureContext();
    if (!ctx) return;

    this.applyRadioNoiseParameters(radioNoiseLevel, Math.min(1.5, fadeSec));

    if (this.hasStartedPlayback) {
      this.rampVolume(targetVolume, fadeSec);
      return;
    }

    if (ctx.state === 'suspended') {
      this.pendingStart = true;
      void ctx.resume().then(() => {
        if (ctx.state === 'running') {
          this.pendingStart = false;
          void this.beginPlayback(
            this.currentTargetVolume,
            this.currentTargetFadeSec,
            this.currentRadioNoiseLevel
          );
        }
      }).catch(() => {});
      return;
    }

    this.pendingStart = false;
    this.hasStartedPlayback = true;
    await this.spawnTrackDeck(0, false);
    this.rampVolume(this.currentTargetVolume, this.currentTargetFadeSec);
  }

  /**
   * 平滑過渡音樂音量（同步連動底噪，使底噪永遠維持在約音樂的 10% 比例）
   */
  public rampVolume(targetVolume: number, durationSec: number = BGM_CONFIG.TIMING.SCREEN_FADE_SEC): void {
    const clampedVol = Math.max(0, Math.min(1, targetVolume));
    this.currentTargetVolume = clampedVol;
    this.currentTargetFadeSec = durationSec;
    this.instantMuted = clampedVol <= 0.0001 && durationSec <= 0.02;

    const ctx = this.ctx;
    if (!ctx || !this.bgmVolumeGain || !this.radioNoiseMasterGain) return;

    if (ctx.state === 'suspended' && clampedVol > 0) {
      void ctx.resume().catch(() => {});
    }

    const scaled = clampedVol * BGM_CONFIG.MASTER_OUTPUT_SCALE;
    const now = ctx.currentTime;
    const dur = Math.max(0.01, durationSec);

    this.bgmVolumeGain.gain.cancelScheduledValues(now);
    this.bgmVolumeGain.gain.setValueAtTime(this.bgmVolumeGain.gain.value, now);
    this.bgmVolumeGain.gain.linearRampToValueAtTime(scaled, now + dur);

    // 雜訊匯流排同步跟隨音樂音量包絡線
    this.radioNoiseMasterGain.gain.cancelScheduledValues(now);
    this.radioNoiseMasterGain.gain.setValueAtTime(this.radioNoiseMasterGain.gain.value, now);
    this.radioNoiseMasterGain.gain.linearRampToValueAtTime(scaled, now + dur);
  }

  /**
   * 瞬間完全靜音（無淡出，音樂與收音機雜訊同時歸零）
   * 用於遊戲失敗熄燈靜止與結局阿嬤中斷畫面瞬間。
   */
  public instantMute(): void {
    this.currentTargetVolume = 0;
    this.instantMuted = true;

    const ctx = this.ctx;
    if (!ctx || !this.bgmVolumeGain || !this.radioNoiseMasterGain) return;

    const now = ctx.currentTime;
    this.bgmVolumeGain.gain.cancelScheduledValues(now);
    this.bgmVolumeGain.gain.setValueAtTime(0, now);

    this.radioNoiseMasterGain.gain.cancelScheduledValues(now);
    this.radioNoiseMasterGain.gain.setValueAtTime(0, now);
  }

  /**
   * 設定老舊收音機雜訊強度 radioNoiseLevel（0.0 ～ 1.0）
   */
  public setRadioNoiseLevel(
    level: number,
    rampSec: number = BGM_CONFIG.TIMING.SCREEN_FADE_SEC
  ): void {
    const clamped = Math.max(0, Math.min(1, level));
    this.currentRadioNoiseLevel = clamped;
    this.applyRadioNoiseParameters(clamped, rampSec);
  }

  /**
   * 一次設定場景目標音量、雜訊強度與平滑過渡秒數。
   * 若尚未開始播放且 volume > 0，會安全等待首次互動或立即啟動。
   */
  public applySceneMix(
    targetVolume: number,
    radioNoiseLevel: number,
    fadeSec: number = BGM_CONFIG.TIMING.SCREEN_FADE_SEC
  ): void {
    this.currentTargetVolume = targetVolume;
    this.currentTargetFadeSec = fadeSec;
    this.currentRadioNoiseLevel = radioNoiseLevel;
    if (targetVolume > 0) {
      this.instantMuted = false;
    }

    if (!this.hasStartedPlayback) {
      if (targetVolume > 0) {
        void this.beginPlayback(targetVolume, fadeSec, radioNoiseLevel);
      }
      return;
    }

    this.applyRadioNoiseParameters(radioNoiseLevel, fadeSec);
    this.rampVolume(targetVolume, fadeSec);
  }

  /** 取得目前全域靜音狀態 */
  public isMuted(): boolean {
    return this.isMutedState;
  }

  /** 設定全域靜音狀態並持久化至 localStorage */
  public setMuted(muted: boolean): void {
    this.isMutedState = muted;
    writeSavedMuted(muted);

    if (this.ctx && this.masterMuteGain) {
      const now = this.ctx.currentTime;
      this.masterMuteGain.gain.cancelScheduledValues(now);
      this.masterMuteGain.gain.setValueAtTime(muted ? 0 : 1, now);
    }

    this.muteListeners.forEach((listener) => listener(muted));
  }

  /** 切換全域靜音開關 */
  public toggleMute(): boolean {
    const next = !this.isMutedState;
    this.setMuted(next);
    return next;
  }

  /** 訂閱靜音狀態變化（供喇叭圖示按鈕使用） */
  public subscribeMute(listener: MuteListener): () => void {
    this.muteListeners.add(listener);
    return () => {
      this.muteListeners.delete(listener);
    };
  }
}

export const bgmEngine = new BgmRadioEngine();
