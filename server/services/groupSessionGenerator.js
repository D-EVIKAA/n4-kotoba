const crypto = require('crypto');
const {
  toDisplayHiragana,
  toSpeakableHiragana,
  buildHiraganaExample,
  buildSimpleExplanation,
  buildSilentMatchMeta,
  sanitizeVocabForHiraganaUI,
  isHiraganaOnly,
} = require('../utils/hiragana');
const { scheduleWithoutConsecutiveDuplicates } = require('./questionGenerator');

const DEFAULT_GROUP_SIZE = 3;
const CHECKPOINT_INTERVAL = 3; // Mixed revision checkpoint after every 3 groups

// Common beginner-friendly Hiragana kana pool for Fill-in-the-Missing-Hiragana distractors
const HIRAGANA_POOL = [
  'あ','い','う','え','お',
  'か','き','く','け','こ',
  'さ','し','す','せ','そ',
  'た','ち','つ','て','と',
  'な','に','ぬ','ね','の',
  'は','ひ','ふ','へ','ほ',
  'ま','み','む','め','も',
  'や','ゆ','よ',
  'ら','り','る','れ','ろ',
  'わ','を','ん',
  'が','ぎ','ぐ','げ','ご',
  'ざ','じ','ず','ぜ','ぞ',
  'だ','ぢ','づ','で','ど',
  'ば','び','ぶ','べ','ぼ',
  'ぱ','ぴ','ぷ','ぺ','ぽ',
];

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function uid(prefix = 'act') {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

function getCleanEnglishForSpeech(english) {
  return String(english || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[~～]/g, '')
    .split(',')[0]
    .replace(/\s+/g, ' ')
    .trim();
}

function shortEnglish(english) {
  const raw = String(english || '').trim();
  const clean = raw.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
  return clean.length > 42 ? clean.split(',')[0].trim() : raw;
}

/**
 * Splits a lesson's ordered vocabulary into groups of 3 words.
 * Example: 47 words -> 15 groups of 3 + final group of 2 = 16 groups. Zero words skipped!
 */
function chunkVocabulary(orderedVocab, groupSize = DEFAULT_GROUP_SIZE) {
  const size = Math.max(2, Math.min(10, Number(groupSize) || DEFAULT_GROUP_SIZE));
  const groups = [];
  for (let i = 0; i < orderedVocab.length; i += size) {
    groups.push(orderedVocab.slice(i, i + size));
  }
  return groups;
}

function buildReveal(vocab) {
  const hiragana = toDisplayHiragana(vocab.reading || vocab.word);
  const speakText = toSpeakableHiragana(hiragana);
  const ex =
    vocab.hiraganaExample && isHiraganaOnly(vocab.hiraganaExample)
      ? { sentence: vocab.hiraganaExample, translation: vocab.hiraganaExampleTranslation || vocab.exampleTranslation || '' }
      : (() => {
          const b = buildHiraganaExample(vocab);
          return { sentence: b.hiraganaExample, translation: b.exampleTranslation };
        })();
  return {
    word: hiragana,
    hiragana,
    reading: hiragana,
    english: vocab.english || '',
    exampleSentence: ex.sentence,
    exampleTranslation: ex.translation,
    simpleExplanation: vocab.simpleExplanation || buildSimpleExplanation(vocab),
    speakText,
  };
}

function buildMatchingPairsActivity(pairWords, title = 'Match the pairs') {
  const unique = [];
  const seen = new Set();
  for (const v of pairWords) {
    if (!v || seen.has(String(v._id))) continue;
    seen.add(String(v._id));
    unique.push(v);
  }
  const pairs = unique.map((v) => {
    const hira = toDisplayHiragana(v.reading || v.word);
    return {
      vocabularyId: String(v._id),
      english: shortEnglish(v.english),
      fullEnglish: v.english,
      hiragana: hira,
      speakText: toSpeakableHiragana(hira),
    };
  });

  return {
    id: uid('match'),
    type: 'matching_pairs',
    formatLabel: 'Match Pairs',
    vocabularyId: pairs[0]?.vocabularyId || 'match_board',
    title,
    prompt: 'Tap an English card and its matching hiragana card!',
    speechSegments: [{ text: 'Match each English word with its Japanese pair.', lang: 'en-US' }],
    leftColumn: shuffle(pairs.map((p) => ({ id: p.vocabularyId, text: p.english }))),
    rightColumn: shuffle(pairs.map((p) => ({ id: p.vocabularyId, text: p.hiragana, speakText: p.speakText }))),
    pairs,
  };
}

function buildSpeakingActivity(vocab, direction, variant = 0) {
  const hira = toDisplayHiragana(vocab.reading || vocab.word);
  const speakText = toSpeakableHiragana(hira);
  const eng = vocab.english || '';
  const speechEn = getCleanEnglishForSpeech(eng) || eng;
  const reveal = buildReveal(vocab);
  const matchTokens = buildSilentMatchMeta(vocab);

  const enPrompts = [
    `What is "${speechEn.toUpperCase()}" in Japanese?`,
    `Say "${speechEn.toUpperCase()}" in Japanese.`,
    `How do you say "${speechEn.toUpperCase()}" in Japanese?`,
  ];
  const jpPrompts = [
    `What does ${hira} mean?`,
    `Say the English meaning of ${hira}.`,
    `What is the meaning of ${hira}?`,
  ];

  if (direction === 'en_to_jp') {
    const prompt = enPrompts[variant % enPrompts.length];
    return {
      id: uid('sp'),
      type: 'en_to_jp_speak',
      direction: 'en_to_jp',
      vocabularyId: String(vocab._id),
      lessonId: String(vocab.lessonId),
      formatLabel: 'Speak Japanese',
      prompt,
      displayText: eng,
      displaySubtext: 'Speak your answer in Japanese (hiragana)',
      expectedAnswer: hira,
      expectedLang: 'ja-JP',
      speakText,
      speechSegments: [{ text: prompt.replace(/"/g, ''), lang: 'en-US' }],
      matchTokens,
      reveal,
    };
  }

  const prompt = jpPrompts[variant % jpPrompts.length];
  return {
    id: uid('sp'),
    type: 'jp_to_en_speak',
    direction: 'jp_to_en',
    vocabularyId: String(vocab._id),
    lessonId: String(vocab.lessonId),
    formatLabel: 'Speak English',
    prompt,
    displayText: hira,
    displaySubtext: 'Speak the meaning in English',
    expectedAnswer: eng,
    expectedLang: 'en-US',
    speakText,
    speechSegments: [
      { text: 'What does', lang: 'en-US' },
      { text: speakText, lang: 'ja-JP' },
      { text: 'mean?', lang: 'en-US' },
    ],
    matchTokens,
    reveal,
  };
}

function pickChoiceOptions(targetVocab, pool, getVal, maxChoices = 4) {
  const correctVal = String(getVal(targetVocab) || '').trim();
  const used = new Set([correctVal.toLowerCase()]);
  const opts = [{ id: uid('opt'), text: correctVal, isCorrect: true }];

  for (const item of shuffle(pool)) {
    if (String(item._id) === String(targetVocab._id)) continue;
    const v = String(getVal(item) || '').trim();
    if (!v || used.has(v.toLowerCase())) continue;
    used.add(v.toLowerCase());
    opts.push({ id: uid('opt'), text: v, isCorrect: false });
    if (opts.length >= maxChoices) break;
  }

  return shuffle(opts);
}

function buildListenIdentifyActivity(vocab, pool) {
  const hira = toDisplayHiragana(vocab.reading || vocab.word);
  const speakText = toSpeakableHiragana(hira);
  const options = pickChoiceOptions(vocab, pool, (x) => shortEnglish(x.english), 4);
  return {
    id: uid('lis'),
    type: 'listen_identify',
    vocabularyId: String(vocab._id),
    lessonId: String(vocab.lessonId),
    formatLabel: 'Listen & Identify',
    prompt: 'Listen carefully and tap the correct meaning!',
    displayText: '',
    hideWordUntilAnswered: true,
    speakText,
    speechSegments: [{ text: speakText, lang: 'ja-JP' }],
    options,
    reveal: buildReveal(vocab),
  };
}

function buildMultipleChoiceActivity(vocab, pool, direction = 'jp_to_en') {
  const hira = toDisplayHiragana(vocab.reading || vocab.word);
  const speakText = toSpeakableHiragana(hira);
  const eng = vocab.english || '';
  const speechEn = getCleanEnglishForSpeech(eng) || eng;

  if (direction === 'en_to_jp') {
    return {
      id: uid('mc'),
      type: 'multiple_choice_en',
      vocabularyId: String(vocab._id),
      lessonId: String(vocab.lessonId),
      formatLabel: 'Quick Choice',
      prompt: `Choose the Japanese (hiragana) word for "${speechEn}":`,
      displayText: shortEnglish(eng),
      speakText,
      speechSegments: [{ text: `Choose the Japanese word for ${speechEn}`, lang: 'en-US' }],
      options: pickChoiceOptions(vocab, pool, (x) => toDisplayHiragana(x.reading || x.word), 4),
      reveal: buildReveal(vocab),
    };
  }

  return {
    id: uid('mc'),
    type: 'multiple_choice_jp',
    vocabularyId: String(vocab._id),
    lessonId: String(vocab.lessonId),
    formatLabel: 'Quick Choice',
    prompt: 'What does this hiragana word mean?',
    displayText: hira,
    speakText,
    speechSegments: [
      { text: 'What does', lang: 'en-US' },
      { text: speakText, lang: 'ja-JP' },
      { text: 'mean?', lang: 'en-US' },
    ],
    options: pickChoiceOptions(vocab, pool, (x) => shortEnglish(x.english), 4),
    reveal: buildReveal(vocab),
  };
}

function buildFillHiraganaActivity(vocab) {
  const hira = toSpeakableHiragana(vocab.reading || vocab.word);
  const chars = Array.from(hira);
  const validIndices = [];
  for (let i = 0; i < chars.length; i++) {
    if (/[\u3041-\u3096]/.test(chars[i])) validIndices.push(i);
  }
  if (validIndices.length < 2) return null;

  // Hide 1 kana (or 2 for longer words >= 5 kana)
  const hideCount = validIndices.length >= 6 ? 2 : 1;
  const blankPositions = shuffle(validIndices).slice(0, hideCount).sort((a, b) => a - b);
  const blankSet = new Set(blankPositions);

  const slots = chars.map((ch, idx) => ({
    index: idx,
    char: ch,
    isBlank: blankSet.has(idx),
  }));

  const correctKana = blankPositions.map((idx) => chars[idx]);
  const distractorSet = new Set(correctKana);
  const tileChars = [...correctKana];

  const poolShuffled = shuffle(HIRAGANA_POOL);
  const targetTiles = hideCount === 1 ? 5 : 6;
  for (const ch of poolShuffled) {
    if (tileChars.length >= targetTiles) break;
    if (distractorSet.has(ch)) continue;
    distractorSet.add(ch);
    tileChars.push(ch);
  }

  return {
    id: uid('fill'),
    type: 'fill_hiragana',
    vocabularyId: String(vocab._id),
    lessonId: String(vocab.lessonId),
    formatLabel: 'Missing Hiragana',
    prompt: 'Fill in the missing hiragana!',
    englishHint: shortEnglish(vocab.english),
    fullWord: hira,
    slots,
    expectedKana: correctKana,
    tiles: shuffle(tileChars.map((ch, idx) => ({ id: `t_${idx}_${ch}`, char: ch }))),
    speakText: hira,
    speechSegments: [
      { text: `Fill in the missing hiragana for ${getCleanEnglishForSpeech(vocab.english)}`, lang: 'en-US' },
      { text: hira, lang: 'ja-JP' },
    ],
    reveal: buildReveal(vocab),
  };
}

/**
 * Generates the roadmap for a lesson (groups of 3, checkpoints every 3 groups, final test).
 */
function buildLessonRoadmap(lesson, orderedVocab, progressMap) {
  const groupSize = lesson.groupSize || DEFAULT_GROUP_SIZE;
  const chunks = chunkVocabulary(orderedVocab, groupSize);
  const completedSet = new Set(lesson.completedGroups || []);
  const checkpointsDone = new Set(lesson.checkpointCompletedGroups || []);

  const groups = chunks.map((words, idx) => {
    const startWord = idx * groupSize + 1;
    const endWord = startWord + words.length - 1;
    const hasCheckpointAfter =
      (idx + 1) % CHECKPOINT_INTERVAL === 0 && idx < chunks.length - 1;

    return {
      groupIndex: idx,
      groupNumber: idx + 1,
      wordRangeLabel: words.length === 1 ? `Word ${startWord}` : `Words ${startWord}–${endWord}`,
      wordCount: words.length,
      completed: completedSet.has(idx),
      hasCheckpointAfter,
      checkpointCompleted: checkpointsDone.has(idx),
      words: words.map((v) => sanitizeVocabForHiraganaUI(v, progressMap.get(String(v._id)))),
    };
  });

  // Calculate total words completed across finished groups
  let wordsCompleted = 0;
  for (const g of groups) {
    if (g.completed) wordsCompleted += g.wordCount;
  }

  // Determine exact resume group
  let resumeGroupIndex = groups.findIndex((g) => !g.completed);
  if (resumeGroupIndex === -1) resumeGroupIndex = Math.max(0, groups.length - 1);

  return {
    groupSize,
    checkpointInterval: CHECKPOINT_INTERVAL,
    totalWords: orderedVocab.length,
    totalGroups: groups.length,
    completedGroupCount: completedSet.size,
    wordsCompleted,
    resumeGroupIndex,
    finalReviewCompleted: Boolean(lesson.finalReviewCompleted),
    allGroupsCompleted: completedSet.size >= groups.length && groups.length > 0,
    groups,
  };
}

/**
 * Builds an interactive Duolingo-style micro-session for ONE 3-word group.
 * Immediately practises ONLY those 3 words (+ 1–2 gentle revision words from previous groups).
 */
function generateGroupSession(lesson, orderedVocab, groupIndex, progressMap) {
  const groupSize = lesson.groupSize || DEFAULT_GROUP_SIZE;
  const chunks = chunkVocabulary(orderedVocab, groupSize);
  const idx = Math.max(0, Math.min(chunks.length - 1, Number(groupIndex) || 0));
  const groupWords = chunks[idx] || [];
  const previousWords = chunks.slice(0, idx).flat();

  // Intro words are ONLY this group's new 3 words (or remaining 2 in final group)
  const introWords = groupWords.map((v) => sanitizeVocabForHiraganaUI(v, progressMap.get(String(v._id))));

  // Optional 1-2 review words from previous groups (prioritizing missed words!)
  const reviewPicks = [];
  if (previousWords.length > 0) {
    const scored = previousWords.map((v) => {
      const p = progressMap.get(String(v._id));
      const priority = p ? (p.incorrectCount || 0) * 3 + (p.status === 'needs_revision' ? 5 : 0) + Math.random() : 2 + Math.random();
      return { vocab: v, priority };
    });
    scored.sort((a, b) => b.priority - a.priority);
    reviewPicks.push(...scored.slice(0, Math.min(2, previousWords.length)).map((x) => x.vocab));
  }

  // Distractor pool: strictly group + previous words (never spoil future unlearned words!)
  const distractorPool =
    groupWords.length + previousWords.length >= 4
      ? [...groupWords, ...previousWords]
      : orderedVocab;

  const coreActivities = [];

  // 1) Matching Pairs (3 new words + up to 1 review word)
  const matchWords = [...groupWords, ...reviewPicks.slice(0, 1)];
  const matchActivity = buildMatchingPairsActivity(
    matchWords,
    `Match Group ${idx + 1} words!`
  );

  // 2) For each new word in the group, mix multiple DIFFERENT activity formats:
  groupWords.forEach((v, i) => {
    // Alternate first MCQ / Listen / Fill
    if (i % 3 === 0) {
      coreActivities.push(buildMultipleChoiceActivity(v, distractorPool, 'jp_to_en'));
    } else if (i % 3 === 1) {
      coreActivities.push(buildListenIdentifyActivity(v, distractorPool));
    } else {
      coreActivities.push(buildMultipleChoiceActivity(v, distractorPool, 'en_to_jp'));
    }

    // Fill-in-the-missing-hiragana tile challenge!
    const fill = buildFillHiraganaActivity(v);
    if (fill) coreActivities.push(fill);
    else coreActivities.push(buildMultipleChoiceActivity(v, distractorPool, 'en_to_jp'));

    // Speak Japanese (EN → JP)
    coreActivities.push(buildSpeakingActivity(v, 'en_to_jp', i));

    // Speak English (JP → EN) OR Listen & Identify
    if (i === 1) {
      coreActivities.push(buildSpeakingActivity(v, 'jp_to_en', i));
    } else {
      coreActivities.push(buildListenIdentifyActivity(v, distractorPool));
    }
  });

  // 3) Gently mix in 1-2 previous-group review questions!
  reviewPicks.forEach((rv, i) => {
    coreActivities.push({
      ...buildSpeakingActivity(rv, i % 2 === 0 ? 'en_to_jp' : 'jp_to_en', i),
      isReviewWord: true,
      formatLabel: i % 2 === 0 ? 'Review • Speak JP' : 'Review • Speak EN',
    });
  });

  const spaced = scheduleWithoutConsecutiveDuplicates(coreActivities);

  // Place Matching Pairs right near the beginning (after 1 warm-up activity!) so it feels just like Duolingo
  const finalActivities = [];
  if (spaced.length > 0) finalActivities.push(spaced[0]);
  finalActivities.push(matchActivity);
  finalActivities.push(...spaced.slice(1));

  // Add a quick final Match Pairs if there are 2+ review words to lock everything in!
  if (reviewPicks.length >= 2) {
    finalActivities.push(
      buildMatchingPairsActivity(
        shuffle([...groupWords.slice(0, 2), ...reviewPicks.slice(0, 2)]),
        'Quick Review Match!'
      )
    );
  }

  return {
    sessionType: 'group',
    groupIndex: idx,
    groupNumber: idx + 1,
    totalGroups: chunks.length,
    totalWordsInLesson: orderedVocab.length,
    wordRangeLabel:
      groupWords.length === 1
        ? `Word ${idx * groupSize + 1}`
        : `Words ${idx * groupSize + 1}–${idx * groupSize + groupWords.length}`,
    hasCheckpointAfter:
      (idx + 1) % CHECKPOINT_INTERVAL === 0 && idx < chunks.length - 1,
    isFinalGroup: idx === chunks.length - 1,
    introWords,
    activities: finalActivities,
  };
}

/**
 * Builds a Mixed Revision Checkpoint covering all groups up to `upToGroupIndex`.
 */
function generateCheckpointSession(lesson, orderedVocab, upToGroupIndex, progressMap) {
  const groupSize = lesson.groupSize || DEFAULT_GROUP_SIZE;
  const chunks = chunkVocabulary(orderedVocab, groupSize);
  const limit = Math.max(0, Math.min(chunks.length - 1, Number(upToGroupIndex) || 0));
  const poolWords = chunks.slice(0, limit + 1).flat();

  // Pick up to 9 words prioritizing missed/difficult ones
  const sorted = poolWords
    .map((v) => {
      const p = progressMap.get(String(v._id));
      const score = p ? (p.incorrectCount || 0) * 3 + (p.status === 'needs_revision' ? 5 : 0) + Math.random() * 2 : 1 + Math.random() * 2;
      return { vocab: v, score };
    })
    .sort((a, b) => b.score - a.score);

  const selected = sorted.slice(0, Math.min(9, poolWords.length)).map((x) => x.vocab);
  const activities = [];

  if (selected.length >= 2) {
    activities.push(
      buildMatchingPairsActivity(selected.slice(0, Math.min(4, selected.length)), 'Revision Match Challenge!')
    );
  }

  selected.forEach((v, i) => {
    if (i % 4 === 0) activities.push(buildSpeakingActivity(v, 'en_to_jp', i));
    else if (i % 4 === 1) activities.push(buildListenIdentifyActivity(v, poolWords));
    else if (i % 4 === 2) activities.push(buildFillHiraganaActivity(v) || buildMultipleChoiceActivity(v, poolWords, 'jp_to_en'));
    else activities.push(buildSpeakingActivity(v, 'jp_to_en', i));
  });

  if (selected.length > 4) {
    activities.push(
      buildMatchingPairsActivity(selected.slice(4, Math.min(8, selected.length)), 'Final Checkpoint Match!')
    );
  }

  const head = activities.filter((a) => a.type === 'matching_pairs');
  const body = scheduleWithoutConsecutiveDuplicates(activities.filter((a) => a.type !== 'matching_pairs'));
  const combined = [...body];
  if (head[0]) combined.splice(Math.min(1, combined.length), 0, head[0]);
  if (head[1]) combined.push(head[1]);

  return {
    sessionType: 'checkpoint',
    upToGroupIndex: limit,
    title: `Mixed Revision Checkpoint (Groups 1–${limit + 1})`,
    wordCount: poolWords.length,
    activities: combined,
  };
}

/**
 * Builds the Final Revision Test covering ALL words in the entire lesson (e.g., all 47 words!).
 */
function generateFinalLessonTest(lesson, orderedVocab, progressMap) {
  const shuffled = shuffle(orderedVocab);
  const activities = [];

  // Create tactile 4-pair matching boards across chunks of the lesson (up to 3 boards)
  for (let b = 0; b < Math.min(3, Math.floor(shuffled.length / 4)); b++) {
    activities.push(
      buildMatchingPairsActivity(
        shuffled.slice(b * 4, b * 4 + 4),
        `Final Match Round ${b + 1}`
      )
    );
  }

  // Test EVERY SINGLE word in the lesson (no word skipped!)
  const questionPool = [];
  shuffled.forEach((v, i) => {
    const r = i % 5;
    if (r === 0) questionPool.push(buildMultipleChoiceActivity(v, orderedVocab, 'jp_to_en'));
    else if (r === 1) questionPool.push(buildListenIdentifyActivity(v, orderedVocab));
    else if (r === 2) questionPool.push(buildSpeakingActivity(v, 'en_to_jp', i));
    else if (r === 3) questionPool.push(buildFillHiraganaActivity(v) || buildMultipleChoiceActivity(v, orderedVocab, 'en_to_jp'));
    else questionPool.push(buildSpeakingActivity(v, 'jp_to_en', i));
  });

  const spaced = scheduleWithoutConsecutiveDuplicates(questionPool);
  const matchBoards = activities.filter((a) => a.type === 'matching_pairs');
  const merged = [];
  const step = Math.max(4, Math.floor(spaced.length / (matchBoards.length + 1)));
  let mIdx = 0;
  for (let i = 0; i < spaced.length; i++) {
    merged.push(spaced[i]);
    if (mIdx < matchBoards.length && (i + 1) % step === 0) {
      merged.push(matchBoards[mIdx++]);
    }
  }
  while (mIdx < matchBoards.length) merged.push(matchBoards[mIdx++]);

  return {
    sessionType: 'final',
    title: `Final Test – All ${orderedVocab.length} Words`,
    wordCount: orderedVocab.length,
    activities: merged,
  };
}

module.exports = {
  DEFAULT_GROUP_SIZE,
  CHECKPOINT_INTERVAL,
  chunkVocabulary,
  buildLessonRoadmap,
  generateGroupSession,
  generateCheckpointSession,
  generateFinalLessonTest,
};
