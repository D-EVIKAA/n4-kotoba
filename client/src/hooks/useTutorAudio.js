import { useState, useEffect, useCallback, useRef } from 'react';
import { useSettings } from './useSettings';

const PREFERRED_JP_KEYWORDS = ['nanami', 'kyoko', 'haruka', 'ayumi', 'ichiro', 'google 日本語', 'google japanese', 'natural', 'neural', 'online'];
const PREFERRED_EN_KEYWORDS = ['aria', 'jenny', 'zira', 'samantha', 'google us english', 'natural', 'neural', 'english'];

function scoreVoice(voice, targetPrefix, keywords) {
  const lang = (voice.lang || '').toLowerCase();
  const name = (voice.name || '').toLowerCase();
  let score = 0;

  if (targetPrefix === 'ja') {
    if (lang === 'ja-jp') score += 50;
    else if (lang.startsWith('ja')) score += 30;
    else return -1;
  } else {
    if (lang === 'en-us') score += 50;
    else if (lang === 'en-gb') score += 45;
    else if (lang.startsWith('en')) score += 30;
    else return -1;
  }

  for (let i = 0; i < keywords.length; i++) {
    if (name.includes(keywords[i])) score += 20 - i;
  }
  if (voice.localService) score += 2;
  return score;
}

/**
 * Sequential, overlap-free dual-language (ja-JP + en-US) SpeechSynthesis Tutor Audio Hook.
 * Guarantees two audio utterances never overlap and always resolves cleanly before mic listening begins.
 */
export function useTutorAudio() {
  const { settings } = useSettings();
  const [jpVoices, setJpVoices] = useState([]);
  const [enVoices, setEnVoices] = useState([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingLang, setSpeakingLang] = useState('');
  const [error, setError] = useState('');
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const sequenceIdRef = useRef(0);
  const lastSequenceRef = useRef([]);

  const loadVoices = useCallback(() => {
    if (!supported) return;
    const all = window.speechSynthesis.getVoices() || [];
    const jp = all
      .filter((v) => scoreVoice(v, 'ja', PREFERRED_JP_KEYWORDS) >= 0)
      .sort((a, b) => scoreVoice(b, 'ja', PREFERRED_JP_KEYWORDS) - scoreVoice(a, 'ja', PREFERRED_JP_KEYWORDS));
    const en = all
      .filter((v) => scoreVoice(v, 'en', PREFERRED_EN_KEYWORDS) >= 0)
      .sort((a, b) => scoreVoice(b, 'en', PREFERRED_EN_KEYWORDS) - scoreVoice(a, 'en', PREFERRED_EN_KEYWORDS));
    setJpVoices(jp);
    setEnVoices(en);
  }, [supported]);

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

  const getJpVoice = useCallback(() => {
    if (jpVoices.length === 0) return null;
    if (settings.preferredVoiceName) {
      const m = jpVoices.find((v) => v.name === settings.preferredVoiceName);
      if (m) return m;
    }
    return jpVoices[0];
  }, [jpVoices, settings.preferredVoiceName]);

  const getEnVoice = useCallback(() => {
    return enVoices[0] || null;
  }, [enVoices]);

  const stop = useCallback(() => {
    sequenceIdRef.current += 1;
    if (supported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore cancel issues
      }
    }
    setIsSpeaking(false);
    setSpeakingLang('');
  }, [supported]);

  const speakSingle = useCallback(
    (text, lang = 'ja-JP', rate, seqId) => {
      return new Promise((resolve) => {
        if (sequenceIdRef.current !== seqId) return resolve(false);
        const clean = String(text || '')
          .replace(/\[([^\]]*)\]/g, '$1')
          .replace(/[～〜~]/g, '')
          .trim();
        if (!clean || !supported) return resolve(false);

        const isJa = lang.toLowerCase().startsWith('ja');
        const voice = isJa ? getJpVoice() : getEnVoice();

        // If Japanese voice is missing, report gently but don't hang sequence
        if (isJa && !voice) {
          setError(
            'No Japanese (ja-JP) voice was found. Install Japanese Speech in Windows Settings → Time & language → Language & region, or use Microsoft Edge.'
          );
          return resolve(false);
        }

        const utterance = new SpeechSynthesisUtterance(clean);
        if (voice) utterance.voice = voice;
        utterance.lang = voice?.lang || lang;

        // Beginner-friendly default speed
        const defaultJaRate = Math.min(0.95, settings.preferredSpeechRate || 0.88);
        const defaultEnRate = 0.98;
        const effectiveRate = rate !== undefined ? rate : isJa ? defaultJaRate : defaultEnRate;
        utterance.rate = Math.min(1.5, Math.max(0.5, Number(effectiveRate) || 0.9));
        utterance.pitch = 1.0;

        setIsSpeaking(true);
        setSpeakingLang(isJa ? 'ja' : 'en');

        let settled = false;
        const finish = (ok) => {
          if (settled) return;
          settled = true;
          clearTimeout(safetyTimer);
          resolve(ok);
        };

        // Safety timer so a stalled SpeechSynthesis event never freezes the auto-tutor flow
        const safetyMs = Math.max(2500, Math.min(12000, clean.length * 260 + 2000));
        const safetyTimer = setTimeout(() => finish(true), safetyMs);

        utterance.onend = () => finish(true);
        utterance.onerror = () => finish(false);

        try {
          window.speechSynthesis.speak(utterance);
        } catch {
          finish(false);
        }
      });
    },
    [supported, getJpVoice, getEnVoice, settings.preferredSpeechRate]
  );

  /**
   * Plays an ordered list of `{ text, lang, rate? }` segments sequentially with zero overlap.
   * Returns a Promise that resolves ONLY after the final segment finishes speaking.
   */
  const speakSequence = useCallback(
    async (segments, { saveAsLast = true, overrideRate, ignoreSoundSetting = false } = {}) => {
      if (!supported) {
        setError('Your browser does not support SpeechSynthesis.');
        return false;
      }
      if (!settings.soundEnabled && !ignoreSoundSetting) {
        return false;
      }
      const valid = (segments || []).filter((s) => s && String(s.text || '').trim());
      if (valid.length === 0) return false;

      if (saveAsLast) lastSequenceRef.current = valid;

      // Cancel any prior audio cleanly before starting the new sequence
      stop();
      const seqId = sequenceIdRef.current;
      setError('');

      // Small pause after cancel so Chrome/Edge SpeechSynthesis resets reliably
      await new Promise((r) => setTimeout(r, 80));
      if (sequenceIdRef.current !== seqId) return false;

      for (let i = 0; i < valid.length; i++) {
        if (sequenceIdRef.current !== seqId) return false;
        const seg = valid[i];
        await speakSingle(
          seg.text,
          seg.lang || 'ja-JP',
          overrideRate !== undefined ? overrideRate : seg.rate,
          seqId
        );
        if (i < valid.length - 1 && sequenceIdRef.current === seqId) {
          await new Promise((r) => setTimeout(r, 140));
        }
      }

      if (sequenceIdRef.current === seqId) {
        setIsSpeaking(false);
        setSpeakingLang('');
      }
      return true;
    },
    [supported, settings.soundEnabled, stop, speakSingle]
  );

  const speakJapanese = useCallback(
    (text, rate, opts = {}) =>
      speakSequence([{ text, lang: 'ja-JP', rate }], { saveAsLast: opts.saveAsLast ?? false, ...opts }),
    [speakSequence]
  );

  const speakEnglish = useCallback(
    (text, rate, opts = {}) =>
      speakSequence([{ text, lang: 'en-US', rate }], { saveAsLast: opts.saveAsLast ?? false, ...opts }),
    [speakSequence]
  );

  const replayLast = useCallback(
    (overrideRate) => {
      if (lastSequenceRef.current.length === 0) return Promise.resolve(false);
      return speakSequence(lastSequenceRef.current, { saveAsLast: false, overrideRate });
    },
    [speakSequence]
  );

  return {
    supported,
    hasJapaneseVoice: jpVoices.length > 0,
    hasEnglishVoice: enVoices.length > 0,
    jpVoices,
    enVoices,
    isSpeaking,
    speakingLang,
    error,
    clearError: () => setError(''),
    speakSequence,
    speakJapanese,
    speakEnglish,
    replayLast,
    stop,
    reloadVoices: loadVoices,
  };
}
