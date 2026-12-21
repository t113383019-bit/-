/**
 * ============================================================================
 * 黑白電視雪花雜訊畫布元件 (StaticNoiseCanvas.tsx)
 * ----------------------------------------------------------------------------
 * - 使用低解析度像素化 Canvas 產生逼真的老舊黑白 CRT 雪花雜訊
 * - 每隔幾秒隨機觸發短暫的「畫面撕裂／橫向錯位」故障效果
 * - 效能極佳，可同時渲染於九宮格與放大檢視畫面
 * ============================================================================
 */

import React, { useEffect, useRef } from 'react';

interface StaticNoiseCanvasProps {
  /** 是否持續動態更新 */
  active?: boolean;
  /** 畫布內部解析度寬度（預設 192；放大時可傳入 320） */
  resolutionWidth?: number;
  /** 畫布內部解析度高度（預設 108；放大時可傳入 180） */
  resolutionHeight?: number;
  /** 是否強化故障強度（例如遊戲失敗時全螢幕雪花） */
  intense?: boolean;
  /** 額外 CSS class */
  className?: string;
}

export const StaticNoiseCanvas: React.FC<StaticNoiseCanvasProps> = ({
  active = true,
  resolutionWidth = 192,
  resolutionHeight = 108,
  intense = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    canvas.width = resolutionWidth;
    canvas.height = resolutionHeight;

    const imageData = ctx.createImageData(resolutionWidth, resolutionHeight);
    const data = imageData.data;

    let rafId = 0;
    let lastFrameTime = 0;
    // 約 24fps 跳動最有老式監視器電視雜訊質感且省電
    const frameIntervalMs = intense ? 33 : 42;

    // 隨機畫面撕裂狀態
    let glitchUntil = 0;
    let nextGlitchAt = performance.now() + 1800 + Math.random() * 3200;
    let glitchShift = 0;
    let glitchBandTop = 0;
    let glitchBandHeight = 0;

    const drawStaticFrame = (now: number) => {
      if (now - lastFrameTime >= frameIntervalMs) {
        lastFrameTime = now;

        // 決定是否觸發短暫的畫面撕裂與橫向錯位
        if (now >= nextGlitchAt) {
          const duration = intense ? 180 + Math.random() * 200 : 100 + Math.random() * 140;
          glitchUntil = now + duration;
          nextGlitchAt = glitchUntil + (intense ? 450 + Math.random() * 700 : 2600 + Math.random() * 3800);
          glitchShift = (Math.random() > 0.5 ? 1 : -1) * Math.floor(8 + Math.random() * 26);
          glitchBandTop = Math.floor(Math.random() * (resolutionHeight - 16));
          glitchBandHeight = Math.floor(10 + Math.random() * 28);
        }

        const isGlitching = now < glitchUntil;

        // 逐列生成黑白雪花顆粒
        for (let y = 0; y < resolutionHeight; y += 1) {
          const inGlitchBand =
            isGlitching && y >= glitchBandTop && y < glitchBandTop + glitchBandHeight;
          // 橫向干擾條紋明暗起伏
          const bandMod =
            (Math.sin(y * 0.42 + now * 0.015) * 14) +
            (inGlitchBand ? (Math.random() > 0.35 ? 68 : -36) : 0);

          for (let x = 0; x < resolutionWidth; x += 1) {
            const idx = (y * resolutionWidth + x) * 4;
            let lum = Math.random() * (intense ? 245 : 215) + bandMod;

            // 偶發亮白噪點線條
            if (isGlitching && Math.random() > 0.88) {
              lum += 90;
            }
            // 柔和壓暗整體對比，保持壓抑耐看
            if (!intense) {
              lum *= 0.82;
            }
            const v = Math.max(0, Math.min(255, lum));
            data[idx] = v;
            data[idx + 1] = v;
            data[idx + 2] = v;
            data[idx + 3] = 255;
          }
        }

        ctx.putImageData(imageData, 0, 0);

        // 若處於撕裂故障期間，水平裁切一段畫面並錯位繪製
        if (isGlitching && glitchBandHeight > 0) {
          const slice = ctx.getImageData(0, glitchBandTop, resolutionWidth, glitchBandHeight);
          ctx.fillStyle = '#060606';
          ctx.fillRect(0, glitchBandTop, resolutionWidth, glitchBandHeight);
          ctx.putImageData(slice, glitchShift, glitchBandTop);

          // 加上一道極細白閃干擾線
          ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
          ctx.fillRect(0, glitchBandTop, resolutionWidth, 1);
        }
      }

      if (active) {
        rafId = window.requestAnimationFrame(drawStaticFrame);
      }
    };

    // 先立刻畫出一幀避免出現黑屏閃爍
    drawStaticFrame(performance.now() + frameIntervalMs);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [active, intense, resolutionHeight, resolutionWidth]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`h-full w-full object-cover ${className}`}
      style={{ imageRendering: 'pixelated' }}
    />
  );
};
