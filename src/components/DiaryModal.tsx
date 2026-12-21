/**
 * ============================================================================
 * 舊筆記本日記檢視元件 (DiaryModal.tsx)
 * ----------------------------------------------------------------------------
 * - 70% 黑色半透明背景遮罩，0.5 秒淡入／淡出
 * - 泛黃作業簿內頁：淡藍色橫線（隨文字捲動對齊）、左側淡紅色直線邊界、紙張紋理
 * - 辰宇落雁體（ChenYuLuoYan）字體、深灰藍色原子筆感、日期略大略粗、篇與篇間以置中「......」分隔
 * - 隱藏捲軸，上下滑動順暢具手機慣性，頂部與底部加上紙張漸層淡出
 * - 點擊外部暗色區域或按 ESC 關閉，每次開啟皆自動回到第一篇最上方
 * ============================================================================
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DIARY_ATTACHMENT_CONFIG,
  DIARY_ENTRIES,
  DIARY_STYLE_CONFIG,
} from '../config/diaryConfig';

interface DiaryModalProps {
  /** 是否開啟日記 */
  isOpen: boolean;
  /** 請求關閉日記（完全淡出後通知外層） */
  onClose: () => void;
}

export const DiaryModal: React.FC<DiaryModalProps> = ({ isOpen, onClose }) => {
  const [rendered, setRendered] = useState<boolean>(false);
  const [visible, setVisible] = useState<boolean>(false);
  // 時間線圖片全螢幕放大檢視狀態
  const [photoZoomed, setPhotoZoomed] = useState<boolean>(false);
  const [photoRendered, setPhotoRendered] = useState<boolean>(false);
  const [photoVisible, setPhotoVisible] = useState<boolean>(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const photoTimerRef = useRef<number | null>(null);

  const lineH = DIARY_STYLE_CONFIG.LINE_HEIGHT_PX;
  // 上方留白設為行高整數倍，讓每條淡藍橫線從頭到尾精準承接文字底緣
  const topPadPx = lineH * 2;

  // 控制 0.5 秒柔和淡入與淡出，且每次開啟都捲動回第一篇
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
      setPhotoZoomed(false);
      setPhotoVisible(false);
      closeTimerRef.current = window.setTimeout(() => {
        setRendered(false);
        setPhotoRendered(false);
        closeTimerRef.current = null;
      }, DIARY_STYLE_CONFIG.FADE_DURATION_MS);
    }

    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen, rendered]);

  // 控制時間線圖片全螢幕放大檢視的柔和淡入與淡出
  useEffect(() => {
    if (photoTimerRef.current !== null) {
      window.clearTimeout(photoTimerRef.current);
      photoTimerRef.current = null;
    }

    if (photoZoomed) {
      setPhotoRendered(true);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setPhotoVisible(true);
        });
      });
    } else if (photoRendered) {
      setPhotoVisible(false);
      photoTimerRef.current = window.setTimeout(() => {
        setPhotoRendered(false);
        photoTimerRef.current = null;
      }, DIARY_ATTACHMENT_CONFIG.LIGHTBOX_FADE_DURATION_MS);
    }

    return () => {
      if (photoTimerRef.current !== null) {
        window.clearTimeout(photoTimerRef.current);
        photoTimerRef.current = null;
      }
    };
  }, [photoZoomed, photoRendered]);

  const handleRequestClose = useCallback(() => {
    if (!isOpen) return;
    onClose();
  }, [isOpen, onClose]);

  // 鍵盤 ESC：若圖片放大中則優先縮回日記，否則關閉整本日記
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (photoZoomed) {
          setPhotoZoomed(false);
        } else {
          handleRequestClose();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRequestClose, isOpen, photoZoomed]);

  if (!rendered) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{
        backgroundColor: `rgba(0, 0, 0, ${DIARY_STYLE_CONFIG.BACKDROP_OPACITY})`,
        opacity: visible ? 1 : 0,
        transition: `opacity ${DIARY_STYLE_CONFIG.FADE_DURATION_MS}ms ease-in-out`,
      }}
      onClick={handleRequestClose}
      role="dialog"
      aria-modal="true"
      aria-label="日記"
    >
      {/* 筆記本外層紙張容器：電腦約 50% 寬、手機約 90% 寬、高度約 85% */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="diary-paper-surface relative h-[85dvh] w-[90vw] max-w-[780px] overflow-hidden rounded-[3px] md:w-[50vw]"
        style={{
          backgroundColor: DIARY_STYLE_CONFIG.PAPER_COLOR,
          color: DIARY_STYLE_CONFIG.INK_COLOR,
          fontFamily: DIARY_STYLE_CONFIG.FONT_FAMILY,
          fontWeight: 100,
          fontSynthesis: 'none',
          transform: visible ? 'translate3d(0, 0, 0)' : 'translate3d(0, 8px, 0)',
          transition: `transform ${DIARY_STYLE_CONFIG.FADE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        }}
      >
        {/* 左側淡紅色直線邊界（固定在筆記本左側，如學生作業簿） */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-9 z-20 sm:left-14"
          style={{
            width: '1.5px',
            backgroundColor: DIARY_STYLE_CONFIG.MARGIN_LINE_COLOR,
          }}
        />
        {/* 雙紅線的極細輔助副線（增加老式作業簿真實感） */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-[39px] z-20 sm:left-[60px]"
          style={{
            width: '1px',
            backgroundColor: DIARY_STYLE_CONFIG.MARGIN_LINE_COLOR,
            opacity: 0.45,
          }}
        />

        {/* 可捲動的內頁區域（橫線背景使用 local 附著，捲動時橫線與文字同步移動不跑位） */}
        <div
          ref={scrollRef}
          className="diary-scroll-area relative h-full w-full overflow-y-auto pl-12 pr-6 sm:pl-20 sm:pr-10"
          style={{
            paddingTop: `${topPadPx}px`,
            paddingBottom: DIARY_ATTACHMENT_CONFIG.BOTTOM_SCROLL_PADDING,
            backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${lineH - 1}px, ${DIARY_STYLE_CONFIG.RULE_LINE_COLOR} ${lineH - 1}px, ${DIARY_STYLE_CONFIG.RULE_LINE_COLOR} ${lineH}px)`,
            backgroundAttachment: 'local',
            backgroundPosition: `0 ${topPadPx}px`,
          }}
        >
          {DIARY_ENTRIES.map((entry) => (
            <React.Fragment key={entry.date}>
              <article className="select-text">
                {/* 日期標題（稍微大一點、以微描邊呈現手寫加粗感） */}
                <h2
                  className="tracking-[0.06em]"
                  style={{
                    color: DIARY_STYLE_CONFIG.DATE_INK_COLOR,
                    fontSize: `${DIARY_STYLE_CONFIG.DATE_FONT_SIZE_PX}px`,
                    lineHeight: `${lineH}px`,
                    WebkitTextStroke: '0.024em currentColor',
                  }}
                >
                  {entry.date}
                </h2>

                {/* 內文段落（每行精準貼合紙上淡藍色橫線） */}
                <div
                  className="tracking-[0.03em]"
                  style={{
                    fontSize: `${DIARY_STYLE_CONFIG.BODY_FONT_SIZE_PX}px`,
                    lineHeight: `${lineH}px`,
                  }}
                >
                  {entry.paragraphs.map((paragraph, pIdx) => (
                    <p key={pIdx} className="m-0">
                      {paragraph}
                    </p>
                  ))}
                </div>
              </article>

              {/* 每篇日記下方（含最後一篇與時間線之間）的分隔「......」 */}
              <div
                aria-hidden="true"
                className="text-center tracking-[0.35em]"
                style={{
                  color: DIARY_STYLE_CONFIG.INK_COLOR,
                  opacity: 0.65,
                  fontSize: `${DIARY_STYLE_CONFIG.BODY_FONT_SIZE_PX}px`,
                  lineHeight: `${lineH}px`,
                  marginTop: `${lineH}px`,
                  marginBottom: `${lineH}px`,
                  paddingLeft: '0.35em',
                }}
              >
                {DIARY_STYLE_CONFIG.SEPARATOR}
              </div>
            </React.Fragment>
          ))}

          {/* 日記末尾夾頁附件：暗黑家族時光悼念牆（微傾 + 四角米黃色紙膠帶 + 灰色說明） */}
          <figure className="mx-auto mt-3 flex flex-col items-center">
            <div
              className="relative"
              style={{
                width: `${DIARY_ATTACHMENT_CONFIG.IMAGE_WIDTH_PERCENT}%`,
                transform: `rotate(${DIARY_ATTACHMENT_CONFIG.IMAGE_ROTATE_DEG}deg)`,
              }}
            >
              {/* 四個角落的半透明米黃色紙膠帶 */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2.5 -left-4 z-10 h-5 w-14 rounded-[1px]"
                style={{
                  backgroundColor: DIARY_ATTACHMENT_CONFIG.TAPE_COLOR,
                  borderTop: `1px solid ${DIARY_ATTACHMENT_CONFIG.TAPE_BORDER_COLOR}`,
                  borderBottom: `1px solid ${DIARY_ATTACHMENT_CONFIG.TAPE_BORDER_COLOR}`,
                  boxShadow: '0 1px 2px rgba(42, 30, 18, 0.12)',
                  transform: 'rotate(-36deg)',
                }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2.5 -right-4 z-10 h-5 w-14 rounded-[1px]"
                style={{
                  backgroundColor: DIARY_ATTACHMENT_CONFIG.TAPE_COLOR,
                  borderTop: `1px solid ${DIARY_ATTACHMENT_CONFIG.TAPE_BORDER_COLOR}`,
                  borderBottom: `1px solid ${DIARY_ATTACHMENT_CONFIG.TAPE_BORDER_COLOR}`,
                  boxShadow: '0 1px 2px rgba(42, 30, 18, 0.12)',
                  transform: 'rotate(38deg)',
                }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-2.5 -left-4 z-10 h-5 w-14 rounded-[1px]"
                style={{
                  backgroundColor: DIARY_ATTACHMENT_CONFIG.TAPE_COLOR,
                  borderTop: `1px solid ${DIARY_ATTACHMENT_CONFIG.TAPE_BORDER_COLOR}`,
                  borderBottom: `1px solid ${DIARY_ATTACHMENT_CONFIG.TAPE_BORDER_COLOR}`,
                  boxShadow: '0 1px 2px rgba(42, 30, 18, 0.12)',
                  transform: 'rotate(35deg)',
                }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-2.5 -right-4 z-10 h-5 w-14 rounded-[1px]"
                style={{
                  backgroundColor: DIARY_ATTACHMENT_CONFIG.TAPE_COLOR,
                  borderTop: `1px solid ${DIARY_ATTACHMENT_CONFIG.TAPE_BORDER_COLOR}`,
                  borderBottom: `1px solid ${DIARY_ATTACHMENT_CONFIG.TAPE_BORDER_COLOR}`,
                  boxShadow: '0 1px 2px rgba(42, 30, 18, 0.12)',
                  transform: 'rotate(-37deg)',
                }}
              />

              {/* 點擊或觸碰圖片可全螢幕放大檢視 */}
              <button
                type="button"
                onClick={() => setPhotoZoomed(true)}
                aria-label="放大檢視時間線圖片"
                className="block w-full cursor-zoom-in overflow-hidden rounded-[2px] border-0 bg-transparent p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7c1823]/60"
                style={{
                  boxShadow:
                    '0 6px 14px rgba(42, 30, 18, 0.24), 0 2px 5px rgba(42, 30, 18, 0.14)',
                }}
              >
                <img
                  src={DIARY_ATTACHMENT_CONFIG.TIMELINE_IMAGE}
                  alt={DIARY_ATTACHMENT_CONFIG.IMAGE_ALT}
                  referrerPolicy="no-referrer"
                  className="block h-auto w-full object-contain"
                  draggable={false}
                />
              </button>
            </div>

            {/* 圖片正下方灰色說明文字（字體約為內文 75%，與日記相同手寫字體） */}
            <figcaption
              className="select-text text-center tracking-[0.06em]"
              style={{
                marginTop: `${DIARY_ATTACHMENT_CONFIG.CAPTION_GAP_PX}px`,
                fontSize: `${DIARY_STYLE_CONFIG.BODY_FONT_SIZE_PX * DIARY_ATTACHMENT_CONFIG.CAPTION_SCALE}px`,
                color: DIARY_ATTACHMENT_CONFIG.CAPTION_COLOR,
                lineHeight: 1.6,
              }}
            >
              {DIARY_ATTACHMENT_CONFIG.CAPTION_TEXT}
            </figcaption>
          </figure>
        </div>

        {/* 內容最上方漸層淡出（讓捲過去的文字像是消失在紙張邊緣） */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-30 h-16"
          style={{
            background: `linear-gradient(to bottom, ${DIARY_STYLE_CONFIG.PAPER_COLOR} 0%, ${DIARY_STYLE_CONFIG.PAPER_COLOR}cc 35%, transparent 100%)`,
          }}
        />

        {/* 內容最下方漸層淡出 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-16"
          style={{
            background: `linear-gradient(to top, ${DIARY_STYLE_CONFIG.PAPER_COLOR} 0%, ${DIARY_STYLE_CONFIG.PAPER_COLOR}cc 35%, transparent 100%)`,
          }}
        />
      </div>

      {/* 時間線圖片全螢幕放大檢視（點擊任何地方或按 ESC 縮回日記） */}
      {photoRendered && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="放大檢視時間線圖片"
          onClick={(e) => {
            e.stopPropagation();
            setPhotoZoomed(false);
          }}
          className="fixed inset-0 z-[60] flex cursor-zoom-out items-center justify-center p-4"
          style={{
            backgroundColor: `rgba(0, 0, 0, ${DIARY_ATTACHMENT_CONFIG.LIGHTBOX_BACKDROP_OPACITY})`,
            opacity: photoVisible ? 1 : 0,
            transition: `opacity ${DIARY_ATTACHMENT_CONFIG.LIGHTBOX_FADE_DURATION_MS}ms ease-in-out`,
          }}
        >
          <img
            src={DIARY_ATTACHMENT_CONFIG.TIMELINE_IMAGE}
            alt={DIARY_ATTACHMENT_CONFIG.IMAGE_ALT}
            referrerPolicy="no-referrer"
            draggable={false}
            className="max-h-[92dvh] max-w-[96vw] rounded-[2px] object-contain shadow-[0_12px_40px_rgba(0,0,0,0.85)]"
            style={{
              transform: photoVisible ? 'scale(1)' : 'scale(0.94)',
              transition: `transform ${DIARY_ATTACHMENT_CONFIG.LIGHTBOX_FADE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
            }}
          />
        </div>
      )}
    </div>
  );
};
