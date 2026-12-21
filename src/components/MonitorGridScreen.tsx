/**
 * ============================================================================
 * 監視器九宮格主畫面元件 (MonitorGridScreen.tsx)
 * ----------------------------------------------------------------------------
 * 包含完整遊戲主畫面功能：
 *   - 老舊電視／監視主機外框，內部維持 3×3（每格 16:9，2px 深灰細線分隔）
 *   - 開機動畫：先全黑 1 秒，再由 CAM 01～CAM 09 依序亮起（每格間隔 0.15 秒）
 *   - 左上方固定日期時間（YYYY / MM / DD　HH:mm:ss），放大檢視時仍常駐顯示
 *   - 7 夜日期計算與精準時間戳記計時（預設 02:55:00 → 03:00:00，最後 30 秒變暗紅急閃）
 *   - 點擊任一格以 0.3 秒動畫從原位放大至全螢幕 16:9；支援 ESC、點擊空白處、「返回」與左右方向鍵
 *   - 時間到達 03:00:00 判定失敗：9 格同時變雜訊 1.5 秒 → 淡出全黑 → 「重新開始」重置為第 1 夜
 *   - 預留 nightCleared() 函式，並附上右下角開發測試按鈕「測試通關」
 * ============================================================================
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ANOMALY_CONFIG,
  CAMERA_LIST,
  ENDING_CONFIG,
  JUMP_SCARE_CONFIG,
  MONITOR_FONT_FAMILY,
  NIGHT_CONFIG,
  formatSecondsToHMS,
  getAnomalyForNight,
  getFixedDateForNight,
  timeToSeconds,
} from '../config/monitorConfig';
import { BGM_CONFIG, getNightRadioNoiseLevel } from '../config/bgmConfig';
import { bgmEngine } from '../utils/bgmEngine';
import { stopScareAudio, unlockScareAudio } from '../utils/scareAudio';
import {
  AnomalyFeedbackOverlay,
  ClickFeedbackState,
} from './AnomalyFeedbackOverlay';
import { DiaryModal } from './DiaryModal';
import { EndingEpilogueAndClear } from './EndingEpilogueAndClear';
import { EndingStage3Overlay } from './EndingStage3Overlay';
import { JumpScareOverlay } from './JumpScareOverlay';
import { MonitorCell } from './MonitorCell';
import { SoundToggleButton } from './SoundToggleButton';
import {
  AtmosphereFlags,
  ZoomAtmosphereEffects,
  rollRandomAtmosphere,
} from './ZoomAtmosphereEffects';

/** 九宮格整體運作狀態 */
type MonitorScreenState =
  | 'booting'          // 全黑 1 秒＋九格依序開機亮起中
  | 'playing'          // 正常監視與倒數計時中
  | 'fail_shutdown'    // 失敗第一階段：異常的安靜（停在 03:00:00、REC 停閃、逐格熄滅＋淡出 1.5 秒）
  | 'fail_jumpscare'   // 失敗第二、三階段：前導台詞 → Jump Scare → 你被發現了 → 重新開始
  | 'night_clear'      // 通關過場：顯示「第 X 夜　平安度過」或第七夜「阿嬤早上就回來了」
  | 'ending_active'    // 第七夜結局互動中：時間從 03:00:00 續走不失敗，等待玩家點擊 CAM 09 放大觀看
  | 'ending_stage3'    // 第七夜結局【階段三：阿嬤發現了】
  | 'ending_epilogue'; // 第七夜結局【階段四：尾聲】與【階段五：通關頁面】

interface ZoomTransformState {
  cameraIndex: number;
  transform: string;
  isClosing: boolean;
  readyToAnimate: boolean;
  /** 此次放大檢視隨機抽中的氛圍效果（可複選：灰塵、飛蠅、燈光閃爍） */
  effects: AtmosphereFlags;
}

interface MonitorGridScreenProps {
  /** 測試用：回到遊戲主畫面的回呼函式（之後刪除測試按鈕時可一併移除） */
  onReturnToTitle?: () => void;
  /** 通關頁面點擊「重新開始」：回到遊戲開頭的開場白（重置夜晚總數） */
  onRestartFromEnding?: () => void;
}

const START_SECONDS = timeToSeconds(NIGHT_CONFIG.START_TIME);
const FAIL_SECONDS = timeToSeconds(NIGHT_CONFIG.FAIL_TIME);

export const MonitorGridScreen: React.FC<MonitorGridScreenProps> = ({
  onReturnToTitle,
  onRestartFromEnding,
}) => {
  // 本次通關實際經歷過的夜晚總數（進入監視器即為第 1 夜，之後每開始新夜晚 +1；通關重開時歸零）
  const [totalNightsPlayed, setTotalNightsPlayed] = useState<number>(1);
  // 目前夜數（1～7）
  const [currentNight, setCurrentNight] = useState<number>(1);
  // 本夜固定日期字串（進入該夜時計算一次，避免跨午夜跳動）
  const [nightDateString, setNightDateString] = useState<string>(() => getFixedDateForNight(1));
  // 當前顯示的遊戲時間（秒）
  const [gameSeconds, setGameSeconds] = useState<number>(START_SECONDS);
  // 主畫面狀態機
  const [screenState, setScreenState] = useState<MonitorScreenState>('booting');
  // 每一格的開機／熄滅狀態（支援開機依序亮起與失敗依序熄滅）
  const [poweredCells, setPoweredCells] = useState<boolean[]>(() =>
    CAMERA_LIST.map(() => false)
  );

  // 遮罩透明度（用於失敗淡出與換夜過場）
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0);
  const [overlayDuration, setOverlayDuration] = useState<number>(0);
  // 通關文字顯示內容
  const [clearText, setClearText] = useState<string>('');
  const [clearTextVisible, setClearTextVisible] = useState<boolean>(false);

  // 第七夜結局相關狀態
  const [hideRec, setHideRec] = useState<boolean>(false);
  const [cam9EndingPhase, setCam9EndingPhase] = useState<'normal' | 'intense_static' | 'secret_room'>('normal');
  const [otherCamBlink, setOtherCamBlink] = useState<boolean>(false);
  // 進入【階段三】瞬間凍結的時間字串
  const [frozenEndingTime, setFrozenEndingTime] = useState<string>('');
  // 階段三起始步驟（正式流程從 frozen 開始；測試按鈕直接跳 final_text）
  const [stage3InitialStep, setStage3InitialStep] = useState<'frozen' | 'final_text'>('frozen');

  // 放大檢視狀態（null 代表九宮格模式）
  const [zoomState, setZoomState] = useState<ZoomTransformState | null>(null);

  // 找異常互動狀態：標記模式、點擊回饋（蠟筆圈／叉叉）、點錯雜訊閃爍
  const [markerMode, setMarkerMode] = useState<boolean>(false);
  const [clickFeedback, setClickFeedback] = useState<ClickFeedbackState | null>(null);
  const [missStaticActive, setMissStaticActive] = useState<boolean>(false);
  // 九宮格右下角「我的日記」彈窗開關
  const [diaryOpen, setDiaryOpen] = useState<boolean>(false);

  // 計時起點真實時間戳記（避免累加計時誤差）
  const nightStartTimestampRef = useRef<number | null>(null);
  // 點錯懲罰累計秒數（每次點錯 +30 秒，換夜時歸零）
  const penaltySecondsRef = useRef<number>(0);
  // 本夜是否已點中異常（防止 1.5 秒內重複點擊或誤觸關閉）
  const anomalyResolvedRef = useRef<boolean>(false);
  // 回饋圖案遞增 key
  const feedbackSeqRef = useRef<number>(0);
  // 記錄最新遊戲秒數（讓 enterEndingStage3 維持穩定參考，避免每秒重設 20 秒倒數）
  const gameSecondsRef = useRef<number>(gameSeconds);
  gameSecondsRef.current = gameSeconds;
  // 記錄每一格的 DOM 元素，用來計算 0.3 秒從原位放大的起始座標
  const cellRefs = useRef<(HTMLDivElement | null)[]>([]);
  // 記錄放大後 16:9 視窗目標容器
  const zoomTargetRef = useRef<HTMLDivElement | null>(null);
  // 受管理的計時器陣列
  const timersRef = useRef<number[]>([]);
  // 失敗／通關防重複觸發旗標
  const roundEndedRef = useRef<boolean>(false);
  // 手機觸控左右滑動切換監視器的座標紀錄
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const didSwipeRef = useRef<boolean>(false);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(fn, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  /**
   * 啟動指定夜晚：固定該夜日期、重置時間至 02:55:00、執行監視主機依序開機動畫
   */
  const startNight = useCallback(
    (nightNumber: number, incrementCount = true) => {
      clearAllTimers();
      roundEndedRef.current = false;
      anomalyResolvedRef.current = false;
      penaltySecondsRef.current = 0;
      nightStartTimestampRef.current = null;

      setCurrentNight(nightNumber);
      if (incrementCount) {
        setTotalNightsPlayed((prev) => prev + 1);
      }
      setNightDateString(getFixedDateForNight(nightNumber));
      setGameSeconds(START_SECONDS);
      setZoomState(null);
      setDiaryOpen(false);
      setClickFeedback(null);
      setMissStaticActive(false);
      setPoweredCells(CAMERA_LIST.map(() => false));
      setClearTextVisible(false);
      setHideRec(false);
      setCam9EndingPhase('normal');
      setOtherCamBlink(false);
      setScreenState('booting');

      // 監視九宮格背景音樂降至 30%，雜訊強度隨夜數遞增（第 1 夜 0.3 → 第 7 夜 0.9）
      bgmEngine.applySceneMix(
        BGM_CONFIG.VOLUMES.MONITOR_GRID,
        getNightRadioNoiseLevel(nightNumber),
        BGM_CONFIG.TIMING.SCREEN_FADE_SEC
      );

      // 移除黑幕，由各格自己維持全黑 1 秒後依序亮起
      setOverlayDuration(0);
      setOverlayOpacity(0);

      // 依序亮起第 1～9 格（間隔 0.15 秒，第 9 格最後出現並直接顯示動態雜訊）
      CAMERA_LIST.forEach((_, idx) => {
        const powerOnDelay =
          NIGHT_CONFIG.BOOT_BLACK_DELAY_MS + idx * NIGHT_CONFIG.BOOT_CELL_INTERVAL_MS;
        schedule(() => {
          setPoweredCells((prev) => {
            const next = [...prev];
            next[idx] = true;
            return next;
          });
        }, powerOnDelay);
      });

      // 全部 9 格亮起後正式開始遊戲計時
      const bootCompleteAt =
        NIGHT_CONFIG.BOOT_BLACK_DELAY_MS +
        CAMERA_LIST.length * NIGHT_CONFIG.BOOT_CELL_INTERVAL_MS;

      schedule(() => {
        nightStartTimestampRef.current = Date.now();
        setScreenState('playing');
      }, bootCompleteAt);
    },
    [clearAllTimers, schedule]
  );

  // 元件首次掛載：從第 1 夜開始（初始狀態已計為 1，傳入 false 避免 StrictMode 重複累加）
  useEffect(() => {
    startNight(1, false);
    return () => {
      clearAllTimers();
      stopScareAudio();
    };
  }, [clearAllTimers, startNight]);

  /**
   * 觸發遊戲失敗：三階段 Jump Scare 流程
   *   第一階段（異常的安靜）：計時停在 03:00:00、REC 停閃、CAM 01→09 每 0.2 秒依序熄滅 → 全黑無聲停留 0.8 秒
   *   第二／三階段：交由 JumpScareOverlay 接手
   */
  const triggerGameOver = useCallback(() => {
    if (roundEndedRef.current) return;
    roundEndedRef.current = true;
    clearAllTimers();
    stopScareAudio();
    // 失敗熄燈瞬間：背景音樂與收音機雜訊立即完全靜音（無淡出）
    bgmEngine.instantMute();
    nightStartTimestampRef.current = null;

    // 關閉放大視窗與日記，停在 03:00:00，開始第一階段：異常的安靜
    setZoomState(null);
    setDiaryOpen(false);
    setGameSeconds(FAIL_SECONDS);
    setScreenState('fail_shutdown');
    setPoweredCells(CAMERA_LIST.map(() => true));

    // 從 CAM 01 到 CAM 09 依序熄滅成全黑（每格間隔 0.2 秒）
    CAMERA_LIST.forEach((_, idx) => {
      schedule(() => {
        setPoweredCells((prev) => {
          const next = [...prev];
          next[idx] = false;
          return next;
        });
      }, idx * JUMP_SCARE_CONFIG.CELL_SHUTDOWN_INTERVAL_MS);
    });

    // 最後一格熄滅後，用 1.5 秒柔和淡出至全黑 → 接續阿嬤台詞與 Jump Scare
    const totalShutdownMs =
      (CAMERA_LIST.length - 1) * JUMP_SCARE_CONFIG.CELL_SHUTDOWN_INTERVAL_MS;

    schedule(() => {
      setOverlayDuration(JUMP_SCARE_CONFIG.SILENCE_FADE_OUT_MS);
      setOverlayOpacity(1);

      schedule(() => {
        setScreenState('fail_jumpscare');
      }, JUMP_SCARE_CONFIG.SILENCE_FADE_OUT_MS);
    }, totalShutdownMs);
  }, [clearAllTimers, schedule]);

  /**
   * 啟動第七夜通關後的結局互動狀態（保留原日期，時間從 03:00:00 繼續往前走且不觸發失敗）
   */
  const startNight7EndingGrid = useCallback(() => {
    clearAllTimers();
    roundEndedRef.current = false;

    // 保留本夜日期不變，時間直接從 03:00:00 開始往前計時
    setGameSeconds(FAIL_SECONDS);
    nightStartTimestampRef.current = Date.now();
    setZoomState(null);
    setDiaryOpen(false);
    setPoweredCells(CAMERA_LIST.map(() => true));
    setClearTextVisible(false);

    // 剛回到九宮格：「● REC」消失 1 秒後恢復，CAM 09 雪花雜訊劇烈 1.5 秒
    setHideRec(true);
    setCam9EndingPhase('intense_static');
    setOtherCamBlink(false);
    setScreenState('ending_active');

    // 回到第七夜結局九宮格：音量維持 30%，雜訊維持第 7 夜強度 0.9
    bgmEngine.applySceneMix(
      BGM_CONFIG.VOLUMES.MONITOR_GRID,
      getNightRadioNoiseLevel(NIGHT_CONFIG.TOTAL_NIGHTS),
      BGM_CONFIG.TIMING.SCREEN_FADE_SEC
    );

    // 淡開黑幕顯示九宮格
    setOverlayDuration(NIGHT_CONFIG.CLEAR_FADE_MS);
    setOverlayOpacity(0);

    // 1 秒後恢復「● REC」紅點與文字
    schedule(() => {
      setHideRec(false);
    }, ENDING_CONFIG.REC_HIDE_DURATION_MS);

    // 1.5 秒後 CAM 09 訊號恢復為 密室.png，同時其他 8 支監視器輕微閃爍一次
    schedule(() => {
      setCam9EndingPhase('secret_room');
      setOtherCamBlink(true);
      schedule(() => {
        setOtherCamBlink(false);
      }, ENDING_CONFIG.OTHER_CAM_BLINK_MS + 40);
    }, ENDING_CONFIG.CAM9_INTENSE_STATIC_MS);
  }, [clearAllTimers, schedule]);

  /**
   * 【預留功能】代表玩家成功找到本夜異常
   * 之後串接找異常互動邏輯時，直接呼叫此函式即可完成換夜與重設時間。
   */
  const nightCleared = useCallback((forceFinalEnding = false) => {
    if (roundEndedRef.current) return;
    if (screenState !== 'playing' && screenState !== 'booting') return;

    roundEndedRef.current = true;
    clearAllTimers();
    nightStartTimestampRef.current = null;
    setZoomState(null);
    setDiaryOpen(false);

    const isFinalNight = forceFinalEnding || currentNight >= NIGHT_CONFIG.TOTAL_NIGHTS;
    const clearedNight = isFinalNight ? NIGHT_CONFIG.TOTAL_NIGHTS : currentNight;
    if (forceFinalEnding) {
      // 測試按鈕直接跳至第七夜結局時，同步更新夜數與日期為第 7 夜
      setCurrentNight(NIGHT_CONFIG.TOTAL_NIGHTS);
      setNightDateString(getFixedDateForNight(NIGHT_CONFIG.TOTAL_NIGHTS));
    }
    setScreenState('night_clear');
    // 夜晚通關過場畫面：音量平滑過渡至 40%
    bgmEngine.applySceneMix(
      BGM_CONFIG.VOLUMES.NIGHT_CLEAR,
      BGM_CONFIG.RADIO_NOISE.NIGHT_CLEAR,
      BGM_CONFIG.TIMING.SCREEN_FADE_SEC
    );
    // 第七夜改成顯示「阿嬤早上就回來了」
    setClearText(isFinalNight ? ENDING_CONFIG.CLEAR_TEXT : `第 ${clearedNight} 夜　平安度過`);

    // 柔和淡出到全黑
    setOverlayDuration(NIGHT_CONFIG.CLEAR_FADE_MS);
    setOverlayOpacity(1);

    // 淡入過場文字
    schedule(() => {
      setClearTextVisible(true);
    }, NIGHT_CONFIG.CLEAR_FADE_MS);

    // 停留後淡出文字，再進入下一夜或第七夜結局監視器畫面
    const hideTextAt = NIGHT_CONFIG.CLEAR_FADE_MS + NIGHT_CONFIG.CLEAR_MESSAGE_HOLD_MS;
    schedule(() => {
      setClearTextVisible(false);
    }, hideTextAt);

    schedule(() => {
      if (isFinalNight) {
        startNight7EndingGrid();
      } else {
        startNight(clearedNight + 1);
      }
    }, hideTextAt + NIGHT_CONFIG.CLEAR_FADE_MS);
  }, [clearAllTimers, currentNight, schedule, screenState, startNight, startNight7EndingGrid]);

  /**
   * 精準時間戳記計時器（playing 與 ending_active 狀態皆持續計時；ending_active 不觸發失敗）
   */
  useEffect(() => {
    if (screenState !== 'playing' && screenState !== 'ending_active') return;

    const isEnding = screenState === 'ending_active';
    const baseSeconds = isEnding ? FAIL_SECONDS : START_SECONDS;

    const intervalId = window.setInterval(() => {
      if (nightStartTimestampRef.current === null) return;
      if (!isEnding && roundEndedRef.current) return;

      const elapsedRealSeconds = (Date.now() - nightStartTimestampRef.current) / 1000;
      const elapsedGameSeconds = Math.floor(
        elapsedRealSeconds * NIGHT_CONFIG.TIME_SPEED_MULTIPLIER
      );

      if (isEnding) {
        // 第七夜結局：從 03:00:00 繼續往前走，不觸發失敗判定
        setGameSeconds(baseSeconds + elapsedGameSeconds);
      } else {
        const nextSeconds = Math.min(
          FAIL_SECONDS,
          baseSeconds + elapsedGameSeconds + penaltySecondsRef.current
        );
        setGameSeconds(nextSeconds);

        if (nextSeconds >= FAIL_SECONDS) {
          window.clearInterval(intervalId);
          triggerGameOver();
        }
      }
    }, 100);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [screenState, triggerGameOver]);

  /**
   * 計算從指定格子到放大全螢幕 16:9 畫面的 FLIP 變形字串
   */
  const computeFromCellTransform = useCallback((cameraIndex: number): string => {
    const cellEl = cellRefs.current[cameraIndex];
    if (!cellEl) return 'translate3d(0, 0, 0) scale(0.33)';

    const rect = cellEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // 放大後 16:9 目標框尺寸（保持 16:9 且盡量填滿視窗）
    const targetW = Math.min(vw, vh * (16 / 9));
    const targetH = targetW * (9 / 16);
    const targetLeft = (vw - targetW) / 2;
    const targetTop = (vh - targetH) / 2;

    const targetCenterX = targetLeft + targetW / 2;
    const targetCenterY = targetTop + targetH / 2;
    const cellCenterX = rect.left + rect.width / 2;
    const cellCenterY = rect.top + rect.height / 2;

    const dx = cellCenterX - targetCenterX;
    const dy = cellCenterY - targetCenterY;
    const scaleX = rect.width / targetW;
    const scaleY = rect.height / targetH;
    const scale = Math.min(scaleX, scaleY);

    return `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`;
  }, []);

  /**
   * 進入第七夜結局【階段三：阿嬤發現了】
   * 當 CAM 09 密室放大後滿 20 秒，或玩家進行任何操作時呼叫；立即凍結時間並交由 EndingStage3Overlay 演出。
   */
  const enterEndingStage3 = useCallback(() => {
    clearAllTimers();
    stopScareAudio();
    // 結局阿嬤發現主角、畫面中斷瞬間：背景音樂與雜訊立即完全靜音
    bgmEngine.instantMute();
    nightStartTimestampRef.current = null;
    setFrozenEndingTime(formatSecondsToHMS(gameSecondsRef.current));
    setStage3InitialStep('frozen');
    setZoomState(null);
    setDiaryOpen(false);
    setScreenState('ending_stage3');
  }, [clearAllTimers]);

  /** 開發測試用：直接跳到「第 7 夜　平安度過...?」這頁（接著進入尾聲與通關頁面） */
  const handleTestJumpToFinalClear = useCallback(() => {
    clearAllTimers();
    stopScareAudio();
    bgmEngine.instantMute();
    nightStartTimestampRef.current = null;
    roundEndedRef.current = true;
    setCurrentNight(NIGHT_CONFIG.TOTAL_NIGHTS);
    setNightDateString(getFixedDateForNight(NIGHT_CONFIG.TOTAL_NIGHTS));
    setFrozenEndingTime(formatSecondsToHMS(FAIL_SECONDS));
    setStage3InitialStep('final_text');
    setZoomState(null);
    setDiaryOpen(false);
    setScreenState('ending_stage3');
  }, [clearAllTimers]);

  /** 階段三結束（第 7 夜文字淡出後）進入階段四尾聲與階段五通關頁面 */
  const handleStage3Complete = useCallback(() => {
    setScreenState('ending_epilogue');
  }, []);

  /** 通關頁面點擊「重新開始」：夜晚總數歸零並回到開頭開場白 */
  const handleRestartFromEnding = useCallback(() => {
    clearAllTimers();
    stopScareAudio();
    setTotalNightsPlayed(0);
    if (onRestartFromEnding) {
      onRestartFromEnding();
    } else {
      startNight(1);
    }
  }, [clearAllTimers, onRestartFromEnding, startNight]);

  /** 點擊單一監視器格子：以 0.3 秒 FLIP 動畫放大至全螢幕 16:9 */
  const handleOpenCamera = useCallback(
    (cameraIndex: number) => {
      if (
        screenState !== 'playing' &&
        screenState !== 'booting' &&
        screenState !== 'ending_active'
      ) {
        return;
      }
      if (diaryOpen) return;
      if (!poweredCells[cameraIndex]) return;
      unlockScareAudio();

      const startTransform = computeFromCellTransform(cameraIndex);
      setZoomState({
        cameraIndex,
        transform: startTransform,
        isClosing: false,
        readyToAnimate: false,
        effects: rollRandomAtmosphere(),
      });

      // 下一幀切換為全螢幕 transform，觸發 0.3 秒平滑放大動畫
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setZoomState((prev) =>
            prev && !prev.isClosing
              ? { ...prev, transform: 'translate3d(0, 0, 0) scale(1)', readyToAnimate: true }
              : prev
          );
        });
      });
    },
    [computeFromCellTransform, diaryOpen, poweredCells, screenState]
  );

  /** 關閉放大檢視：用 0.3 秒動畫縮回該監視器原本格子位置 */
  const handleCloseCamera = useCallback(() => {
    if (anomalyResolvedRef.current) return;
    setClickFeedback(null);
    setMissStaticActive(false);
    setZoomState((prev) => {
      if (!prev || prev.isClosing) return prev;
      const backTransform = computeFromCellTransform(prev.cameraIndex);
      return {
        ...prev,
        isClosing: true,
        readyToAnimate: true,
        transform: backTransform,
      };
    });

    schedule(() => {
      setZoomState(null);
    }, NIGHT_CONFIG.ZOOM_TRANSITION_MS);
  }, [computeFromCellTransform, schedule]);

  /** 放大狀態下切換上一支／下一支監視器（同時重新隨機抽取氛圍效果） */
  const handleStepCamera = useCallback(
    (delta: number) => {
      if (anomalyResolvedRef.current) return;
      setClickFeedback(null);
      setMissStaticActive(false);
      setZoomState((prev) => {
        if (!prev || prev.isClosing) return prev;
        const total = CAMERA_LIST.length;
        let nextIndex = (prev.cameraIndex + delta + total) % total;
        // 第七夜結局密室出現後，方向鍵略過 CAM 09，避免誤入舊的 NO SIGNAL 放大畫面
        if (
          screenState === 'ending_active' &&
          cam9EndingPhase === 'secret_room' &&
          CAMERA_LIST[nextIndex].isNoSignal
        ) {
          nextIndex = (nextIndex + delta + total) % total;
        }
        return {
          ...prev,
          cameraIndex: nextIndex,
          effects: rollRandomAtmosphere(),
        };
      });
    },
    [cam9EndingPhase, screenState]
  );

  // 取得目前這一夜的固定異常設定（僅在開機／進行中替換對應監視器圖片，結局階段自動還原）
  const activeNightAnomaly =
    screenState === 'playing' || screenState === 'booting'
      ? getAnomalyForNight(currentNight)
      : undefined;

  /**
   * 放大畫面點擊判定：
   *   - 點中本夜指定監視器的任一異常範圍：畫紅色蠟筆圈，1.5 秒後呼叫 nightCleared()
   *   - 點錯：顯示紅色蠟筆叉叉、閃雜訊，時間往前跳 30 秒
   */
  const handleInspectZoomClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.stopPropagation();
      // 若剛完成手機左右滑動切換，忽略伴隨觸發的合成 click 事件，避免誤判點錯懲罰
      if (didSwipeRef.current) {
        didSwipeRef.current = false;
        return;
      }
      if (!zoomState || zoomState.isClosing) return;
      if (screenState !== 'playing') return;
      if (roundEndedRef.current || anomalyResolvedRef.current) return;

      const cam = CAMERA_LIST[zoomState.cameraIndex];
      if (cam.isNoSignal) return;

      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

      const matchedRegion =
        activeNightAnomaly && cam.id === activeNightAnomaly.cameraId
          ? activeNightAnomaly.regions.find(
              (r) => xPct >= r.x && xPct <= r.x + r.w && yPct >= r.y && yPct <= r.y + r.h
            )
          : undefined;

      feedbackSeqRef.current += 1;
      const seqId = feedbackSeqRef.current;

      if (matchedRegion) {
        // 點中異常：鎖定互動，畫紅色蠟筆圈，1.5 秒後呼叫 nightCleared()
        anomalyResolvedRef.current = true;
        setMissStaticActive(false);
        setClickFeedback({
          id: seqId,
          type: 'hit',
          xPct,
          yPct,
          matchedRegion,
        });

        schedule(() => {
          setClickFeedback(null);
          nightCleared(false);
        }, ANOMALY_CONFIG.HIT_CIRCLE_HOLD_MS);
      } else {
        // 點錯：顯示紅色蠟筆叉叉、閃短暫雜訊、時間往前跳 30 秒
        setClickFeedback({ id: seqId, type: 'miss', xPct, yPct });
        setMissStaticActive(true);

        schedule(() => {
          setMissStaticActive(false);
        }, ANOMALY_CONFIG.MISS_STATIC_FLASH_MS);

        schedule(() => {
          setClickFeedback((prev) => (prev && prev.id === seqId ? null : prev));
        }, ANOMALY_CONFIG.MISS_X_DURATION_MS);

        penaltySecondsRef.current += ANOMALY_CONFIG.MISS_TIME_PENALTY_SECONDS;
        if (nightStartTimestampRef.current !== null) {
          const elapsedRealSeconds = (Date.now() - nightStartTimestampRef.current) / 1000;
          const elapsedGameSeconds = Math.floor(
            elapsedRealSeconds * NIGHT_CONFIG.TIME_SPEED_MULTIPLIER
          );
          const nextSeconds = Math.min(
            FAIL_SECONDS,
            START_SECONDS + elapsedGameSeconds + penaltySecondsRef.current
          );
          setGameSeconds(nextSeconds);
          if (nextSeconds >= FAIL_SECONDS) {
            triggerGameOver();
          }
        }
      }
    },
    [activeNightAnomaly, nightCleared, schedule, screenState, triggerGameOver, zoomState]
  );

  // 是否正處於「第七夜結局：放大檢視 CAM 09 密室」狀態（此狀態無法退回九宮格）
  const isViewingSecretRoomZoom = Boolean(
    zoomState &&
      screenState === 'ending_active' &&
      cam9EndingPhase === 'secret_room' &&
      CAMERA_LIST[zoomState.cameraIndex].isNoSignal
  );

  /**
   * 放大檢視 CAM 09 密室時：
   * - 最多停留 20 秒（SECRET_ROOM_ZOOM_MAX_MS），時間到立刻進入【階段三】
   * - 玩家做出任何操作（點擊畫面、按任何鍵、觸碰螢幕、滾動滾輪）也立刻進入【階段三】
   * - 延後至 0.3 秒放大動畫完成後再掛載監聽，避免開啟時的同一次點擊／觸控誤觸跳轉
   */
  useEffect(() => {
    if (!isViewingSecretRoomZoom) return;

    // 點開 CAM 09 密室放大後，背景音樂在 20 秒內慢慢降到 10%
    bgmEngine.rampVolume(
      BGM_CONFIG.VOLUMES.CAM9_ZOOM_END,
      BGM_CONFIG.TIMING.CAM9_ZOOM_FADE_SEC
    );

    let triggered = false;
    const triggerStage3 = () => {
      if (triggered) return;
      triggered = true;
      enterEndingStage3();
    };

    const maxTimerId = window.setTimeout(
      triggerStage3,
      ENDING_CONFIG.SECRET_ROOM_ZOOM_MAX_MS
    );

    const onAnyInput = (e: Event) => {
      if (e.type === 'keydown') {
        e.preventDefault();
      }
      triggerStage3();
    };

    const attachId = window.setTimeout(() => {
      window.addEventListener('click', onAnyInput, true);
      window.addEventListener('keydown', onAnyInput, true);
      window.addEventListener('touchstart', onAnyInput, true);
      window.addEventListener('wheel', onAnyInput, true);
    }, NIGHT_CONFIG.ZOOM_TRANSITION_MS + 40);

    return () => {
      window.clearTimeout(maxTimerId);
      window.clearTimeout(attachId);
      window.removeEventListener('click', onAnyInput, true);
      window.removeEventListener('keydown', onAnyInput, true);
      window.removeEventListener('touchstart', onAnyInput, true);
      window.removeEventListener('wheel', onAnyInput, true);
    };
  }, [enterEndingStage3, isViewingSecretRoomZoom]);

  /** 鍵盤快捷鍵：放大時支援 ESC 返回、左右方向鍵切換上一支／下一支（密室放大狀態交由上方任何操作監聽接管） */
  useEffect(() => {
    if (!zoomState || zoomState.isClosing || isViewingSecretRoomZoom) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCloseCamera();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepCamera(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepCamera(1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCloseCamera, handleStepCamera, isViewingSecretRoomZoom, zoomState]);

  /** 手機放大檢視觸控開始：記錄起始座標 */
  const handleZoomTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (!zoomState || zoomState.isClosing || isViewingSecretRoomZoom) return;
      if (anomalyResolvedRef.current) return;
      if (e.touches.length !== 1) return;
      touchStartXRef.current = e.touches[0].clientX;
      touchStartYRef.current = e.touches[0].clientY;
      didSwipeRef.current = false;
    },
    [isViewingSecretRoomZoom, zoomState]
  );

  /** 手機放大檢視觸控結束：向左滑切換下一支監視器、向右滑切換上一支監視器 */
  const handleZoomTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (touchStartXRef.current === null || touchStartYRef.current === null) return;
      if (e.changedTouches.length !== 1) return;

      const dx = e.changedTouches[0].clientX - touchStartXRef.current;
      const dy = e.changedTouches[0].clientY - touchStartYRef.current;
      touchStartXRef.current = null;
      touchStartYRef.current = null;

      if (!zoomState || zoomState.isClosing || isViewingSecretRoomZoom) return;
      if (anomalyResolvedRef.current) return;

      if (
        Math.abs(dx) >= NIGHT_CONFIG.SWIPE_THRESHOLD_PX &&
        Math.abs(dx) > Math.abs(dy) * 1.2
      ) {
        didSwipeRef.current = true;
        handleStepCamera(dx < 0 ? 1 : -1);
      }
    },
    [handleStepCamera, isViewingSecretRoomZoom, zoomState]
  );

  /** 放大背景點擊：若剛完成滑動則忽略，避免誤關放大視窗 */
  const handleZoomBackdropClick = useCallback(() => {
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    if (isViewingSecretRoomZoom) {
      enterEndingStage3();
    } else {
      handleCloseCamera();
    }
  }, [enterEndingStage3, handleCloseCamera, isViewingSecretRoomZoom]);

  /** 遊戲失敗後按下「重新開始」：重置為第 1 夜 */
  const handleRestartGame = useCallback(() => {
    startNight(1);
  }, [startNight]);

  // 是否進入最後 30 秒緊張區間（02:59:30 之後）
  const secondsRemaining = Math.max(0, FAIL_SECONDS - gameSeconds);
  const isDangerTime = screenState === 'playing' && secondsRemaining <= NIGHT_CONFIG.DANGER_LAST_SECONDS;
  const isShuttingDown = screenState === 'fail_shutdown';
  const formattedTime = formatSecondsToHMS(gameSeconds);

  return (
    <div className="fixed inset-0 flex h-[100dvh] w-screen items-center justify-center overflow-hidden bg-[#080707] select-none">
      {/*
        老舊電視／監視主機外框：
        在非 16:9 的螢幕空間（例如手機直式、平板或超寬螢幕）以復古深炭金屬框圈住 3×3 九宮格。
        在標準 16:9 螢幕下，外框自動收斂至最薄，讓九宮格盡可能填滿整個螢幕。
      */}
      <div className="retro-tv-shell relative flex h-full w-full flex-col items-center justify-center px-2 pt-2 pb-8 sm:px-3 sm:pt-3 sm:pb-9 lg:px-1.5 lg:pt-1.5 lg:pb-8">
        {/* 內凹螢幕框 */}
        <div className="retro-tv-bezel relative flex items-center justify-center p-1 sm:p-1.5">
          {/* 3×3 監視器九宮格容器（每格維持 16:9，格子之間用 2px 深灰細線分隔） */}
          <div
            className="grid grid-cols-3 grid-rows-3 bg-[#262626]"
            style={{
              gap: '2px',
              // 盡可能填滿視窗同時確保 3×3 內每格皆維持 16:9 比例
              width: 'min(calc(100vw - 24px), calc((100dvh - 56px) * 16 / 9))',
              aspectRatio: '16 / 9',
            }}
          >
            {CAMERA_LIST.map((cam, index) => {
              const isAnomalyCam = activeNightAnomaly?.cameraId === cam.id;
              return (
                <div
                  key={cam.id}
                  ref={(el) => {
                    cellRefs.current[index] = el;
                  }}
                  className="relative h-full w-full overflow-hidden bg-black"
                >
                  <MonitorCell
                    camera={cam}
                    overrideImage={isAnomalyCam ? activeNightAnomaly.image : null}
                    poweredOn={poweredCells[index]}
                    freezeRec={isShuttingDown}
                    hideRec={hideRec}
                    intenseStatic={cam.isNoSignal && cam9EndingPhase === 'intense_static'}
                    secretRoomActive={cam.isNoSignal && cam9EndingPhase === 'secret_room'}
                    singleBlink={!cam.isNoSignal && otherCamBlink}
                    onClick={() => handleOpenCamera(index)}
                  />
                  {/* 標記模式：九宮格縮圖也顯示目前這一夜的半透明紅框 */}
                  {markerMode && isAnomalyCam && activeNightAnomaly && (
                    <div className="pointer-events-none absolute inset-0 z-30">
                      {activeNightAnomaly.regions.map((region, rIdx) => (
                        <div
                          key={`${region.label}-${rIdx}`}
                          className="absolute border border-red-500/90 bg-red-600/25"
                          style={{
                            left: `${region.x}%`,
                            top: `${region.y}%`,
                            width: `${region.w}%`,
                            height: `${region.h}%`,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ================================================================
          放大檢視圖層：從原格子位置 0.3 秒平滑放大至全螢幕 16:9
          點擊空白處、按 ESC 或點右上角「返回」皆會縮回九宮格
          ================================================================ */}
      {zoomState && (
        <div
          className="fixed inset-0 z-40 flex touch-none items-center justify-center bg-black/92"
          style={{
            opacity: zoomState.isClosing ? 0 : 1,
            transition: `opacity ${NIGHT_CONFIG.ZOOM_TRANSITION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
          }}
          onClick={handleZoomBackdropClick}
          onTouchStart={handleZoomTouchStart}
          onTouchEnd={handleZoomTouchEnd}
          role="dialog"
          aria-modal="true"
          aria-label={
            isViewingSecretRoomZoom
              ? `${CAMERA_LIST[zoomState.cameraIndex].code} ${ENDING_CONFIG.CAM9_ENDING_NAME}`
              : `${CAMERA_LIST[zoomState.cameraIndex].code} ${CAMERA_LIST[zoomState.cameraIndex].name}`
          }
        >
          {/* 放大後的 16:9 監視器畫面（點擊圖片本身進行找異常判定；密室狀態下點擊畫面也會立刻進入階段三） */}
          <div
            ref={zoomTargetRef}
            onClick={(e) => {
              if (isViewingSecretRoomZoom) {
                enterEndingStage3();
              } else {
                handleInspectZoomClick(e);
              }
            }}
            className="relative cursor-crosshair overflow-hidden border border-[#2b2b2b] bg-black shadow-[0_0_80px_rgba(0,0,0,0.98)]"
            style={{
              width: 'min(100vw, calc(100dvh * 16 / 9))',
              aspectRatio: '16 / 9',
              transform: zoomState.transform,
              transition: zoomState.readyToAnimate
                ? `transform ${NIGHT_CONFIG.ZOOM_TRANSITION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
                : 'none',
              willChange: 'transform',
            }}
          >
            <MonitorCell
              camera={CAMERA_LIST[zoomState.cameraIndex]}
              overrideImage={
                activeNightAnomaly?.cameraId === CAMERA_LIST[zoomState.cameraIndex].id
                  ? activeNightAnomaly.image
                  : null
              }
              isZoomed
              freezeRec={isShuttingDown}
              hideRec={hideRec}
              intenseStatic={
                CAMERA_LIST[zoomState.cameraIndex].isNoSignal &&
                cam9EndingPhase === 'intense_static'
              }
              secretRoomActive={isViewingSecretRoomZoom}
              singleBlink={
                !CAMERA_LIST[zoomState.cameraIndex].isNoSignal && otherCamBlink
              }
              poweredOn
            />
            {/* 隨機氛圍效果層（細微白色灰塵／黑色飛蠅／人造光源緩慢明暗閃爍，可複選） */}
            {!isViewingSecretRoomZoom && (
              <ZoomAtmosphereEffects
                cameraId={CAMERA_LIST[zoomState.cameraIndex].id}
                effects={zoomState.effects}
              />
            )}
            {/* 異常點擊回饋（紅色蠟筆圈／紅色蠟筆叉叉／雜訊閃爍）與標記模式半透明紅框 */}
            {!isViewingSecretRoomZoom && (
              <AnomalyFeedbackOverlay
                markerMode={markerMode}
                debugRegions={
                  activeNightAnomaly?.cameraId === CAMERA_LIST[zoomState.cameraIndex].id
                    ? activeNightAnomaly.regions
                    : undefined
                }
                feedback={clickFeedback}
                missStaticActive={missStaticActive}
              />
            )}
          </div>

          {/* 放大模式右上角：「標記模式」（僅在 SHOW_DEV_BUTTONS 開啟時顯示）與「返回」按鈕 */}
          <div className="fixed right-4 top-3 z-50 flex items-center gap-2 sm:right-6 sm:top-4">
            {NIGHT_CONFIG.SHOW_DEV_BUTTONS &&
              !isViewingSecretRoomZoom &&
              (screenState === 'playing' || screenState === 'booting') && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMarkerMode((prev) => !prev);
                }}
                className={`ui-text-btn monitor-ui-text cursor-pointer border px-3 py-1.5 text-xs tracking-[0.16em] sm:text-sm ${
                  markerMode
                    ? 'border-red-500/80 bg-red-950/60 text-red-200'
                    : 'border-white/25 bg-black/45 opacity-70 hover:opacity-100'
                }`}
              >
                標記模式：{markerMode ? '開' : '關'}
              </button>
            )}
            {!isViewingSecretRoomZoom && <SoundToggleButton />}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (isViewingSecretRoomZoom) {
                  enterEndingStage3();
                } else {
                  handleCloseCamera();
                }
              }}
              className="ui-text-btn monitor-ui-text cursor-pointer border border-white/40 bg-black/45 px-4 py-1.5 text-sm tracking-[0.2em] sm:text-base"
            >
              返回
            </button>
          </div>
        </div>
      )}

      {/* ================================================================
          固定左上角日期時間（九宮格與放大檢視模式下皆持續顯示不消失）
          格式：2026 / 12 / 13　02:55:00
          ================================================================ */}
      {screenState !== 'fail_jumpscare' &&
        screenState !== 'ending_stage3' &&
        screenState !== 'ending_epilogue' &&
        screenState !== 'night_clear' && (
        <div
          className={[
            'monitor-ui-text pointer-events-none fixed left-3 top-2.5 z-50 whitespace-nowrap sm:left-5 sm:top-3',
            isShuttingDown
              ? 'text-white/85 opacity-85'
              : isDangerTime
                ? 'animate-timestamp-danger'
                : 'animate-timestamp-flicker text-white/85',
          ].join(' ')}
          style={{
            fontFamily: MONITOR_FONT_FAMILY,
            fontSize: 'clamp(20px, 2.5vw, 34px)',
            lineHeight: 1.05,
          }}
          aria-live="off"
        >
          <span>{nightDateString}</span>
          <span aria-hidden="true">　</span>
          <span>{formattedTime}</span>
        </div>
      )}

      {/* ================================================================
          監視九宮格右下角按鈕列：開發測試按鈕、「我的日記」、音樂靜音切換按鈕
          - 「標記模式／回到主畫面／測試失敗／測試通關」：受 SHOW_DEV_BUTTONS 控制
          - 「我的日記」：常駐顯示（開啟與主畫面相同的舊筆記本日記）
          - 喇叭靜音按鈕：位於「我的日記」右側，於九宮格一般與結局互動期間皆可切換
          ================================================================ */}
      {!zoomState &&
        screenState !== 'fail_jumpscare' &&
        screenState !== 'ending_stage3' &&
        screenState !== 'ending_epilogue' &&
        screenState !== 'night_clear' && (
        <div className="fixed bottom-1 right-3 z-30 flex items-center gap-2 sm:bottom-1.5 sm:right-4">
          {(screenState === 'playing' || screenState === 'booting') && (
            <>
              {NIGHT_CONFIG.SHOW_DEV_BUTTONS && (
                <>
                  <button
                    type="button"
                    onClick={() => setMarkerMode((prev) => !prev)}
                    className={`ui-text-btn monitor-ui-text cursor-pointer border px-2.5 py-0.5 text-xs tracking-[0.15em] ${
                      markerMode
                        ? 'border-red-500/80 bg-red-950/60 text-red-200 opacity-100'
                        : 'border-white/25 bg-black/60 opacity-65 hover:opacity-100'
                    }`}
                  >
                    標記模式：{markerMode ? '開' : '關'}
                  </button>
                  {onReturnToTitle && (
                    <button
                      type="button"
                      onClick={() => {
                        clearAllTimers();
                        stopScareAudio();
                        onReturnToTitle();
                      }}
                      className="ui-text-btn monitor-ui-text cursor-pointer border border-white/25 bg-black/60 px-2.5 py-0.5 text-xs tracking-[0.15em] opacity-65 hover:opacity-100"
                    >
                      回到主畫面
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      unlockScareAudio();
                      triggerGameOver();
                    }}
                    className="ui-text-btn monitor-ui-text cursor-pointer border border-white/25 bg-black/60 px-2.5 py-0.5 text-xs tracking-[0.15em] opacity-65 hover:opacity-100"
                  >
                    測試失敗
                  </button>
                  <button
                    type="button"
                    onClick={handleTestJumpToFinalClear}
                    className="ui-text-btn monitor-ui-text cursor-pointer border border-white/25 bg-black/60 px-2.5 py-0.5 text-xs tracking-[0.15em] opacity-65 hover:opacity-100"
                  >
                    測試通關
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  unlockScareAudio();
                  setDiaryOpen(true);
                }}
                className="ui-text-btn monitor-ui-text cursor-pointer border border-white/45 bg-black/65 px-2.5 py-0.5 text-xs tracking-[0.15em]"
              >
                我的日記
              </button>
            </>
          )}
          <SoundToggleButton size="sm" />
        </div>
      )}

      {/* 監視九宮格開啟的「我的日記」彈窗（與主畫面共用相同內容與樣式，置於時間與喇叭按鈕上層） */}
      <DiaryModal
        isOpen={diaryOpen && !zoomState && (screenState === 'playing' || screenState === 'booting')}
        onClose={() => setDiaryOpen(false)}
      />

      {/* ================================================================
          純黑轉場遮罩（遊戲失敗淡出／通關換夜過場）
          ================================================================ */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[60] bg-black"
        style={{
          opacity: overlayOpacity,
          transitionProperty: 'opacity',
          transitionDuration: `${overlayDuration}ms`,
          transitionTimingFunction: 'cubic-bezier(0.37, 0, 0.63, 1)',
        }}
      />

      {/* 通關過場：「第 X 夜　平安度過」或第七夜「阿嬤早上就回來了」 */}
      {screenState === 'night_clear' && (
        <div
          className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center px-6 text-center"
          style={{
            opacity: clearTextVisible ? 1 : 0,
            transition: `opacity ${NIGHT_CONFIG.CLEAR_FADE_MS}ms ease-in-out`,
          }}
        >
          <p
            className="tracking-[0.28em] text-[#e2ddd6]"
            style={{
              fontSize: 'clamp(22px, 3.6vw, 48px)',
              textShadow: '0 0 24px rgba(0, 0, 0, 0.9)',
            }}
          >
            {clearText}
          </p>
        </div>
      )}

      {/* 失敗第二、三階段：前導台詞 → Jump Scare 驚嚇畫面 → 你被發現了 → 重新開始 */}
      {screenState === 'fail_jumpscare' && (
        <JumpScareOverlay initialStage="pre_line" onRestart={handleRestartGame} />
      )}

      {/* 第七夜結局【階段三：阿嬤發現了】 */}
      {screenState === 'ending_stage3' && (
        <EndingStage3Overlay
          dateString={nightDateString}
          timeString={frozenEndingTime || formattedTime}
          initialStep={stage3InitialStep}
          onComplete={handleStage3Complete}
        />
      )}

      {/* 第七夜結局【階段四：尾聲】與【階段五：通關頁面】 */}
      {screenState === 'ending_epilogue' && (
        <EndingEpilogueAndClear
          totalNightsPlayed={totalNightsPlayed}
          onRestartToIntro={handleRestartFromEnding}
        />
      )}
    </div>
  );
};
