import { useState, useEffect, useCallback, useRef } from 'react';

const getRecognitionCtor = () => {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
};

/**
 * Real browser SpeechRecognition hook (ja-JP / en-US).
 * Never fakes listening status: `isListening` strictly mirrors real onstart/onend events.
 */
export function useSpeechRecognition() {
  const isSupported = Boolean(getRecognitionCtor());
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [permissionState, setPermissionState] = useState('unknown'); // 'granted' | 'denied' | 'prompt' | 'unknown'
  const [error, setError] = useState('');
  const [blockedByBrowser, setBlockedByBrowser] = useState(false);
  const recognitionRef = useRef(null);
  const activeRunIdRef = useRef(0);

  // Check microphone permission state where supported (Chrome/Edge)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return;
    let mounted = true;
    navigator.permissions
      .query({ name: 'microphone' })
      .then((status) => {
        if (!mounted) return;
        setPermissionState(status.state);
        status.onchange = () => {
          if (mounted) {
            setPermissionState(status.state);
            if (status.state === 'granted') setBlockedByBrowser(false);
          }
        };
      })
      .catch(() => {
        // Permissions API unavailable for microphone on this browser
      });
    return () => {
      mounted = false;
    };
  }, []);

  const stopListening = useCallback(() => {
    activeRunIdRef.current += 1;
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.abort();
      } catch {
        // ignore abort errors
      }
    }
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  useEffect(() => stopListening, [stopListening]);

  const startListening = useCallback(
    ({ lang = 'ja-JP', onResult, onNoSpeech, onBlocked } = {}) => {
      setError('');
      setBlockedByBrowser(false);
      setInterimTranscript('');

      const Ctor = getRecognitionCtor();
      if (!Ctor) {
        setError('Speech recognition is not supported in this browser. Please type your answer below (Chrome or Edge recommended).');
        if (onBlocked) onBlocked('unsupported');
        return false;
      }

      // Stop any previous session first
      stopListening();
      const runId = activeRunIdRef.current;

      try {
        const rec = new Ctor();
        rec.lang = lang;
        rec.continuous = false;
        rec.interimResults = true;
        rec.maxAlternatives = 5;

        let receivedFinal = false;

        rec.onstart = () => {
          if (activeRunIdRef.current !== runId) return;
          setIsListening(true);
          setPermissionState('granted');
          setBlockedByBrowser(false);
        };

        rec.onresult = (event) => {
          if (activeRunIdRef.current !== runId) return;
          let interim = '';
          const finalAlts = [];

          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            if (result.isFinal) {
              for (let j = 0; j < result.length; j++) {
                const txt = result[j].transcript?.trim();
                if (txt) finalAlts.push(txt);
              }
            } else {
              interim += result[0]?.transcript || '';
            }
          }

          if (interim) setInterimTranscript(interim.trim());

          if (finalAlts.length > 0 && !receivedFinal) {
            receivedFinal = true;
            setInterimTranscript(finalAlts[0]);
            if (onResult) onResult(finalAlts);
          }
        };

        rec.onerror = (event) => {
          if (activeRunIdRef.current !== runId) return;
          const code = event.error;
          setIsListening(false);

          if (code === 'not-allowed' || code === 'service-not-allowed') {
            setPermissionState('denied');
            setBlockedByBrowser(true);
            setError('Microphone permission is blocked. Tap the microphone button or allow microphone access in your browser address bar.');
            if (onBlocked) onBlocked('permission');
          } else if (code === 'no-speech') {
            setError('I didn’t hear anything — tap the microphone button or speak a little louder.');
            if (onNoSpeech) onNoSpeech();
          } else if (code === 'audio-capture') {
            setError('No microphone detected. Please check your mic or type your answer below.');
            if (onBlocked) onBlocked('no-mic');
          } else if (code !== 'aborted') {
            setError(`Voice recognition paused (${code}). You can tap the mic to try again or type your answer.`);
            if (onBlocked) onBlocked(code);
          }
        };

        rec.onend = () => {
          if (activeRunIdRef.current !== runId) return;
          setIsListening(false);
          recognitionRef.current = null;
        };

        recognitionRef.current = rec;
        rec.start();
        return true;
      } catch (err) {
        setIsListening(false);
        setBlockedByBrowser(true);
        setError('Browser paused automatic listening. Tap "Tap to Speak" to activate your microphone.');
        if (onBlocked) onBlocked('exception');
        return false;
      }
    },
    [stopListening]
  );

  return {
    isSupported,
    isListening,
    interimTranscript,
    permissionState,
    blockedByBrowser,
    error,
    clearError: () => setError(''),
    startListening,
    stopListening,
  };
}
