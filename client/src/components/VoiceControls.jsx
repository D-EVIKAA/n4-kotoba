import React from 'react';
import { Volume2, RotateCcw, Turtle, Gauge, AlertCircle } from 'lucide-react';
import { useSettings } from '../hooks/useSettings';

export default function VoiceControls({
  voice,
  text,
  compact = false,
  showReplay = true,
  showSpeedButtons = true,
  label = 'Play',
  onPlay,
}) {
  const { settings } = useSettings();
  const isSpeaking = voice.speakingText && voice.speakingText === text;
  const normalRate = settings.preferredSpeechRate || 1.0;

  const handleSpeak = (rate) => {
    const ok = voice.speak(text, { rate });
    if (ok && onPlay) onPlay();
  };

  if (compact) {
    return (
      <div className="voice-bar">
        <button
          type="button"
          className={`voice-chip ${isSpeaking ? 'speaking' : ''}`}
          onClick={() => handleSpeak(normalRate)}
          title="Play pronunciation (normal speed)"
        >
          <Volume2 size={14} />
          <span>{isSpeaking ? 'Playing' : label}</span>
        </button>
        <button
          type="button"
          className="voice-chip"
          onClick={() => handleSpeak(0.65)}
          title="Play slowly"
          style={{ padding: '5px 8px' }}
        >
          <Turtle size={14} />
        </button>
      </div>
    );
  }

  return (
    <div className="flex-col gap-2">
      <div className="voice-bar">
        <button
          type="button"
          className={`voice-chip ${isSpeaking ? 'speaking' : ''}`}
          onClick={() => handleSpeak(normalRate)}
        >
          <Volume2 size={15} />
          <span>{isSpeaking ? 'Speaking...' : label}</span>
        </button>

        {showReplay && (
          <button
            type="button"
            className="voice-chip"
            onClick={() => handleSpeak(normalRate)}
            title="Replay pronunciation"
          >
            <RotateCcw size={14} />
            <span>Replay</span>
          </button>
        )}

        {showSpeedButtons && (
          <>
            <button
              type="button"
              className="voice-chip"
              onClick={() => handleSpeak(0.65)}
              title="Slow speed (0.65x)"
            >
              <Turtle size={14} />
              <span>Slow</span>
            </button>
            <button
              type="button"
              className="voice-chip"
              onClick={() => handleSpeak(1.0)}
              title="Normal speed (1.0x)"
            >
              <Gauge size={14} />
              <span>Normal</span>
            </button>
          </>
        )}
      </div>

      {voice.error && (
        <div className="voice-notice" role="alert">
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{voice.error}</span>
        </div>
      )}
    </div>
  );
}
