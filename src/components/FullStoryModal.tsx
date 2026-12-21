/**
 * ============================================================================
 * 滿版「完整故事」閱讀畫面元件 (FullStoryModal.tsx)
 * ----------------------------------------------------------------------------
 * - 僅由通關頁面（階段五）的「完整故事」按鈕開啟，主畫面不會出現
 * - 滿版覆蓋整個螢幕，背景為 80% 黑色半透明遮罩（rgba(0,0,0,0.8)）
 * - 文字置中單欄排版：電腦最大寬度 720px，手機左右各留 20px 邊距
 * - 0.5 秒淡入／淡出，細半透明白色捲軸，上下邊緣漸層淡出至黑色
 * - 支援滑鼠滾輪與手機觸控慣性滑動；右上角「✕」與按 ESC 可關閉
 * - 為避免捲動時誤觸，刻意不支援點擊背景關閉
 * ============================================================================
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FULL_STORY_MARKDOWN, FULL_STORY_STYLE_CONFIG } from '../config/storyConfig';

interface FullStoryModalProps {
  /** 是否顯示完整故事閱讀畫面 */
  isOpen: boolean;
  /** 通知外層關閉閱讀畫面 */
  onClose: () => void;
}

type StoryBlock =
  | { type: 'book_title'; text: string }
  | { type: 'chapter_title'; text: string }
  | { type: 'character_title'; name: string; sin: string }
  | { type: 'quote'; text: string }
  | { type: 'divider' }
  | { type: 'paragraph'; text: string };

/** 解析故事內容為結構化區塊，保留原本所有文字與標點 */
function parseStoryMarkdown(source: string): StoryBlock[] {
  const sep = FULL_STORY_STYLE_CONFIG.CHARACTER_SEPARATOR;
  const blocks: StoryBlock[] = [];

  for (const rawLine of source.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line === '-') {
      blocks.push({ type: 'divider' });
    } else if (line.startsWith('### ')) {
      const heading = line.slice(4);
      const sepIndex = heading.indexOf(sep);
      if (sepIndex !== -1) {
        blocks.push({
          type: 'character_title',
          name: heading.slice(0, sepIndex),
          sin: heading.slice(sepIndex + sep.length),
        });
      } else {
        blocks.push({ type: 'character_title', name: heading, sin: '' });
      }
    } else if (line.startsWith('## ')) {
      blocks.push({ type: 'chapter_title', text: line.slice(3) });
    } else if (line.startsWith('# ')) {
      blocks.push({ type: 'book_title', text: line.slice(2) });
    } else if (line.startsWith('> ')) {
      blocks.push({ type: 'quote', text: line.slice(2) });
    } else {
      blocks.push({ type: 'paragraph', text: line });
    }
  }

  return blocks;
}

export const FullStoryModal: React.FC<FullStoryModalProps> = ({ isOpen, onClose }) => {
  const [rendered, setRendered] = useState<boolean>(false);
  const [visible, setVisible] = useState<boolean>(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const blocks = useMemo(() => parseStoryMarkdown(FULL_STORY_MARKDOWN), []);
  const bodySize = FULL_STORY_STYLE_CONFIG.BODY_FONT_SIZE_PX;

  // 控制 0.5 秒淡入與淡出，每次開啟時自動捲動回到最上方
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
      closeTimerRef.current = window.setTimeout(() => {
        setRendered(false);
        closeTimerRef.current = null;
      }, FULL_STORY_STYLE_CONFIG.FADE_DURATION_MS);
    }

    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen, rendered]);

  const handleClose = useCallback(() => {
    if (!isOpen) return;
    onClose();
  }, [isOpen, onClose]);

  // 鍵盤 ESC 關閉閱讀畫面
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClose, isOpen]);

  if (!rendered) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="完整故事"
      className="fixed inset-0 z-[95] overflow-hidden"
      style={{
        backgroundColor: `rgba(0, 0, 0, ${FULL_STORY_STYLE_CONFIG.BACKDROP_OPACITY})`,
        fontFamily: FULL_STORY_STYLE_CONFIG.FONT_FAMILY,
        color: FULL_STORY_STYLE_CONFIG.BODY_COLOR,
        opacity: visible ? 1 : 0,
        transition: `opacity ${FULL_STORY_STYLE_CONFIG.FADE_DURATION_MS}ms ease-in-out`,
      }}
    >
      {/* 右上角固定「✕」關閉按鈕（不隨內文捲走） */}
      <button
        type="button"
        onClick={handleClose}
        aria-label="關閉完整故事"
        className="ui-text-btn fixed right-4 top-4 z-30 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-black/55 text-lg leading-none text-white/80 backdrop-blur-[2px] hover:border-white/50 hover:text-white sm:right-6 sm:top-6"
      >
        ✕
      </button>

      {/* 滿版可捲動閱讀區域（細半透明白色捲軸、手機慣性滑動） */}
      <div
        ref={scrollRef}
        className="story-scroll-area h-full w-full overflow-y-auto"
        style={{
          paddingLeft: `${FULL_STORY_STYLE_CONFIG.MOBILE_SIDE_PADDING_PX}px`,
          paddingRight: `${FULL_STORY_STYLE_CONFIG.MOBILE_SIDE_PADDING_PX}px`,
          paddingTop: `${FULL_STORY_STYLE_CONFIG.EDGE_FADE_HEIGHT_PX + 12}px`,
          paddingBottom: `${FULL_STORY_STYLE_CONFIG.EDGE_FADE_HEIGHT_PX + 48}px`,
        }}
      >
        <article
          className="mx-auto w-full select-text text-left"
          style={{
            maxWidth: `${FULL_STORY_STYLE_CONFIG.MAX_CONTENT_WIDTH_PX}px`,
          }}
        >
          {blocks.map((block, idx) => {
            if (block.type === 'book_title') {
              return (
                <h1
                  key={idx}
                  className="mb-12 text-center font-bold tracking-[0.22em]"
                  style={{
                    color: FULL_STORY_STYLE_CONFIG.BOOK_TITLE_COLOR,
                    fontSize: `${bodySize * FULL_STORY_STYLE_CONFIG.BOOK_TITLE_SCALE}px`,
                    lineHeight: 1.4,
                    paddingLeft: '0.22em',
                  }}
                >
                  {block.text}
                </h1>
              );
            }

            if (block.type === 'chapter_title') {
              return (
                <h2
                  key={idx}
                  className="mt-14 mb-6 pb-3 font-bold tracking-[0.08em] first:mt-0"
                  style={{
                    color: FULL_STORY_STYLE_CONFIG.CHAPTER_TITLE_COLOR,
                    fontSize: `${bodySize * FULL_STORY_STYLE_CONFIG.CHAPTER_TITLE_SCALE}px`,
                    lineHeight: 1.45,
                    borderBottom: `1px solid ${FULL_STORY_STYLE_CONFIG.CHAPTER_RULE_COLOR}`,
                  }}
                >
                  {block.text}
                </h2>
              );
            }

            if (block.type === 'character_title') {
              return (
                <h3
                  key={idx}
                  className="mt-8 mb-3 font-bold tracking-[0.05em]"
                  style={{
                    color: FULL_STORY_STYLE_CONFIG.CHARACTER_TITLE_COLOR,
                    fontSize: `${bodySize * FULL_STORY_STYLE_CONFIG.CHARACTER_TITLE_SCALE}px`,
                    lineHeight: 1.55,
                  }}
                >
                  <span>{block.name}</span>
                  {block.sin && (
                    <>
                      <span>{FULL_STORY_STYLE_CONFIG.CHARACTER_SEPARATOR}</span>
                      <span style={{ color: FULL_STORY_STYLE_CONFIG.CHARACTER_SIN_COLOR }}>
                        {block.sin}
                      </span>
                    </>
                  )}
                </h3>
              );
            }

            if (block.type === 'quote') {
              return (
                <blockquote
                  key={idx}
                  className="my-4 pl-4 italic tracking-[0.02em]"
                  style={{
                    color: FULL_STORY_STYLE_CONFIG.QUOTE_COLOR,
                    fontSize: `${bodySize * FULL_STORY_STYLE_CONFIG.QUOTE_SCALE}px`,
                    lineHeight: 1.85,
                    borderLeft: `2px solid ${FULL_STORY_STYLE_CONFIG.QUOTE_BORDER_COLOR}`,
                  }}
                >
                  {block.text}
                </blockquote>
              );
            }

            if (block.type === 'divider') {
              return (
                <hr
                  key={idx}
                  aria-hidden="true"
                  className="mx-auto my-9 border-0"
                  style={{
                    width: `${FULL_STORY_STYLE_CONFIG.DIVIDER_WIDTH_PX}px`,
                    height: '1px',
                    backgroundColor: FULL_STORY_STYLE_CONFIG.DIVIDER_COLOR,
                  }}
                />
              );
            }

            return (
              <p
                key={idx}
                className="tracking-[0.03em]"
                style={{
                  color: FULL_STORY_STYLE_CONFIG.BODY_COLOR,
                  fontSize: `${bodySize}px`,
                  lineHeight: FULL_STORY_STYLE_CONFIG.BODY_LINE_HEIGHT,
                  marginBottom: `${FULL_STORY_STYLE_CONFIG.PARAGRAPH_GAP_PX}px`,
                }}
              >
                {block.text}
              </p>
            );
          })}
        </article>
      </div>

      {/* 內容最上方漸層淡出到黑色 */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-20"
        style={{
          height: `${FULL_STORY_STYLE_CONFIG.EDGE_FADE_HEIGHT_PX}px`,
          background:
            'linear-gradient(to bottom, rgba(0, 0, 0, 0.96) 0%, rgba(0, 0, 0, 0.65) 45%, rgba(0, 0, 0, 0) 100%)',
        }}
      />

      {/* 內容最下方漸層淡出到黑色 */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20"
        style={{
          height: `${FULL_STORY_STYLE_CONFIG.EDGE_FADE_HEIGHT_PX}px`,
          background:
            'linear-gradient(to top, rgba(0, 0, 0, 0.96) 0%, rgba(0, 0, 0, 0.65) 45%, rgba(0, 0, 0, 0) 100%)',
        }}
      />
    </div>
  );
};
