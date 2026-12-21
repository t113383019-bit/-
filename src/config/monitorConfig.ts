/**
 * ============================================================================
 * 《一家人》監視器九宮格與夜晚計時設定檔 (monitorConfig.ts)
 * ----------------------------------------------------------------------------
 * 所有監視器名稱、圖片路徑、字體名稱、起始/失敗時間與時間流速倍率
 * 都集中在這個檔案並附上中文註解，方便您之後替換異常圖片、調整字體或測試換日。
 * ============================================================================
 */

export interface CameraConfig {
  /** 監視器序號（1～9） */
  id: number;
  /** 監視器編號文字（顯示在畫面左上角，例如 CAM 01） */
  code: string;
  /** 監視器場景名稱（點擊放大後顯示在編號旁） */
  name: string;
  /** 正常版本圖片路徑；第 9 格為 null 代表訊號遺失（動態雜訊） */
  image: string | null;
  /** 預留：異常版本圖片路徑（之後串接找異常系統時使用） */
  anomalyImage?: string | null;
  /** 是否為訊號遺失頻道 */
  isNoSignal?: boolean;
  /** 每格錯開的亮度閃爍動畫週期（秒） */
  flickerDurationSec: number;
  /** 每格錯開的亮度閃爍負延遲（秒），確保一進入畫面就不同步 */
  flickerDelaySec: number;
}

/**
 * 監視器 1～9 設定陣列
 * 順序：由左往右、由上到下
 */
export const CAMERA_LIST: CameraConfig[] = [
  {
    id: 1,
    code: 'CAM 01',
    name: '玄關',
    image: '/assets/aistudio/__1_e7bf1e00.png',
    anomalyImage: null,
    flickerDurationSec: 7.3,
    flickerDelaySec: -1.1,
  },
  {
    id: 2,
    code: 'CAM 02',
    name: '客廳',
    image: '/assets/aistudio/__1_63e67fb3.png',
    anomalyImage: null,
    flickerDurationSec: 9.1,
    flickerDelaySec: -4.2,
  },
  {
    id: 3,
    code: 'CAM 03',
    name: '廚房',
    image: '/assets/aistudio/__1_e286e7f3.png',
    anomalyImage: null,
    flickerDurationSec: 6.7,
    flickerDelaySec: -2.8,
  },
  {
    id: 4,
    code: 'CAM 04',
    name: '走廊',
    image: '/assets/aistudio/__1_594273f2.png',
    anomalyImage: null,
    flickerDurationSec: 8.4,
    flickerDelaySec: -5.6,
  },
  {
    id: 5,
    code: 'CAM 05',
    name: '臥室',
    image: '/assets/aistudio/__1_a32985ce.png',
    anomalyImage: null,
    flickerDurationSec: 10.2,
    flickerDelaySec: -3.4,
  },
  {
    id: 6,
    code: 'CAM 06',
    name: '神明廳',
    image: '/assets/aistudio/___1_05f3cf9a.png',
    anomalyImage: null,
    flickerDurationSec: 7.9,
    flickerDelaySec: -6.1,
  },
  {
    id: 7,
    code: 'CAM 07',
    name: '儲藏室',
    image: '/assets/aistudio/___1_2c9253ad.png',
    anomalyImage: null,
    flickerDurationSec: 6.3,
    flickerDelaySec: -0.9,
  },
  {
    id: 8,
    code: 'CAM 08',
    name: '陽台',
    image: '/assets/aistudio/__1_5dc8096b.png',
    anomalyImage: null,
    flickerDurationSec: 8.9,
    flickerDelaySec: -4.9,
  },
  {
    id: 9,
    code: 'CAM 09',
    name: 'NO SIGNAL',
    image: null,
    anomalyImage: null,
    isNoSignal: true,
    flickerDurationSec: 5.5,
    flickerDelaySec: -2.0,
  },
];

/**
 * 監視器介面英文與數字字體設定
 * ----------------------------------------------------------------------------
 * 目前使用 'VT323'（已由 Google Fonts 引入）。
 * 之後若想比較其他字體，例如 'Share Tech Mono'、'IBM Plex Mono'、'Courier Prime'，
 * 只需同步更新 index.html 的 Google Fonts 連結並修改此處字體名稱即可。
 */
export const MONITOR_FONT_FAMILY = "'VT323', monospace";

/** 單一異常點擊判定範圍（以圖片寬高百分比 0～100 表示） */
export interface AnomalyRegion {
  /** 左上角 X 座標百分比（0～100） */
  x: number;
  /** 左上角 Y 座標百分比（0～100） */
  y: number;
  /** 寬度百分比（0～100） */
  w: number;
  /** 高度百分比（0～100） */
  h: number;
  /** 範圍說明（標記模式顯示用，方便核對） */
  label: string;
}

/** 單一夜的固定異常設定 */
export interface NightAnomalyConfig {
  /** 對應夜數（1～7） */
  night: number;
  /** 本夜角色名稱 */
  character: string;
  /** 對應 CAMERA_LIST 的監視器 id（依實際房間場景對應） */
  cameraId: number;
  /** 房間名稱備註 */
  roomName: string;
  /** 異常版本圖片路徑 */
  image: string;
  /** 可點擊判定範圍陣列（支援一個或多個框，點中任一框即算找到異常） */
  regions: AnomalyRegion[];
}

/** 找異常互動回饋參數設定 */
export const ANOMALY_CONFIG = {
  /** 點中異常後，紅色蠟筆圈停留多久才呼叫 nightCleared()（預設：1.5 秒 = 1500ms） */
  HIT_CIRCLE_HOLD_MS: 1500,
  /** 點錯時，紅色蠟筆叉叉顯示時間（毫秒） */
  MISS_X_DURATION_MS: 900,
  /** 點錯時，畫面閃爍雜訊時間（毫秒） */
  MISS_STATIC_FLASH_MS: 450,
  /** 點錯時，遊戲時間往前快轉懲罰秒數（預設：30 秒） */
  MISS_TIME_PENALTY_SECONDS: 30,
} as const;

/**
 * 七夜固定異常設定陣列
 * ----------------------------------------------------------------------------
 * 每一夜固定只有一個指定異常，不再隨機：
 *   - 進入該夜時，將 cameraId 對應的監視器換成 image，其餘 7 支與 CAM 09 維持原本狀態
 *   - 進入下一夜時，自動換回基本圖
 *   - 範圍皆為圖片百分比 (x, y, w, h)，對應實際房間場景的監視器編號：
 *       玄關 = id 1、客廳 = id 2、走廊 = id 4、臥室 = id 5、神明廳 = id 6、陽台 = id 8
 */
export const NIGHT_ANOMALIES: NightAnomalyConfig[] = [
  {
    night: 1,
    character: '阿公',
    cameraId: 5, // 臥室
    roomName: '主臥室',
    image: '/assets/aistudio/______ae532e34.png',
    regions: [
      { x: 67, y: 25, w: 19, h: 22, label: '衣櫃上的兩個囍字' },
    ],
  },
  {
    night: 2,
    character: '大伯',
    cameraId: 6, // 神明廳
    roomName: '神明桌',
    image: '/assets/aistudio/_______61a96772.jpeg',
    regions: [
      { x: 30, y: 0, w: 8, h: 42, label: '左邊對聯' },
      { x: 61, y: 0, w: 8, h: 42, label: '右邊對聯' },
    ],
  },
  {
    night: 3,
    character: '姑姑',
    cameraId: 1, // 玄關
    roomName: '玄關',
    image: '/assets/aistudio/______391cb555.jpeg',
    regions: [
      { x: 38, y: 32, w: 16, h: 42, label: '行李箱和高跟鞋' },
      { x: 20, y: 30, w: 9, h: 9, label: '鞋櫃上的護照' },
    ],
  },
  {
    night: 4,
    character: '大伯母',
    cameraId: 1, // 玄關
    roomName: '玄關',
    image: '/assets/aistudio/______d2a011e2.jpeg',
    regions: [
      { x: 14, y: 68, w: 23, h: 30, label: '整排拖鞋' },
    ],
  },
  {
    night: 5,
    character: '堂哥',
    cameraId: 8, // 陽台
    roomName: '後陽台',
    image: '/assets/aistudio/______176f1527.jpeg',
    regions: [
      { x: 57, y: 58, w: 41, h: 37, label: '所有酒瓶' },
    ],
  },
  {
    night: 6,
    character: '爸爸',
    cameraId: 2, // 客廳
    roomName: '客廳',
    image: '/assets/aistudio/______90e15023.png',
    regions: [
      { x: 19, y: 34, w: 36, h: 42, label: '長沙發' },
      { x: 6, y: 73, w: 32, h: 27, label: '左下角單人椅' },
    ],
  },
  {
    night: 7,
    character: '媽媽',
    cameraId: 4, // 走廊
    roomName: '走廊',
    image: '/assets/aistudio/______df741083.jpeg',
    regions: [
      { x: 72, y: 20, w: 15, h: 53, label: '右牆月曆' },
    ],
  },
];

/** 取得指定夜數的固定異常設定 */
export function getAnomalyForNight(night: number): NightAnomalyConfig | undefined {
  return NIGHT_ANOMALIES.find((item) => item.night === night);
}

/**
 * 夜晚計時與流程秒數設定
 * ----------------------------------------------------------------------------
 * 開發測試時，可將 TIME_SPEED_MULTIPLIER 改成 10（或更高），
 * 就不必每次等待實際 5 分鐘。
 */
export const NIGHT_CONFIG = {
  /** 遊戲總夜數（第 1 夜 ～ 第 7 夜） */
  TOTAL_NIGHTS: 7,

  /** 每一夜的起始遊戲時間（時、分、秒）：02:55:00 */
  START_TIME: {
    hour: 2,
    minute: 55,
    second: 0,
  },

  /** 每一夜的失敗截止時間（時、分、秒）：03:00:00 */
  FAIL_TIME: {
    hour: 3,
    minute: 0,
    second: 0,
  },

  /** 距離失敗時間剩餘幾秒時進入緊張警示狀態（預設：30 秒，即 02:59:30 起） */
  DANGER_LAST_SECONDS: 30,

  /** 時間流速倍率（預設 1 倍；測試時可改為 10 倍等數值） */
  TIME_SPEED_MULTIPLIER: 1,

  /** 進入九宮格時，先維持全黑的毫秒數（預設：1000ms = 1 秒） */
  BOOT_BLACK_DELAY_MS: 1000,

  /** 監視主機開機時，每一格依序亮起的間隔毫秒數（預設：150ms = 0.15 秒） */
  BOOT_CELL_INTERVAL_MS: 150,

  /** 點擊監視器放大與縮回的動畫毫秒數（預設：300ms = 0.3 秒） */
  ZOOM_TRANSITION_MS: 300,

  /** 遊戲失敗時，九宮格全部變成雜訊持續的毫秒數（預設：1500ms = 1.5 秒） */
  FAIL_STATIC_DURATION_MS: 1500,

  /** 遊戲失敗後，淡出到全黑的毫秒數 */
  FAIL_FADE_OUT_MS: 1200,

  /** 通關顯示「第 X 夜　平安度過」停留的毫秒數 */
  CLEAR_MESSAGE_HOLD_MS: 2400,

  /** 通關過場淡入／淡出毫秒數 */
  CLEAR_FADE_MS: 900,

  /** 是否顯示開發測試按鈕（標記模式、回到主畫面、測試失敗、測試通關）；設為 true 可暫時重新開啟 */
  SHOW_DEV_BUTTONS: true,

  /** 手機放大檢視監視器時，左右滑動切換畫面的最小水平距離（px） */
  SWIPE_THRESHOLD_PX: 42,
} as const;

/**
 * 遊戲失敗 Jump Scare 三階段參數設定
 * ----------------------------------------------------------------------------
 * 所有秒數（ms）、縮放比例、震動強度與台詞皆集中在此，方便您微調恐怖節奏。
 */
export const JUMP_SCARE_CONFIG = {
  /** 失敗瞬間切換的驚嚇圖片路徑（失敗.png） */
  IMAGE_PATH: '/assets/aistudio/___c0a55918.png',

  // --- 第一階段：異常的安靜 ---
  /** 九宮格從 CAM 01 到 CAM 09 依序熄滅的間隔時間（預設：0.2 秒 = 200ms） */
  CELL_SHUTDOWN_INTERVAL_MS: 200,
  /** 全部熄滅後，畫面淡出至全黑的時間（預設：1.5 秒 = 1500ms） */
  SILENCE_FADE_OUT_MS: 1500,
  /** 接續全黑之後顯示的阿嬤台詞（白色蠟筆字 → 漸變紅色） */
  GRANDMA_LINE: '孩子，你在做什麼？',
  /** 前導台詞逐字浮現的間隔時間（預設：0.15 秒 = 150ms） */
  PRE_SCARE_CHAR_INTERVAL_MS: 150,
  /** 完整句子出現後停留與由白漸變成紅色的持續時間（預設：2 秒 = 2000ms） */
  PRE_SCARE_LINE_HOLD_MS: 2000,

  // --- 第二階段：Jump Scare ---
  /** 圖片出現瞬間的起始縮放比例（預設：1.3 = 130%） */
  SLAM_START_SCALE: 1.3,
  /** 圖片從 130% 撲向鏡頭縮放到 100% 的時間（預設：0.15 秒 = 150ms） */
  SLAM_DURATION_MS: 150,
  /** 畫面劇烈震動持續時間（預設：0.6 秒 = 600ms） */
  SHAKE_DURATION_MS: 600,
  /** 震動初始最大位移強度（像素，會隨時間由大到小衰減） */
  SHAKE_MAX_OFFSET_PX: 34,
  /** 震動初始最大旋轉角度（度，會隨時間由大到小衰減） */
  SHAKE_MAX_ROTATE_DEG: 2.2,
  /** 最開始整張畫面閃白光的持續時間（預設：0.1 秒 = 100ms） */
  WHITE_FLASH_MS: 100,
  /** 隨機橫向撕裂／RGB 錯位最小間隔（預設：0.1 秒 = 100ms） */
  GLITCH_MIN_INTERVAL_MS: 100,
  /** 隨機橫向撕裂／RGB 錯位最大間隔（預設：0.3 秒 = 300ms） */
  GLITCH_MAX_INTERVAL_MS: 300,
  /** 每次撕裂持續時間（毫秒） */
  GLITCH_DURATION_MS: 95,
  /** 震動結束後，圖片維持雜訊與撕裂再停留的時間（預設：1.5 秒 = 1500ms） */
  HOLD_AFTER_SHAKE_MS: 1500,
  /** 驚嚇音效總長度（秒，預設：1.0 秒） */
  AUDIO_DURATION_SEC: 1.0,
  /** 驚嚇音效整體音量（0.0 ～ 1.0） */
  AUDIO_MASTER_VOLUME: 0.9,

  // --- 第三階段：收尾畫面 ---
  /** 瞬間切成全黑後靜止多久才淡入「你被發現了。」（預設：1.5 秒 = 1500ms） */
  BLACK_HOLD_BEFORE_SUBTITLE_MS: 1500,
  /** 下方灰色小字內容 */
  SUBTITLE_TEXT: '你被發現了。',
  /** 灰色小字淡入後再過多久淡入「重新開始」按鈕（預設：1 秒 = 1000ms） */
  HOLD_BEFORE_RESTART_MS: 1000,
  /** 灰色小字與按鈕的淡入時間（毫秒） */
  TEXT_FADE_IN_MS: 900,
} as const;

/**
 * 第七夜通關結局流程設定
 * ----------------------------------------------------------------------------
 * 第七夜呼叫 nightCleared() 後觸發：顯示過場文字 → 返回九宮格、時間從 03:00:00 續走
 * → REC 消失 1 秒後恢復 → CAM 09 劇烈雜訊 1.5 秒後恢復為 密室.png（模糊、昏暗、加重雜訊、紅框呼吸）
 * → 點擊 CAM 09 照原本方式放大（無模糊、亮度正常、保留雜訊與掃描線），停留最多 20 秒或任何操作即進入【階段三】。
 */
export const ENDING_CONFIG = {
  /** 密室圖片路徑（密室.png） */
  SECRET_ROOM_IMAGE: '/assets/aistudio/___02c41c3f.png',
  /** 第七夜通關過場顯示文字（取代「第 7 夜　平安度過」） */
  CLEAR_TEXT: '阿嬤早上就會回來了',
  /** 結局時 CAM 09 的第二行名稱 */
  CAM9_ENDING_NAME: '???',
  /** 回到九宮格後，「● REC」紅點消失的持續時間（預設：1 秒 = 1000ms） */
  REC_HIDE_DURATION_MS: 1000,
  /** CAM 09 雪花雜訊突然變得劇烈的持續時間（預設：1.5 秒 = 1500ms） */
  CAM9_INTENSE_STATIC_MS: 1500,
  /** 其他 8 支監視器在 CAM 09 恢復同時輕微閃爍一次的持續時間（毫秒） */
  OTHER_CAM_BLINK_MS: 220,
  /** CAM 09 密室縮圖模糊強度（CSS blur px） */
  SECRET_BLUR_PX: 6,
  /** CAM 09 密室縮圖亮度（0.35 = 35%） */
  SECRET_BRIGHTNESS: 0.35,
  /** CAM 09 放大檢視最多停留時間（預設：20 秒 = 20000ms） */
  SECRET_ROOM_ZOOM_MAX_MS: 20000,
} as const;

/**
 * 第七夜結局【階段三：阿嬤發現了】參數設定
 * ----------------------------------------------------------------------------
 * 所有秒數（ms）、音效參數與阿嬤台詞集中於此，方便您之後微調演出節奏。
 */
export const ENDING_STAGE3_CONFIG = {
  /** 觸發瞬間中央顯示的白色等寬文字 */
  NO_SIGNAL_BANNER: 'CAM 09　NO SIGNAL',
  /** 靜止畫面＋NO SIGNAL 停留多久後變成全螢幕雜訊（預設：0.5 秒 = 500ms） */
  FREEZE_BEFORE_STATIC_MS: 500,
  /** 全螢幕雜訊持續時間（預設：0.7 秒 = 700ms） */
  STATIC_DURATION_MS: 700,
  /** 全黑靜止多久後播放開門吱呀聲（預設：2 秒 = 2000ms） */
  BLACK_SILENCE_BEFORE_CREAK_MS: 2000,
  /** 開門吱呀聲長度（秒） */
  CREAK_DURATION_SEC: 2.8,
  /** 開門吱呀聲主音量（0.0 ～ 1.0） */
  CREAK_VOLUME: 0.65,
  /** 播放吱呀聲後停留多久才開始出現第一句台詞（毫秒） */
  HOLD_AFTER_CREAK_MS: 2400,
  /** 每一句逐字出現的間隔時間（預設：0.15 秒 = 150ms） */
  CHAR_INTERVAL_MS: 150,
  /** 一般台詞完整出現後停留時間（預設：2 秒 = 2000ms） */
  LINE_HOLD_MS: 2000,
  /** 一般台詞淡出動畫時間（毫秒） */
  LINE_FADE_OUT_MS: 700,
  /** 前一句淡出完成後，距離下一句出現的停頓（毫秒） */
  GAP_BETWEEN_LINES_MS: 350,
  /** 最後一句（紅色蠟筆字置中）完整出現後停留時間（預設：3 秒 = 3000ms） */
  FINAL_LINE_HOLD_MS: 3000,
  /** 最後一句瞬間全黑後靜止多久才顯示最終過場文字（預設：3 秒 = 3000ms） */
  FINAL_BLACK_HOLD_MS: 3000,
  /** 最終顯示文字（沿用原本 nightCleared() 的文字樣式與淡入設定） */
  FINAL_CLEAR_TEXT: '第 7 夜　平安度過...?',
  /** 「第 7 夜　平安度過...?」淡入完成後停留多久再淡出進入【階段四：尾聲】（毫秒） */
  FINAL_TEXT_HOLD_MS: 2800,
  /** 阿嬤的台詞（前 6 句白色蠟筆字於畫面下方三分之一，最後 1 句紅色蠟筆字放大於正中央） */
  DIALOGUE_LINES: [
    '乖孫，你看到了喔。',
    '他們都不完美，阿嬤知道。',
    '阿公花心，大伯愛賭，你媽媽會打你……',
    '可是，他們都是阿嬤的家人啊。',
    '一家伙仔，就是愛永遠做伙。',
  ],
} as const;

/**
 * 第七夜結局【階段四：尾聲】參數設定
 * ----------------------------------------------------------------------------
 * 所有秒數（ms）、背景透明度、模糊強度與尾聲台詞陣列皆集中於此。
 */
export const ENDING_STAGE4_CONFIG = {
  /** 尾聲背景圖路徑（通關.jpeg） */
  BACKGROUND_IMAGE: '/assets/aistudio/___6cdd9a9a.jpeg',
  /** 尾聲背景圖淡入時間（毫秒） */
  BG_FADE_IN_MS: 1800,
  /** 尾聲背景圖透明度（0.0 ～ 1.0） */
  BG_OPACITY: 0.72,
  /** 尾聲背景圖模糊程度（CSS blur px，0 為不模糊） */
  BG_BLUR_PX: 2,
  /** 尾聲背景圖暗層遮罩透明度（0.0 ～ 1.0，提升白色宋體文字可讀性） */
  OVERLAY_DARKNESS: 0.52,
  /** 背景淡入後等待多久開始淡入第一句尾聲台詞（毫秒） */
  FIRST_LINE_DELAY_MS: 1200,
  /** 兩句尾聲台詞之間的淡入間隔時間（預設：3 秒 = 3000ms） */
  LINE_INTERVAL_MS: 3000,
  /** 每一句尾聲台詞淡入時間（毫秒） */
  LINE_FADE_IN_MS: 1500,
  /** 全部台詞出現後停留時間（預設：3 秒 = 3000ms） */
  HOLD_AFTER_ALL_MS: 3000,
  /** 整個尾聲畫面淡出到全黑的時間（毫秒） */
  FADE_OUT_MS: 1800,
  /** 尾聲台詞陣列（白色 Noto Serif TC），方便您之後直接修改 */
  EPILOGUE_LINES: [
    '聽說巷口那大姊的事了嗎?',
    '唉，老公跟人跑了，女兒出國就再也沒回來過，\n連最後的孫子也...',
  ],
} as const;

/**
 * 第七夜結局【階段五：通關頁面】參數設定
 * ----------------------------------------------------------------------------
 * 所有文字內容、淡入秒數與透明度皆集中於此，方便微調。
 */
export const ENDING_STAGE5_CONFIG = {
  /** 進入通關頁面前的全黑短暫停頓（毫秒） */
  BLACK_PAUSE_BEFORE_MS: 700,
  /** 整個通關頁面淡入時間（毫秒） */
  FADE_IN_MS: 1800,
  /** 主標題（白色蠟筆字） */
  TITLE: '一家人',
  /** 標題下方副標文字 */
  SUBTITLE: '你看清楚了。',
  /** 統計夜晚總數文案模板（{count} 會替換為玩家實際遊玩過的夜晚總數） */
  NIGHTS_SUMMARY_TEMPLATE: '從第一夜到真相，你總共經歷了 {count} 個夜晚。',
  /** 「完整故事」按鈕文字 */
  STORY_BUTTON_TEXT: '完整故事',
  /** 「重新開始」按鈕文字 */
  RESTART_BUTTON_TEXT: '重新開始',
  /** 最下方極淡致謝小字 */
  FOOTER_TEXT: '謝謝你，陪阿嬤度過這七個夜晚。',
  /** 最下方致謝小字透明度（0.0 ～ 1.0） */
  FOOTER_OPACITY: 0.36,
} as const;

/** 工具函式：將 時/分/秒 轉成當日總秒數 */
export function timeToSeconds(t: { hour: number; minute: number; second: number }): number {
  return t.hour * 3600 + t.minute * 60 + t.second;
}

/** 計算指定夜晚的固定日期（裝置當下真實日期 − (7 − currentNight) 天） */
export function getFixedDateForNight(night: number): string {
  const now = new Date();
  const offsetDays = NIGHT_CONFIG.TOTAL_NIGHTS - night;
  // 使用 Date 建構式自動處理跨月、跨年與閏年
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offsetDays);
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, '0');
  const day = String(target.getDate()).padStart(2, '0');
  return `${year} / ${month} / ${day}`;
}

/** 將總秒數格式化為 HH:mm:ss */
export function formatSecondsToHMS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600) % 24;
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
