import React from 'react';

const CONFETTI_COLORS = ['#e77d97', '#f7b8c6', '#ffd166', '#8ec39b', '#a8d1e7', '#d8a6e2'];

/**
 * Cute Animated Japanese Learning Companion — Mochi-chan (もちちゃん)
 * Moods: 'thinking' | 'listening' | 'correct' | 'wrong' | 'celebrating'
 */
export default function TutorCompanion({ mood = 'thinking', message = '', showConfetti = false, size = 148 }) {
  const isHappy = mood === 'correct' || mood === 'celebrating';
  const isListening = mood === 'listening';
  const isWrong = mood === 'wrong';
  const isThinking = mood === 'thinking';

  return (
    <div className={`companion-wrap mood-${mood}`} aria-live="polite">
      {/* Confetti particles for streaks / celebrations */}
      {(showConfetti || mood === 'celebrating') && (
        <div className="confetti-layer" aria-hidden="true">
          {Array.from({ length: 18 }).map((_, i) => (
            <span
              key={i}
              className="confetti-piece"
              style={{
                left: `${8 + ((i * 5.2) % 84)}%`,
                background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                animationDelay: `${(i % 6) * 0.14}s`,
                animationDuration: `${1.8 + (i % 4) * 0.35}s`,
                transform: `rotate(${i * 35}deg)`,
              }}
            />
          ))}
        </div>
      )}

      {/* Sound wave rings when actively listening */}
      {isListening && (
        <div className="sound-wave-rings" aria-hidden="true">
          <span className="wave-ring r1" />
          <span className="wave-ring r2" />
          <span className="wave-ring r3" />
        </div>
      )}

      {/* Sparkles on correct */}
      {isHappy && (
        <div className="sparkle-burst" aria-hidden="true">
          <span className="sparkle s1">✦</span>
          <span className="sparkle s2">✧</span>
          <span className="sparkle s3">★</span>
          <span className="sparkle s4">✦</span>
        </div>
      )}

      {/* Thinking bubble */}
      {isThinking && (
        <div className="thought-dots" aria-hidden="true">
          <span className="dot d1">?</span>
          <span className="dot d2" />
        </div>
      )}

      {/* Cute SVG Character: Mochi-chan */}
      <svg
        width={size}
        height={size}
        viewBox="0 0 180 180"
        className={`companion-svg mood-svg-${mood}`}
        role="img"
        aria-label={`Learning companion feeling ${mood}`}
      >
        <defs>
          <radialGradient id="mochiBodyGrad" cx="45%" cy="32%" r="70%">
            <stop offset="0%" stopColor="#fffdfb" />
            <stop offset="68%" stopColor="#fceef1" />
            <stop offset="100%" stopColor="#f5d5dc" />
          </radialGradient>
          <radialGradient id="cheekGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#f299ae" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#f299ae" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="sakuraLeafGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f8c8d4" />
            <stop offset="100%" stopColor="#d9758d" />
          </linearGradient>
        </defs>

        {/* Ground Shadow */}
        <ellipse cx="90" cy="162" rx="48" ry="9" fill="rgba(188, 98, 119, 0.14)" className="companion-shadow" />

        {/* Cute Bunny/Shiba Ears */}
        <g className={isListening ? 'ears-perked' : ''}>
          <path d="M46 66 C34 28, 56 18, 68 50 Z" fill="url(#mochiBodyGrad)" stroke="#d99aaa" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M51 58 C44 36, 56 30, 62 50 Z" fill="#f7c8d3" />
          <path d="M134 66 C146 28, 124 18, 112 50 Z" fill="url(#mochiBodyGrad)" stroke="#d99aaa" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M129 58 C136 36, 124 30, 118 50 Z" fill="#f7c8d3" />
        </g>

        {/* Round Mochi Body */}
        <path
          d="M32 108 C32 62, 56 46, 90 46 C124 46, 148 62, 148 108 C148 144, 126 158, 90 158 C54 158, 32 144, 32 108 Z"
          fill="url(#mochiBodyGrad)"
          stroke="#d99aaa"
          strokeWidth="2.8"
        />

        {/* Little Sakura Blossom Hairpin */}
        <g transform="translate(120, 50) rotate(14)">
          {[0, 72, 144, 216, 288].map((deg) => (
            <ellipse
              key={deg}
              cx="0"
              cy="-9"
              rx="4.8"
              ry="7.5"
              fill="url(#sakuraLeafGrad)"
              transform={`rotate(${deg})`}
            />
          ))}
          <circle cx="0" cy="0" r="3.6" fill="#fff5d6" stroke="#d9758d" strokeWidth="1" />
        </g>

        {/* Rosy Cheeks */}
        <ellipse cx="55" cy="112" rx="14" ry="9" fill="url(#cheekGrad)" opacity={isHappy ? 1 : 0.72} />
        <ellipse cx="125" cy="112" rx="14" ry="9" fill="url(#cheekGrad)" opacity={isHappy ? 1 : 0.72} />

        {/* Eyes based on mood */}
        {mood === 'celebrating' ? (
          <>
            {/* Starry excited eyes */}
            <text x="58" y="102" fontSize="22" textAnchor="middle" fill="#c85c75">★</text>
            <text x="122" y="102" fontSize="22" textAnchor="middle" fill="#c85c75">★</text>
          </>
        ) : mood === 'correct' ? (
          <>
            {/* Happy smiling crescent eyes */}
            <path d="M56 100 Q65 88 74 100" fill="none" stroke="#4d323b" strokeWidth="4" strokeLinecap="round" />
            <path d="M106 100 Q115 88 124 100" fill="none" stroke="#4d323b" strokeWidth="4" strokeLinecap="round" />
          </>
        ) : isWrong ? (
          <>
            {/* Gentle sympathetic drooping eyes */}
            <path d="M56 96 Q65 102 74 96" fill="none" stroke="#5b3e48" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M106 96 Q115 102 124 96" fill="none" stroke="#5b3e48" strokeWidth="3.5" strokeLinecap="round" />
            {/* Tiny gentle eyebrows */}
            <path d="M56 86 L68 83" stroke="#b37e8e" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M124 86 L112 83" stroke="#b37e8e" strokeWidth="2.5" strokeLinecap="round" />
            {/* Tiny soft encouraging tear drop */}
            <path d="M77 104 Q74 111 77 113 Q80 111 77 104 Z" fill="#9bc7e3" opacity="0.85" />
          </>
        ) : isListening ? (
          <>
            {/* Wide bright excited eyes */}
            <circle cx="65" cy="96" r="8.5" fill="#462d36" className="eye-blink" />
            <circle cx="62" cy="92" r="3" fill="#fff" />
            <circle cx="68" cy="99" r="1.4" fill="#fff" />
            <circle cx="115" cy="96" r="8.5" fill="#462d36" className="eye-blink" />
            <circle cx="112" cy="92" r="3" fill="#fff" />
            <circle cx="118" cy="99" r="1.4" fill="#fff" />
          </>
        ) : (
          <>
            {/* Thinking curious eyes */}
            <circle cx="65" cy="96" r="7.5" fill="#462d36" className="eye-blink" />
            <circle cx="63" cy="93" r="2.6" fill="#fff" />
            <circle cx="115" cy="96" r="7.5" fill="#462d36" className="eye-blink" />
            <circle cx="113" cy="93" r="2.6" fill="#fff" />
          </>
        )}

        {/* Mouth based on mood */}
        {isHappy ? (
          <path d="M76 112 Q90 130 104 112 Z" fill="#e06d88" stroke="#4d323b" strokeWidth="2.5" strokeLinejoin="round" />
        ) : isWrong ? (
          <path d="M81 120 Q90 113 99 120" fill="none" stroke="#5b3e48" strokeWidth="3" strokeLinecap="round" />
        ) : isListening ? (
          <ellipse cx="90" cy="116" rx="7" ry="6" fill="#e58ca1" stroke="#4d323b" strokeWidth="2.3" />
        ) : (
          <path d="M82 115 Q87 120 90 116 Q93 120 98 115" fill="none" stroke="#4d323b" strokeWidth="2.8" strokeLinecap="round" />
        )}

        {/* Paws — BIG THUMBS UP on correct/celebrating! */}
        {isHappy ? (
          <g className="thumbs-up-paw">
            {/* Left paw cheering */}
            <ellipse cx="32" cy="118" rx="11" ry="14" fill="#fff7f9" stroke="#d99aaa" strokeWidth="2.5" transform="rotate(-28 32 118)" />
            {/* Right paw BIG THUMBS UP */}
            <g transform="translate(136, 108)">
              {/* Wrist/hand */}
              <ellipse cx="14" cy="16" rx="13" ry="12" fill="#fff7f9" stroke="#d99aaa" strokeWidth="2.5" />
              {/* Thumb pointing UP */}
              <path
                d="M11 6 C11 -12, 23 -12, 22 7 Z"
                fill="#fff7f9"
                stroke="#d99aaa"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              {/* Soft rose pad */}
              <circle cx="14" cy="17" r="4.5" fill="#f7c4d0" />
            </g>
          </g>
        ) : isWrong ? (
          <>
            {/* Gentle comforting paws tucked close */}
            <ellipse cx="64" cy="144" rx="12" ry="9" fill="#fff7f9" stroke="#d99aaa" strokeWidth="2.4" />
            <ellipse cx="116" cy="144" rx="12" ry="9" fill="#fff7f9" stroke="#d99aaa" strokeWidth="2.4" />
            {/* Little floating encouraging heart */}
            <path
              d="M142 78 C142 72, 150 70, 152 75 C154 70, 162 72, 162 78 C162 85, 152 91, 152 91 C152 91, 142 85, 142 78 Z"
              fill="#e97e99"
              className="floating-heart"
            />
          </>
        ) : (
          <>
            <ellipse cx="62" cy="148" rx="11" ry="8" fill="#fff7f9" stroke="#d99aaa" strokeWidth="2.4" />
            <ellipse cx="118" cy="148" rx="11" ry="8" fill="#fff7f9" stroke="#d99aaa" strokeWidth="2.4" />
          </>
        )}
      </svg>

      {message && (
        <div className={`companion-bubble bubble-${mood}`}>
          {message}
        </div>
      )}
    </div>
  );
}
