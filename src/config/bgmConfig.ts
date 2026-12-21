/**
 * ============================================================================
 * 背景音樂與老舊收音機音效設定檔 (bgmConfig.ts)
 * ----------------------------------------------------------------------------
 * 所有音樂清單、音量、淡入淡出時間、交叉淡化時間、頻率與雜訊間隔皆集中於此，
 * 方便您之後隨時調整氛圍，或直接於 PLAYLIST 新增第三首背景音樂。
 * ============================================================================
 */

export interface BgmTrackConfig {
  /** 音樂識別名稱（僅供註記與除錯辨識） */
  name: string;
  /** 音檔路徑（位於 public/assets/aistudio/ 下） */
  src: string;
  /** 單曲音量微調倍率（用於手動修正兩首歌的聽感響度，預設 1.0） */
  gain: number;
}

export const BGM_CONFIG = {
  /** localStorage 鍵名：記住玩家是否開啟靜音 */
  MUTE_STORAGE_KEY: 'yi_jia_ren_sound_muted_v1',

  /**
   * 播放清單陣列：依序無限循環（bgm1 → bgm2 → bgm1 → bgm2……）
   * 之後若要新增第三首，只要在此陣列最後補上一筆物件即可。
   */
  PLAYLIST: [
    {
      name: 'bgm1',
      src: '/assets/aistudio/bgm1_fd850da4.mp3',
      gain: 1.0,
    },
    {
      name: 'bgm2',
      src: '/assets/aistudio/bgm2_3ddbd15b.mp3',
      gain: 1.0,
    },
  ] as readonly BgmTrackConfig[],

  /**
   * 自動響度平衡目標 RMS（0～1）
   * 解碼音檔後會自動估算平均能量並將不同歌曲調整至接近一致，避免切換時一首特別大聲。
   */
  AUTO_NORMALIZE: {
    /** 是否啟用自動響度平衡 */
    ENABLED: true,
    /** 目標 RMS 響度 */
    TARGET_RMS: 0.16,
    /** 自動增益下限倍率（避免過度壓低） */
    MIN_GAIN: 0.4,
    /** 自動增益上限倍率（避免破音） */
    MAX_GAIN: 2.2,
  },

  /** 主輸出微調係數（確保 60% 音量時聽感舒適不破音） */
  MASTER_OUTPUT_SCALE: 0.95,

  /** 時間設定（單位：秒） */
  TIMING: {
    /** 開場白最後一句出現時，初次淡入播放的時間（預設：2 秒） */
    INITIAL_FADE_IN_SEC: 2.0,
    /** 歌曲快播完時，交叉淡化（crossfade）切換下一首的時間（預設：3 秒） */
    CROSSFADE_SEC: 3.0,
    /** 一般切換畫面時，音量平滑過渡的時間（預設：1.5 秒） */
    SCREEN_FADE_SEC: 1.5,
    /** 失敗 Jump Scare 出現「重新開始」按鈕後，淡入回 60% 的時間（預設：3 秒） */
    JUMPSCARE_RESTART_FADE_SEC: 3.0,
    /** 第七夜結局點開 CAM 09 密室後，慢慢降到 10% 的時間（預設：20 秒） */
    CAM9_ZOOM_FADE_SEC: 20.0,
    /** 結局進入尾聲（通關.jpeg）時，淡入至 40% 的時間（預設：3 秒） */
    EPILOGUE_FADE_IN_SEC: 3.0,
    /** 結局尾聲最後一句「連最後的孫子也...」出現時，淡出至靜音的時間（預設：2 秒） */
    EPILOGUE_LAST_LINE_FADE_OUT_SEC: 2.0,
    /** 結局進入通關頁面時，淡入回 60% 的時間（預設：3 秒） */
    CLEAR_SCREEN_FADE_IN_SEC: 3.0,
  },

  /** 各畫面目標音量（0.0 ～ 1.0） */
  VOLUMES: {
    /** 開場白、主畫面、我的日記、遊戲規則：60% */
    INTRO_AND_MENU: 0.6,
    /** 監視九宮格（含放大單一監視器）：30%（像從遠處傳來的聲音） */
    MONITOR_GRID: 0.3,
    /** 夜晚通關過場畫面：40% */
    NIGHT_CLEAR: 0.4,
    /** 第七夜結局放大檢視 CAM 09 後最終降到的音量：10% */
    CAM9_ZOOM_END: 0.1,
    /** 結局尾聲（通關.jpeg）：40% */
    EPILOGUE: 0.4,
    /** 結局通關頁面：60% */
    CLEAR_SCREEN: 0.6,
    /** 完全靜音 */
    SILENT: 0.0,
  },

  /**
   * 老舊收音機雜訊強度 radioNoiseLevel（0.0 ～ 1.0）
   * - 0.0：完全乾淨無雜訊（僅用於結局尾聲「通關.jpeg」）
   * - 0.3：開場、主畫面、日記、規則、第 1 夜
   * - 每多一夜 +0.1，第 7 夜達到 0.9
   */
  RADIO_NOISE: {
    /** 開場、主畫面、日記、遊戲規則 */
    INTRO_AND_MENU: 0.3,
    /** 第 1 夜起始雜訊強度 */
    NIGHT_1_BASE: 0.3,
    /** 每一夜增加的雜訊強度 */
    PER_NIGHT_STEP: 0.1,
    /** 夜數遞增雜訊的上限 */
    MAX_NIGHT_NOISE: 0.9,
    /** 夜晚通關過場畫面（沿用或輕微維持） */
    NIGHT_CLEAR: 0.3,
    /** 結局尾聲（通關.jpeg）：唯一完全乾淨無雜訊的段落 */
    EPILOGUE_CLEAN: 0.0,
    /** 結局通關頁面：恢復輕微老收音機質感 */
    CLEAR_SCREEN: 0.3,
  },

  /**
   * Web Audio 老舊收音機效果詳細參數
   * （當 radioNoiseLevel = 0 時，所有失真、音高飄移與雜訊都會自動完全歸零繞過）
   */
  RADIO_FX: {
    /** 輕微失真破音曲線強度（radioNoiseLevel = 1 時的最大值） */
    DISTORTION_AMOUNT_MAX: 32,
    /** 失真濕聲混合比例上限（0～1，避免破壞原本旋律） */
    DISTORTION_WET_MAX: 0.48,
    /** 收音機窄頻高通濾波頻率（Hz，模擬舊喇叭缺少超低頻） */
    VOICE_HIGHPASS_HZ: 165,
    /** 收音機低通濾波頻率（Hz，radioNoiseLevel 越高越悶越舊） */
    VOICE_LOWPASS_CLEAN_HZ: 18000,
    VOICE_LOWPASS_DIRTY_HZ: 3600,

    /** 播放速度／音高緩慢飄移範圍（0.98 ～ 1.02，模擬馬達或磁帶轉速不穩） */
    PITCH_DRIFT_MIN: 0.98,
    PITCH_DRIFT_MAX: 1.02,
    /** 音高飄移主週期（秒） */
    PITCH_DRIFT_PERIOD_SEC: 11.5,
    /** 音高飄移次週期（秒，疊加不規則感） */
    PITCH_DRIFT_SECONDARY_PERIOD_SEC: 4.7,

    /** 持續底噪（白噪音經帶通濾波） */
    HISS: {
      /** 帶通濾波中心頻率（Hz） */
      BANDPASS_HZ: 1650,
      /** 帶通濾波 Q 值 */
      BANDPASS_Q: 0.85,
      /** 底噪相對於音樂音量的基準比例（預設約 10%） */
      LEVEL_RATIO_TO_MUSIC: 0.1,
      /** 底噪緩衝區長度（秒） */
      BUFFER_DURATION_SEC: 3.0,
    },

    /** 隨機爆裂與劈啪雜音 */
    CRACKLE: {
      /** 每秒最小爆裂次數（低雜訊時） */
      MIN_BURSTS_PER_SEC: 2,
      /** 每秒最大爆裂次數（高雜訊時） */
      MAX_BURSTS_PER_SEC: 6,
      /** 單次爆裂最短時間（毫秒） */
      BURST_MIN_MS: 5,
      /** 單次爆裂最長時間（毫秒） */
      BURST_MAX_MS: 30,
      /** 一般小爆裂音量基準 */
      SMALL_POP_GAIN: 0.18,
      /** 較大爆裂最小間隔（秒） */
      BIG_POP_MIN_INTERVAL_SEC: 5,
      /** 較大爆裂最大間隔（秒） */
      BIG_POP_MAX_INTERVAL_SEC: 15,
      /** 較大爆裂音量基準 */
      BIG_POP_GAIN: 0.42,
      /** 爆裂濾波中心頻率（Hz） */
      FILTER_HZ: 2800,
    },

    /** 訊號斷訊（音樂瞬間壓低，只剩底噪，回復時伴隨爆音） */
    DROPOUT: {
      /** 兩次斷訊最小間隔（秒） */
      MIN_INTERVAL_SEC: 10,
      /** 兩次斷訊最大間隔（秒） */
      MAX_INTERVAL_SEC: 25,
      /** 音樂壓低到幾乎無聲的時間（預設：0.1 秒） */
      DUCK_RAMP_SEC: 0.1,
      /** 斷訊期間音樂殘留音量倍率（0.05 = 5%） */
      DUCK_LEVEL: 0.05,
      /** 斷訊最短持續時間（秒） */
      MIN_DURATION_SEC: 0.3,
      /** 斷訊最長持續時間（秒） */
      MAX_DURATION_SEC: 1.5,
      /** 訊號回復時音樂彈回時間（秒） */
      RECOVER_RAMP_SEC: 0.06,
      /** 斷訊期間底噪略微抬升倍率 */
      NOISE_BOOST_MULTIPLIER: 1.45,
    },

    /** 轉台掃頻雜音（每約 30 秒出現一次，1～2 秒快速掃頻） */
    SWEEP: {
      /** 平均間隔（秒） */
      BASE_INTERVAL_SEC: 30,
      /** 間隔隨機浮動幅度（±秒） */
      INTERVAL_JITTER_SEC: 6,
      /** 掃頻最短持續時間（秒） */
      MIN_DURATION_SEC: 1.0,
      /** 掃頻最長持續時間（秒） */
      MAX_DURATION_SEC: 2.0,
      /** 帶通濾波掃頻低頻（Hz） */
      FREQ_LOW_HZ: 420,
      /** 帶通濾波掃頻高頻（Hz） */
      FREQ_HIGH_HZ: 4200,
      /** 掃頻雜音增益上限 */
      NOISE_GAIN: 0.28,
      /** 微弱收音機哨音（外差干擾）增益上限 */
      WHISTLE_GAIN: 0.032,
      /** 哨音掃頻範圍（Hz） */
      WHISTLE_LOW_HZ: 680,
      WHISTLE_HIGH_HZ: 3400,
    },
  },
} as const;

/** 計算指定夜數的 radioNoiseLevel（第 1 夜 0.3，每夜 +0.1，第 7 夜 0.9） */
export function getNightRadioNoiseLevel(night: number): number {
  const clampedNight = Math.max(1, Math.min(7, night));
  const raw =
    BGM_CONFIG.RADIO_NOISE.NIGHT_1_BASE +
    (clampedNight - 1) * BGM_CONFIG.RADIO_NOISE.PER_NIGHT_STEP;
  return Math.min(BGM_CONFIG.RADIO_NOISE.MAX_NIGHT_NOISE, Number(raw.toFixed(2)));
}
