import { useCallback, useEffect, useRef, useState } from 'react';

const MUTE_KEY = 'n4_kotoba_kanji_muted';
const RATE_KEY = 'n4_kotoba_kanji_rate';

const PREFERRED_JA = ['nanami', 'kyoko', 'haruka', 'ayumi', 'google 日本語', 'google japanese', 'natural', 'neural'];
const PREFERRED_EN = ['aria', 'jenny', 'samantha', 'google us english', 'google uk english', 'natural', 'neural'];

function pickVoice(voices, langPrefix, preferredKeywords) {
  const candidates = voices.filter((v) => (v.lang || '').toLowerCase().startsWith(langPrefix));
  if (candidates.length === 0) return null;
  const scored = candidates
    .map((v) => {
      const name = (v.name || '').toLowerCase();
      const lang = (v.lang || '').toLowerCase();
      let score = lang === `${langPrefix}-jp` || lang === `${langPrefix}-us` || lang === `${langPrefix}-gb` ? 40 : 20;
      preferredKeywords.forEach((kw, idx) => {
        if (name.includes(kw)) score += 20 - idx;
      });
      if (v.localService) score += 2;
      return { v, score };
    })
    .sort((a, b) => b.score - a.score);
  return scored[0].v;
}

/**
 * Dual-language sequential speech engine (Japanese ja-JP + English en-*) for Kanji Studio.
 * Prevents overlapping voices, supports Mute/Unmute, Speed control, and Replay.
 */
export function useKanjiVoice() {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [voices, setVoices] = useState([]);
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [rate, setRateState] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(RATE_KEY));
      return saved >= 0.6 && saved <= 1.3 ? saved : 0.9;
    } catch {
      return 0.9;
    }
  });
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingLang, setSpeakingLang] = useState(null); // 'ja' | 'en' | null
  const [error, setError] = useState('');

  const tokenRef = useRef(0);
  const lastSeqRef = useRef([]);

  const loadVoices = useCallback(() => {
    if (!supported) return;
    setVoices(window.speechSynthesis.getVoices() || []);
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

  const setRate = useCallback((nextRate) => {
    const val = Math.min(1.25, Math.max(0.6, Number(nextRate) || 0.9));
    setRateState(val);
    try {
      localStorage.setItem(RATE_KEY, String(val));
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MUTE_KEY, String(next));
      } catch {
        // ignore
      }
      if (next && supported) {
        tokenRef.current += 1;
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
        setSpeakingLang(null);
      }
      return next;
    });
  }, [supported]);

  const stop = useCallback(() => {
    tokenRef.current += 1;
    if (supported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setSpeakingLang(null);
  }, [supported]);

  const speakUtterance = useCallback(
    (text, lang, customRate, myToken) =>
      new Promise((resolve) => {
        const clean = String(text || '').trim();
        if (!clean || myToken !== tokenRef.current) return resolve();

        const utter = new SpeechSynthesisUtterance(clean);
        const jaVoice = pickVoice(voices, 'ja', PREFERRED_JA);
        const enVoice = pickVoice(voices, 'en', PREFERRED_EN);

        if (lang === 'ja') {
          if (jaVoice) utter.voice = jaVoice;
          utter.lang = jaVoice?.lang || 'ja-JP';
          if (!jaVoice) {
            setError('Japanese (ja-JP) voice pack is not installed on this device. Install it in system language settings for clearest audio.');
          }
          utter.pitch = 1.05;
        } else {
          if (enVoice) utter.voice = enVoice;
          utter.lang = enVoice?.lang || 'en-US';
          utter.pitch = 1.08;
        }

        const effectiveRate = customRate !== undefined ? customRate : lang === 'ja' ? rate : Math.min(1.05, rate + 0.05);
        utter.rate = Math.min(1.4, Math.max(0.55, effectiveRate));

        setIsSpeaking(true);
        setSpeakingLang(lang);

        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          resolve();
        };

        utter.onend = done;
        utter.onerror = done;

        // Safety timeout for mobile browsers that occasionally miss onend
        const maxMs = Math.max(2400, clean.length * 260);
        const guard = setTimeout(done, maxMs);
        utter.onend = () => {
          clearTimeout(guard);
          done();
        };
        utter.onerror = () => {
          clearTimeout(guard);
          done();
        };

        try {
          window.speechSynthesis.speak(utter);
        } catch {
          clearTimeout(guard);
          done();
        }
      }),
    [voices, rate]
  );

  /**
   * Speak an ordered sequence of segments: [{ lang: 'en'|'ja', text: '...', rate?: number }]
   * Cancels any previous speech so audio NEVER overlaps.
   */
  const speakSequence = useCallback(
    async (segments = [], { force = false } = {}) => {
      const valid = (segments || []).filter((s) => s && String(s.text || '').trim().length > 0);
      if (valid.length === 0) return;

      lastSeqRef.current = valid;
      setError('');

      if (!supported) {
        setError('Your browser does not support SpeechSynthesis audio.');
        return;
      }
      if (muted && !force) return;

      const myToken = ++tokenRef.current;
      window.speechSynthesis.cancel();

      // Tiny delay after cancel prevents Android Chrome dropping the next utterance
      await new Promise((r) => setTimeout(r, 60));

      for (const seg of valid) {
        if (myToken !== tokenRef.current) break;
        await speakUtterance(seg.text, seg.lang || 'ja', seg.rate, myToken);
        if (myToken !== tokenRef.current) break;
        await new Promise((r) => setTimeout(r, 110));
      }

      if (myToken === tokenRef.current) {
        setIsSpeaking(false);
        setSpeakingLang(null);
      }
    },
    [supported, muted, speakUtterance]
  );

  const speakJa = useCallback(
    (text, customRate, { force = true } = {}) => speakSequence([{ lang: 'ja', text, rate: customRate }], { force }),
    [speakSequence]
  );

  const speakEn = useCallback(
    (text, customRate, { force = false } = {}) => speakSequence([{ lang: 'en', text, rate: customRate }], { force }),
    [speakSequence]
  );

  const replayLast = useCallback(() => {
    if (lastSeqRef.current.length > 0) {
      return speakSequence(lastSeqRef.current, { force: true });
    }
    return undefined;
  }, [speakSequence]);

  useEffect(() => stop, [stop]);

  const hasJaVoice = voices.some((v) => (v.lang || '').toLowerCase().startsWith('ja'));

  return {
    supported,
    hasJaVoice,
    muted,
    toggleMute,
    rate,
    setRate,
    isSpeaking,
    speakingLang,
    error,
    clearError: () => setError(''),
    speakSequence,
    speakJa,
    speakEn,
    replayLast,
    stop,
  };
}
