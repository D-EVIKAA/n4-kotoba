const KANJI_REGEX = /[\u4E00-\u9FAF\u3400-\u4DBF\uF900-\uFAFF]/;
const KATAKANA_REGEX = /[\u30A1-\u30F6]/g;

/**
 * Converts Katakana characters (ァ-ヶ) to Hiragana (ぁ-ゖ).
 * Preserves long vowel mark ー, punctuation, spaces, and English text.
 */
function katakanaToHiragana(str) {
  if (!str) return '';
  return String(str).replace(KATAKANA_REGEX, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

/**
 * Returns true if the text contains NO Kanji and NO Katakana characters.
 */
function isHiraganaOnly(str) {
  if (!str) return true;
  const s = String(str);
  return !KANJI_REGEX.test(s) && !/[\u30A1-\u30F6]/.test(s);
}

/**
 * Produces a clean, beginner-friendly Hiragana reading from a vocabulary record.
 * Never returns Kanji or Katakana.
 */
function toDisplayHiragana(vocabOrText) {
  let raw = '';
  if (typeof vocabOrText === 'string') {
    raw = vocabOrText;
  } else if (vocabOrText && typeof vocabOrText === 'object') {
    raw = vocabOrText.reading || vocabOrText.word || '';
  }

  // Convert katakana → hiragana
  let out = katakanaToHiragana(raw).trim();
  // Remove any stray kanji if ever present inside a reading
  out = out.replace(/[\u4E00-\u9FAF\u3400-\u4DBF\uF900-\uFAFF]/g, '');
  // Clean stray ASCII parenthetical notes inside reading if any
  out = out.replace(/\s+/g, ' ').trim();
  // Tidy full-width brackets like [お] → お (keeps pronunciation smooth)
  return out;
}

/**
 * Produces a clean text for SpeechSynthesis (removes placeholder symbols like ～, -, brackets).
 */
function toSpeakableHiragana(text) {
  return toDisplayHiragana(text)
    .replace(/\[([^\]]*)\]/g, '$1')
    .replace(/[～〜~－—\-]/g, '')
    .replace(/[（）()]/g, '')
    .replace(/[・\/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds a clean, beginner-friendly, 100% Hiragana lesson description (removes any Kanji).
 */
function cleanLessonDescription(desc) {
  if (!desc) return '';
  let text = String(desc);
  // Replace known kanji grammar references from our lesson descriptions
  const knownMap = {
    '見えます': 'みえます',
    '聞こえます': 'きこえます',
    '尊敬語': 'そんけいご',
    '謙譲語': 'けんじょうご',
    '途中': 'とちゅう',
    '場合': 'ばあい',
    '声': 'こえ',
    '音': 'おと',
    '味': 'あじ',
  };
  for (const [k, v] of Object.entries(knownMap)) {
    text = text.split(k).join(v);
  }
  text = katakanaToHiragana(text);
  // Remove any remaining kanji safely
  text = text.replace(/[\u4E00-\u9FAF\u3400-\u4DBF\uF900-\uFAFF]/g, '');
  return text.replace(/\(\s*,\s*/g, '(').replace(/\s+/g, ' ').trim();
}

/**
 * Detects simple part-of-speech cues for beginner-friendly English explanations
 * and natural 100% Hiragana example sentences.
 */
function classifyWord(hiragana, english) {
  const clean = hiragana.replace(/\[[^\]]*\]/g, '').trim();
  const en = (english || '').trim().toLowerCase();

  if (/[。！!？?]$/.test(clean)) return 'phrase';
  if (clean.startsWith('～') || clean.startsWith('－') || clean.startsWith('~') || clean.startsWith('-')) {
    return 'affix';
  }
  if (clean.endsWith('～') || clean.endsWith('~')) return 'prefix';
  if (clean.includes('[な]') || en.includes('(adj') || en.includes('reluctant') || en.includes('worried')) {
    return 'na_adj';
  }
  if (
    clean.endsWith('ます') ||
    clean.endsWith('ません') ||
    clean.endsWith('ています')
  ) {
    return 'verb';
  }
  if (clean.endsWith('い') && clean.length >= 2 && !en.includes('festival') && !en.includes('person') && !en.includes('place') && !en.includes('week') && !en.includes('room') && !en.includes('day') && !en.includes('greeting') && !en.includes('smell') && !en.includes('school') && !en.includes('prize') && !en.includes('wedding') && !en.includes('gift') && !en.includes('meet')) {
    if (/^(feel|be |big|small|good|bad|hard|soft|cold|hot|sad|happy|glad|scary|noisy|bitter|strict|terrible|thick|thin|strong|weak|light|dark|cute|lovely|rare|beautiful|strange|boring|tasty|kind|gentle|detailed|correct|round|embarrassed|dirty|quick|busy)/.test(en)) {
      return 'i_adj';
    }
  }
  return 'noun';
}

/**
 * Generates a simple, accurate, beginner-friendly English explanation.
 * Strictly avoids Kanji and Katakana.
 */
function buildSimpleExplanation(vocab) {
  const h = toDisplayHiragana(vocab.reading || vocab.word);
  const en = String(vocab.english || '').trim();
  const pos = classifyWord(h, en);

  if (pos === 'phrase') {
    return `This is a polite everyday Japanese phrase meaning "${en}". Listen to the rhythm and try saying it out loud.`;
  }
  if (pos === 'verb') {
    if (/respectful|honorific/i.test(en)) {
      return `This is a polite, respectful verb (for someone you respect). It means "${en}".`;
    }
    if (/humble/i.test(en)) {
      return `This is a humble polite verb used for your own actions. It means "${en}".`;
    }
    return `This is an action word (verb) in polite "-masu" form. It means "${en}".`;
  }
  if (pos === 'na_adj') {
    return `This is a describing word (adjective) meaning "${en}". Add "desu" at the end to make a polite sentence.`;
  }
  if (pos === 'i_adj') {
    return `This is an "-i" describing word (adjective) meaning "${en}". You can say "${h} です" to describe something politely.`;
  }
  if (pos === 'affix' || pos === 'prefix') {
    return `This is a helpful Japanese word pattern meaning "${en}". It attaches to another word to add meaning.`;
  }
  if (/counter/i.test(en)) {
    return `This is a counting word used with numbers: "${en}".`;
  }
  return `This is a vocabulary word meaning "${en}". Say "${h}" a few times to help remember it!`;
}

/**
 * Generates a clean, natural, 100% HIRAGANA example sentence and simple English translation.
 * Uses the original exampleSentence ONLY if it contains no Kanji (converting Katakana → Hiragana).
 * Otherwise builds a clean, grammatically accurate beginner Hiragana sentence with zero Kanji.
 */
function buildHiraganaExample(vocab) {
  const rawSentence = String(vocab.exampleSentence || '').trim();
  const rawTranslation = String(vocab.exampleTranslation || '').trim();

  // If the stored exampleSentence already has zero kanji, convert any katakana → hiragana and use it!
  if (rawSentence && !KANJI_REGEX.test(rawSentence)) {
    const pure = katakanaToHiragana(rawSentence);
    if (isHiraganaOnly(pure)) {
      return {
        hiraganaExample: pure,
        exampleTranslation: rawTranslation,
      };
    }
  }

  const h = toSpeakableHiragana(vocab.reading || vocab.word);
  const baseMeaning = String(vocab.english || '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\([^)]*\)/g, '')
    .split(',')[0]
    .trim();
  const pos = classifyWord(toDisplayHiragana(vocab.reading || vocab.word), vocab.english);

  if (pos === 'phrase') {
    return {
      hiraganaExample: `${h}`,
      exampleTranslation: rawTranslation || vocab.english,
    };
  }

  if (pos === 'verb') {
    if (h.endsWith('ません')) {
      return {
        hiraganaExample: `きょうは ${h}。`,
        exampleTranslation: `Today: ${baseMeaning}.`,
      };
    }
    return {
      hiraganaExample: `よく 「${h}」 を つかいます。`,
      exampleTranslation: `I often use "${h}" (${baseMeaning}).`,
    };
  }

  if (pos === 'na_adj') {
    const stem = h.replace(/\[?な\]?$/g, '').trim();
    return {
      hiraganaExample: `とても ${stem} です。`,
      exampleTranslation: `It is very ${baseMeaning || 'that way'}.`,
    };
  }

  if (pos === 'i_adj') {
    return {
      hiraganaExample: `これは とても ${h} です。`,
      exampleTranslation: `This is very ${baseMeaning || 'like that'}.`,
    };
  }

  if (pos === 'affix' || pos === 'prefix') {
    const cleanPattern = toDisplayHiragana(vocab.reading || vocab.word);
    return {
      hiraganaExample: `「${cleanPattern}」 という ことばを おぼえましょう。`,
      exampleTranslation: `Let's remember the expression "${cleanPattern}" (${baseMeaning}).`,
    };
  }

  // Noun default: natural, gentle, 100% Hiragana beginner sentence
  return {
    hiraganaExample: `にほんごで 「${h}」 と いいます。`,
    exampleTranslation: `In Japanese, "${baseMeaning || vocab.english}" is called "${h}".`,
  };
}

/**
 * Strips brackets, punctuation, kanji, and builds clean accepted match tokens
 * used ONLY silently by the speech recognizer evaluator (never shown to learner!).
 */
function buildSilentMatchMeta(vocab) {
  const displayHiragana = toDisplayHiragana(vocab.reading || vocab.word);
  const speakable = toSpeakableHiragana(displayHiragana);

  const jpTokens = new Set();
  const addJp = (t) => {
    if (!t) return;
    const clean = String(t)
      .replace(/\[([^\]]*)\]/g, '$1')
      .replace(/[～〜~－—\-。、,.!！?？「」『』（）()\[\]\s]/g, '')
      .trim();
    if (clean) jpTokens.add(clean);
    const hira = katakanaToHiragana(clean);
    if (hira) jpTokens.add(hira);
    // Also accept version without optional prefix/bracket content
    const stripped = String(t)
      .replace(/\[[^\]]*\]/g, '')
      .replace(/[～〜~－—\-。、,.!！?？「」『』（）()\[\]\s]/g, '')
      .trim();
    if (stripped) {
      jpTokens.add(stripped);
      jpTokens.add(katakanaToHiragana(stripped));
    }
  };

  addJp(displayHiragana);
  addJp(speakable);
  // Silently include original word / kanji ONLY for matching Chrome's ja-JP speech-to-text output!
  // These are NEVER rendered in the UI.
  addJp(vocab.word);
  if (vocab.kanji) {
    for (const part of String(vocab.kanji).split(/[・\/,、]/)) {
      addJp(part);
    }
  }

  // Build accepted English answers
  const enTokens = new Set();
  const rawEn = String(vocab.english || '').toLowerCase();
  const parts = rawEn
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .split(/[,;/]/);

  for (const part of parts) {
    const p = part.trim().replace(/[.!?~]/g, '').replace(/\s+/g, ' ');
    if (!p) continue;
    enTokens.add(p);
    const withoutLead = p.replace(/^(to|be|a|an|the)\s+/i, '').trim();
    if (withoutLead) enTokens.add(withoutLead);
  }
  // Full cleaned string too
  const fullClean = rawEn
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[.!?~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (fullClean) enTokens.add(fullClean);

  return {
    jpTokens: Array.from(jpTokens),
    enTokens: Array.from(enTokens),
  };
}

/**
 * Formats a Vocabulary document strictly for the 100% HIRAGANA + ENGLISH learner UI.
 * Never exposes `kanji` or kanji-containing `exampleSentence` to learner components.
 */
function sanitizeVocabForHiraganaUI(vocab, progress = null) {
  const hiragana = toDisplayHiragana(vocab.reading || vocab.word);
  const speakText = toSpeakableHiragana(hiragana);
  const example =
    vocab.hiraganaExample && isHiraganaOnly(vocab.hiraganaExample)
      ? {
          hiraganaExample: vocab.hiraganaExample,
          exampleTranslation: vocab.hiraganaExampleTranslation || vocab.exampleTranslation || '',
        }
      : buildHiraganaExample(vocab);
  const explanation = vocab.simpleExplanation || buildSimpleExplanation(vocab);

  return {
    _id: vocab._id,
    lessonId: vocab.lessonId,
    orderInLesson: vocab.orderInLesson || 0,
    // Strictly Hiragana-only fields exposed to learner UI
    word: hiragana,
    reading: hiragana,
    hiragana,
    speakText,
    english: vocab.english || '',
    exampleSentence: example.hiraganaExample,
    exampleTranslation: example.exampleTranslation,
    simpleExplanation: explanation,
    // Silent recognition metadata (used only in answer comparison, never displayed)
    matchTokens: buildSilentMatchMeta(vocab),
    progress: progress || vocab.progress || {
      status: 'new',
      correctCount: 0,
      incorrectCount: 0,
      attempts: 0,
      recentStreak: 0,
      isDifficult: false,
      lastPractised: null,
    },
  };
}

module.exports = {
  katakanaToHiragana,
  isHiraganaOnly,
  toDisplayHiragana,
  toSpeakableHiragana,
  cleanLessonDescription,
  buildSimpleExplanation,
  buildHiraganaExample,
  buildSilentMatchMeta,
  sanitizeVocabForHiraganaUI,
};
