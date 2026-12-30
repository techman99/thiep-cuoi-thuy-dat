import { memo } from 'react'
import { base } from './api.js'
import { EditingField } from './fieldPreview.js'
import { Panel } from './Panel.jsx'

// Coordinates match the 138 x 188 mm envelope master (rendered at 345 x 470 CSS px).
const flapPath = 'M0 0 Q7 4 31 24 Q69 57 107 24 Q131 4 138 0 Z'
const flapPathObb = 'M0 0 Q0.0507 0.0213 0.2246 0.1277 Q0.5 0.3032 0.7754 0.1277 Q0.9493 0.0213 1 0 Z'
const pocketPath = 'M0 0 L14 14 Q69 47 124 14 L138 0 L138 188 L0 188 Z'

function WaxSeal({ initials, release = 0, interactive = false, onOpen }) {
  const liftZ = 2.4 + release * 22
  const shiftX = release * 28
  const shiftY = -release * 20
  const tilt = release * 16
  const scale = 1 + Math.sin(Math.min(1, release * 2.2) * Math.PI) * 0.08 - release * 0.14
  const opacity = Math.max(0, 1 - Math.max(0, release - 0.18) / 0.68)
  const style = {
    transform: `translate3d(${shiftX}px, ${shiftY}px, ${liftZ}px) rotateZ(${tilt}deg) scale(${scale})`,
    opacity,
    pointerEvents: interactive && release < 0.05 ? 'auto' : 'none',
  }

  return (
    <button
      type="button"
      className={`wax-seal-3d${interactive ? ' interactive' : ''}`}
      style={style}
      tabIndex={interactive ? 0 : -1}
      aria-label="Chạm để mở dấu sáp phong bì"
      onClick={interactive ? e => { e.stopPropagation(); onOpen?.() } : undefined}
    >
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <radialGradient id="wax-outer" cx="36%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#a52a3e" />
            <stop offset="46%" stopColor="#771627" />
            <stop offset="84%" stopColor="#520d19" />
            <stop offset="100%" stopColor="#3c0811" />
          </radialGradient>
          <radialGradient id="wax-inner" cx="62%" cy="68%" r="65%">
            <stop offset="0%" stopColor="#8d2033" />
            <stop offset="70%" stopColor="#651120" />
            <stop offset="100%" stopColor="#460a14" />
          </radialGradient>
          <linearGradient id="wax-gold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f3dfb2" />
            <stop offset="48%" stopColor="#cfa25e" />
            <stop offset="100%" stopColor="#996d2f" />
          </linearGradient>
        </defs>
        {/* Organic molten wax outer rim */}
        <path
          d="M32 3.4C38.4 2.9 44.3 5.7 49.4 9.2C54.6 12.8 59.3 17.5 60.4 23.8C61.5 30.2 59.4 36.7 57.1 42.6C54.8 48.5 51.8 54.4 46.2 57.8C40.5 61.1 33.7 60.7 27.2 60.1C20.8 59.4 14.3 58.1 9.7 53.3C5.2 48.6 3.9 41.8 3.4 35.3C2.9 28.8 3.2 22.1 6.7 16.5C10.1 11 15.8 7.5 21.7 5.2C25.1 3.9 28.5 3.7 32 3.4Z"
          fill="url(#wax-outer)"
        />
        <path
          d="M32 5.2C38 4.8 43.5 7.4 48.2 10.6C53 13.9 57.4 18.3 58.4 24.2C59.4 30.1 57.5 36.1 55.4 41.6C53.2 47.1 50.4 52.6 45.2 55.7C39.9 58.8 33.6 58.4 27.6 57.8C21.6 57.2 15.6 56 11.4 51.6C7.1 47.2 5.9 40.9 5.5 34.8C5 28.8 5.3 22.6 8.5 17.4C11.7 12.3 17 9 22.5 6.9C25.6 5.7 28.8 5.5 32 5.2Z"
          fill="none"
          stroke="#b84255"
          strokeOpacity="0.38"
          strokeWidth="1.1"
        />
        {/* Recessed stamped medallion basin */}
        <circle cx="32" cy="32" r="20.5" fill="url(#wax-inner)" stroke="url(#wax-gold)" strokeWidth="1.35" />
        <circle cx="32" cy="32" r="18.1" fill="none" stroke="url(#wax-gold)" strokeOpacity="0.48" strokeWidth="0.5" />
        {/* Embossed golden lotus motif inside the wax stamp */}
        <g transform="translate(17.5 15.5) scale(0.518)" fill="none" stroke="url(#wax-gold)" strokeWidth="2.35" strokeLinecap="round" strokeLinejoin="round">
          <path d="M28 38C16 27 16 16 28 4c12 12 12 23 0 34Z" fill="#cfa25e" fillOpacity="0.16" />
          <path d="M28 38C16 35 9 26 9 12c5 1 8 3 11 6M28 38c12-3 19-12 19-26-5 1-8 3-11 6" />
          <path d="M28 38Q9 39 2 23q5 0 11 3m15 12q19 1 26-15-5 0-11 3M14 43q14-4.5 28 0" />
        </g>
        {initials && (
          <text x="32" y="46.2" textAnchor="middle" fill="url(#wax-gold)" fontFamily="Tinos, serif" fontWeight="700" fontSize="6.5" letterSpacing="0.8">
            {initials}
          </text>
        )}
      </svg>
    </button>
  )
}

export const Envelope3D = memo(function Envelope3D({
  data,
  flapAngle = 0,
  sealRelease = 0,
  editingFront = null,
  editingBack = null,
  interactiveSeal = false,
  onOpenSeal,
}) {
  const openRatio = Math.min(1, flapAngle / 145)
  const flapShadowOpacity = Math.max(0, 0.24 * (1 - openRatio))

  return (
    <div className="envelope-3d-body">
      {/* Front side of the envelope (Lotus Medallion + Couple + Guest Name) */}
      <div className="env-face env-front-face card-svg-host">
        <EditingField.Provider value={editingFront}>
          <Panel name="envelope" data={data} />
        </EditingField.Provider>
      </div>

      {/* Back assembly of the envelope (rotated 180deg around Y so when the envelope flips, this faces +Z) */}
      <div className="env-back-assembly">
        {/* Inner lining of the front sheet, visible inside the V-throat when flap opens */}
        <div className="env-inner-lining">
          <svg viewBox="0 0 138 188" aria-hidden="true">
            <defs>
              <linearGradient id="env-lining-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#efe4cb" />
                <stop offset="0.38" stopColor="#e6d7b8" />
                <stop offset="1" stopColor="#dccba8" />
              </linearGradient>
            </defs>
            <rect width="138" height="188" fill="url(#env-lining-grad)" />
            <path d="M8 6 H130 V182 H8 Z" fill="none" stroke="#c8ad7c" strokeOpacity="0.45" strokeWidth="0.32" />
          </svg>
        </div>

        {/* Outer back pocket wall at z = +8px so cards at z = 3..6.5px slide cleanly between lining and pocket */}
        <div className="env-back-pocket card-svg-host">
          <svg viewBox="0 0 138 188" className="env-pocket-svg" aria-hidden="true">
            <defs>
              <clipPath id="env-pocket-clip" clipPathUnits="userSpaceOnUse">
                <path d={pocketPath} />
              </clipPath>
              <clipPath id="env-flap-obb" clipPathUnits="objectBoundingBox">
                <path d={flapPathObb} />
              </clipPath>
              <linearGradient id="env-pocket-shade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#f5efe2" />
                <stop offset="0.65" stopColor="#f7f3e9" />
                <stop offset="1" stopColor="#efe7d6" />
              </linearGradient>
            </defs>
            <g clipPath="url(#env-pocket-clip)">
              <rect width="138" height="188" fill="url(#env-pocket-shade)" />
              <image href={`${base}art/envBack.svg`} width="138" height="188" preserveAspectRatio="none" />
              {/* Subtle diagonal paper fold seams of a physical envelope pocket */}
              <path d="M0 188 L46 96 M138 188 L92 96" stroke="#dfcfb2" strokeWidth="0.35" strokeOpacity="0.7" fill="none" />
              <path d="M24 114 Q69 90 114 114 L138 188 L0 188 Z" fill="#fbf7ef" fillOpacity="0.22" stroke="#e2d4b9" strokeWidth="0.26" />
              {/* Soft shadow cast by the closed top flap onto the pocket */}
              {flapShadowOpacity > 0.005 && (
                <path
                  d="M0 1.5 Q7 6 31 26.5 Q69 60.5 107 26.5 Q131 6 138 1.5"
                  fill="none"
                  stroke="#4a3118"
                  strokeWidth="3.2"
                  strokeOpacity={flapShadowOpacity}
                />
              )}
            </g>
            {/* Crisp bevel edge along the V-throat pocket opening */}
            <path d="M0 0 L14 14 Q69 47 124 14 L138 0" fill="none" stroke="#d5c19c" strokeWidth="0.42" />
          </svg>
        </div>

        {/* 3D Hinged Top Flap (rotates outward +Z and upward -Y from 0deg to 176deg) */}
        <div className="env-top-flap" style={{ transform: `translateZ(12.5px) rotateX(${flapAngle}deg)` }}>
          {/* Outer face of the flap (shows gold double trim + couple initials from Panel envBack) */}
          <div className="env-flap-outer card-svg-host">
            <EditingField.Provider value={editingBack}>
              <Panel name="envBack" data={data} />
            </EditingField.Provider>
          </div>
          {/* Inner face of the flap (visible when flap opens > 90deg) */}
          <div className="env-flap-inner">
            <svg viewBox="0 0 138 188" aria-hidden="true">
              <path d={flapPath} fill="#eee3cb" stroke="#cbb07f" strokeWidth="0.35" />
              <path d="M9 2 Q69 74 129 2" fill="none" stroke="#bfa06a" strokeOpacity="0.65" strokeWidth="0.24" />
              <path d="M12 2 Q69 70 126 2" fill="none" stroke="#d0b786" strokeOpacity="0.55" strokeWidth="0.15" />
            </svg>
          </div>
          {/* Crimson & Gold Lotus Wax Seal mounted at the tip of the outer flap */}
          <WaxSeal
            initials={data.initials}
            release={sealRelease}
            interactive={interactiveSeal}
            onOpen={onOpenSeal}
          />
        </div>
      </div>
    </div>
  )
})
