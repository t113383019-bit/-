/**
 * ============================================================================
 * 飄浮細微白色灰塵元件 (DustCanvas)
 * ----------------------------------------------------------------------------
 * 使用 HTML5 Canvas 在主畫面背景上繪製慢速漂浮的細微暖白灰塵粒子，
 * 搭配輕微的水平搖曳與透明度呼吸起伏，營造安靜、停滯、老宅傍晚的壓抑空氣感。
 * ============================================================================
 */

import React, { useEffect, useRef } from 'react';
import { INTRO_CONFIG } from '../config/introConfig';

interface DustParticle {
  x: number;
  y: number;
  radius: number;
  speedX: number;
  speedY: number;
  baseAlpha: number;
  alphaPhase: number;
  alphaSpeed: number;
  swayPhase: number;
  swayAmp: number;
}

interface DustCanvasProps {
  /** 是否啟用動畫（例如離開主畫面後停止更新以節省效能） */
  active: boolean;
  /** 覆蓋預設灰塵數量 */
  count?: number;
  /** 覆蓋預設最小半徑（CSS 像素） */
  minRadius?: number;
  /** 覆蓋預設最大半徑（CSS 像素） */
  maxRadius?: number;
  /** 整體透明度倍率（例如 0.5 代表 50% 透明度） */
  opacityScale?: number;
}

export const DustCanvas: React.FC<DustCanvasProps> = ({
  active,
  count = INTRO_CONFIG.DUST.COUNT,
  minRadius = INTRO_CONFIG.DUST.MIN_RADIUS,
  maxRadius = INTRO_CONFIG.DUST.MAX_RADIUS,
  opacityScale = 1,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 偵測使用者是否偏好減少動態效果
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let animationFrameId = 0;
    let width = 0;
    let height = 0;

    // 建立單顆灰塵微粒
    const createParticle = (initial = false): DustParticle => {
      const { MIN_OPACITY, MAX_OPACITY } = INTRO_CONFIG.DUST;
      const radius = minRadius + Math.random() * (maxRadius - minRadius);
      return {
        x: Math.random() * width,
        y: initial ? Math.random() * height : height + Math.random() * 20,
        radius,
        // 非常緩慢的飄移速度（符合安靜壓抑氣氛）
        speedX: (Math.random() - 0.5) * 0.14,
        speedY: -(0.06 + Math.random() * 0.16),
        baseAlpha: (MIN_OPACITY + Math.random() * (MAX_OPACITY - MIN_OPACITY)) * opacityScale,
        alphaPhase: Math.random() * Math.PI * 2,
        alphaSpeed: 0.004 + Math.random() * 0.009,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 0.08 + Math.random() * 0.18,
      };
    };

    // 依容器實際尺寸重新調整畫布解析度（支援高 DPI 螢幕）
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(rect.width, 1);
      height = Math.max(rect.height, 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const particles: DustParticle[] = Array.from({ length: count }, () =>
      createParticle(true)
    );

    const handleResize = () => {
      resize();
    };
    window.addEventListener('resize', handleResize);

    // 主繪製迴圈
    const render = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];

        // 緩慢飄動與輕微左右搖曳
        p.swayPhase += 0.006;
        p.alphaPhase += p.alphaSpeed;
        p.x += p.speedX + Math.sin(p.swayPhase) * p.swayAmp;
        p.y += p.speedY;

        // 飄出邊界後柔和循環回到畫面另一側
        if (p.y < -12) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }
        if (p.x < -12) p.x = width + 10;
        if (p.x > width + 12) p.x = -10;

        // 細微呼吸感透明度
        const currentAlpha = Math.max(
          0.03 * opacityScale,
          p.baseAlpha * (0.55 + 0.45 * Math.sin(p.alphaPhase))
        );

        // 在抽油煙機燈光附近（中上方偏右）的灰塵稍微被照亮一點點，更有空間層次
        const dx = p.x / width - 0.56;
        const dy = p.y / height - 0.24;
        const distFromLamp = Math.sqrt(dx * dx + dy * dy);
        const lampBoost = distFromLamp < 0.32 ? 1 + (0.32 - distFromLamp) * 1.4 : 1;
        const finalAlpha = Math.min(0.62, currentAlpha * lampBoost);

        // 柔和的白色帶一點暖灰微粒
        const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius * 2.2);
        gradient.addColorStop(0, `rgba(242, 237, 228, ${finalAlpha})`);
        gradient.addColorStop(0.5, `rgba(226, 220, 210, ${finalAlpha * 0.45})`);
        gradient.addColorStop(1, 'rgba(226, 220, 210, 0)');

        ctx.beginPath();
        ctx.fillStyle = gradient;
        ctx.arc(p.x, p.y, p.radius * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      if (active) {
        animationFrameId = window.requestAnimationFrame(render);
      }
    };

    if (active) {
      animationFrameId = window.requestAnimationFrame(render);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      window.cancelAnimationFrame(animationFrameId);
    };
  }, [active, count, minRadius, maxRadius, opacityScale]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
};
