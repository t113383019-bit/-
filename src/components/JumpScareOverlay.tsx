/**
 * ============================================================================
 * Jump Scare 驚嚇流程覆蓋元件 (JumpScareOverlay.tsx)
 * ----------------------------------------------------------------------------
 * 完整銜接第一階段 0.8 秒全黑之後：
 *   前導台詞（pre_line）：
 *     - 全黑畫面中央顯示「孩子，你在做什麼？」（白色蠟筆字質感）
 *     - 停留 2 秒，期間顏色從白色平滑漸變成深紅色
 *     - 2 秒結束直接硬切進入第二階段
 *   第二階段（scare）：
 *     - 瞬間硬切至 失敗.png（無淡入）
 *     - 0.15 秒內由 130% 快速縮放至 100%（猛然撲向鏡頭感）
 *     - 0.6 秒劇烈衰減震動 + Web Audio API 刺耳高頻失真噪音與低頻重擊
 *     - 前 0.1 秒閃白光
 *     - 強烈放射狀暗角只留下她的臉 + 雜訊顆粒 + 掃描線
 *     - 每 0.1～0.3 秒隨機觸發橫向畫面撕裂與 RGB 色彩錯位
 *     - 震動結束後再維持雜訊與撕裂停留 1.5 秒
 *   第三階段（aftermath）：
 *     - 瞬間切成全黑，靜止 1.5 秒（已依需求移除該句台詞）
 *     - 淡入灰色小字「你被發現了。」
 *     - 再過 1 秒後淡入「重新開始」按鈕
 * ============================================================================
 */

import React, { useEffect, useRef, useState } from 'react';
import { BGM_CONFIG } from '../config/bgmConfig';
import { JUMP_SCARE_CONFIG } from '../config/monitorConfig';
import { bgmEngine } from '../utils/bgmEngine';
import { playJumpScareSound, stopScareAudio } from '../utils/scareAudio';

interface JumpScareOverlayProps {
  /** 起始階段：失敗預設 'pre_line'（先播台詞）；第七夜結局點擊 CAM 09 直接進入 'scare'（第二階段） */
  initialStage?: 'pre_line' | 'scare';
  /** 按下「重新開始」後回呼，重置回第 1 夜 */
  onRestart: () => void;
}

interface GlitchSlice {
  topPct: number;
  heightPct: number;
  offsetX: number;
}

interface GlitchState {
  active: boolean;
  rgbShiftX: number;
  slices: GlitchSlice[];
}

export const JumpScareOverlay: React.FC<JumpScareOverlayProps> = ({
  initialStage = 'pre_line',
  onRestart,
}) => {
  // 流程階段：pre_line（白轉紅台詞 2 秒）→ scare（Jump Scare）→ aftermath（黑屏收尾）
  const [stage, setStage] = useState<'pre_line' | 'scare' | 'aftermath'>(initialStage);

  // 前導台詞逐字顯示數量，以及完整句子出現後是否已開始由白色漸變為深紅色
  const [revealedChars, setRevealedChars] = useState<number>(0);
  const [lineTurningRed, setLineTurningRed] = useState<boolean>(false);

  // 第二階段控制狀態
  const [whiteFlashVisible, setWhiteFlashVisible] = useState<boolean>(true);
  const [slamDone, setSlamDone] = useState<boolean>(false);
  const [glitch, setGlitch] = useState<GlitchState>({
    active: false,
    rgbShiftX: 0,
    slices: [],
  });

  // 第三階段控制狀態
  const [showSubtitle, setShowSubtitle] = useState<boolean>(false);
  const [showRestart, setShowRestart] = useState<boolean>(false);

  const shakeContainerRef = useRef<HTMLDivElement | null>(null);
  const lineChars = Array.from(JUMP_SCARE_CONFIG.GRANDMA_LINE);

  // 前導台詞：每字間隔 0.5 秒逐字浮現 → 完整句子停留 2 秒並由白平滑漸變為紅 → 直接進入第二階段
  useEffect(() => {
    if (stage !== 'pre_line') return;

    const timers: number[] = [];
    const totalChars = lineChars.length;
    const charInterval = JUMP_SCARE_CONFIG.PRE_SCARE_CHAR_INTERVAL_MS;

    // 依序浮現每一個字（第 1 字立即開始）
    for (let i = 0; i < totalChars; i += 1) {
      timers.push(
        window.setTimeout(() => {
          setRevealedChars(i + 1);
        }, i * charInterval)
      );
    }

    // 完整句子最後一字開始浮現後，進入 2 秒停留並同步啟動白 → 紅漸變
    const lineCompleteAt = Math.max(0, totalChars - 1) * charInterval;
    timers.push(
      window.setTimeout(() => {
        setLineTurningRed(true);
      }, lineCompleteAt)
    );

    timers.push(
      window.setTimeout(() => {
        setStage('scare');
      }, lineCompleteAt + JUMP_SCARE_CONFIG.PRE_SCARE_LINE_HOLD_MS)
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [lineChars.length, stage]);

  // 第二、三階段：Jump Scare 視覺與音效 → 黑屏「你被發現了。」→「重新開始」
  useEffect(() => {
    if (stage !== 'scare') return;

    const timers: number[] = [];
    let shakeRaf = 0;
    let glitchTimer = 0;
    let isUnmounted = false;

    const addTimer = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timers.push(id);
      return id;
    };

    // ===== 第二階段開始：瞬間切換 + 音效 + 閃白 + 撲向鏡頭縮放 + 震動 =====
    setWhiteFlashVisible(true);
    setSlamDone(false);
    playJumpScareSound();

    // 下一幀觸發從 130% 快速縮放到 100%
    window.requestAnimationFrame(() => {
      if (!isUnmounted) {
        setSlamDone(true);
      }
    });

    // 最開始 0.1 秒整個畫面閃白光
    addTimer(() => {
      setWhiteFlashVisible(false);
    }, JUMP_SCARE_CONFIG.WHITE_FLASH_MS);

    // 劇烈震動 0.6 秒（震幅由大到小衰減）
    const shakeStart = performance.now();
    const shakeDuration = JUMP_SCARE_CONFIG.SHAKE_DURATION_MS;
    const maxOffset = JUMP_SCARE_CONFIG.SHAKE_MAX_OFFSET_PX;
    const maxRotate = JUMP_SCARE_CONFIG.SHAKE_MAX_ROTATE_DEG;

    const tickShake = (now: number) => {
      if (isUnmounted) return;
      const elapsed = now - shakeStart;
      const el = shakeContainerRef.current;

      if (elapsed < shakeDuration) {
        const progress = elapsed / shakeDuration;
        const decay = Math.pow(1 - progress, 1.45);
        const dx = (Math.random() * 2 - 1) * maxOffset * decay;
        const dy = (Math.random() * 2 - 1) * maxOffset * decay;
        const rot = (Math.random() * 2 - 1) * maxRotate * decay;

        if (el) {
          el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg)`;
        }
        shakeRaf = window.requestAnimationFrame(tickShake);
      } else if (el) {
        el.style.transform = 'translate3d(0, 0, 0) rotate(0deg)';
      }
    };

    shakeRaf = window.requestAnimationFrame(tickShake);

    // 每 0.1～0.3 秒隨機觸發一次橫向畫面撕裂與 RGB 色彩錯位
    const scheduleNextGlitch = () => {
      if (isUnmounted) return;
      const minMs = JUMP_SCARE_CONFIG.GLITCH_MIN_INTERVAL_MS;
      const maxMs = JUMP_SCARE_CONFIG.GLITCH_MAX_INTERVAL_MS;
      const delay = minMs + Math.random() * (maxMs - minMs);

      glitchTimer = window.setTimeout(() => {
        if (isUnmounted) return;

        const sliceCount = 2 + Math.floor(Math.random() * 2);
        const slices: GlitchSlice[] = Array.from({ length: sliceCount }, () => ({
          topPct: Math.random() * 84,
          heightPct: 3 + Math.random() * 12,
          offsetX: (Math.random() > 0.5 ? 1 : -1) * (10 + Math.random() * 34),
        }));
        const rgbShiftX = (Math.random() > 0.5 ? 1 : -1) * (7 + Math.random() * 12);

        setGlitch({ active: true, rgbShiftX, slices });

        addTimer(() => {
          if (!isUnmounted) {
            setGlitch({ active: false, rgbShiftX: 0, slices: [] });
            scheduleNextGlitch();
          }
        }, JUMP_SCARE_CONFIG.GLITCH_DURATION_MS);
      }, delay);
    };

    scheduleNextGlitch();

    // 震動結束後再停留 1.5 秒 → 瞬間切換第三階段全黑
    const stage3StartAt = shakeDuration + JUMP_SCARE_CONFIG.HOLD_AFTER_SHAKE_MS;
    addTimer(() => {
      window.clearTimeout(glitchTimer);
      stopScareAudio();
      setStage('aftermath');
    }, stage3StartAt);

    return () => {
      isUnmounted = true;
      window.cancelAnimationFrame(shakeRaf);
      window.clearTimeout(glitchTimer);
      timers.forEach((id) => window.clearTimeout(id));
      stopScareAudio();
    };
  }, [stage]);

  // 第三階段：全黑靜止 1.5 秒 → 淡入「你被發現了。」→ 再過 1 秒淡入「重新開始」
  useEffect(() => {
    if (stage !== 'aftermath') return;

    const subtitleTimer = window.setTimeout(() => {
      setShowSubtitle(true);
    }, JUMP_SCARE_CONFIG.BLACK_HOLD_BEFORE_SUBTITLE_MS);

    const restartTimer = window.setTimeout(() => {
      setShowRestart(true);
      // 出現「重新開始」按鈕後，背景音樂以 3 秒慢慢淡入回 60%
      bgmEngine.applySceneMix(
        BGM_CONFIG.VOLUMES.INTRO_AND_MENU,
        BGM_CONFIG.RADIO_NOISE.INTRO_AND_MENU,
        BGM_CONFIG.TIMING.JUMPSCARE_RESTART_FADE_SEC
      );
    }, JUMP_SCARE_CONFIG.BLACK_HOLD_BEFORE_SUBTITLE_MS + JUMP_SCARE_CONFIG.HOLD_BEFORE_RESTART_MS);

    return () => {
      window.clearTimeout(subtitleTimer);
      window.clearTimeout(restartTimer);
    };
  }, [stage]);

  // =========================================================================
  // 前導台詞畫面（接續第一階段 0.8 秒全黑之後，停留 2 秒並由白漸變至紅）
  // =========================================================================
  if (stage === 'pre_line') {
    const durationMs = JUMP_SCARE_CONFIG.PRE_SCARE_LINE_HOLD_MS;
    return (
      <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-black px-6 text-center select-none">
        {/* SVG 濾鏡：營造粗糙蠟筆／粉筆筆觸質感 */}
        <svg className="pointer-events-none absolute h-0 w-0" aria-hidden="true">
          <defs>
            <filter id="crayon-rough-filter" x="-10%" y="-10%" width="120%" height="120%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.9"
                numOctaves="2"
                seed="7"
                result="noise"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale="1.8"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>

        <p
          className="font-chenyuluoyan tracking-[0.2em]"
          style={{
            fontSize: 'clamp(30px, 5vw, 70px)',
            lineHeight: 1.35,
            minHeight: '1.4em',
            filter: 'url(#crayon-rough-filter)',
            color: lineTurningRed ? 'rgb(148, 20, 30)' : '#ece8e0',
            WebkitTextStroke: lineTurningRed
              ? '0.015em rgba(148, 20, 30, 0.92)'
              : '0.014em rgba(236, 232, 224, 0.85)',
            textShadow: lineTurningRed
              ? '0 0 2px rgba(180, 24, 34, 0.55), 0 0 20px rgba(124, 24, 35, 0.45)'
              : '0 0 2px rgba(255, 252, 245, 0.65), 1px 1px 0 rgba(210, 204, 195, 0.35), 0 0 18px rgba(230, 224, 214, 0.18)',
            transitionProperty: 'color, -webkit-text-stroke-color, text-shadow',
            transitionDuration: `${durationMs}ms`,
            transitionTimingFunction: 'ease-in-out',
          }}
        >
          {lineChars.map((char, idx) => (
            <span
              key={idx}
              style={{
                opacity: idx < revealedChars ? 1 : 0,
                transition: 'opacity 420ms ease-out',
              }}
            >
              {char}
            </span>
          ))}
        </p>
      </div>
    );
  }

  // =========================================================================
  // 第三階段：全黑畫面 + 雙向置中「你被發現了。」 + 偏下方「重新開始」按鈕
  // =========================================================================
  if (stage === 'aftermath') {
    return (
      <div className="fixed inset-0 z-[90] bg-black select-none">
        {/* 全黑靜止 1.5 秒後淡入，在畫面正中央雙向置中 */}
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center px-6 text-center">
          <p
            className="tracking-[0.26em] text-[#8d8a84]"
            style={{
              fontSize: 'clamp(14px, 1.6vw, 22px)',
              opacity: showSubtitle ? 1 : 0,
              transition: `opacity ${JUMP_SCARE_CONFIG.TEXT_FADE_IN_MS}ms ease-in-out`,
            }}
          >
            {JUMP_SCARE_CONFIG.SUBTITLE_TEXT}
          </p>
        </div>

        {/* 再過 1 秒淡入的「重新開始」按鈕（適度往下移，不影響中央文字置中） */}
        <div
          className="fixed inset-x-0 bottom-[16vh] flex justify-center px-6"
          style={{
            opacity: showRestart ? 1 : 0,
            pointerEvents: showRestart ? 'auto' : 'none',
            transition: `opacity ${JUMP_SCARE_CONFIG.TEXT_FADE_IN_MS}ms ease-in-out`,
          }}
        >
          <button
            type="button"
            onClick={onRestart}
            className="ui-text-btn cursor-pointer border border-white/65 bg-transparent px-8 py-2.5 text-base tracking-[0.28em] sm:px-10 sm:py-3 sm:text-lg"
          >
            重新開始
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 第二階段：全螢幕 Jump Scare（無淡入硬切 + 130%→100% + 震動 + 撕裂 + RGB 錯位 + 強暗角）
  // =========================================================================
  const scaleTransform = slamDone
    ? 'scale(1)'
    : `scale(${JUMP_SCARE_CONFIG.SLAM_START_SCALE})`;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-hidden bg-black select-none">
      {/* 震動容器 */}
      <div
        ref={shakeContainerRef}
        className="relative h-full w-full overflow-hidden bg-black"
        style={{ willChange: 'transform' }}
      >
        {/* 撲向鏡頭縮放容器（130% → 100%，0.15 秒） */}
        <div
          className="relative h-full w-full"
          style={{
            transform: scaleTransform,
            transition: `transform ${JUMP_SCARE_CONFIG.SLAM_DURATION_MS}ms cubic-bezier(0.16, 1, 0.3, 1)`,
            willChange: 'transform',
          }}
        >
          {/* 主畫面：失敗.png */}
          <img
            src={JUMP_SCARE_CONFIG.IMAGE_PATH}
            alt="失敗驚嚇畫面"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center contrast-[1.18] saturate-[0.82]"
            draggable={false}
          />

          {/* RGB 色彩錯位：紅通道偏移 */}
          {glitch.active && (
            <img
              src={JUMP_SCARE_CONFIG.IMAGE_PATH}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-55 mix-blend-screen"
              style={{
                transform: `translate3d(${glitch.rgbShiftX}px, 0, 0)`,
                filter: 'sepia(1) saturate(6) hue-rotate(-50deg) contrast(1.4)',
              }}
              draggable={false}
            />
          )}

          {/* RGB 色彩錯位：青通道反向偏移 */}
          {glitch.active && (
            <img
              src={JUMP_SCARE_CONFIG.IMAGE_PATH}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-50 mix-blend-screen"
              style={{
                transform: `translate3d(${-glitch.rgbShiftX}px, 0, 0)`,
                filter: 'sepia(1) saturate(6) hue-rotate(155deg) contrast(1.4)',
              }}
              draggable={false}
            />
          )}

          {/* 隨機橫向畫面撕裂切片 */}
          {glitch.active &&
            glitch.slices.map((slice, i) => {
              const bottomPct = Math.max(0, 100 - slice.topPct - slice.heightPct);
              return (
                <img
                  key={i}
                  src={JUMP_SCARE_CONFIG.IMAGE_PATH}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center contrast-[1.3]"
                  style={{
                    clipPath: `inset(${slice.topPct}% 0 ${bottomPct}% 0)`,
                    transform: `translate3d(${slice.offsetX}px, 0, 0)`,
                  }}
                  draggable={false}
                />
              );
            })}
        </div>

        {/* 強烈放射狀暗角：讓背景房間幾乎全黑，只留下她的臉 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background:
              'radial-gradient(ellipse 46% 58% at 47% 46%, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.28) 42%, rgba(0, 0, 0, 0.92) 74%, rgba(0, 0, 0, 0.995) 92%)',
          }}
        />

        {/* 監視器雜訊顆粒與水平掃描線 */}
        <div aria-hidden="true" className="cctv-grain pointer-events-none absolute z-20 opacity-25" />
        <div aria-hidden="true" className="cctv-scanlines pointer-events-none absolute inset-0 z-20 opacity-75" />
      </div>

      {/* 最開始 0.1 秒整個畫面閃一下白光 */}
      {whiteFlashVisible && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 bg-white" />
      )}
    </div>
  );
};
