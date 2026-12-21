/**
 * ============================================================================
 * 第七夜結局【階段三：阿嬤發現了】元件 (EndingStage3Overlay.tsx)
 * ----------------------------------------------------------------------------
 * 完整演出流程：
 *   1. 觸發瞬間：CAM 09 密室畫面與左上角時間靜止，中央出現「CAM 09　NO SIGNAL」
 *   2. 0.5 秒後：全螢幕變成劇烈雪花雜訊，再切成全黑
 *   3. 全黑靜止 2 秒 → 播放 Web Audio API 生成的緩慢低沉開門吱呀聲
 *   4. 畫面下方三分之一處逐句顯示阿嬤台詞（白色蠟筆字、每字間隔 0.15 秒、停 2 秒後淡出）
 *   5. 最後一句改用紅色蠟筆字、加大字體、顯示於畫面正中央，停留 3 秒
 *   6. 瞬間全黑靜止 3 秒 → 以原本 nightCleared() 文字設定淡入「第 7 夜　平安度過...?」
 * ============================================================================
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ENDING_CONFIG,
  ENDING_STAGE3_CONFIG,
  MONITOR_FONT_FAMILY,
  NIGHT_CONFIG,
} from '../config/monitorConfig';
import { playDoorCreakSound, stopScareAudio } from '../utils/scareAudio';
import { StaticNoiseCanvas } from './StaticNoiseCanvas';

type Stage3Step =
  | 'frozen'
  | 'static'
  | 'black'
  | 'dialogue'
  | 'final_black'
  | 'final_text';

interface EndingStage3OverlayProps {
  /** 觸發瞬間凍結的日期字串 */
  dateString: string;
  /** 觸發瞬間凍結的時間字串 */
  timeString: string;
  /** 「第 7 夜　平安度過...?」淡出完成後觸發，進入【階段四：尾聲】 */
  onComplete?: () => void;
  /** 起始步驟（正式流程為 frozen；測試按鈕可直接傳入 final_text 跳至「第 7 夜　平安度過...?」） */
  initialStep?: 'frozen' | 'final_text';
}

export const EndingStage3Overlay: React.FC<EndingStage3OverlayProps> = ({
  dateString,
  timeString,
  onComplete,
  initialStep = 'frozen',
}) => {
  const [step, setStep] = useState<Stage3Step>(initialStep);
  const [lineIndex, setLineIndex] = useState<number>(0);
  const [visibleChars, setVisibleChars] = useState<number>(0);
  const [lineVisible, setLineVisible] = useState<boolean>(true);
  const [finalTextVisible, setFinalTextVisible] = useState<boolean>(false);

  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const schedule = (fn: () => void, delayMs: number) => {
      const id = window.setTimeout(fn, delayMs);
      timersRef.current.push(id);
      return id;
    };

    const clearAll = () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };

    const lines = ENDING_STAGE3_CONFIG.DIALOGUE_LINES;
    const lastIndex = lines.length - 1;

    // 逐句播放阿嬤台詞（使用 Array.from 正確處理中文字元與標點）
    const playLine = (index: number) => {
      const chars = Array.from(lines[index]);
      const isFinalLine = index === lastIndex;

      setStep('dialogue');
      setLineIndex(index);
      setVisibleChars(0);
      setLineVisible(true);

      // 每字間隔 0.15 秒逐字浮現
      chars.forEach((_, charIdx) => {
        schedule(() => {
          setVisibleChars(charIdx + 1);
        }, charIdx * ENDING_STAGE3_CONFIG.CHAR_INTERVAL_MS);
      });

      const typedDoneAt = Math.max(0, chars.length - 1) * ENDING_STAGE3_CONFIG.CHAR_INTERVAL_MS;

      if (isFinalLine) {
        // 最後一句停留 3 秒 → 瞬間全黑靜止 3 秒 → 顯示「第 7 夜　平安度過...?」
        const cutToBlackAt = typedDoneAt + ENDING_STAGE3_CONFIG.FINAL_LINE_HOLD_MS;
        schedule(() => {
          setStep('final_black');
          setFinalTextVisible(false);
        }, cutToBlackAt);

        const finalTextStartAt = cutToBlackAt + ENDING_STAGE3_CONFIG.FINAL_BLACK_HOLD_MS;
        schedule(() => {
          setStep('final_text');
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              setFinalTextVisible(true);
            });
          });
        }, finalTextStartAt);

        // 「第 7 夜　平安度過...?」淡入停留後逐漸淡出，再接續【階段四：尾聲】
        const finalTextFadeOutAt =
          finalTextStartAt +
          NIGHT_CONFIG.CLEAR_FADE_MS +
          ENDING_STAGE3_CONFIG.FINAL_TEXT_HOLD_MS;
        schedule(() => {
          setFinalTextVisible(false);
        }, finalTextFadeOutAt);

        schedule(() => {
          onComplete?.();
        }, finalTextFadeOutAt + NIGHT_CONFIG.CLEAR_FADE_MS);
      } else {
        // 一般台詞：完整出現後停 2 秒 → 淡出 → 短暫停頓 → 播放下一句
        const fadeOutAt = typedDoneAt + ENDING_STAGE3_CONFIG.LINE_HOLD_MS;
        schedule(() => {
          setLineVisible(false);
        }, fadeOutAt);

        const nextLineAt =
          fadeOutAt +
          ENDING_STAGE3_CONFIG.LINE_FADE_OUT_MS +
          ENDING_STAGE3_CONFIG.GAP_BETWEEN_LINES_MS;
        schedule(() => {
          playLine(index + 1);
        }, nextLineAt);
      }
    };

    // 若從測試按鈕直接跳入「第 7 夜　平安度過...?」這頁
    if (initialStep === 'final_text') {
      setStep('final_text');
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setFinalTextVisible(true);
        });
      });

      const fadeOutAt =
        NIGHT_CONFIG.CLEAR_FADE_MS + ENDING_STAGE3_CONFIG.FINAL_TEXT_HOLD_MS;
      schedule(() => {
        setFinalTextVisible(false);
      }, fadeOutAt);

      schedule(() => {
        onComplete?.();
      }, fadeOutAt + NIGHT_CONFIG.CLEAR_FADE_MS);

      return () => {
        clearAll();
        stopScareAudio();
      };
    }

    // 1. 靜止畫面 + 「CAM 09　NO SIGNAL」維持 0.5 秒 → 切換為全螢幕雜訊
    const staticStartAt = ENDING_STAGE3_CONFIG.FREEZE_BEFORE_STATIC_MS;
    schedule(() => {
      setStep('static');
    }, staticStartAt);

    // 2. 全螢幕雜訊後切換為全黑靜止
    const blackStartAt = staticStartAt + ENDING_STAGE3_CONFIG.STATIC_DURATION_MS;
    schedule(() => {
      setStep('black');
    }, blackStartAt);

    // 3. 全黑中靜止 2 秒 → 播放緩慢低沉的開門吱呀聲
    const creakStartAt = blackStartAt + ENDING_STAGE3_CONFIG.BLACK_SILENCE_BEFORE_CREAK_MS;
    schedule(() => {
      playDoorCreakSound();
    }, creakStartAt);

    // 4. 開門吱呀聲後開始逐句顯示阿嬤台詞
    const dialogueStartAt = creakStartAt + ENDING_STAGE3_CONFIG.HOLD_AFTER_CREAK_MS;
    schedule(() => {
      playLine(0);
    }, dialogueStartAt);

    return () => {
      clearAll();
      stopScareAudio();
    };
  }, [initialStep, onComplete]);

  const currentLine = ENDING_STAGE3_CONFIG.DIALOGUE_LINES[lineIndex] ?? '';
  const currentChars = Array.from(currentLine);
  const isFinalDialogueLine = lineIndex === ENDING_STAGE3_CONFIG.DIALOGUE_LINES.length - 1;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-hidden bg-black select-none">
      {/* 步驟 1：CAM 09 密室畫面與時間完全靜止，中央顯示白色等寬字「CAM 09　NO SIGNAL」 */}
      {step === 'frozen' && (
        <>
          <div
            className="relative overflow-hidden border border-[#2b2b2b] bg-black"
            style={{
              width: 'min(100vw, calc(100dvh * 16 / 9))',
              aspectRatio: '16 / 9',
            }}
          >
            <img
              src={ENDING_CONFIG.SECRET_ROOM_IMAGE}
              alt="CAM 09 密室"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center brightness-[0.94] contrast-[1.06]"
              draggable={false}
            />

            {/* 靜態掃描線與暗角（保留監視器質感，畫面完全靜止） */}
            <div aria-hidden="true" className="cctv-scanlines pointer-events-none absolute inset-0 z-10" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10"
              style={{ boxShadow: 'inset 0 0 28px rgba(0, 0, 0, 0.62)' }}
            />

            {/* 靜止的右上方 CAM 09 / ??? */}
            <div
              className="monitor-ui-text pointer-events-none absolute right-4 z-20 flex flex-col items-end gap-0.5 text-right text-white/90 sm:right-6"
              style={{ top: 'clamp(54px, 7.6vh, 78px)', lineHeight: 1.05 }}
            >
              <span style={{ fontFamily: MONITOR_FONT_FAMILY, fontSize: 'clamp(22px, 3vw, 40px)' }}>
                CAM 09
              </span>
              <span
                className="font-medium tracking-[0.08em]"
                style={{ fontFamily: MONITOR_FONT_FAMILY, fontSize: 'clamp(15px, 1.9vw, 26px)' }}
              >
                {ENDING_CONFIG.CAM9_ENDING_NAME}
              </span>
            </div>

            {/* 靜止的左下方 ● REC */}
            <div
              className="monitor-ui-text pointer-events-none absolute z-20 flex items-center gap-1.5 text-[#dc2626]"
              style={{
                left: 'clamp(14px, 2vw, 28px)',
                bottom: 'clamp(10px, 1.8vh, 22px)',
                fontFamily: MONITOR_FONT_FAMILY,
                fontSize: 'clamp(20px, 2.3vw, 32px)',
                lineHeight: 1,
              }}
            >
              <span
                aria-hidden="true"
                className="inline-block rounded-full bg-[#dc2626]"
                style={{
                  width: 'clamp(8px, 0.8vw, 12px)',
                  height: 'clamp(8px, 0.8vw, 12px)',
                  boxShadow: '0 0 6px rgba(220, 38, 38, 0.85)',
                }}
              />
              <span>REC</span>
            </div>

            {/* 畫面中央白色等寬字「CAM 09　NO SIGNAL」 */}
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-6 text-center">
              <span
                className="monitor-ui-text text-[#f0ece6]"
                style={{
                  fontFamily: MONITOR_FONT_FAMILY,
                  fontSize: 'clamp(26px, 4.4vw, 60px)',
                  letterSpacing: '0.08em',
                }}
              >
                {ENDING_STAGE3_CONFIG.NO_SIGNAL_BANNER}
              </span>
            </div>
          </div>

          {/* 靜止的左上角日期時間（不閃爍、不前進） */}
          <div
            className="monitor-ui-text pointer-events-none fixed left-3 top-2.5 z-50 whitespace-nowrap text-white/85 sm:left-5 sm:top-3"
            style={{
              fontFamily: MONITOR_FONT_FAMILY,
              fontSize: 'clamp(20px, 2.5vw, 34px)',
              lineHeight: 1.05,
            }}
            aria-live="off"
          >
            <span>{dateString}</span>
            <span aria-hidden="true">　</span>
            <span>{timeString}</span>
          </div>
        </>
      )}

      {/* 步驟 2：全螢幕劇烈雜訊 */}
      {step === 'static' && (
        <div className="fixed inset-0 z-20 bg-black">
          <StaticNoiseCanvas active intense resolutionWidth={320} resolutionHeight={180} />
          <div aria-hidden="true" className="cctv-scanlines pointer-events-none absolute inset-0 z-10" />
        </div>
      )}

      {/* 步驟 4～5：阿嬤的台詞 */}
      {step === 'dialogue' && (
        <div
          className={
            isFinalDialogueLine
              ? 'pointer-events-none fixed inset-0 z-30 flex items-center justify-center px-6 text-center'
              : 'pointer-events-none fixed inset-x-0 bottom-[16vh] z-30 flex items-center justify-center px-6 text-center sm:bottom-[18vh]'
          }
          style={{
            opacity: lineVisible ? 1 : 0,
            transition: isFinalDialogueLine
              ? 'none'
              : `opacity ${ENDING_STAGE3_CONFIG.LINE_FADE_OUT_MS}ms ease-in-out`,
          }}
        >
          <p
            className={
              isFinalDialogueLine
                ? 'font-chenyuluoyan crayon-red-text tracking-[0.18em]'
                : 'font-chenyuluoyan crayon-white-text tracking-[0.16em]'
            }
            style={{
              fontSize: isFinalDialogueLine
                ? 'clamp(36px, 6.2vw, 82px)'
                : 'clamp(28px, 4.2vw, 54px)',
              lineHeight: 1.38,
            }}
          >
            {currentChars.map((ch, idx) => (
              <span
                key={`${lineIndex}-${idx}`}
                style={{
                  opacity: idx < visibleChars ? 1 : 0,
                  transition: 'opacity 120ms ease-out',
                }}
              >
                {ch}
              </span>
            ))}
          </p>
        </div>
      )}

      {/* 步驟 6：沿用原本 nightCleared() 的文字樣式與淡入設定，顯示「第 7 夜　平安度過...?」 */}
      {step === 'final_text' && (
        <div
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center px-6 text-center"
          style={{
            opacity: finalTextVisible ? 1 : 0,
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
            {ENDING_STAGE3_CONFIG.FINAL_CLEAR_TEXT}
          </p>
        </div>
      )}
    </div>
  );
};
