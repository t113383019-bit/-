/**
 * ============================================================================
 * 遊玩規則（「監視系統使用說明」）彈窗元件 (RulesModal.tsx)
 * ----------------------------------------------------------------------------
 * - 70% 黑色半透明遮罩，0.5 秒淡入／淡出
 * - 深灰近黑面板（#141414）、細灰色邊框、極淡雜訊與掃描線
 * - 標題使用 VT323 字體，中文內文使用 Noto Sans TC（白色重點加粗／淺灰內文）
 * - 電腦約 60% 寬、手機約 92% 寬、高度約 85%，細的半透明捲軸
 * - 底部內建固定顯示「正常狀態基本圖」的 3×3 九宮格預覽（絕不顯示異常圖）
 * - 點擊任意一格可全螢幕 16:9 放大檢視，支援左右方向鍵與手機左右滑動切換
 * - 任何預覽點擊皆純屬檢視，不觸發異常判定、不影響遊戲時間
 * ============================================================================
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  NORMAL_PREVIEW_CAMERAS,
  RULES_SECTIONS,
  RULES_STYLE_CONFIG,
} from '../config/rulesConfig';
import { StaticNoiseCanvas } from './StaticNoiseCanvas';

interface RulesModalProps {
  /** 是否開啟規則面板 */
  isOpen: boolean;
  /** 請求關閉規則面板 */
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ isOpen, onClose }) => {
  const [rendered, setRendered] = useState<boolean>(false);
  const [visible, setVisible] = useState<boolean>(false);

  // 放大預覽的監視器索引（null = 未開啟放大檢視；0～8 對應 CAM 01～CAM 09）
  const [zoomIndex, setZoomIndex] = useState<number | null>(null);
  const [zoomRendered, setZoomRendered] = useState<boolean>(false);
  const [zoomVisible, setZoomVisible] = useState<boolean>(false);
  const [lastZoomIndex, setLastZoomIndex] = useState<number>(0);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const zoomTimerRef = useRef<number | null>(null);

  // 手機觸控左右滑動紀錄
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const didSwipeRef = useRef<boolean>(false);

  // 控制 0.5 秒柔和淡入與淡出；每次打開規則面板都從最上方開始
  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (isOpen) {
      setRendered(true);
      window.requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = 0;
        }
        window.requestAnimationFrame(() => {
          setVisible(true);
        });
      });
    } else if (rendered) {
      setVisible(false);
      setZoomIndex(null);
      setZoomVisible(false);
      closeTimerRef.current = window.setTimeout(() => {
        setRendered(false);
        setZoomRendered(false);
        closeTimerRef.current = null;
      }, RULES_STYLE_CONFIG.FADE_DURATION_MS);
    }

    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen, rendered]);

  // 控制單支監視器全螢幕放大檢視的淡入／淡出
  useEffect(() => {
    if (zoomTimerRef.current !== null) {
      window.clearTimeout(zoomTimerRef.current);
      zoomTimerRef.current = null;
    }

    if (zoomIndex !== null) {
      setLastZoomIndex(zoomIndex);
      setZoomRendered(true);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setZoomVisible(true);
        });
      });
    } else if (zoomRendered) {
      setZoomVisible(false);
      zoomTimerRef.current = window.setTimeout(() => {
        setZoomRendered(false);
        zoomTimerRef.current = null;
      }, RULES_STYLE_CONFIG.ZOOM_FADE_DURATION_MS);
    }

    return () => {
      if (zoomTimerRef.current !== null) {
        window.clearTimeout(zoomTimerRef.current);
        zoomTimerRef.current = null;
      }
    };
  }, [zoomIndex, zoomRendered]);

  const handleRequestClosePanel = useCallback(() => {
    if (!isOpen) return;
    onClose();
  }, [isOpen, onClose]);

  const handleStepCamera = useCallback((delta: number) => {
    const total = NORMAL_PREVIEW_CAMERAS.length;
    setZoomIndex((prev) => {
      if (prev === null) return null;
      return (prev + delta + total) % total;
    });
  }, []);

  // 鍵盤操作：ESC 關閉（放大中優先縮回規則面板）；左右方向鍵切換上一支／下一支監視器
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (zoomIndex !== null) {
          setZoomIndex(null);
        } else {
          handleRequestClosePanel();
        }
        return;
      }

      if (zoomIndex !== null) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleStepCamera(-1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleStepCamera(1);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRequestClosePanel, handleStepCamera, isOpen, zoomIndex]);

  // 手機觸控開始
  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
    didSwipeRef.current = false;
  }, []);

  // 手機觸控結束：判斷是否左右滑動超過門檻
  const handleTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (touchStartXRef.current === null || touchStartYRef.current === null) return;
      if (e.changedTouches.length !== 1) return;

      const dx = e.changedTouches[0].clientX - touchStartXRef.current;
      const dy = e.changedTouches[0].clientY - touchStartYRef.current;
      touchStartXRef.current = null;
      touchStartYRef.current = null;

      if (
        Math.abs(dx) >= RULES_STYLE_CONFIG.SWIPE_THRESHOLD_PX &&
        Math.abs(dx) > Math.abs(dy) * 1.2
      ) {
        didSwipeRef.current = true;
        // 向左滑看下一支，向右滑看上一支
        handleStepCamera(dx < 0 ? 1 : -1);
      }
    },
    [handleStepCamera]
  );

  // 點擊放大畫面任意處關閉並回到原本的捲動位置（若剛完成滑動則不關閉）
  const handleZoomBackdropClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    setZoomIndex(null);
  }, []);

  if (!rendered) return null;

  const activeCamera = NORMAL_PREVIEW_CAMERAS[zoomIndex ?? lastZoomIndex];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      style={{
        backgroundColor: `rgba(0, 0, 0, ${RULES_STYLE_CONFIG.BACKDROP_OPACITY})`,
        opacity: visible ? 1 : 0,
        transition: `opacity ${RULES_STYLE_CONFIG.FADE_DURATION_MS}ms ease-in-out`,
      }}
      onClick={handleRequestClosePanel}
      role="dialog"
      aria-modal="true"
      aria-label="遊戲規則"
    >
      {/* 監視系統使用說明面板：電腦 60% 寬、手機 92% 寬、高度 85% */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-[85dvh] w-[92vw] max-w-[980px] flex-col overflow-hidden rounded-[4px] shadow-[0_24px_80px_rgba(0,0,0,0.92)] md:w-[60vw]"
        style={{
          backgroundColor: RULES_STYLE_CONFIG.PANEL_BG_COLOR,
          border: `1px solid ${RULES_STYLE_CONFIG.PANEL_BORDER_COLOR}`,
          fontFamily: RULES_STYLE_CONFIG.BODY_FONT_FAMILY,
          transform: visible ? 'translate3d(0, 0, 0)' : 'translate3d(0, 8px, 0)',
          transition: `transform ${RULES_STYLE_CONFIG.FADE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        }}
      >
        {/* 面板表層極淡雜訊與掃描線（固定不擋滑鼠點擊） */}
        <div
          aria-hidden="true"
          className="rules-grain-soft pointer-events-none absolute z-20"
        />
        <div
          aria-hidden="true"
          className="rules-scanlines-soft pointer-events-none absolute inset-0 z-20"
        />

        {/* 可上下捲動的主內容區（細半透明捲軸，主畫面不跟著捲動） */}
        <div
          ref={scrollRef}
          className="rules-scroll-area relative z-10 h-full w-full overflow-y-auto px-5 py-6 sm:px-8 sm:py-8"
        >
          {/* 頂部 VT323 監視系統標題列 */}
          <header className="mb-6 border-b border-[#2c2c2c] pb-3.5">
            <h2
              className="text-[28px] leading-none tracking-[0.12em] text-[#f0f0f0] sm:text-[34px]"
              style={{ fontFamily: RULES_STYLE_CONFIG.TITLE_FONT_FAMILY }}
            >
              {RULES_STYLE_CONFIG.SYSTEM_TITLE}
            </h2>
          </header>

          {/* 規則文字區塊（白色加粗強調＋淺灰色內文） */}
          <div className="space-y-6 select-text">
            {RULES_SECTIONS.map((section) => (
              <section key={section.heading}>
                <h3
                  className="mb-2 text-[22px] font-normal tracking-[0.12em] text-[#f2f2f2] sm:text-[24px]"
                  style={{ fontFamily: RULES_STYLE_CONFIG.TITLE_FONT_FAMILY }}
                >
                  {section.heading}
                </h3>
                <div className="space-y-1.5 text-[14px] leading-[1.85] text-[#bcbcbc] sm:text-[15px]">
                  {section.lines.map((segments, lineIdx) => (
                    <p key={lineIdx} className="m-0">
                      {segments.map((seg, segIdx) =>
                        seg.bold ? (
                          <strong key={segIdx} className="font-bold text-[#f5f5f5]">
                            {seg.text}
                          </strong>
                        ) : (
                          <span key={segIdx}>{seg.text}</span>
                        )
                      )}
                    </p>
                  ))}
                </div>
              </section>
            ))}
          </div>

          {/* 正常的樣子：3×3 固定正常畫面預覽九宮格 */}
          <section className="mt-9 border-t border-[#2c2c2c] pt-6">
            <h3
              className="mb-3.5 text-[22px] font-normal tracking-[0.12em] text-[#f2f2f2] sm:text-[24px]"
              style={{ fontFamily: RULES_STYLE_CONFIG.TITLE_FONT_FAMILY }}
            >
              {RULES_STYLE_CONFIG.PREVIEW_SECTION_TITLE}
            </h3>

            <div
              className="grid w-full grid-cols-3 gap-[2px] p-[2px]"
              style={{ backgroundColor: RULES_STYLE_CONFIG.GRID_LINE_COLOR }}
            >
              {NORMAL_PREVIEW_CAMERAS.map((cam, idx) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => setZoomIndex(idx)}
                  aria-label={`放大檢視 ${cam.code}${cam.name ? ` ${cam.name}` : ''}`}
                  className="group relative aspect-video w-full cursor-pointer overflow-hidden border-0 bg-[#080808] p-0 text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-[#d8d4ce]"
                >
                  {cam.isNoSignal || !cam.image ? (
                    <>
                      <StaticNoiseCanvas
                        active={isOpen && zoomIndex === null}
                        resolutionWidth={160}
                        resolutionHeight={90}
                        className="opacity-75"
                      />
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
                        <span
                          className="animate-no-signal monitor-ui-text text-[11px] tracking-[0.18em] text-[#e0e0e0] sm:text-[13px]"
                          style={{ fontFamily: RULES_STYLE_CONFIG.BODY_FONT_FAMILY }}
                        >
                          {RULES_STYLE_CONFIG.NO_SIGNAL_LABEL}
                        </span>
                      </div>
                    </>
                  ) : (
                    <img
                      src={cam.image}
                      alt={`${cam.code} ${cam.name} 正常畫面`}
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  )}

                  {/* 比遊戲中更淡的掃描線與雜訊層（讓玩家看清楚房間正常細節） */}
                  <div
                    aria-hidden="true"
                    className="rules-scanlines-soft pointer-events-none absolute inset-0"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-black/10 transition-colors duration-200 group-hover:bg-transparent"
                  />

                  {/* 左上角小字監視器編號與名稱 */}
                  <div className="monitor-ui-text pointer-events-none absolute left-1.5 top-1 flex items-baseline gap-1 text-[#efefef]/90 sm:left-2 sm:top-1.5 sm:gap-1.5">
                    <span
                      className="text-[12px] leading-none tracking-[0.06em] sm:text-[15px]"
                      style={{ fontFamily: RULES_STYLE_CONFIG.TITLE_FONT_FAMILY }}
                    >
                      {cam.code}
                    </span>
                    {cam.name && (
                      <span
                        className="text-[9px] leading-none tracking-[0.06em] text-[#dfdfdf]/85 sm:text-[11px]"
                        style={{ fontFamily: RULES_STYLE_CONFIG.BODY_FONT_FAMILY }}
                      >
                        {cam.name}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* 單支監視器 16:9 全螢幕放大預覽（背景全黑，支援左右方向鍵與手機左右滑動切換） */}
      {zoomRendered && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeCamera.code}${activeCamera.name ? ` ${activeCamera.name}` : ''} 正常畫面放大預覽`}
          onClick={handleZoomBackdropClick}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="fixed inset-0 z-[60] flex cursor-pointer items-center justify-center bg-black p-2 sm:p-4"
          style={{
            opacity: zoomVisible ? 1 : 0,
            transition: `opacity ${RULES_STYLE_CONFIG.ZOOM_FADE_DURATION_MS}ms ease-in-out`,
          }}
        >
          {/* 16:9 滿版比例檢視框 */}
          <div
            className="relative aspect-video overflow-hidden bg-[#060606] shadow-[0_0_60px_rgba(0,0,0,0.9)]"
            style={{
              width: 'min(100%, 177.7778vh)',
              maxHeight: '100%',
              transform: zoomVisible ? 'scale(1)' : 'scale(0.96)',
              transition: `transform ${RULES_STYLE_CONFIG.ZOOM_FADE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
            }}
          >
            {activeCamera.isNoSignal || !activeCamera.image ? (
              <>
                <StaticNoiseCanvas
                  active={zoomRendered}
                  resolutionWidth={320}
                  resolutionHeight={180}
                  className="opacity-85"
                />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
                  <span
                    className="animate-no-signal monitor-ui-text text-[22px] tracking-[0.26em] text-[#e5e5e5] sm:text-[32px]"
                    style={{ fontFamily: RULES_STYLE_CONFIG.BODY_FONT_FAMILY }}
                  >
                    {RULES_STYLE_CONFIG.NO_SIGNAL_LABEL}
                  </span>
                </div>
              </>
            ) : (
              <img
                src={activeCamera.image}
                alt={`${activeCamera.code} ${activeCamera.name} 正常畫面`}
                referrerPolicy="no-referrer"
                draggable={false}
                className="h-full w-full object-contain"
              />
            )}

            {/* 極淡掃描線，保留清晰細節 */}
            <div
              aria-hidden="true"
              className="rules-scanlines-soft pointer-events-none absolute inset-0"
            />

            {/* 左上角監視器編號與名稱 */}
            <div className="monitor-ui-text pointer-events-none absolute left-3 top-2.5 flex items-baseline gap-2 text-[#f2f2f2] sm:left-5 sm:top-4 sm:gap-2.5">
              <span
                className="text-[24px] leading-none tracking-[0.08em] sm:text-[34px]"
                style={{ fontFamily: RULES_STYLE_CONFIG.TITLE_FONT_FAMILY }}
              >
                {activeCamera.code}
              </span>
              {activeCamera.name && (
                <span
                  className="text-[14px] leading-none tracking-[0.1em] text-[#e0e0e0]/90 sm:text-[18px]"
                  style={{ fontFamily: RULES_STYLE_CONFIG.BODY_FONT_FAMILY }}
                >
                  {activeCamera.name}
                </span>
              )}
            </div>

            {/* 右上角「返回」按鈕 */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setZoomIndex(null);
              }}
              className="ui-text-btn monitor-ui-text absolute right-3 top-2.5 cursor-pointer border border-[#e0e0e0]/55 bg-black/45 px-3 py-1 text-[13px] tracking-[0.18em] sm:right-5 sm:top-4 sm:px-4 sm:py-1.5 sm:text-[15px]"
              style={{ fontFamily: RULES_STYLE_CONFIG.BODY_FONT_FAMILY }}
            >
              {RULES_STYLE_CONFIG.BACK_BUTTON_TEXT}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
