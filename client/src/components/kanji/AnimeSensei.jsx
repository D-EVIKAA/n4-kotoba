import React from 'react';
import { Volume2, VolumeX, RotateCcw, Gauge } from 'lucide-react';

const CONFETTI = ['#e77d97', '#f7b8c6', '#ffd166', '#8ec39b', '#a8d1e7', '#d8a6e2'];

/**
 * Cute Expressive Anime Study Companion — Hana-sensei (はなせんせい)
 * Moods: 'welcome' | 'thinking' | 'speaking' | 'happy' | 'thumbsup' | 'sad' | 'confused' | 'celebrating'
 */
export default function AnimeSensei({
  mood = 'happy',
  message = '',
  subText = '',
  jpBadge = '',
  isSpeaking = false,
  muted = false,
  onToggleMute,
  rate = 0.9,
  onChangeRate,
  onReplay,
  showControls = false,
  showConfetti = false,
  compact = false,
}) {
  const effectiveMood = isSpeaking && (mood === 'welcome' || mood === 'thinking') ? 'speaking' : mood;
  const isHappy = ['happy', 'thumbsup', 'celebrating', 'welcome'].includes(effectiveMood);
  const isSad = effectiveMood === 'sad';
  const isConfused = effectiveMood === 'confused';
  const isThumbsUp = effectiveMood === 'thumbsup' || effectiveMood === 'celebrating';
  const isWaving = effectiveMood === 'welcome';

  return (
    <div className={`anime-sensei-wrap mood-${effectiveMood} ${compact ? 'compact' : ''}`} aria-live="polite">
      {/* Avatar column */}
      <div className="anime-avatar-box">
        {(showConfetti || effectiveMood === 'celebrating') && (
          <div className="anime-confetti" aria-hidden="true">
            {Array.from({ length: 14 }).map((_, i) => (
              <span
                key={i}
                style={{
                  left: `${8 + (i * 6.4) % 84}%`,
                  background: CONFETTI[i % CONFETTI.length],
                  animationDelay: `${(i % 5) * 0.14}s`,
                }}
              />
            ))}
          </div>
        )}

        {isSpeaking && (
          <div className="anime-sound-waves" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        )}

        {isHappy && !isWaving && (
          <div className="anime-sparkles" aria-hidden="true">
            <span className="sp1">✦</span>
            <span className="sp2">★</span>
            <span className="sp3">✧</span>
          </div>
        )}

        {isConfused && <div className="anime-question-mark" aria-hidden="true">?</div>}

        <svg
          className="anime-char-svg"
          viewBox="0 0 140 140"
          width={compact ? 88 : 118}
          height={compact ? 88 : 118}
          role="img"
          aria-label="Hana-sensei anime Japanese tutor"
        >
          {/* Back hair */}
          <path
            d="M28 66 C24 30, 46 14, 70 14 C94 14, 116 30, 112 66 C115 90, 108 112, 98 122 L42 122 C32 112, 25 90, 28 66 Z"
            fill="#563b4b"
          />
          {/* Body / cozy kimono-cardigan */}
          <path d="M38 134 C40 108, 52 100, 70 100 C88 100, 100 108, 102 134 Z" fill="#f2b8c6" />
          <path d="M58 100 L70 116 L82 100 Z" fill="#fff8f9" />
          <path d="M54 102 L70 120 L86 102" fill="none" stroke="#bc6277" strokeWidth="3.5" strokeLinecap="round" />

          {/* Waving arm (welcome) */}
          {isWaving && (
            <g className="anime-arm-wave">
              <path d="M100 112 C116 98, 122 86, 122 72" stroke="#ffe4d6" strokeWidth="10" strokeLinecap="round" fill="none" />
              <circle cx="122" cy="70" r="7" fill="#ffe4d6" />
            </g>
          )}

          {/* Thumbs-up arm (correct / celebrate) */}
          {isThumbsUp && (
            <g className="anime-arm-thumb">
              <circle cx="114" cy="96" r="10" fill="#ffe4d6" stroke="#e8c3b1" strokeWidth="1.2" />
              <path d="M111 90 L111 76 C111 72, 117 72, 117 76 L117 89" fill="#ffe4d6" stroke="#e8c3b1" strokeWidth="1.2" />
              <circle cx="118" cy="92" r="2.2" fill="#f2b8c6" opacity="0.6" />
            </g>
          )}

          {/* Neck */}
          <rect x="63" y="90" width="14" height="14" rx="5" fill="#ffe4d6" />

          {/* Face */}
          <ellipse cx="70" cy="68" rx="34" ry="31" fill="#ffece0" />

          {/* Ears */}
          <circle cx="36" cy="70" r="6" fill="#ffe4d6" />
          <circle cx="104" cy="70" r="6" fill="#ffe4d6" />

          {/* Cute bangs */}
          <path
            d="M34 62 C36 36, 52 24, 70 24 C88 24, 104 36, 106 62 C98 48, 92 43, 86 58 C80 42, 74 42, 70 57 C65 41, 58 41, 52 57 C46 43, 40 48, 34 62 Z"
            fill="#69485b"
          />

          {/* Sakura hair clip */}
          <g transform="translate(94, 42) rotate(16)">
            <circle cx="0" cy="-5" r="4.5" fill="#f7a8bc" />
            <circle cx="4.8" cy="-1.5" r="4.5" fill="#f7a8bc" />
            <circle cx="3" cy="4" r="4.5" fill="#f7a8bc" />
            <circle cx="-3" cy="4" r="4.5" fill="#f7a8bc" />
            <circle cx="-4.8" cy="-1.5" r="4.5" fill="#f7a8bc" />
            <circle cx="0" cy="0" r="2.8" fill="#ffe49e" />
          </g>

          {/* Rosy anime blush */}
          <ellipse cx="49" cy="77" rx="7" ry="4" fill="#f7a8bc" opacity={isHappy ? '0.68' : '0.35'} />
          <ellipse cx="91" cy="77" rx="7" ry="4" fill="#f7a8bc" opacity={isHappy ? '0.68' : '0.35'} />

          {/* Eyebrows */}
          {isSad || isConfused ? (
            <>
              <path d="M47 56 Q53 52 60 55" stroke="#563b4b" strokeWidth="2.4" strokeLinecap="round" fill="none" />
              <path d="M80 55 Q87 52 93 56" stroke="#563b4b" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            </>
          ) : (
            <>
              <path d="M48 54 Q54 51 60 54" stroke="#563b4b" strokeWidth="2.2" strokeLinecap="round" fill="none" />
              <path d="M80 54 Q86 51 92 54" stroke="#563b4b" strokeWidth="2.2" strokeLinecap="round" fill="none" />
            </>
          )}

          {/* Expressive Anime Eyes */}
          {effectiveMood === 'happy' || effectiveMood === 'thumbsup' || effectiveMood === 'celebrating' ? (
            <>
              <path d="M46 68 Q54 58 62 68" stroke="#382a2f" strokeWidth="3.2" strokeLinecap="round" fill="none" />
              <path d="M78 68 Q86 58 94 68" stroke="#382a2f" strokeWidth="3.2" strokeLinecap="round" fill="none" />
            </>
          ) : (
            <g className="anime-eyes-blink">
              {/* Left eye */}
              <ellipse cx="54" cy="67" rx="7" ry="8.5" fill="#382a2f" />
              <ellipse cx="54" cy="70" rx="4.5" ry="4" fill="#bc6277" />
              <circle cx="51.5" cy="63.5" r="2.8" fill="#ffffff" />
              <circle cx="56.5" cy="69.5" r="1.2" fill="#ffffff" />
              {/* Right eye */}
              <ellipse cx="86" cy="67" rx="7" ry="8.5" fill="#382a2f" />
              <ellipse cx="86" cy="70" rx="4.5" ry="4" fill="#bc6277" />
              <circle cx="83.5" cy="63.5" r="2.8" fill="#ffffff" />
              <circle cx="88.5" cy="69.5" r="1.2" fill="#ffffff" />
            </g>
          )}

          {/* Mouth */}
          {isSpeaking ? (
            <ellipse className="anime-mouth-talk" cx="70" cy="83" rx="5.5" ry="4.5" fill="#d1607a" />
          ) : isSad ? (
            <path d="M63 86 Q70 80 77 86" stroke="#8f4358" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          ) : isConfused ? (
            <path d="M65 84 Q68 82 71 84 Q74 86 76 83" stroke="#8f4358" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          ) : isHappy ? (
            <path d="M61 81 Q70 91 79 81 Z" fill="#d96b85" stroke="#8f4358" strokeWidth="1.5" strokeLinejoin="round" />
          ) : (
            <path d="M64 83 Q70 86 76 83" stroke="#8f4358" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          )}

          {/* Gentle sweat drop on sad/confused */}
          {(isSad || isConfused) && (
            <path d="M98 54 C94 60, 96 65, 99 65 C102 65, 103 60, 98 54 Z" fill="#8bc7e8" opacity="0.85" />
          )}
        </svg>
        <div className="anime-name-tag">Hana-sensei</div>
      </div>

      {/* Speech Bubble */}
      <div className="anime-speech-bubble">
        <div className="anime-speech-head">
          <span className="anime-status-pill">
            {isSpeaking ? 'Speaking…' : effectiveMood === 'thumbsup' || effectiveMood === 'happy' ? 'Cheering!' : effectiveMood === 'sad' ? 'Encouraging' : effectiveMood === 'celebrating' ? 'Celebrating!' : 'Tutor Mode'}
          </span>
          {jpBadge && (
            <span className="anime-jp-badge" lang="ja">
              {jpBadge}
            </span>
          )}
        </div>
        {message && <div className="anime-speech-text">{message}</div>}
        {subText && <div className="anime-speech-sub">{subText}</div>}

        {showControls && (
          <div className="anime-voice-bar">
            {onReplay && (
              <button type="button" className="anime-mini-btn" onClick={onReplay} title="Replay audio">
                <RotateCcw size={13} /> Replay
              </button>
            )}
            {onToggleMute && (
              <button
                type="button"
                className={`anime-mini-btn ${muted ? 'muted' : ''}`}
                onClick={onToggleMute}
                title={muted ? 'Unmute audio' : 'Mute audio'}
              >
                {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                {muted ? 'Muted' : 'Sound On'}
              </button>
            )}
            {onChangeRate && (
              <div className="anime-speed-group" title="Speech speed">
                <Gauge size={13} />
                {[
                  { label: '0.7×', val: 0.7 },
                  { label: '0.9×', val: 0.9 },
                  { label: '1.0×', val: 1.0 },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    className={`anime-speed-chip ${Math.abs(rate - opt.val) < 0.05 ? 'active' : ''}`}
                    onClick={() => onChangeRate(opt.val)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
