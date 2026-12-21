/**
 * ============================================================================
 * 《一家人》開場流程主元件 (App.tsx)
 * ----------------------------------------------------------------------------
 * 完整流程：
 *   1. 第一段：開場白（斑駁近黑牆面，四行深紅文字依序緩慢淡入 → 停留 → 淡出至全黑）
 *   2. 第二段：遊戲主畫面（全黑停頓 1 秒 → 阿嬤廚房背景淡入＋灰塵＋燈光緩慢閃爍 → 標題與開始按鈕）
 *
 * 其他功能：
 *   - 畫面比例以 16:9 為主，電腦與手機皆能等比完整顯示、不裁切
 *   - 開場白期間右下角顯示極淡的「點擊跳過」，點擊畫面任一處即可柔和跳至主畫面
 *   - 開場動畫僅在第一次進入時播放（透過 localStorage 記錄）
 *   - 按下「開始遊戲」後，整個畫面緩慢淡出至全黑
 *   - 若要調整文字內容或秒數，請直接編輯 src/config/introConfig.ts
 * ============================================================================
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DiaryModal } from './components/DiaryModal';
import { DustCanvas } from './components/DustCanvas';
import { MonitorGridScreen } from './components/MonitorGridScreen';
import { RulesModal } from './components/RulesModal';
import { SoundToggleButton } from './components/SoundToggleButton';
import { StageBackdrop } from './components/StageBackdrop';
import { BGM_CONFIG } from './config/bgmConfig';
import { INTRO_CONFIG } from './config/introConfig';
import { bgmEngine } from './utils/bgmEngine';

/** 流程階段定義 */
type StagePhase =
  | 'intro'          // 第一段：開場白文字
  | 'title'          // 第二段：遊戲主畫面
  | 'starting'       // 按下「開始遊戲」後淡出至全黑
  | 'started';       // 淡出完成，停留在全黑畫面

/** 讀取 localStorage 是否已播放過開場 */
function hasSeenIntro(): boolean {
  try {
    return window.localStorage.getItem(INTRO_CONFIG.STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** 標記已看過開場動畫 */
function markIntroSeen(): void {
  try {
    window.localStorage.setItem(INTRO_CONFIG.STORAGE_KEY, '1');
  } catch {
    // 忽略隱私瀏覽模式或權限限制造成的例外
  }
}

export default function App() {
  const { TIMING, TEXT, ASSETS } = INTRO_CONFIG;

  // 若為首次進入則播放第一段；否則直接準備進入主畫面
  const [phase, setPhase] = useState<StagePhase>(() => (hasSeenIntro() ? 'title' : 'intro'));

  // 開場白四行文字是否已各自觸發淡入（0 ~ 3）
  const [visibleLines, setVisibleLines] = useState<boolean[]>([false, false, false, false]);

  // 控制各層畫面本身的透明度（用來做緩慢柔和的淡入／淡出）
  const [introOpacity, setIntroOpacity] = useState<number>(1);
  const [titleOpacity, setTitleOpacity] = useState<number>(0);

  // 全螢幕純黑遮罩透明度（1 = 全黑，0 = 透明）
  const [blackMaskOpacity, setBlackMaskOpacity] = useState<number>(1);
  const [blackMaskDuration, setBlackMaskDuration] = useState<number>(0);

  // 「點擊跳過」提示可見度（只在開場白播放時淡淡顯示）
  const [skipHintVisible, setSkipHintVisible] = useState<boolean>(false);

  // 是否正在執行跳過動畫（防止連點重複觸發）
  const isSkippingRef = useRef<boolean>(false);

  // 記錄所有排程中的計時器，方便跳過或重播時一次清除
  const timersRef = useRef<number[]>([]);

  // 圖片載入失敗時的安全備援旗標
  const [titleImgError, setTitleImgError] = useState<boolean>(false);
  // 主畫面「遊戲規則」與「我的日記」彈窗開關
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [diaryOpen, setDiaryOpen] = useState<boolean>(false);

  /** 清除所有尚未執行的計時器 */
  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  /** 新增一個受管理的安全計時器 */
  const schedule = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(fn, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  /** 淡入遊戲主畫面（共用於正常結束、跳過開場、非首次進入） */
  const enterTitleScreen = useCallback(
    (initialBlackPauseMs: number) => {
      clearAllTimers();
      isSkippingRef.current = false;
      markIntroSeen();

      setPhase('title');
      setSkipHintVisible(false);
      setIntroOpacity(0);
      setTitleOpacity(1);

      // 保持純黑遮罩不透明，短暫停頓後柔和淡開遮罩
      setBlackMaskDuration(0);
      setBlackMaskOpacity(1);

      // 切換到主畫面（含日記與規則覆蓋層）：音量平滑過渡至 60%，收音機雜訊維持 0.3
      bgmEngine.applySceneMix(
        BGM_CONFIG.VOLUMES.INTRO_AND_MENU,
        BGM_CONFIG.RADIO_NOISE.INTRO_AND_MENU,
        BGM_CONFIG.TIMING.SCREEN_FADE_SEC
      );

      schedule(() => {
        setBlackMaskDuration(TIMING.TITLE_FADE_IN);
        setBlackMaskOpacity(0);
      }, initialBlackPauseMs);
    },
    [TIMING.TITLE_FADE_IN, clearAllTimers, schedule]
  );

  /** 啟動開場白 → 全黑停 1 秒 → 遊戲主畫面流程 */
  const startFullIntroSequence = useCallback(() => {
    clearAllTimers();
    isSkippingRef.current = false;

    setPhase('intro');
    setVisibleLines([false, false, false, false]);
    setIntroOpacity(1);
    setTitleOpacity(0);
    setSkipHintVisible(true);

    // 斑駁黑牆一開始直接柔和呈現（無生硬閃動）
    setBlackMaskDuration(0);
    setBlackMaskOpacity(1);
    schedule(() => {
      setBlackMaskDuration(700);
      setBlackMaskOpacity(0);
    }, 60);

    // --- 第一段：依序淡入四行文字 ---
    const lineCount = TEXT.INTRO_LINES.length;
    for (let i = 0; i < lineCount; i += 1) {
      const triggerAt = TIMING.INTRO_INITIAL_DELAY + i * TIMING.INTRO_LINE_INTERVAL;
      schedule(() => {
        setVisibleLines((prev) => {
          const next = [...prev];
          next[i] = true;
          return next;
        });
        // 開場白最後一句話出現時，開始播放背景音樂並以 2 秒慢慢淡入至 60%
        if (i === lineCount - 1) {
          void bgmEngine.beginPlayback(
            BGM_CONFIG.VOLUMES.INTRO_AND_MENU,
            BGM_CONFIG.TIMING.INITIAL_FADE_IN_SEC,
            BGM_CONFIG.RADIO_NOISE.INTRO_AND_MENU
          );
        }
      }, triggerAt);
    }

    // 計算「第四行完全淡入完成」的時間點
    const allLinesFullyVisibleAt =
      TIMING.INTRO_INITIAL_DELAY +
      (lineCount - 1) * TIMING.INTRO_LINE_INTERVAL +
      TIMING.INTRO_LINE_FADE_IN;

    // 四行全部出現後停留 3 秒 → 整個畫面用 1.5 秒淡出到全黑
    const introFadeOutStart = allLinesFullyVisibleAt + TIMING.INTRO_HOLD_AFTER_ALL;
    schedule(() => {
      setSkipHintVisible(false);
      setBlackMaskDuration(TIMING.INTRO_FADE_OUT);
      setBlackMaskOpacity(1);
    }, introFadeOutStart);

    // --- 第二段：遊戲主畫面 ---
    // 全黑停 1 秒後，直接用 1.5 秒淡入主畫面
    const titleStart =
      introFadeOutStart + TIMING.INTRO_FADE_OUT + TIMING.BLACK_PAUSE_BEFORE_TITLE;
    schedule(() => {
      enterTitleScreen(0);
    }, titleStart);
  }, [
    TEXT.INTRO_LINES.length,
    TIMING.BLACK_PAUSE_BEFORE_TITLE,
    TIMING.INTRO_FADE_OUT,
    TIMING.INTRO_HOLD_AFTER_ALL,
    TIMING.INTRO_INITIAL_DELAY,
    TIMING.INTRO_LINE_FADE_IN,
    TIMING.INTRO_LINE_INTERVAL,
    clearAllTimers,
    enterTitleScreen,
    schedule,
  ]);

  // 頁面首次掛載時預載音樂，並決定要播放開場動畫還是直接顯示主畫面
  useEffect(() => {
    bgmEngine.preloadAll();
    if (hasSeenIntro()) {
      enterTitleScreen(TIMING.RETURNING_INITIAL_PAUSE);
    } else {
      startFullIntroSequence();
    }

    return () => {
      clearAllTimers();
    };
  }, [TIMING.RETURNING_INITIAL_PAUSE, clearAllTimers, enterTitleScreen, startFullIntroSequence]);

  /** 跳過開場（在開場白期間點擊畫面任何地方觸發） */
  const handleSkipIntro = useCallback(() => {
    if (phase !== 'intro') return;
    if (isSkippingRef.current) return;

    isSkippingRef.current = true;
    clearAllTimers();
    markIntroSeen();
    setSkipHintVisible(false);

    // 柔和淡出到全黑，再短暫停頓後淡入主畫面（不產生生硬跳動）
    setBlackMaskDuration(TIMING.SKIP_FADE_OUT);
    setBlackMaskOpacity(1);

    schedule(() => {
      enterTitleScreen(TIMING.SKIP_BLACK_PAUSE);
    }, TIMING.SKIP_FADE_OUT);
  }, [TIMING.SKIP_BLACK_PAUSE, TIMING.SKIP_FADE_OUT, clearAllTimers, enterTitleScreen, phase, schedule]);

  // 鍵盤操作支援：開場期間按 Enter / Space / Escape 也可跳過
  useEffect(() => {
    if (phase !== 'intro') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleSkipIntro();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSkipIntro, phase]);

  /** 點擊「開始遊戲」按鈕：整個畫面柔和淡出至全黑 */
  const handleStartGame = useCallback(() => {
    if (phase !== 'title') return;
    clearAllTimers();
    setPhase('starting');

    setBlackMaskDuration(TIMING.GAME_START_FADE_OUT);
    setBlackMaskOpacity(1);

    schedule(() => {
      setPhase('started');
    }, TIMING.GAME_START_FADE_OUT);
  }, [TIMING.GAME_START_FADE_OUT, clearAllTimers, phase, schedule]);

  /** 主畫面右下角「重播開場」：方便隨時重新檢視完整開場動畫 */
  const handleReplayIntro = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      clearAllTimers();

      // 先柔和黑屏，再從頭播放第一段
      setBlackMaskDuration(750);
      setBlackMaskOpacity(1);

      schedule(() => {
        startFullIntroSequence();
      }, 950);
    },
    [clearAllTimers, schedule, startFullIntroSequence]
  );

  /** 通關畫面「重新開始」：回到遊戲開頭的第一段開場白（並卸載重置九宮格夜數與總計數） */
  const handleRestartFromEnding = useCallback(() => {
    clearAllTimers();
    isSkippingRef.current = false;
    setBlackMaskDuration(0);
    setBlackMaskOpacity(1);
    startFullIntroSequence();
  }, [clearAllTimers, startFullIntroSequence]);

  const canSkip = phase === 'intro';

  // 按下「開始遊戲」完全淡出至全黑後，直接進入監視器九宮格主畫面
  if (phase === 'started') {
    return (
      <MonitorGridScreen
        onReturnToTitle={() => enterTitleScreen(200)}
        onRestartFromEnding={handleRestartFromEnding}
      />
    );
  }

  return (
    <main
      onClick={canSkip ? handleSkipIntro : undefined}
      role={canSkip ? 'button' : undefined}
      tabIndex={canSkip ? 0 : undefined}
      aria-label={canSkip ? '點擊跳過開場動畫' : TEXT.GAME_TITLE}
      className={`fixed inset-0 flex h-[100dvh] w-screen items-center justify-center overflow-hidden bg-[#030303] select-none ${
        canSkip ? 'cursor-pointer' : 'cursor-default'
      }`}
    >
      {/* 外圍極淡斑駁底層（讓手機直式或超寬螢幕的上下／左右邊緣依然自然融入） */}
      <div className="pointer-events-none absolute inset-0 opacity-35">
        <StageBackdrop />
      </div>

      {/*
        16:9 主要舞台容器：
        - 桌面 16:9 螢幕剛好滿版
        - 手機直式／平板／超寬螢幕皆等比居中縮放，絕不裁切畫面
        - 使用 CSS container-type: size 讓文字大小隨 16:9 舞台比例精準縮放
      */}
      <section
        className="relative overflow-hidden bg-[#050505] shadow-[0_0_90px_rgba(0,0,0,0.95)]"
        style={{
          width: 'min(100vw, 177.7778vh)',
          height: 'min(56.25vw, 100dvh)',
          containerType: 'size',
        }}
      >
        {/* ================================================================
            第一段：開場白（斑駁近黑牆面 + 四行深紅色文字）
            ================================================================ */}
        <div
          aria-hidden={phase !== 'intro'}
          className={`absolute inset-0 flex items-center justify-center ${
            phase === 'intro' ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
          style={{
            opacity: introOpacity,
          }}
        >
          {/* 斑駁炭灰老牆背景 */}
          <StageBackdrop />

          {/* 中央四行文字容器 */}
          <div className="relative z-10 flex w-full max-w-[90cqw] flex-col items-center justify-center px-[4cqw] text-center">
            {TEXT.INTRO_LINES.map((line, index) => {
              const isVisible = visibleLines[index];
              return (
                <p
                  key={index}
                  className={[
                    'whitespace-pre-wrap',
                    line.isEmphasis
                      ? // 第四行：深紅色、辰宇落雁體，與前三行間隔明顯、字體放大約 2 倍
                        'horror-red-text font-chenyuluoyan mt-[5.2cqw] tracking-[0.24em]'
                      : // 前三行：白色帶灰（思源宋體）
                        index === 0
                        ? 'intro-ash-text font-medium tracking-[0.12em]'
                        : 'intro-ash-text mt-[1.6cqw] font-medium tracking-[0.12em]',
                    isVisible ? 'intro-line-visible' : 'intro-line-hidden',
                  ].join(' ')}
                  style={{
                    // 第四行放大約 2 倍（辰宇落雁體字面略小，微調至 4.0cqw 以維持視覺兩倍份量）
                    fontSize: line.isEmphasis
                      ? 'clamp(21px, 4.0cqw, 68px)'
                      : 'clamp(9.5px, 1.8cqw, 31px)',
                    lineHeight: line.isEmphasis ? 1.35 : 1.75,
                    // 每一行都以 1.5 秒慢慢淡入並輕微往上浮
                    transitionProperty: 'opacity, transform',
                    transitionDuration: `${TIMING.INTRO_LINE_FADE_IN}ms`,
                    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                    willChange: 'opacity, transform',
                  }}
                >
                  {line.text}
                </p>
              );
            })}
          </div>
        </div>

        {/* ================================================================
            第二段：遊戲主畫面（阿嬤廚房背景 + 漂浮灰塵 + 緩慢燈光閃爍）
            ================================================================ */}
        <div
          aria-hidden={phase !== 'title' && phase !== 'starting'}
          className={`absolute inset-0 overflow-hidden bg-[#050505] ${
            phase === 'title' ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
          style={{
            opacity: titleOpacity,
          }}
        >
          {/* 主畫面背景圖（阿罵.png）＋極輕微壓暗氛圍 */}
          {!titleImgError ? (
            <img
              src={ASSETS.TITLE_BACKGROUND}
              alt="昏暗夕陽下的老舊台灣廚房與阿嬤的背影"
              referrerPolicy="no-referrer"
              onError={() => setTitleImgError(true)}
              className="h-full w-full object-cover object-center brightness-[0.88] contrast-[1.06] saturate-[0.88]"
              draggable={false}
            />
          ) : (
            <StageBackdrop />
          )}

          {/* 抽油煙機人造黃燈：非常緩慢的暖光呼吸與微弱不穩定閃爍 */}
          <div
            aria-hidden="true"
            className="animate-hood-lamp pointer-events-none absolute inset-0 mix-blend-screen"
            style={{
              background:
                'radial-gradient(ellipse 26% 30% at 58% 16%, rgba(255, 194, 108, 0.34) 0%, rgba(214, 128, 48, 0.14) 44%, rgba(0, 0, 0, 0) 78%)',
            }}
          />

          {/* 整體環境緩慢明暗呼吸暗層（模擬低電壓老宅人造燈光） */}
          <div
            aria-hidden="true"
            className="animate-ambient-dark pointer-events-none absolute inset-0 bg-[#050303]"
          />

          {/* 左上方無邊界暗層襯托（對齊標題圖片中心線，確保暗紅字樣清晰壓抑） */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 38% 36% at 25% 31%, rgba(5, 3, 3, 0.72) 0%, rgba(5, 3, 3, 0.34) 52%, rgba(0, 0, 0, 0) 84%)',
            }}
          />

          {/* 餐桌兩道菜之間極淡的暗層襯托（讓白色細框按鈕在反光桌面更清晰） */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 22% 16% at 50% 83%, rgba(5, 3, 3, 0.62) 0%, rgba(5, 3, 3, 0.25) 58%, rgba(0, 0, 0, 0) 88%)',
            }}
          />

          {/* 邊緣暗角與微弱老化質感 */}
          <div className="pointer-events-none absolute inset-0 subtle-aging-overlay" />
          <div className="pointer-events-none absolute inset-0 cinematic-vignette opacity-80" />

          {/* 飄浮的細微白色灰塵微粒層 */}
          <DustCanvas active={phase === 'title' || phase === 'starting'} />

          {/* 畫面左側：遊戲標題圖片（一傢伙仔.png，中心線於畫面 1/4 處，寬度不超過畫面 30%） */}
          <div
            className="pointer-events-none absolute z-20 flex items-center justify-center"
            style={{
              left: '25%',
              top: '31%',
              width: '28%',
              maxWidth: '30%',
              transform: 'translate(-50%, -50%)',
            }}
          >
            <img
              src={ASSETS.TITLE_LOGO}
              alt={TEXT.GAME_TITLE}
              referrerPolicy="no-referrer"
              draggable={false}
              className="block h-auto w-full select-none object-contain"
              style={{
                filter:
                  'drop-shadow(0 3px 22px rgba(0, 0, 0, 0.92)) drop-shadow(0 0 24px rgba(124, 24, 35, 0.28))',
              }}
            />
          </div>

          {/* 畫面正中間下方：「遊戲開始」、「遊戲規則」、「我的日記」三個等距按鈕 */}
          <div
            className="absolute z-20 flex flex-col items-stretch justify-center"
            style={{
              left: '50%',
              bottom: '6.5%',
              transform: 'translateX(-50%)',
              gap: 'clamp(8px, 1.15cqw, 16px)',
            }}
          >
            {/* 遊戲開始按鈕：無底色、白色細框，滑鼠移上漸變暗紅 */}
            <button
              type="button"
              onClick={handleStartGame}
              disabled={phase !== 'title' || diaryOpen || rulesOpen}
              className="start-game-btn w-full cursor-pointer whitespace-nowrap text-center font-normal"
              style={{
                padding: 'clamp(5px, 0.8cqw, 13px) clamp(18px, 2.9cqw, 48px)',
                fontSize: 'clamp(11px, 1.4cqw, 23px)',
                letterSpacing: '0.28em',
                paddingLeft: 'calc(clamp(18px, 2.9cqw, 48px) + 0.28em)',
              }}
            >
              遊戲開始
            </button>

            {/* 遊戲規則按鈕：樣式與白框粗細皆與其他按鈕一致 */}
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              disabled={phase !== 'title' || diaryOpen || rulesOpen}
              className="start-game-btn w-full cursor-pointer whitespace-nowrap text-center font-normal"
              style={{
                padding: 'clamp(5px, 0.8cqw, 13px) clamp(18px, 2.9cqw, 48px)',
                fontSize: 'clamp(11px, 1.4cqw, 23px)',
                letterSpacing: '0.28em',
                paddingLeft: 'calc(clamp(18px, 2.9cqw, 48px) + 0.28em)',
              }}
            >
              遊戲規則
            </button>

            {/* 我的日記按鈕：樣式與白框粗細皆與其他按鈕一致 */}
            <button
              type="button"
              onClick={() => setDiaryOpen(true)}
              disabled={phase !== 'title' || diaryOpen || rulesOpen}
              className="start-game-btn w-full cursor-pointer whitespace-nowrap text-center font-normal"
              style={{
                padding: 'clamp(5px, 0.8cqw, 13px) clamp(18px, 2.9cqw, 48px)',
                fontSize: 'clamp(11px, 1.4cqw, 23px)',
                letterSpacing: '0.28em',
                paddingLeft: 'calc(clamp(18px, 2.9cqw, 48px) + 0.28em)',
              }}
            >
              我的日記
            </button>
          </div>

          {/* 主畫面右上角：全域靜音切換喇叭按鈕 */}
          {phase === 'title' && (
            <div
              className="absolute z-20"
              style={{
                right: 'clamp(12px, 2.4cqw, 38px)',
                top: 'clamp(12px, 2.2cqw, 34px)',
              }}
            >
              <SoundToggleButton />
            </div>
          )}

          {/* 右下角極淡「重播開場」（不干擾主畫面氛圍，hover 漸變深紅） */}
          <button
            type="button"
            onClick={handleReplayIntro}
            disabled={phase !== 'title'}
            className="ui-text-btn absolute z-20 cursor-pointer whitespace-nowrap font-normal opacity-35 hover:opacity-100 focus-visible:opacity-100"
            style={{
              right: 'clamp(12px, 2.4cqw, 38px)',
              bottom: 'clamp(10px, 2cqw, 32px)',
              fontSize: 'clamp(9px, 0.95cqw, 15px)',
              letterSpacing: '0.2em',
            }}
          >
            {TEXT.REPLAY_INTRO}
          </button>
        </div>

        {/* ================================================================
            全螢幕純黑淡入淡出轉場遮罩（控制所有段落間緩慢柔和的黑幕過渡）
            ================================================================ */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 bg-black"
          style={{
            opacity: blackMaskOpacity,
            transitionProperty: 'opacity',
            transitionDuration: `${blackMaskDuration}ms`,
            transitionTimingFunction: 'cubic-bezier(0.37, 0, 0.63, 1)',
            willChange: 'opacity',
          }}
        />

        {/* ================================================================
            右下角很淡的「點擊跳過」提示（只在開場白播放期間顯示）
            ================================================================ */}
        <div
          aria-hidden={!skipHintVisible}
          className="pointer-events-none absolute z-40 whitespace-nowrap text-[#d8d4ce]/35"
          style={{
            right: 'clamp(12px, 2.4cqw, 38px)',
            bottom: 'clamp(10px, 2cqw, 32px)',
            fontSize: 'clamp(9px, 1.0cqw, 16px)',
            letterSpacing: '0.22em',
            opacity: skipHintVisible ? 1 : 0,
            transitionProperty: 'opacity',
            transitionDuration: '800ms',
            transitionTimingFunction: 'ease-in-out',
          }}
        >
          {TEXT.SKIP_HINT}
        </div>

      </section>

      {/* 主畫面「遊戲規則」監視系統使用說明彈窗 */}
      <RulesModal isOpen={phase === 'title' && rulesOpen} onClose={() => setRulesOpen(false)} />

      {/* 主畫面「我的日記」檢視彈窗（掛載於最外層以確保電腦 50%／手機 90% 寬度與 85% 高度） */}
      <DiaryModal isOpen={phase === 'title' && diaryOpen} onClose={() => setDiaryOpen(false)} />
    </main>
  );
}
