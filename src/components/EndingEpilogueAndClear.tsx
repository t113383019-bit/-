/**
 * ============================================================================
 * 第七夜結局【階段四：尾聲】與【階段五：通關頁面】元件 (EndingEpilogueAndClear.tsx)
 * ----------------------------------------------------------------------------
 * 接續「第 7 夜　平安度過...?」淡出之後：
 *   - 階段四（尾聲）：淡入 通關.jpeg（可調透明度與模糊）＋白色 Noto Serif TC 對話
 *     間隔 3 秒依序淡入 → 停留 3 秒後整體淡出至全黑
 *   - 階段五（通關頁面）：純黑背景淡入《一家人》（白色蠟筆字）、「你看清楚了。」、
 *     遊玩總夜數統計、「完整故事」（遊戲內滿版閱讀畫面）與「重新開始」（回到開場白），
 *     最下方顯示極淡的致謝小字。
 * ============================================================================
 */

import React, { useEffect, useRef, useState } from 'react';
import { BGM_CONFIG } from '../config/bgmConfig';
import {
  ENDING_STAGE4_CONFIG,
  ENDING_STAGE5_CONFIG,
} from '../config/monitorConfig';
import { bgmEngine } from '../utils/bgmEngine';
import { FullStoryModal } from './FullStoryModal';

type FinalePhase = 'epilogue' | 'black_pause' | 'clear_screen';

interface EndingEpilogueAndClearProps {
  /** 本次通關實際經歷過的夜晚總數（包含失敗重來的夜晚） */
  totalNightsPlayed: number;
  /** 點擊「重新開始」：重置夜數並回到遊戲開頭的開場白 */
  onRestartToIntro: () => void;
}

export const EndingEpilogueAndClear: React.FC<EndingEpilogueAndClearProps> = ({
  totalNightsPlayed,
  onRestartToIntro,
}) => {
  const [phase, setPhase] = useState<FinalePhase>('epilogue');
  // 階段四：背景與每一句尾聲台詞的淡入／淡出控制
  const [epilogueOpacity, setEpilogueOpacity] = useState<number>(0);
  const [epilogueTransitionMs, setEpilogueTransitionMs] = useState<number>(
    ENDING_STAGE4_CONFIG.BG_FADE_IN_MS
  );
  const [visibleLines, setVisibleLines] = useState<boolean[]>(() =>
    ENDING_STAGE4_CONFIG.EPILOGUE_LINES.map(() => false)
  );
  // 階段五：整體通關頁面透明度與「完整故事」滿版閱讀畫面開關
  const [clearOpacity, setClearOpacity] = useState<number>(0);
  const [storyOpen, setStoryOpen] = useState<boolean>(false);

  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const schedule = (fn: () => void, delayMs: number) => {
      const id = window.setTimeout(fn, delayMs);
      timersRef.current.push(id);
      return id;
    };

    const lines = ENDING_STAGE4_CONFIG.EPILOGUE_LINES;

    // 階段四（通關.jpeg）：全遊戲唯一完全乾淨無雜訊的段落，以 3 秒淡入至 40%
    bgmEngine.applySceneMix(
      BGM_CONFIG.VOLUMES.EPILOGUE,
      BGM_CONFIG.RADIO_NOISE.EPILOGUE_CLEAN,
      BGM_CONFIG.TIMING.EPILOGUE_FADE_IN_SEC
    );

    // 1. 柔和淡入尾聲背景圖（通關.jpeg）
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setEpilogueTransitionMs(ENDING_STAGE4_CONFIG.BG_FADE_IN_MS);
        setEpilogueOpacity(1);
      });
    });

    // 2. 間隔 3 秒依序淡入每一句白色 Noto Serif TC 台詞
    lines.forEach((_, idx) => {
      const lineShowAt =
        ENDING_STAGE4_CONFIG.FIRST_LINE_DELAY_MS +
        idx * ENDING_STAGE4_CONFIG.LINE_INTERVAL_MS;
      schedule(() => {
        setVisibleLines((prev) => {
          const next = [...prev];
          next[idx] = true;
          return next;
        });
        // 最後一句「連最後的孫子也...」出現時，背景音樂用 2 秒淡出至完全靜音
        if (idx === lines.length - 1) {
          bgmEngine.rampVolume(
            BGM_CONFIG.VOLUMES.SILENT,
            BGM_CONFIG.TIMING.EPILOGUE_LAST_LINE_FADE_OUT_SEC
          );
        }
      }, lineShowAt);
    });

    // 3. 所有台詞完整淡入後停留 3 秒 → 整個尾聲畫面柔和淡出至全黑
    const lastLineVisibleAt =
      ENDING_STAGE4_CONFIG.FIRST_LINE_DELAY_MS +
      Math.max(0, lines.length - 1) * ENDING_STAGE4_CONFIG.LINE_INTERVAL_MS +
      ENDING_STAGE4_CONFIG.LINE_FADE_IN_MS;

    const epilogueFadeOutAt =
      lastLineVisibleAt + ENDING_STAGE4_CONFIG.HOLD_AFTER_ALL_MS;

    schedule(() => {
      setEpilogueTransitionMs(ENDING_STAGE4_CONFIG.FADE_OUT_MS);
      setEpilogueOpacity(0);
    }, epilogueFadeOutAt);

    // 4. 淡出完成 → 短暫全黑停頓 → 淡入【階段五：通關頁面】
    const clearPauseStartAt = epilogueFadeOutAt + ENDING_STAGE4_CONFIG.FADE_OUT_MS;
    schedule(() => {
      setPhase('black_pause');
    }, clearPauseStartAt);

    schedule(() => {
      setPhase('clear_screen');
      // 進入階段五通關頁面：背景音樂以 3 秒淡入回 60%
      bgmEngine.applySceneMix(
        BGM_CONFIG.VOLUMES.CLEAR_SCREEN,
        BGM_CONFIG.RADIO_NOISE.CLEAR_SCREEN,
        BGM_CONFIG.TIMING.CLEAR_SCREEN_FADE_IN_SEC
      );
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setClearOpacity(1);
        });
      });
    }, clearPauseStartAt + ENDING_STAGE5_CONFIG.BLACK_PAUSE_BEFORE_MS);

    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const summaryText = ENDING_STAGE5_CONFIG.NIGHTS_SUMMARY_TEMPLATE.replace(
    '{count}',
    String(totalNightsPlayed)
  );

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center overflow-hidden bg-black select-none">
      {/* ================================================================
          階段四：尾聲（通關.jpeg＋白色 Noto Serif TC 對話）
          ================================================================ */}
      {phase === 'epilogue' && (
        <div
          className="fixed inset-0 flex items-center justify-center overflow-hidden bg-black"
          style={{
            opacity: epilogueOpacity,
            transition: `opacity ${epilogueTransitionMs}ms ease-in-out`,
          }}
        >
          {/* 背景圖：通關.jpeg（絕對定位滿版鋪底，避免 flex 排版把文字擠出畫面） */}
          <img
            src={ENDING_STAGE4_CONFIG.BACKGROUND_IMAGE}
            alt="巷口老屋尾聲"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-center"
            style={{
              opacity: ENDING_STAGE4_CONFIG.BG_OPACITY,
              filter:
                ENDING_STAGE4_CONFIG.BG_BLUR_PX > 0
                  ? `blur(${ENDING_STAGE4_CONFIG.BG_BLUR_PX}px)`
                  : 'none',
              transform: ENDING_STAGE4_CONFIG.BG_BLUR_PX > 0 ? 'scale(1.03)' : undefined,
            }}
            draggable={false}
          />

          {/* 壓暗遮罩＋邊緣暗角（確保白色宋體文字清晰耐看） */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-black"
            style={{ opacity: ENDING_STAGE4_CONFIG.OVERLAY_DARKNESS }}
          />
          <div
            aria-hidden="true"
            className="cinematic-vignette pointer-events-none absolute inset-0 opacity-85"
          />

          {/* 畫面左側尾聲對話（白色 Noto Serif TC，完整顯示於左側，每句間隔 3 秒淡入） */}
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-start pl-[5vw] pr-6 sm:pl-[7vw]">
            <div className="flex max-w-[min(90vw,820px)] flex-col items-start gap-8 text-left sm:gap-10">
              {ENDING_STAGE4_CONFIG.EPILOGUE_LINES.map((line, idx) => (
                <p
                  key={idx}
                  className="whitespace-pre-line font-normal tracking-[0.12em] text-[#f2efe9]"
                  style={{
                    fontFamily: 'var(--font-serif-tc)',
                    fontSize: 'clamp(19px, 2.35vw, 31px)',
                    lineHeight: 1.78,
                    textShadow:
                      '0 2px 18px rgba(0, 0, 0, 0.96), 0 0 32px rgba(0, 0, 0, 0.85)',
                    opacity: visibleLines[idx] ? 1 : 0,
                    transform: visibleLines[idx]
                      ? 'translate3d(0, 0, 0)'
                      : 'translate3d(0, 10px, 0)',
                    transitionProperty: 'opacity, transform',
                    transitionDuration: `${ENDING_STAGE4_CONFIG.LINE_FADE_IN_MS}ms`,
                    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  {line}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          階段五：通關頁面（純黑背景）
          ================================================================ */}
      {phase === 'clear_screen' && (
        <div
          className="fixed inset-0 flex flex-col items-center justify-center bg-black px-6 text-center"
          style={{
            opacity: clearOpacity,
            transition: `opacity ${ENDING_STAGE5_CONFIG.FADE_IN_MS}ms ease-in-out`,
          }}
        >
          {/* 中央上方：副標＋經歷夜晚總數 */}
          <div className="flex flex-col items-center">
            <p
              className="mt-5 tracking-[0.26em] text-[#b81d2a]"
              style={{
                fontFamily: 'var(--font-serif-tc)',
                fontSize: 'clamp(20px, 2.8vw, 34px)',
                paddingLeft: '0.26em',
                textShadow: '0 0 18px rgba(124, 20, 30, 0.4)',
              }}
            >
              {ENDING_STAGE5_CONFIG.SUBTITLE}
            </p>

            <p
              className="mt-4 tracking-[0.16em] text-[#bdb7ae]/80"
              style={{
                fontFamily: 'var(--font-serif-tc)',
                fontSize: 'clamp(13px, 1.55vw, 19px)',
              }}
            >
              {summaryText}
            </p>

            {/* 兩個按鈕（樣式與「開始遊戲」一致） */}
            <div className="mt-12 flex flex-wrap items-center justify-center gap-5 sm:gap-7">
              <button
                type="button"
                onClick={() => setStoryOpen(true)}
                className="start-game-btn inline-flex cursor-pointer items-center justify-center whitespace-nowrap font-normal"
                style={{
                  padding: 'clamp(9px, 1.1vw, 14px) clamp(26px, 3vw, 46px)',
                  fontSize: 'clamp(13px, 1.35vw, 20px)',
                  letterSpacing: '0.28em',
                  paddingLeft: 'calc(clamp(26px, 3vw, 46px) + 0.28em)',
                }}
              >
                {ENDING_STAGE5_CONFIG.STORY_BUTTON_TEXT}
              </button>

              <button
                type="button"
                onClick={onRestartToIntro}
                className="start-game-btn inline-flex cursor-pointer items-center justify-center whitespace-nowrap font-normal"
                style={{
                  padding: 'clamp(9px, 1.1vw, 14px) clamp(26px, 3vw, 46px)',
                  fontSize: 'clamp(13px, 1.35vw, 20px)',
                  letterSpacing: '0.28em',
                  paddingLeft: 'calc(clamp(26px, 3vw, 46px) + 0.28em)',
                }}
              >
                {ENDING_STAGE5_CONFIG.RESTART_BUTTON_TEXT}
              </button>
            </div>
          </div>

          {/* 最下方極淡致謝小字 */}
          <p
            className="pointer-events-none fixed inset-x-0 bottom-7 px-6 text-center tracking-[0.2em] text-[#d8d4ce] sm:bottom-9"
            style={{
              fontFamily: 'var(--font-serif-tc)',
              fontSize: 'clamp(11px, 1.1vw, 15px)',
              opacity: ENDING_STAGE5_CONFIG.FOOTER_OPACITY,
            }}
          >
            {ENDING_STAGE5_CONFIG.FOOTER_TEXT}
          </p>
        </div>
      )}

      {/* 通關頁面專屬：「完整故事」滿版閱讀畫面 */}
      <FullStoryModal
        isOpen={phase === 'clear_screen' && storyOpen}
        onClose={() => setStoryOpen(false)}
      />
    </div>
  );
};
