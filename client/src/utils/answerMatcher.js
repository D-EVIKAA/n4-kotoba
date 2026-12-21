/**
 * Answer matching utilities for Beginner 100% HIRAGANA + ENGLISH Speaking Tutor.
 * Never displays Kanji — uses silent matchTokens internally only when Chrome/Edge
 * SpeechRecognition transcribes spoken Japanese as Kanji (e.g. "水" when user says "みず").
 */

const KATAKANA_REGEX = /[\u30A1-\u30F6]/g;

export function katakanaToHiragana(str) {
  if (!str) return '';
  return String(str).replace(KATAKANA_REGEX, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

export function normalizeJapanese(str) {
  return katakanaToHiragana(String(str || ''))
    .replace(/\[([^\]]*)\]/g, '$1')
    .replace(/[～〜~－—\-。、,.!！?？「」『』（）()\[\]\s・\/]/g, '')
    .toLowerCase()
    .trim();
}

function collapseLongVowels(str) {
  // Flexible vowel equivalence for natural speech recognition slips
  return str
    .replace(/ー/g, '')
    .replace(/おう/g, 'お')
    .replace(/おお/g, 'お')
    .replace(/えい/g, 'え')
    .replace(/ええ/g, 'え')
    .replace(/うう/g, 'う')
    .replace(/ああ/g, 'あ')
    .replace(/いい/g, 'い');
}

function stripPoliteTail(str) {
  return str
    .replace(/(です|でした|ます|ました|ましょう)$/g, '')
    .trim();
}

export function normalizeEnglish(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[.,!?;:'"’~～\-—\/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripEnglishStopPrefix(str) {
  return str
    .replace(/^(it is|it's|that is|means|to be|to|a|an|the|be)\s+/i, '')
    .trim();
}

export function levenshtein(a, b) {
  const s = String(a || '');
  const t = String(b || '');
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;

  const matrix = Array.from({ length: s.length + 1 }, () => new Array(t.length + 1).fill(0));
  for (let i = 0; i <= s.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= t.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[s.length][t.length];
}

function similarity(a, b) {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshtein(a, b) / maxLen;
}

/**
 * Evaluates a spoken or typed Japanese answer against a question.
 * Accepts an array of STT alternatives (e.g. from Web Speech API maxAlternatives).
 */
export function evaluateJapaneseAnswer(candidates, question) {
  const list = (Array.isArray(candidates) ? candidates : [candidates])
    .map((c) => String(c || '').trim())
    .filter(Boolean);

  if (list.length === 0) return { isCorrect: false, matchedText: '' };

  const expectedList = [
    ...(question.matchTokens?.jpTokens || []),
    question.expectedAnswer || '',
    question.speakText || '',
    question.reveal?.hiragana || '',
  ]
    .map(normalizeJapanese)
    .filter(Boolean);

  const uniqueExpected = Array.from(new Set(expectedList));

  for (const raw of list) {
    const norm = normalizeJapanese(raw);
    if (!norm) continue;
    const normNoO = norm.replace(/^[おご]/, '');
    const normCollapsed = collapseLongVowels(norm);
    const normStem = stripPoliteTail(norm);

    for (const exp of uniqueExpected) {
      if (norm === exp) return { isCorrect: true, matchedText: raw };
      if (norm.includes(exp) && exp.length >= 2) return { isCorrect: true, matchedText: raw };

      const expNoO = exp.replace(/^[おご]/, '');
      if (normNoO && expNoO && normNoO === expNoO) return { isCorrect: true, matchedText: raw };

      const expCollapsed = collapseLongVowels(exp);
      if (normCollapsed && expCollapsed && normCollapsed === expCollapsed) {
        return { isCorrect: true, matchedText: raw };
      }

      const expStem = stripPoliteTail(exp);
      if (normStem && expStem && expStem.length >= 2 && normStem === expStem) {
        return { isCorrect: true, matchedText: raw };
      }

      // Gentle fuzzy matching for small SpeechRecognition slips on longer Japanese words
      if (exp.length >= 3 && similarity(normCollapsed, expCollapsed) >= 0.72) {
        return { isCorrect: true, matchedText: raw };
      }
      if (exp.length === 2 && levenshtein(norm, exp) <= 1 && raw.length <= 4 && /[\u3040-\u309F]/.test(norm)) {
        // Avoid false positives on totally unrelated 2-kana words, require at least 1 matching char
        if (norm[0] === exp[0] || norm[1] === exp[1]) {
          return { isCorrect: true, matchedText: raw };
        }
      }
    }
  }

  return { isCorrect: false, matchedText: list[0] };
}

/**
 * Evaluates a spoken or typed English answer against a question.
 */
export function evaluateEnglishAnswer(candidates, question) {
  const list = (Array.isArray(candidates) ? candidates : [candidates])
    .map((c) => String(c || '').trim())
    .filter(Boolean);

  if (list.length === 0) return { isCorrect: false, matchedText: '' };

  const rawExpected = [
    ...(question.matchTokens?.enTokens || []),
    ...(String(question.expectedAnswer || '').split(/[,;/]/)),
  ]
    .map((e) => normalizeEnglish(e))
    .filter(Boolean);

  const uniqueExpected = Array.from(new Set(rawExpected));

  for (const raw of list) {
    const norm = normalizeEnglish(raw);
    const stripped = stripEnglishStopPrefix(norm);
    if (!norm) continue;

    for (const exp of uniqueExpected) {
      const expStripped = stripEnglishStopPrefix(exp);
      if (!expStripped) continue;

      if (norm === exp || stripped === expStripped || norm === expStripped) {
        return { isCorrect: true, matchedText: raw };
      }

      // Accept when learner's spoken sentence contains the expected meaning cleanly
      if (expStripped.length >= 3 && (` ${stripped} `.includes(` ${expStripped} `) || ` ${expStripped} `.includes(` ${stripped} `))) {
        return { isCorrect: true, matchedText: raw };
      }

      // Word overlap check for multi-word meanings (e.g., "be in time" vs "in time")
      const expWords = expStripped.split(' ').filter((w) => w.length >= 2 && !['to', 'be', 'in', 'of', 'on', 'at', 'for', 'the', 'or', 'and', 'with', 'someone', 'something'].includes(w));
      const userWords = stripped.split(' ').filter(Boolean);
      if (expWords.length > 0 && userWords.length > 0) {
        const hits = expWords.filter((ew) => userWords.some((uw) => uw === ew || (ew.length >= 4 && similarity(uw, ew) >= 0.8)));
        if (hits.length === expWords.length) {
          return { isCorrect: true, matchedText: raw };
        }
        if (expWords.length >= 2 && hits.length >= Math.ceil(expWords.length * 0.6)) {
          return { isCorrect: true, matchedText: raw };
        }
      }

      // Fuzzy match for slight English speech recognition typos
      if (expStripped.length >= 4 && similarity(stripped, expStripped) >= 0.78) {
        return { isCorrect: true, matchedText: raw };
      }
    }
  }

  return { isCorrect: false, matchedText: list[0] };
}

export function evaluateSpokenAnswer(candidates, question) {
  if (question.expectedLang === 'ja-JP' || question.direction === 'en_to_jp') {
    return evaluateJapaneseAnswer(candidates, question);
  }
  return evaluateEnglishAnswer(candidates, question);
}
