/**
 * ============================================================================
 * 《一家人》開場流程設定檔
 * ----------------------------------------------------------------------------
 * 所有秒數（單位：毫秒 ms，1000 = 1 秒）、文字內容與圖片路徑都集中在此處，
 * 方便您之後隨時調整節奏與文案，無須修改核心邏輯。
 * ============================================================================
 */

export const INTRO_CONFIG = {
  /** localStorage 鍵名：用來記錄玩家是否已看過開場動畫 */
  STORAGE_KEY: 'yi_jia_ren_intro_seen_v1',

  /** 圖片資源路徑（放在 public/assets/aistudio/ 下） */
  ASSETS: {
    /** 第二段：主畫面背景圖（阿罵.png） */
    TITLE_BACKGROUND: '/assets/aistudio/___d646f37b.png',
    /** 第二段：主畫面遊戲標題圖片（一家伙仔.png） */
    TITLE_LOGO: '/assets/aistudio/_____fb138c0e.png',
  },

  /** 文字內容設定 */
  TEXT: {
    /** 遊戲主標題 */
    GAME_TITLE: '一家伙仔',
    /** 開始遊戲按鈕文字 */
    START_BUTTON: '開始遊戲',
    /** 開場播放期間右下角提示 */
    SKIP_HINT: '點擊跳過',
    /** 主畫面右下角極淡的重播開場文字（方便測試與回顧） */
    REPLAY_INTRO: '重播開場',
    /**
     * 第一段開場白四行文字
     * isEmphasis: true 代表第四行（上方多空出明顯距離、字體放大 2 倍）
     */
    INTRO_LINES: [
      {
        text: '爸爸失蹤後，媽媽變了一個人；一年後，她也不見了',
        isEmphasis: false,
      },
      {
        text: '社工把我送到鄉下，阿嬤是我在這世上最後的親人',
        isEmphasis: false,
      },
      {
        text: '阿嬤總是說',
        isEmphasis: false,
      },
      {
        text: '一家伙仔就是愛做伙。',
        isEmphasis: true,
      },
    ],
  },

  /** 時間與轉場秒數設定（單位：毫秒 ms） */
  TIMING: {
    /** 進入第一段時，先靜置在斑駁黑畫面 3 秒後再開始淡入開場白 */
    INTRO_INITIAL_DELAY: 3000,
    /** 每一行文字出現的間隔時間（預設：3 秒） */
    INTRO_LINE_INTERVAL: 3000,
    /** 每一行文字淡入動畫長度（預設：3 秒） */
    INTRO_LINE_FADE_IN: 3000,
    /** 四行文字「全部淡入完成後」停留時間（預設：3 秒） */
    INTRO_HOLD_AFTER_ALL: 3000,
    /** 第一段整體淡出到全黑的時間（預設：1.5 秒） */
    INTRO_FADE_OUT: 1500,

    /** 開場白淡出後，全黑停留時間（預設：1 秒） */
    BLACK_PAUSE_BEFORE_TITLE: 1000,
    /** 主畫面淡入時間（預設：1.5 秒） */
    TITLE_FADE_IN: 1500,

    /** 玩家點擊跳過時，柔和淡出到黑屏的時間 */
    SKIP_FADE_OUT: 650,
    /** 跳過後短暫全黑停頓，再淡入主畫面 */
    SKIP_BLACK_PAUSE: 250,

    /** 非首次進入時，全黑短暫停頓後淡入主畫面 */
    RETURNING_INITIAL_PAUSE: 200,

    /** 按下「開始遊戲」後，淡出到全黑的時間（預設：1.8 秒） */
    GAME_START_FADE_OUT: 1800,
  },

  /** 主畫面漂浮灰塵參數 */
  DUST: {
    /** 灰塵微粒數量（維持細微安靜，不要過密） */
    COUNT: 38,
    /** 最小／最大半徑（CSS 像素） */
    MIN_RADIUS: 0.65,
    MAX_RADIUS: 2.0,
    /** 最小／最大不透明度 */
    MIN_OPACITY: 0.12,
    MAX_OPACITY: 0.42,
  },
} as const;
