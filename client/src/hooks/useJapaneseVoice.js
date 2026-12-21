import { useState, useEffect, useCallback, useRef } from 'react';
import { useSettings } from './useSettings';

const PREFERRED_VOICE_KEYWORDS = [
  'nanami',
  'kyoko',
  'haruka',
  'ayumi',
  'ichiro',
  'google 日本語',
  'google japanese',
  'natural',
  'neural',
  'online',
];

function scoreJapaneseVoice(voice) {
  const lang = (voice.lang || '').toLowerCase();
  const name = (voice.name || '').toLowerCase();
  let score = 0;
  if (lang === 'ja-jp') score += 50;
  else if (lang.startsWith('ja')) score += 30;
  else return -1;

  for (let i = 0; i < PREFERRED_VOICE_KEYWORDS.length; i++) {
    if (name.includes(PREFERRED_VOICE_KEYWORDS[i])) {
      score += 20 - i;
    }
  }
  if (voice.localService) score += 2;
  return score;
}

export function useJapaneseVoice() {
  const { settings } = useSettings();
  const [voices, setVoices] = useState([]);
  const [supported, setSupported] = useState(
    typeof window !== 'undefined' && 'speechSynthesis' in window
  );
  const [speakingText, setSpeakingText] = useState('');
  const [error, setError] = useState('');
  const lastTextRef = useRef('');

  const loadVoices = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSupported(false);
      return;
    }
    const all = window.speechSynthesis.getVoices() || [];
    const jp = all
      .filter((v) => scoreJapaneseVoice(v) >= 0)
      .sort((a, b) => scoreJapaneseVoice(b) - scoreJapaneseVoice(a));
    setVoices(jp);
  }, []);

  useEffect(() => {
    if (!supported) return undefined;
    loadVoices();
    const synth = window.speechSynthesis;
    if (synth.addEventListener) {
      synth.addEventListener('voiceschanged', loadVoices);
      return () => synth.removeEventListener('voiceschanged', loadVoices);
    }
    synth.onvoiceschanged = loadVoices;
    return () => {
      if (synth.onvoiceschanged === loadVoices) synth.onvoiceschanged = null;
    };
  }, [supported, loadVoices]);

  const getSelectedVoice = useCallback(() => {
    if (voices.length === 0) return null;
    if (settings.preferredVoiceName) {
      const match = voices.find((v) => v.name === settings.preferredVoiceName);
      if (match) return match;
    }
    return voices[0];
  }, [voices, settings.preferredVoiceName]);

  const stop = useCallback(() => {
    if (supported) {
      window.speechSynthesis.cancel();
    }
    setSpeakingText('');
  }, [supported]);

  const speak = useCallback(
    (text, { rate, ignoreSoundSetting = false } = {}) => {
      const clean = String(text || '').trim();
      if (!clean) return false;
      setError('');

      if (!supported) {
        setError('Your browser does not support the SpeechSynthesis API.');
        return false;
      }

      if (!settings.soundEnabled && !ignoreSoundSetting) {
        setError('Sound is currently turned off in Settings.');
        return false;
      }

      const selectedVoice = getSelectedVoice();
      if (!selectedVoice) {
        setError(
          'No Japanese (ja-JP) voice was found on this device. Install the Japanese Speech pack in Windows Settings → Time & language → Language & region, or try Microsoft Edge / Google Chrome.'
        );
        return false;
      }

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(clean);
        utterance.voice = selectedVoice;
        utterance.lang = selectedVoice.lang || 'ja-JP';
        const effectiveRate = rate !== undefined ? rate : settings.preferredSpeechRate || 1.0;
        utterance.rate = Math.min(1.5, Math.max(0.5, Number(effectiveRate) || 1.0));
        utterance.pitch = 1.0;

        lastTextRef.current = clean;
        setSpeakingText(clean);

        utterance.onend = () => setSpeakingText('');
        utterance.onerror = () => {
          setSpeakingText('');
        };

        window.speechSynthesis.speak(utterance);
        return true;
      } catch (err) {
        setSpeakingText('');
        setError(err.message || 'Unable to play pronunciation.');
        return false;
      }
    },
    [supported, settings.soundEnabled, settings.preferredSpeechRate, getSelectedVoice]
  );

  const replay = useCallback(
    (rate) => {
      if (lastTextRef.current) {
        return speak(lastTextRef.current, { rate });
      }
      return false;
    },
    [speak]
  );

  return {
    supported,
    voices,
    hasJapaneseVoice: voices.length > 0,
    selectedVoice: getSelectedVoice(),
    speakingText,
    error,
    clearError: () => setError(''),
    speak,
    replay,
    stop,
    reloadVoices: loadVoices,
  };
}
