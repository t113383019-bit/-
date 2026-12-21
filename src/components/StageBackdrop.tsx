/**
 * ============================================================================
 * 斑駁近黑色老牆背景元件 (StageBackdrop)
 * ----------------------------------------------------------------------------
 * 使用 CSS 漸層＋SVG 程序化雜訊與極淡刮痕繪製炭灰色老舊牆面／黑板質感：
 * - 斑駁的磨損與水漬污斑
 * - 淡淡的細微刮痕與裂紋
 * - 灰塵顆粒感
 * - 越往邊緣越暗的壓抑暗角
 * 純本地繪製，不需要額外載入外部貼圖。
 * ============================================================================
 */

import React from 'react';

interface StageBackdropProps {
  /** 是否額外加強邊緣暗度（預設為 true） */
  className?: string;
}

export const StageBackdrop: React.FC<StageBackdropProps> = ({ className = '' }) => {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden mottled-wall-surface ${className}`}
    >
      {/* 粗糙炭灰噪點與斑駁灰塵層 */}
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.28] mix-blend-screen"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="none"
      >
        <defs>
          {/* 老牆粗糙顆粒雜訊 */}
          <filter id="wall-grain" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.72"
              numOctaves="4"
              seed="17"
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncR type="linear" slope="0.55" intercept="0.06" />
              <feFuncG type="linear" slope="0.53" intercept="0.055" />
              <feFuncB type="linear" slope="0.50" intercept="0.05" />
              <feFuncA type="linear" slope="0.45" intercept="0" />
            </feComponentTransfer>
          </filter>

          {/* 大塊磨損污漬雲霧 */}
          <filter id="wall-stains" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.014 0.018"
              numOctaves="5"
              seed="42"
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncR type="linear" slope="0.42" intercept="0.02" />
              <feFuncG type="linear" slope="0.39" intercept="0.018" />
              <feFuncB type="linear" slope="0.36" intercept="0.015" />
              <feFuncA type="linear" slope="0.8" intercept="-0.18" />
            </feComponentTransfer>
          </filter>
        </defs>

        <rect width="100%" height="100%" filter="url(#wall-stains)" />
        <rect width="100%" height="100%" filter="url(#wall-grain)" opacity="0.65" />
      </svg>

      {/* 淡淡的刮痕、磨損細線與零星灰塵點（呼應黑板／舊牆） */}
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.18]"
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g stroke="#b8b2a8" strokeLinecap="round" fill="none">
          {/* 左上角細微刮痕 */}
          <path d="M90 120 L215 162" strokeWidth="0.7" opacity="0.45" />
          <path d="M135 210 L268 188" strokeWidth="0.5" opacity="0.32" />
          <path d="M240 85 L312 190" strokeWidth="0.55" opacity="0.28" />
          {/* 右上角交錯磨痕 */}
          <path d="M1260 110 L1490 218" strokeWidth="0.8" opacity="0.36" />
          <path d="M1340 84 L1412 246" strokeWidth="0.5" opacity="0.3" />
          <path d="M1210 198 L1530 156" strokeWidth="0.45" opacity="0.25" />
          {/* 左下磨損痕跡 */}
          <path d="M140 690 L380 652" strokeWidth="0.65" opacity="0.28" />
          <path d="M88 742 L262 798" strokeWidth="0.5" opacity="0.32" />
          {/* 右下長刮痕 */}
          <path d="M1180 740 L1430 676" strokeWidth="0.7" opacity="0.34" />
          <path d="M1290 790 L1495 760" strokeWidth="0.45" opacity="0.25" />
          {/* 中央極淡長擦痕 */}
          <path d="M510 280 L690 296" strokeWidth="0.4" opacity="0.16" />
          <path d="M920 620 L1085 602" strokeWidth="0.4" opacity="0.18" />
        </g>

        {/* 零星細微灰塵顆粒與斑點 */}
        <g fill="#cfc9be">
          <circle cx="192" cy="148" r="1.1" opacity="0.42" />
          <circle cx="348" cy="240" r="0.8" opacity="0.35" />
          <circle cx="486" cy="134" r="1.2" opacity="0.28" />
          <circle cx="642" cy="196" r="0.75" opacity="0.25" />
          <circle cx="812" cy="112" r="1.0" opacity="0.3" />
          <circle cx="1028" cy="168" r="0.9" opacity="0.38" />
          <circle cx="1184" cy="236" r="1.15" opacity="0.34" />
          <circle cx="1396" cy="144" r="0.9" opacity="0.4" />
          <circle cx="1488" cy="390" r="1.2" opacity="0.26" />
          <circle cx="242" cy="462" r="1.0" opacity="0.28" />
          <circle cx="162" cy="614" r="0.95" opacity="0.35" />
          <circle cx="418" cy="744" r="1.1" opacity="0.3" />
          <circle cx="712" cy="792" r="0.85" opacity="0.25" />
          <circle cx="1064" cy="738" r="1.05" opacity="0.32" />
          <circle cx="1312" cy="642" r="0.8" opacity="0.36" />
          <circle cx="1448" cy="726" r="1.3" opacity="0.28" />
        </g>
      </svg>

      {/* 極淡水平老舊掃描質感與邊緣深沉暗角 */}
      <div className="absolute inset-0 subtle-aging-overlay" />
      <div className="absolute inset-0 cinematic-vignette" />
    </div>
  );
};
