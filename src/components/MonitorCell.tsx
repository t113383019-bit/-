/**
 * ============================================================================
 * 單格監視器畫面元件 (MonitorCell.tsx)
 * ----------------------------------------------------------------------------
 * 共用於「九宮格單格」與「點擊放大全螢幕」兩種情境：
 * - 第 1～8 格：顯示對應監控畫面（保持 16:9 填滿不變形）
 * - 第 9 格／失敗狀態：顯示動態黑白雪花雜訊＋「訊號遺失 / NO SIGNAL」
 * - 監控質感：動態細微雜訊顆粒、淡淡掃描線、錯開週期的亮度閃爍
 * - UI 資訊：左上角編號（放大時附場景名稱）、右下角每秒閃爍紅色「● REC」
 * - 所有英文與數字使用 MONITOR_FONT_FAMILY（預設 VT323），加 1px 黑描邊與 0.05em 字距
 * ============================================================================
 */

import React, { useState } from 'react';
import {
  CameraConfig,
  ENDING_CONFIG,
  MONITOR_FONT_FAMILY,
} from '../config/monitorConfig';
import { StaticNoiseCanvas } from './StaticNoiseCanvas';

interface MonitorCellProps {
  /** 監視器設定資料 */
  camera: CameraConfig;
  /** 本夜異常替換圖片路徑（有傳入時會覆蓋基本圖，換夜後移除即自動恢復原圖） */
  overrideImage?: string | null;
  /** 是否為放大檢視模式（會加大編號字體並顯示場景名稱） */
  isZoomed?: boolean;
  /** 是否強制切換成全雜訊狀態（用於遊戲失敗時九格同時變雪花） */
  forceStatic?: boolean;
  /** 是否強化雪花雜訊劇烈程度（第七夜結局 CAM 09 恢復前 1.5 秒） */
  intenseStatic?: boolean;
  /** 第七夜結局：CAM 09 是否已恢復為 密室.png（套用模糊 6px、亮度 35%、加重雜訊、紅框呼吸） */
  secretRoomActive?: boolean;
  /** 第七夜結局：其他 8 支監視器是否在 CAM 09 恢復瞬間輕微閃爍一次 */
  singleBlink?: boolean;
  /** 是否已開機亮起（用於九宮格依序亮起的開機動畫） */
  poweredOn?: boolean;
  /** 是否停止 REC 紅點閃爍（失敗第一階段：異常的安靜） */
  freezeRec?: boolean;
  /** 是否暫時隱藏 REC 紅點與文字（第七夜結局剛回來時消失 1 秒） */
  hideRec?: boolean;
  /** 點擊格子時觸發（僅九宮格模式使用） */
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

export const MonitorCell: React.FC<MonitorCellProps> = ({
  camera,
  overrideImage = null,
  isZoomed = false,
  forceStatic = false,
  intenseStatic = false,
  secretRoomActive = false,
  singleBlink = false,
  poweredOn = true,
  freezeRec = false,
  hideRec = false,
  onClick,
}) => {
  const [imgError, setImgError] = useState(false);

  const displayImage = overrideImage || camera.image;
  const isSecretCam9 = Boolean(secretRoomActive && camera.isNoSignal && !forceStatic);
  const showStatic = !isSecretCam9 && (forceStatic || camera.isNoSignal || !displayImage || imgError);

  // 內部監視畫面內容
  const innerContent = (
    <div
      className={`relative h-full w-full overflow-hidden bg-[#050505] ${singleBlink ? 'animate-single-blink' : ''}`}
      style={{
        opacity: poweredOn ? 1 : 0,
        transition: 'opacity 180ms ease-out',
      }}
    >
      {/* 底層影像或動態黑白雜訊 */}
      {isSecretCam9 ? (
        /* 第七夜結局 CAM 09 訊號恢復：縮圖套用模糊 6px＋亮度 35%；放大後移除模糊並恢復正常亮度 */
        <img
          src={ENDING_CONFIG.SECRET_ROOM_IMAGE}
          alt="CAM 09 密室"
          referrerPolicy="no-referrer"
          className={
            isZoomed
              ? 'h-full w-full object-cover object-center brightness-[0.94] contrast-[1.06]'
              : 'h-full w-full object-cover object-center'
          }
          style={
            isZoomed
              ? undefined
              : {
                  filter: `blur(${ENDING_CONFIG.SECRET_BLUR_PX}px) brightness(${ENDING_CONFIG.SECRET_BRIGHTNESS}) contrast(1.15)`,
                  transform: 'scale(1.06)',
                }
          }
          draggable={false}
        />
      ) : showStatic ? (
        <div className="relative h-full w-full">
          <StaticNoiseCanvas
            active={poweredOn}
            resolutionWidth={isZoomed ? 320 : 192}
            resolutionHeight={isZoomed ? 180 : 108}
            intense={forceStatic || intenseStatic}
          />
          {/* 第 9 格（非失敗且非劇烈雜訊時）置中緩慢閃爍顯示「NO SIGNAL」 */}
          {!forceStatic && camera.isNoSignal && !intenseStatic && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-center">
              <span
                className="animate-no-signal monitor-ui-text text-[#ece8e1]/92"
                style={{
                  fontFamily: MONITOR_FONT_FAMILY,
                  fontSize: isZoomed
                    ? 'clamp(22px, 3.6vw, 50px)'
                    : 'clamp(13px, 1.8vw, 26px)',
                }}
              >
                NO SIGNAL
              </span>
            </div>
          )}
        </div>
      ) : (
        <img
          src={displayImage!}
          alt={`${camera.code} ${camera.name}`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover object-center brightness-[0.94] contrast-[1.06]"
          draggable={false}
        />
      )}

      {/* 淡淡的水平掃描線 */}
      <div aria-hidden="true" className="cctv-scanlines pointer-events-none absolute inset-0 z-10" />

      {/* 細微動態雜訊顆粒（密室縮圖模式加重雜訊感；放大後恢復正常監視器雜訊） */}
      {!showStatic && (
        <div
          aria-hidden="true"
          className="cctv-grain pointer-events-none absolute z-10"
          style={isSecretCam9 && !isZoomed ? { opacity: 0.42 } : undefined}
        />
      )}

      {/* 每一格錯開時間的輕微亮度閃爍層 */}
      <div
        aria-hidden="true"
        className="cctv-flicker-layer pointer-events-none absolute inset-0 z-10"
        style={{
          animationDuration: `${camera.flickerDurationSec}s`,
          animationDelay: `${camera.flickerDelaySec}s`,
        }}
      />

      {/* 輕微監控鏡頭四角暗角 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          boxShadow: 'inset 0 0 28px rgba(0, 0, 0, 0.62)',
        }}
      />

      {/* 九宮格模式：右上方顯示監視器編號（CAM 09 密室狀態下第二行靠右顯示 ???） */}
      {!isZoomed && (
        <div
          className="monitor-ui-text pointer-events-none absolute right-2 top-1.5 z-20 flex flex-col items-end gap-0.5 text-right text-white/80"
          style={{
            lineHeight: 1.05,
          }}
        >
          <span
            style={{
              fontFamily: MONITOR_FONT_FAMILY,
              fontSize: 'clamp(14px, 1.45vw, 22px)',
            }}
          >
            {camera.code}
          </span>
          {isSecretCam9 && (
            <span
              className="font-medium tracking-[0.08em] text-white/85"
              style={{
                fontFamily: MONITOR_FONT_FAMILY,
                fontSize: 'clamp(12px, 1.25vw, 19px)',
              }}
            >
              {ENDING_CONFIG.CAM9_ENDING_NAME}
            </span>
          )}
        </div>
      )}

      {/* 放大模式：右上方（返回按鈕下方）第一行顯示 CAM 編號，第二行靠右顯示中文名稱（CAM 09 不重複顯示名稱） */}
      {isZoomed && (
        <div
          className="monitor-ui-text pointer-events-none absolute right-4 z-20 flex flex-col items-end gap-0.5 text-right text-white/90 sm:right-6"
          style={{
            // 位於右上角「返回」按鈕正下方，保留清晰間距不重疊
            top: 'clamp(54px, 7.6vh, 78px)',
            lineHeight: 1.05,
          }}
        >
          <span
            style={{
              fontFamily: MONITOR_FONT_FAMILY,
              fontSize: 'clamp(22px, 3vw, 40px)',
            }}
          >
            {camera.code}
          </span>
          {(!camera.isNoSignal || isSecretCam9) && (
            <span
              className="font-medium tracking-[0.08em]"
              style={{
                fontFamily: isSecretCam9 ? MONITOR_FONT_FAMILY : undefined,
                fontSize: 'clamp(15px, 1.9vw, 26px)',
              }}
            >
              {isSecretCam9 ? ENDING_CONFIG.CAM9_ENDING_NAME : camera.name}
            </span>
          )}
        </div>
      )}

      {/* 左下方：紅色「● REC」，每秒閃爍一次（結局剛回來消失 1 秒；失敗第一階段停閃；放大後純雜訊 CAM 09 隱藏） */}
      {!hideRec && !(isZoomed && camera.isNoSignal && !isSecretCam9) && (
        <div
          className={`${freezeRec ? 'opacity-100' : 'animate-rec-blink'} monitor-ui-text pointer-events-none absolute z-20 flex items-center gap-1.5 text-[#dc2626]`}
          style={{
            left: isZoomed ? 'clamp(14px, 2vw, 28px)' : 'clamp(6px, 0.7vw, 12px)',
            bottom: isZoomed ? 'clamp(10px, 1.8vh, 22px)' : 'clamp(4px, 0.6vh, 10px)',
            fontFamily: MONITOR_FONT_FAMILY,
            fontSize: isZoomed ? 'clamp(20px, 2.3vw, 32px)' : 'clamp(13px, 1.3vw, 20px)',
            lineHeight: 1,
          }}
        >
          <span
            aria-hidden="true"
            className="inline-block rounded-full bg-[#dc2626]"
            style={{
              width: isZoomed ? 'clamp(8px, 0.8vw, 12px)' : 'clamp(5px, 0.5vw, 8px)',
              height: isZoomed ? 'clamp(8px, 0.8vw, 12px)' : 'clamp(5px, 0.5vw, 8px)',
              boxShadow: '0 0 6px rgba(220, 38, 38, 0.85)',
            }}
          />
          <span>REC</span>
        </div>
      )}
      {/* CAM 09 密室縮圖狀態：置頂暗紅呼吸邊框（避免內凹光暈被底圖或外層裁切） */}
      {isSecretCam9 && !isZoomed && (
        <div
          aria-hidden="true"
          className="monitor-cell-breathing-red pointer-events-none absolute inset-0 z-30"
        />
      )}
    </div>
  );

  // 九宮格模式下包成可點擊的 button
  if (!isZoomed) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={isSecretCam9 ? `${camera.code} ${ENDING_CONFIG.CAM9_ENDING_NAME}` : `放大查看 ${camera.code} ${camera.name}`}
        className={`${isSecretCam9 ? '' : 'monitor-cell-frame'} relative aspect-video h-full w-full cursor-pointer overflow-hidden bg-[#040404] p-0 text-left`}
      >
        {innerContent}
      </button>
    );
  }

  return <div className="relative h-full w-full overflow-hidden bg-[#040404]">{innerContent}</div>;
};
