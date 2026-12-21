/**
 * ============================================================================
 * 放大檢視隨機氛圍效果元件 (ZoomAtmosphereEffects.tsx)
 * ----------------------------------------------------------------------------
 * 點擊監視器放大時，從以下三種效果中隨機複選（可單選、多選或全選）：
 *   1. dust         ：細微白色灰塵（緩慢飄浮的暖白微粒）
 *   2. flies        ：黑色飛蠅（模擬老宅燈光附近停停飛飛的細小黑蠅）
 *   3. lightFlicker ：人造光源緩慢的明暗閃爍（依各房間燈色呈現柔和起伏）
 * ============================================================================
 */

import React, { useEffect, useRef } from 'react';
import { DustCanvas } from './DustCanvas';

export interface AtmosphereFlags {
  dust: boolean;
  flies: boolean;
  lightFlicker: boolean;
}

/** 隨機決定放大畫面要啟用哪些效果（可複選，至少啟用 1 種讓效果有感） */
export function rollRandomAtmosphere(): AtmosphereFlags {
  const dust = Math.random() < 0.62;
  const flies = Math.random() < 0.55;
  const lightFlicker = Math.random() < 0.65;

  // 若三種剛好都沒抽中，隨機保底啟用其中一種
  if (!dust && !flies && !lightFlicker) {
    const pick = Math.floor(Math.random() * 3);
    return {
      dust: pick === 0,
      flies: pick === 1,
      lightFlicker: pick === 2,
    };
  }

  return { dust, flies, lightFlicker };
}

/** 依不同監視器編號搭配貼合該房間氣氛的人造光源位置與色調 */
const CAMERA_LAMP_STYLES: Record<number, { pos: string; color: string }> = {
  1: { pos: '20% 38%', color: 'rgba(210, 48, 38, 0.24)' },    // 玄關紅夜燈
  2: { pos: '74% 46%', color: 'rgba(130, 175, 255, 0.22)' },  // 客廳電視冷藍光
  3: { pos: '58% 20%', color: 'rgba(255, 192, 108, 0.28)' },  // 廚房抽油煙機黃燈
  4: { pos: '44% 42%', color: 'rgba(165, 220, 150, 0.20)' },  // 走廊小夜燈
  5: { pos: '52% 16%', color: 'rgba(255, 206, 130, 0.26)' },  // 臥室吊燈泡
  6: { pos: '50% 42%', color: 'rgba(220, 46, 46, 0.24)' },    // 神明廳紅蓮花燈
  7: { pos: '46% 18%', color: 'rgba(128, 108, 255, 0.26)' },  // 儲藏室紫色捕蚊燈
  8: { pos: '12% 38%', color: 'rgba(235, 238, 242, 0.18)' },  // 陽台夜視冷光
  9: { pos: '50% 50%', color: 'rgba(220, 220, 220, 0.12)' },  // 第 9 格微弱中性閃爍
};

interface FlyState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  wingPhase: number;
  pauseUntil: number;
  turnTimer: number;
}

/** 黑色飛蠅動態 Canvas（只在 flies 啟用時掛載） */
const BlackFliesCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let rafId = 0;
    let width = 1;
    let height = 1;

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
    window.addEventListener('resize', resize);

    // 保留 3 隻細小的黑色飛蠅
    const flyCount = 3;
    const flies: FlyState[] = Array.from({ length: flyCount }, () => ({
      x: width * (0.25 + Math.random() * 0.5),
      y: height * (0.22 + Math.random() * 0.56),
      vx: (Math.random() - 0.5) * 1.6,
      vy: (Math.random() - 0.5) * 1.4,
      size: 0.95 + Math.random() * 0.3,
      wingPhase: Math.random() * Math.PI * 2,
      pauseUntil: 0,
      turnTimer: 0,
    }));

    const render = (now: number) => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flies.length; i += 1) {
        const f = flies[i];
        f.wingPhase += 1.4;

        // 偶爾短暫停頓（像真實飛蠅在空氣中頓一下再突然轉向）
        if (now > f.pauseUntil) {
          if (Math.random() < 0.008) {
            f.pauseUntil = now + 220 + Math.random() * 480;
          } else {
            f.turnTimer -= 1;
            if (f.turnTimer <= 0) {
              const angle = Math.random() * Math.PI * 2;
              const speed = 1.1 + Math.random() * 2.1;
              f.vx = Math.cos(angle) * speed;
              f.vy = Math.sin(angle) * speed;
              f.turnTimer = 18 + Math.floor(Math.random() * 42);
            }

            // 飛行時帶一點不規則顫動
            f.x += f.vx + (Math.random() - 0.5) * 0.9;
            f.y += f.vy + (Math.random() - 0.5) * 0.9;
          }
        }

        // 接近邊緣時柔和拉回畫面內
        const margin = 36;
        if (f.x < margin) f.vx = Math.abs(f.vx) + 0.4;
        if (f.x > width - margin) f.vx = -Math.abs(f.vx) - 0.4;
        if (f.y < margin) f.vy = Math.abs(f.vy) + 0.4;
        if (f.y > height - margin) f.vy = -Math.abs(f.vy) - 0.4;

        const heading = Math.atan2(f.vy, f.vx);

        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(heading);

        // 極淡高速振翅殘影（配合縮小後的蟲體）
        const wingSpread = 1.2 + Math.abs(Math.sin(f.wingPhase)) * 1.3;
        ctx.fillStyle = 'rgba(220, 220, 215, 0.2)';
        ctx.beginPath();
        ctx.ellipse(-0.3, -wingSpread * 0.5, f.size * 1.05, f.size * 0.45, -0.4, 0, Math.PI * 2);
        ctx.ellipse(-0.3, wingSpread * 0.5, f.size * 1.05, f.size * 0.45, 0.4, 0, Math.PI * 2);
        ctx.fill();

        // 黑色蟲體
        ctx.fillStyle = 'rgba(10, 8, 8, 0.92)';
        ctx.beginPath();
        ctx.ellipse(0, 0, f.size * 1.2, f.size * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 h-full w-full"
    />
  );
};

interface ZoomAtmosphereEffectsProps {
  /** 目前放大的監視器 id（1～9），用來對應房間光源色調與位置 */
  cameraId: number;
  /** 啟用的隨機效果組合（可複選） */
  effects: AtmosphereFlags;
}

export const ZoomAtmosphereEffects: React.FC<ZoomAtmosphereEffectsProps> = ({
  cameraId,
  effects,
}) => {
  const lampStyle = CAMERA_LAMP_STYLES[cameraId] ?? CAMERA_LAMP_STYLES[3];

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {/* 效果一：細微白色灰塵（25 顆、80% 透明度） */}
      {effects.dust && (
        <DustCanvas
          active
          count={25}
          minRadius={0.35}
          maxRadius={0.95}
          opacityScale={0.8}
        />
      )}

      {/* 效果二：黑色飛蠅 */}
      {effects.flies && <BlackFliesCanvas />}

      {/* 效果三：人造光源緩慢的明暗閃爍 */}
      {effects.lightFlicker && (
        <>
          <div
            className="animate-hood-lamp pointer-events-none absolute inset-0 mix-blend-screen"
            style={{
              background: `radial-gradient(ellipse 34% 38% at ${lampStyle.pos}, ${lampStyle.color} 0%, rgba(0, 0, 0, 0) 76%)`,
            }}
          />
          <div className="animate-ambient-dark pointer-events-none absolute inset-0 bg-[#040303]" />
        </>
      )}
    </div>
  );
};
