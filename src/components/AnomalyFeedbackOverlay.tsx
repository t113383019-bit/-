/**
 * ============================================================================
 * 異常點擊回饋與標記模式疊加層 (AnomalyFeedbackOverlay.tsx)
 * ----------------------------------------------------------------------------
 * 顯示在放大後的 16:9 監視器畫面上：
 *   - 點中異常：繪製手繪紅色蠟筆圈（SVG 粗筆觸＋粗糙邊緣質感）
 *   - 點錯位置：繪製紅色蠟筆叉叉（×）並短暫閃爍全畫面雪花雜訊
 *   - 標記模式：以半透明紅框顯示「本夜所有異常判定範圍」，方便開發檢查對齊
 * ============================================================================
 */

import React from 'react';
import { AnomalyRegion } from '../config/monitorConfig';
import { StaticNoiseCanvas } from './StaticNoiseCanvas';

export interface ClickFeedbackState {
  id: number;
  type: 'hit' | 'miss';
  /** 點擊位置 X（圖片寬度百分比 0～100） */
  xPct: number;
  /** 點擊位置 Y（圖片高度百分比 0～100） */
  yPct: number;
  /** 若點中範圍，記錄該範圍用於讓蠟筆圈貼合框大小 */
  matchedRegion?: AnomalyRegion;
}

interface AnomalyFeedbackOverlayProps {
  /** 是否開啟標記模式（半透明紅框顯示本夜所有範圍） */
  markerMode: boolean;
  /** 當前放大監視器若正是本夜異常監視器，傳入其判定範圍列表 */
  debugRegions?: AnomalyRegion[];
  /** 最新一次點擊回饋（蠟筆圈或叉叉） */
  feedback: ClickFeedbackState | null;
  /** 點錯時是否閃爍短暫雪花雜訊 */
  missStaticActive: boolean;
}

export const AnomalyFeedbackOverlay: React.FC<AnomalyFeedbackOverlayProps> = ({
  markerMode,
  debugRegions,
  feedback,
  missStaticActive,
}) => {
  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      {/* 標記模式：顯示目前這一夜的所有判定範圍（半透明紅框＋編號說明） */}
      {markerMode &&
        debugRegions &&
        debugRegions.map((region, idx) => (
          <div
            key={`${region.label}-${idx}`}
            className="absolute border-2 border-red-500/90 bg-red-600/20"
            style={{
              left: `${region.x}%`,
              top: `${region.y}%`,
              width: `${region.w}%`,
              height: `${region.h}%`,
              boxShadow: 'inset 0 0 12px rgba(220, 38, 38, 0.35)',
            }}
          >
            <span className="absolute left-1 top-1 rounded bg-black/80 px-1.5 py-0.5 text-[11px] leading-none tracking-wide text-red-200 whitespace-nowrap">
              #{idx + 1} {region.label}
            </span>
          </div>
        ))}

      {/* 點錯短暫雪花雜訊閃爍 */}
      {missStaticActive && (
        <div className="absolute inset-0 z-20 opacity-75 mix-blend-screen">
          <StaticNoiseCanvas active intense resolutionWidth={240} resolutionHeight={135} />
        </div>
      )}

      {/* 紅色蠟筆圈（點中異常） */}
      {feedback?.type === 'hit' && (() => {
        const region = feedback.matchedRegion;
        const cx = region ? region.x + region.w / 2 : feedback.xPct;
        const cy = region ? region.y + region.h / 2 : feedback.yPct;
        const sizeW = region ? Math.max(11, region.w * 1.18) : 12;
        const sizeH = region ? Math.max(16, region.h * 1.18) : 18;

        return (
          <svg
            key={feedback.id}
            viewBox="0 0 120 120"
            preserveAspectRatio="none"
            className="absolute z-30 -translate-x-1/2 -translate-y-1/2 overflow-visible"
            style={{
              left: `${cx}%`,
              top: `${cy}%`,
              width: `${sizeW}%`,
              height: `${sizeH}%`,
              filter: 'drop-shadow(0 0 8px rgba(184, 29, 42, 0.65))',
            }}
          >
            <defs>
              <filter id="crayon-roughen" x="-15%" y="-15%" width="130%" height="130%">
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.09"
                  numOctaves="3"
                  result="noise"
                />
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="noise"
                  scale="3.2"
                  xChannelSelector="R"
                  yChannelSelector="G"
                />
              </filter>
            </defs>
            {/* 雙層手繪不規則紅色蠟筆圈 */}
            <g filter="url(#crayon-roughen)">
              <path
                d="M 61 10 C 94 9, 111 32, 108 62 C 106 94, 83 111, 56 109 C 25 107, 9 85, 11 55 C 13 24, 34 11, 66 13"
                fill="none"
                stroke="#c81e2d"
                strokeWidth="7.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.92"
              />
              <path
                d="M 55 13 C 89 12, 108 35, 105 65 C 102 92, 79 109, 51 106 C 22 103, 12 79, 15 51 C 18 25, 38 12, 62 15"
                fill="none"
                stroke="#991422"
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeDasharray="16 5 26 4"
                opacity="0.78"
              />
            </g>
          </svg>
        );
      })()}

      {/* 紅色蠟筆叉叉（點錯位置） */}
      {feedback?.type === 'miss' && (
        <svg
          key={feedback.id}
          viewBox="0 0 100 100"
          className="absolute z-30 -translate-x-1/2 -translate-y-1/2 overflow-visible"
          style={{
            left: `${feedback.xPct}%`,
            top: `${feedback.yPct}%`,
            width: 'clamp(44px, 6.2vw, 82px)',
            height: 'clamp(44px, 6.2vw, 82px)',
            filter: 'drop-shadow(0 0 8px rgba(184, 29, 42, 0.7))',
          }}
        >
          <defs>
            <filter id="crayon-x-roughen" x="-15%" y="-15%" width="130%" height="130%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.11"
                numOctaves="3"
                result="noise"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale="2.8"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
          <g filter="url(#crayon-x-roughen)">
            <path
              d="M 16 17 L 84 83"
              fill="none"
              stroke="#c81e2d"
              strokeWidth="10"
              strokeLinecap="round"
              opacity="0.94"
            />
            <path
              d="M 83 18 L 17 84"
              fill="none"
              stroke="#b01827"
              strokeWidth="9.5"
              strokeLinecap="round"
              opacity="0.92"
            />
          </g>
        </svg>
      )}
    </div>
  );
};
