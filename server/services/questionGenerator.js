const crypto = require('crypto');
const {
  toDisplayHiragana,
  toSpeakableHiragana,
  buildHiraganaExample,
  buildSimpleExplanation,
  buildSilentMatchMeta,
  isHiraganaOnly,
} = require('../utils/hiragana');

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getHiragana(v) {
  return toDisplayHiragana(v.reading || v.word);
}

function getSpeakText(v) {
  return toSpeakableHiragana(v.reading || v.word);
}

function getShortEnglish(v) {
  return String(v.english || '').trim();
}

function getCleanSpeechEnglish(v) {
  return String(v.english || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[~～]/g, '')
    .split(',')[0]
    .replace(/\s+/g, ' ')
    .trim();
}

function getHiraganaExample(v) {
  if (v.hiraganaExample && isHiraganaOnly(v.hiraganaExample)) {
    return {
      sentence: v.hiraganaExample,
      translation: v.hiraganaExampleTranslation || v.exampleTranslation || '',
    };
  }
  const built = buildHiraganaExample(v);
  return {
    sentence: built.hiraganaExample,
    translation: built.exampleTranslation,
  };
}

function buildRevealMeta(vocab) {
  const hiragana = getHiragana(vocab);
  const speakText = getSpeakText(vocab);
  const ex = getHiraganaExample(vocab);
  return {
    word: hiragana,
    hiragana,
    reading: hiragana,
    english: getShortEnglish(vocab),
    exampleSentence: ex.sentence,
    exampleTranslation: ex.translation,
    simpleExplanation: vocab.simpleExplanation || buildSimpleExplanation(vocab),
    speakText,
  };
}

const EN_TO_JP_TEMPLATES = [
  { id: 'en2jp_1', label: 'English → Japanese', build: (en) => `What is "${en}" in Japanese?` },
  { id: 'en2jp_2', label: 'English → Japanese', build: (en) => `Say "${en}" in Japanese.` },
  { id: 'en2jp_3', label: 'English → Japanese', build: (en) => `Translate "${en}" into Japanese.` },
  { id: 'en2jp_4', label: 'English → Japanese', build: (en) => `How do you say "${en}" in Japanese?` },
  { id: 'en2jp_5', label: 'English → Japanese', build: (en) => `Speak the Japanese word for "${en}".` },
];

const JP_TO_EN_TEMPLATES = [
  {
    id: 'jp2en_1',
    label: 'Japanese → English',
    promptText: (h) => `What does ${h} mean?`,
    segments: (h, speak) => [
      { text: 'What does', lang: 'en-US' },
      { text: speak, lang: 'ja-JP' },
      { text: 'mean?', lang: 'en-US' },
    ],
  },
  {
    id: 'jp2en_2',
    label: 'Japanese → English',
    promptText: (h) => `What is the English meaning of ${h}?`,
    segments: (h, speak) => [
      { text: 'What is the English meaning of', lang: 'en-US' },
      { text: speak, lang: 'ja-JP' },
    ],
  },
  {
    id: 'jp2en_3',
    label: 'Japanese → English',
    promptText: (h) => `Say the meaning of ${h} in English.`,
    segments: (h, speak) => [
      { text: 'Say the meaning of', lang: 'en-US' },
      { text: speak, lang: 'ja-JP' },
      { text: 'in English.', lang: 'en-US' },
    ],
  },
  {
    id: 'jp2en_4',
    label: 'Japanese → English',
    promptText: (h) => `Translate ${h} into English.`,
    segments: (h, speak) => [
      { text: 'Translate', lang: 'en-US' },
      { text: speak, lang: 'ja-JP' },
      { text: 'into English.', lang: 'en-US' },
    ],
  },
  {
    id: 'jp2en_5',
    label: 'Japanese → English',
    promptText: (h) => `Listen and tell me what ${h} means.`,
    segments: (h, speak) => [
      { text: 'Listen and tell me what', lang: 'en-US' },
      { text: speak, lang: 'ja-JP' },
      { text: 'means.', lang: 'en-US' },
    ],
  },
];

function buildSpeakingQuestion(vocab, direction, templateIndex = 0) {
  const hiragana = getHiragana(vocab);
  const speakText = getSpeakText(vocab);
  const english = getShortEnglish(vocab);
  const speechEnglish = getCleanSpeechEnglish(vocab) || english;
  const reveal = buildRevealMeta(vocab);
  const matchTokens = buildSilentMatchMeta(vocab);

  const base = {
    id: `sq_${crypto.randomBytes(6).toString('hex')}`,
    vocabularyId: String(vocab._id),
    lessonId: String(vocab.lessonId),
    mode: 'speaking',
    reveal,
    speakText,
    matchTokens,
    hideWordUntilAnswered: false,
  };

  if (direction === 'en_to_jp') {
    const tpl = EN_TO_JP_TEMPLATES[templateIndex % EN_TO_JP_TEMPLATES.length];
    const prompt = tpl.build(speechEnglish.toUpperCase());
    return {
      ...base,
      type: 'en_to_jp_speak',
      direction: 'en_to_jp',
      signature: `${vocab._id}:${tpl.id}`,
      formatLabel: tpl.label,
      prompt,
      displayText: english,
      displaySubtext: 'Speak your answer in Japanese (hiragana)',
      displayLang: 'en',
      audioText: speakText,
      speechSegments: [{ text: prompt.replace(/"/g, ''), lang: 'en-US' }],
      expectedAnswer: hiragana,
      expectedLang: 'ja-JP',
      correctOptionText: hiragana,
      options: [],
    };
  }

  const tpl = JP_TO_EN_TEMPLATES[templateIndex % JP_TO_EN_TEMPLATES.length];
  return {
    ...base,
    type: 'jp_to_en_speak',
    direction: 'jp_to_en',
    signature: `${vocab._id}:${tpl.id}`,
    formatLabel: tpl.label,
    prompt: tpl.promptText(hiragana),
    displayText: hiragana,
    displaySubtext: 'Speak the meaning in English',
    displayLang: 'ja',
    audioText: speakText,
    speechSegments: tpl.segments(hiragana, speakText),
    expectedAnswer: english,
    expectedLang: 'en-US',
    correctOptionText: english,
    options: [],
  };
}

/**
 * Generates `targetCount` (~5) speaking questions per word, mixing English → Japanese
 * and Japanese → English with varied prompt wordings (never identical wording).
 */
function generateSpeakingQuestionsForWord(vocab, targetCount = 5) {
  const enTemplates = shuffle([0, 1, 2, 3, 4]);
  const jpTemplates = shuffle([0, 1, 2, 3, 4]);
  const startWithEn = Math.random() < 0.5;
  const list = [];

  for (let i = 0; i < targetCount; i++) {
    const useEn = startWithEn ? i % 2 === 0 : i % 2 === 1;
    if (useEn) {
      list.push(buildSpeakingQuestion(vocab, 'en_to_jp', enTemplates[list.filter((x) => x.direction === 'en_to_jp').length % 5]));
    } else {
      list.push(buildSpeakingQuestion(vocab, 'jp_to_en', jpTemplates[list.filter((x) => x.direction === 'jp_to_en').length % 5]));
    }
  }

  return list;
}

/**
 * Anti-adjacency scheduler: prevents the same vocabularyId from appearing consecutively
 * and spreads repetitions evenly across the entire session.
 */
function scheduleWithoutConsecutiveDuplicates(questions) {
  if (questions.length <= 1) return questions;

  const groups = new Map();
  for (const q of shuffle(questions)) {
    const key = q.vocabularyId;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(q);
  }

  const result = [];
  const lastSeenIndex = new Map();
  let lastVocabId = null;

  while (result.length < questions.length) {
    const available = Array.from(groups.entries()).filter(([, list]) => list.length > 0);
    if (available.length === 0) break;

    let candidates = available.filter(([vid]) => vid !== lastVocabId);
    if (candidates.length === 0) candidates = available;

    const currentIdx = result.length;
    candidates.sort((a, b) => {
      const [vidA, listA] = a;
      const [vidB, listB] = b;
      if (listB.length !== listA.length) return listB.length - listA.length;
      const gapA = lastSeenIndex.has(vidA) ? currentIdx - lastSeenIndex.get(vidA) : 9999;
      const gapB = lastSeenIndex.has(vidB) ? currentIdx - lastSeenIndex.get(vidB) : 9999;
      if (gapB !== gapA) return gapB - gapA;
      return Math.random() - 0.5;
    });

    const pickPoolSize = Math.min(candidates.length, 3);
    const chosenIdx = Math.floor(Math.random() * pickPoolSize);
    const [chosenVid, chosenList] = candidates[chosenIdx];
    const nextQuestion = chosenList.shift();

    result.push(nextQuestion);
    lastSeenIndex.set(chosenVid, result.length - 1);
    lastVocabId = chosenVid;
  }

  return result;
}

/* ==========================================================================
   Optional Hiragana-Only Multiple-Choice Builders (NO KANJI anywhere)
   ========================================================================== */

function pickUniqueDistractors(targetVocab, pool, getValue, count = 3) {
  const targetVal = (getValue(targetVocab) || '').trim();
  const targetKey = targetVal.toLowerCase();
  const used = new Set([targetKey]);
  const distractors = [];

  for (const item of shuffle(pool)) {
    if (String(item._id) === String(targetVocab._id)) continue;
    const val = (getValue(item) || '').trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (used.has(key)) continue;
    used.add(key);
    distractors.push({ text: val, vocabId: String(item._id) });
    if (distractors.length >= count) break;
  }
  return distractors;
}

function formatOptions(correctText, distractors) {
  return shuffle([
    { id: `opt_${crypto.randomBytes(4).toString('hex')}`, text: correctText, isCorrect: true },
    ...distractors.map((d) => ({
      id: `opt_${crypto.randomBytes(4).toString('hex')}`,
      text: d.text,
      isCorrect: false,
    })),
  ]);
}

function buildQuestionForFormat(vocab, format, distractorPool) {
  const hiragana = getHiragana(vocab);
  const speakText = getSpeakText(vocab);
  const english = getShortEnglish(vocab);
  const reveal = buildRevealMeta(vocab);
  const ex = getHiraganaExample(vocab);

  const base = {
    id: `q_${crypto.randomBytes(6).toString('hex')}`,
    vocabularyId: String(vocab._id),
    lessonId: String(vocab.lessonId),
    type: format,
    mode: 'choice',
    reveal,
    speakText,
    matchTokens: buildSilentMatchMeta(vocab),
    hideWordUntilAnswered: false,
  };

  if (format === 'jp_to_en') {
    const distractors = pickUniqueDistractors(vocab, distractorPool, getShortEnglish, 3);
    if (distractors.length < 1) return null;
    return {
      ...base,
      signature: `${vocab._id}:jp_to_en`,
      formatLabel: 'Japanese → English',
      prompt: 'What does this hiragana word mean?',
      displayText: hiragana,
      displaySubtext: '',
      audioText: speakText,
      speechSegments: [
        { text: 'What does', lang: 'en-US' },
        { text: speakText, lang: 'ja-JP' },
        { text: 'mean?', lang: 'en-US' },
      ],
      correctOptionText: english,
      options: formatOptions(english, distractors),
    };
  }

  if (format === 'en_to_jp') {
    const distractors = pickUniqueDistractors(vocab, distractorPool, getHiragana, 3);
    if (distractors.length < 1) return null;
    return {
      ...base,
      signature: `${vocab._id}:en_to_jp`,
      formatLabel: 'English → Japanese',
      prompt: `Choose the Japanese (hiragana) word for "${getCleanSpeechEnglish(vocab)}":`,
      displayText: english,
      displaySubtext: '',
      audioText: '',
      speechSegments: [{ text: `Choose the Japanese word for ${getCleanSpeechEnglish(vocab)}`, lang: 'en-US' }],
      correctOptionText: hiragana,
      options: formatOptions(hiragana, distractors),
    };
  }

  if (format === 'listening') {
    const distractors = pickUniqueDistractors(vocab, distractorPool, getShortEnglish, 3);
    if (distractors.length < 1) return null;
    return {
      ...base,
      signature: `${vocab._id}:listening`,
      formatLabel: 'Listening',
      prompt: 'Listen carefully and choose the correct English meaning.',
      displayText: '',
      displaySubtext: 'Hiragana hidden until answered',
      audioText: speakText,
      speechSegments: [{ text: speakText, lang: 'ja-JP' }],
      hideWordUntilAnswered: true,
      correctOptionText: english,
      options: formatOptions(english, distractors),
    };
  }

  if (format === 'sentence_completion') {
    if (!ex.sentence || !ex.sentence.includes(speakText)) return null;
    const masked = ex.sentence.replace(speakText, '＿＿＿＿');
    const distractors = pickUniqueDistractors(vocab, distractorPool, getHiragana, 3);
    if (distractors.length < 1) return null;
    return {
      ...base,
      signature: `${vocab._id}:sentence_completion`,
      formatLabel: 'Sentence Completion',
      prompt: 'Choose the missing hiragana word:',
      displayText: masked,
      displaySubtext: ex.translation,
      audioText: ex.sentence,
      speechSegments: [{ text: ex.sentence, lang: 'ja-JP' }],
      correctOptionText: hiragana,
      options: formatOptions(hiragana, distractors),
    };
  }

  if (format === 'sentence_meaning') {
    if (!ex.sentence || !ex.translation) return null;
    const distractors = pickUniqueDistractors(
      vocab,
      distractorPool.filter((x) => getHiraganaExample(x).translation),
      (x) => getHiraganaExample(x).translation,
      3
    );
    if (distractors.length < 2) return null;
    return {
      ...base,
      signature: `${vocab._id}:sentence_meaning`,
      formatLabel: 'Sentence Meaning',
      prompt: 'Which English meaning matches this hiragana sentence?',
      displayText: ex.sentence,
      displaySubtext: '',
      audioText: ex.sentence,
      speechSegments: [{ text: ex.sentence, lang: 'ja-JP' }],
      correctOptionText: ex.translation,
      options: formatOptions(ex.translation, distractors),
    };
  }

  if (format === 'multiple_choice') {
    const distractors = pickUniqueDistractors(vocab, distractorPool, getHiragana, 3);
    if (distractors.length < 1) return null;
    return {
      ...base,
      signature: `${vocab._id}:multiple_choice_en2hira`,
      formatLabel: 'Multiple Choice',
      prompt: `Pick the matching hiragana for "${getCleanSpeechEnglish(vocab)}":`,
      displayText: english,
      displaySubtext: '',
      audioText: '',
      speechSegments: [{ text: `Pick the matching Japanese word for ${getCleanSpeechEnglish(vocab)}`, lang: 'en-US' }],
      correctOptionText: hiragana,
      options: formatOptions(hiragana, distractors),
    };
  }

  if (format === 'listening_to_jp') {
    const distractors = pickUniqueDistractors(vocab, distractorPool, getHiragana, 3);
    if (distractors.length < 1) return null;
    return {
      ...base,
      type: 'listening',
      signature: `${vocab._id}:listening_to_jp`,
      formatLabel: 'Listening',
      prompt: 'Listen and choose the matching hiragana word:',
      displayText: '',
      displaySubtext: 'Hiragana hidden until answered',
      audioText: speakText,
      speechSegments: [{ text: speakText, lang: 'ja-JP' }],
      hideWordUntilAnswered: true,
      correctOptionText: hiragana,
      options: formatOptions(hiragana, distractors),
    };
  }

  return null;
}

/**
 * Generates a lesson practice session.
 * Default mode is 'speaking' (English→Japanese & Japanese→English voice tutor, ~5 reps/word, NO Kanji).
 * Optional mode='choice' gives Hiragana-only multiple-choice formats (NO Kanji).
 */
function generateLessonPracticeSession(lessonVocab, globalDistractorPool, targetPerWord = 5, mode = 'speaking') {
  if (mode === 'choice') {
    const pool =
      lessonVocab.length >= 4
        ? lessonVocab
        : globalDistractorPool.length >= lessonVocab.length
        ? globalDistractorPool
        : lessonVocab;
    const formats = ['jp_to_en', 'en_to_jp', 'listening', 'sentence_completion', 'sentence_meaning', 'multiple_choice', 'listening_to_jp'];
    const all = [];
    for (const v of lessonVocab) {
      const used = new Set();
      let count = 0;
      for (const f of shuffle(formats)) {
        if (count >= targetPerWord) break;
        const q = buildQuestionForFormat(v, f, pool);
        if (!q || used.has(q.signature)) continue;
        used.add(q.signature);
        all.push(q);
        count += 1;
      }
    }
    return scheduleWithoutConsecutiveDuplicates(all);
  }

  const allQuestions = [];
  for (const vocab of lessonVocab) {
    allQuestions.push(...generateSpeakingQuestionsForWord(vocab, targetPerWord));
  }
  return scheduleWithoutConsecutiveDuplicates(allQuestions);
}

/**
 * Daily Mixed Practice from completed lessons only.
 * Mixes old & recent words, prioritizes frequently missed/difficult words,
 * uses pure Hiragana + English speaking questions by default!
 */
function generateDailyMixedSession(completedVocab, progressMap, requestedCount = 20, mode = 'speaking') {
  if (!completedVocab || completedVocab.length === 0) return [];

  const targetCount = Math.max(1, Math.min(100, Number(requestedCount) || 20));
  const weighted = completedVocab.map((v) => {
    const p = progressMap.get(String(v._id));
    let weight = 1;
    if (!p || p.attempts === 0) {
      weight = 2.5;
    } else {
      if (p.status === 'needs_revision') weight += 4;
      if (p.isDifficult) weight += 3;
      if (p.incorrectCount > 0) weight += Math.min(4, p.incorrectCount * 1.2);
      if (p.status === 'mastered') weight = Math.max(0.4, 1 - Math.min(0.6, p.recentStreak * 0.1));
    }
    return { vocab: v, weight };
  });

  const totalWeight = weighted.reduce((s, x) => s + x.weight, 0);
  const pickWeighted = () => {
    let r = Math.random() * totalWeight;
    for (const item of weighted) {
      r -= item.weight;
      if (r <= 0) return item.vocab;
    }
    return weighted[weighted.length - 1].vocab;
  };

  const chosen = [];
  const usedCounts = new Map();
  const shuffledPool = shuffle(completedVocab);
  let cursor = 0;

  while (chosen.length < targetCount) {
    let v;
    if (cursor < shuffledPool.length && chosen.length < Math.min(targetCount, shuffledPool.length)) {
      // Blend fresh coverage with high-priority difficult words
      const candidate = pickWeighted();
      const p = progressMap.get(String(candidate._id));
      if (p && (p.status === 'needs_revision' || p.isDifficult) && Math.random() < 0.45) {
        v = candidate;
      } else {
        v = shuffledPool[cursor++];
      }
    } else {
      v = pickWeighted();
    }

    const usedSoFar = usedCounts.get(String(v._id)) || 0;
    usedCounts.set(String(v._id), usedSoFar + 1);

    if (mode === 'choice') {
      const formats = shuffle(['jp_to_en', 'en_to_jp', 'listening', 'sentence_completion', 'multiple_choice']);
      const q = buildQuestionForFormat(v, formats[0], completedVocab) || buildQuestionForFormat(v, 'jp_to_en', completedVocab);
      if (q) {
        q.signature = `${q.signature}:d${chosen.length}`;
        chosen.push(q);
      }
    } else {
      const dir = (chosen.length + usedSoFar) % 2 === 0 ? 'en_to_jp' : 'jp_to_en';
      const q = buildSpeakingQuestion(v, dir, usedSoFar);
      q.signature = `${q.signature}:d${chosen.length}`;
      chosen.push(q);
    }
  }

  return scheduleWithoutConsecutiveDuplicates(chosen);
}

/**
 * Generates a targeted revision session for selected words (pure Hiragana + English).
 */
function generateRevisionSession(selectedVocab, globalDistractorPool, questionsPerWord = 3, mode = 'speaking') {
  if (mode === 'choice') {
    return generateLessonPracticeSession(selectedVocab, globalDistractorPool, questionsPerWord, 'choice');
  }
  const all = [];
  for (const v of selectedVocab) {
    all.push(...generateSpeakingQuestionsForWord(v, questionsPerWord));
  }
  return scheduleWithoutConsecutiveDuplicates(all);
}

/**
 * Generates a different-direction follow-up review question for a missed word.
 */
function generateFollowUpQuestion(vocab, distractorPool, avoidFormat = '', mode = 'speaking') {
  if (mode === 'choice') {
    const candidates = shuffle(['jp_to_en', 'en_to_jp', 'listening', 'sentence_completion', 'multiple_choice']).filter(
      (f) => f !== avoidFormat
    );
    for (const fmt of candidates) {
      const q = buildQuestionForFormat(vocab, fmt, distractorPool);
      if (q) return q;
    }
    return buildQuestionForFormat(vocab, 'jp_to_en', distractorPool);
  }

  const nextDir = avoidFormat.includes('en_to_jp') ? 'jp_to_en' : 'en_to_jp';
  return buildSpeakingQuestion(vocab, nextDir, Math.floor(Math.random() * 5));
}

module.exports = {
  generateLessonPracticeSession,
  generateDailyMixedSession,
  generateRevisionSession,
  generateFollowUpQuestion,
  scheduleWithoutConsecutiveDuplicates,
  buildQuestionForFormat,
  buildSpeakingQuestion,
};
