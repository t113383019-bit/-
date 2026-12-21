/**
 * ============================================================================
 * 全域靜音切換喇叭按鈕元件 (SoundToggleButton.tsx)
 * ----------------------------------------------------------------------------
 * 顯示於主畫面右上角與監視器九宮格右上角，點擊切換全部聲音（背景音樂、
 * 收音機雜訊與驚嚇音效），偏好會透過 localStorage 跨畫面永久記憶。
 * ============================================================================
 */

import React, { useEffect, useState } from 'react';
import { bgmEngine } from '../utils/bgmEngine';
import { stopScareAudio } from '../utils/scareAudio';

interface SoundToggleButtonProps {
  /** 額外定位或尺寸樣式類別 */
  className?: string;
  /** 按鈕尺寸：md（預設，主畫面／放大模式右上角）或 sm（九宮格右下角按鈕列） */
  size?: 'sm' | 'md';
}

export const SoundToggleButton: React.FC<SoundToggleButtonProps> = ({
  className = '',
  size = 'md',
}) => {
  const [muted, setMuted] = useState<boolean>(() => bgmEngine.isMuted());

  useEffect(() => {
    return bgmEngine.subscribeMute((nextMuted) => {
      setMuted(nextMuted);
    });
  }, []);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const nextMuted = bgmEngine.toggleMute();
    if (nextMuted) {
      // 切換為靜音時同步中止正在播放的驚嚇或開門音效
      stopScareAudio();
    }
  };

  const buttonSizeClass =
    size === 'sm' ? 'h-[22px] w-[22px] sm:h-6 sm:w-6' : 'h-8 w-8 sm:h-9 sm:w-9';
  const iconSizeClass =
    size === 'sm' ? 'h-3 w-3 sm:h-3.5 sm:w-3.5' : 'h-4 w-4 sm:h-[18px] sm:w-[18px]';

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={muted ? '開啟聲音' : '關閉聲音'}
      aria-pressed={muted}
      title={muted ? '開啟聲音' : '關閉聲音'}
      className={`ui-text-btn inline-flex cursor-pointer items-center justify-center border border-white/40 bg-black/60 text-white/80 backdrop-blur-[1px] transition-colors hover:border-[#8c1d28] hover:text-[#e6d8d8] ${buttonSizeClass} ${className}`}
    >
      {muted ? (
        // 靜音圖示（喇叭＋斜線）
        <svg
          viewBox="0 0 24 24"
          className={iconSizeClass}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M11 5L6 9H3v6h3l5 4V5z" />
          <line x1="22" y1="9" x2="16" y2="15" />
          <line x1="16" y1="9" x2="22" y2="15" />
        </svg>
      ) : (
        // 開啟聲音圖示（喇叭＋聲波）
        <svg
          viewBox="0 0 24 24"
          className={iconSizeClass}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M11 5L6 9H3v6h3l5 4V5z" />
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M18.8 5.5a9.5 9.5 0 0 1 0 13" />
        </svg>
      )}
    </button>
  );
};
