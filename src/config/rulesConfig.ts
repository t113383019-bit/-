/**
 * ============================================================================
 * 《一家人》遊玩規則（「監視系統使用說明」）與正常九宮格預覽設定檔 (rulesConfig.ts)
 * ----------------------------------------------------------------------------
 * 所有規則文字、粗體強調片段、外觀參數與九宮格固定基本圖路徑皆集中於此，
 * 並附上中文註解，方便您之後隨時調整文案或替換圖片。
 *
 * 注意：NORMAL_PREVIEW_CAMERAS 永遠只指向 8 張原本的「正常基本圖」，
 * 不論玩家目前進行到第幾夜，都絕對不會混入異常圖片。
 * ============================================================================
 */

/** 單行文字片段（支援部分文字加粗白色顯示） */
export interface RulesTextSegment {
  /** 文字內容 */
  text: string;
  /** true = 白色加粗強調；false / 省略 = 淺灰色一般字重 */
  bold?: boolean;
}

/** 單一規則段落區塊 */
export interface RulesSection {
  /** 段落小標題 */
  heading: string;
  /** 段落內每一行（每行由多個文字片段組成，方便局部加粗） */
  lines: RulesTextSegment[][];
}

/** 正常狀態九宮格預覽項目 */
export interface NormalPreviewCamera {
  /** 監視器序號（1～9） */
  id: number;
  /** 監視器編號（例如 CAM 01） */
  code: string;
  /** 監視器房間名稱（第 9 格可留空只顯示 CAM 09） */
  name: string;
  /** 正常版本基本圖路徑；第 9 格為 null 代表雪花雜訊與「訊號遺失」 */
  image: string | null;
  /** 是否為訊號遺失頻道（第 9 格） */
  isNoSignal?: boolean;
}

/** 規則畫面外觀與轉場參數設定 */
export const RULES_STYLE_CONFIG = {
  /** 主畫面背景變暗遮罩透明度（0.7 = 70% 黑色半透明） */
  BACKDROP_OPACITY: 0.7,
  /** 面板底色（深灰近黑） */
  PANEL_BG_COLOR: '#141414',
  /** 面板細邊框顏色 */
  PANEL_BORDER_COLOR: '#3c3c3c',
  /** 九宮格格線顏色（2px 深灰色） */
  GRID_LINE_COLOR: '#2f2f2f',
  /** 面板淡入與淡出時間（預設：0.5 秒 = 500ms） */
  FADE_DURATION_MS: 500,
  /** 放大檢視單支監視器的淡入／淡出時間（毫秒 ms） */
  ZOOM_FADE_DURATION_MS: 220,
  /** 手機左右滑動切換監視器的最小水平距離門檻（px） */
  SWIPE_THRESHOLD_PX: 42,
  /** 英文／等寬標題字體（VT323） */
  TITLE_FONT_FAMILY: "'VT323', monospace",
  /** 中文內文字體（Noto Sans TC） */
  BODY_FONT_FAMILY: "'Noto Sans TC', sans-serif",
  /** 頂部英文系統標題（VT323 風格） */
  SYSTEM_TITLE: 'CCTV SYSTEM MANUAL',
  /** 九宮格預覽上方的小標題 */
  PREVIEW_SECTION_TITLE: '正常的樣子',
  /** 第 9 格中央閃爍文字 */
  NO_SIGNAL_LABEL: '訊號遺失',
  /** 放大檢視右上角返回文字 */
  BACK_BUTTON_TEXT: '返回',
} as const;

/**
 * 遊戲規則文字內容陣列
 * ----------------------------------------------------------------------------
 * 每一個區塊包含 heading（白色小標題）與 lines（每一行文字）。
 * 若某幾個字要以「白色加粗」呈現，請設 bold: true。
 */
export const RULES_SECTIONS: RulesSection[] = [
  {
    heading: '監視規則',
    lines: [
      [{ text: '阿嬤出門了，要七天後才會回來。' }],
      [{ text: '每天晚上，這個家裡都會發生怪事。' }],
    ],
  },
  {
    heading: '遊戲玩法',
    lines: [
      [{ text: '・點擊任何一支監視器，就能放大畫面' }],
      [
        { text: '・在放大的畫面中，' },
        { text: '直接點擊怪事本身', bold: true },
        { text: '，就算找到了' },
      ],
      [{ text: '・每晚只會有一件怪事，出現在其中一支監視器裡' }],
    ],
  },
  {
    heading: '注意',
    lines: [
      [{ text: '・點錯位置，時間會往前跳 30 秒' }],
      [{ text: '・03:00 之前沒有找到，就會從第一夜重新開始' }],
      [{ text: '・努力撐過七夜吧' }],
    ],
  },
  {
    heading: '小提醒',
    lines: [
      [
        { text: '先記住這個家' },
        { text: '正常的樣子', bold: true },
        { text: '。' },
      ],
    ],
  },
];

/**
 * 正常狀態 3×3 九宮格預覽清單（固定基本圖）
 * ----------------------------------------------------------------------------
 * 依序對應：玄關1.png、客廳1.png、廚房1.png、走廊1.png、
 *           臥室1.png、神明廳1.png、儲藏室1.png、陽台1.png、CAM 09（訊號遺失）
 */
export const NORMAL_PREVIEW_CAMERAS: NormalPreviewCamera[] = [
  {
    id: 1,
    code: 'CAM 01',
    name: '玄關',
    image: '/assets/aistudio/__1_e7bf1e00.png', // 玄關1.png
  },
  {
    id: 2,
    code: 'CAM 02',
    name: '客廳',
    image: '/assets/aistudio/__1_63e67fb3.png', // 客廳1.png
  },
  {
    id: 3,
    code: 'CAM 03',
    name: '廚房',
    image: '/assets/aistudio/__1_e286e7f3.png', // 廚房1.png
  },
  {
    id: 4,
    code: 'CAM 04',
    name: '走廊',
    image: '/assets/aistudio/__1_594273f2.png', // 走廊1.png
  },
  {
    id: 5,
    code: 'CAM 05',
    name: '臥室',
    image: '/assets/aistudio/__1_a32985ce.png', // 臥室1.png
  },
  {
    id: 6,
    code: 'CAM 06',
    name: '神明廳',
    image: '/assets/aistudio/___1_05f3cf9a.png', // 神明廳1.png
  },
  {
    id: 7,
    code: 'CAM 07',
    name: '儲藏室',
    image: '/assets/aistudio/___1_2c9253ad.png', // 儲藏室1.png
  },
  {
    id: 8,
    code: 'CAM 08',
    name: '陽台',
    image: '/assets/aistudio/__1_5dc8096b.png', // 陽台1.png
  },
  {
    id: 9,
    code: 'CAM 09',
    name: '',
    image: null,
    isNoSignal: true, // 第 9 格固定顯示雪花雜訊與「訊號遺失」
  },
];
