const mongoose = require('mongoose');
const Kanji = require('../models/Kanji');
const KanjiProgress = require('../models/KanjiProgress');
const KanjiGroupResult = require('../models/KanjiGroupResult');

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function defaultProgress(kanji) {
  return {
    kanjiId: kanji._id,
    character: kanji.character,
    lesson: kanji.lesson,
    day: kanji.day,
    strokeOrderWatched: false,
    strokeOrderWatchCount: 0,
    handwritingAttempts: 0,
    handwritingPassedCount: 0,
    handwritingErrors: 0,
    handwritingBestScore: 0,
    handwritingHistory: [],
    readingsLearned: false,
    quizCompleted: false,
    quizScore: 0,
    quizTotal: 10,
    quizBestScore: 0,
    quizWrongCount: 0,
    quizAnswers: [],
    readingAccuracy: 0,
    currentPhase: 'stroke_order',
    status: 'not_started',
    isWeak: false,
    revisionCount: 0,
    revisionCorrect: 0,
    revisionWrong: 0,
    lastPractised: null,
  };
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function primaryReading(kanji) {
  const kun = (kanji.kunYomi || []).map((r) => r.replace(/\./g, '')).filter(Boolean);
  const on = (kanji.onYomi || []).filter(Boolean);
  if (kun.length && on.length) return `${kun[0]} / ${on[0]}`;
  if (kun.length) return kun[0];
  if (on.length) return on[0];
  return kanji.vocab?.[0]?.reading || '';
}

function sentencePlainText(sentence) {
  return (sentence?.parts || []).map((p) => p.t).join('');
}

async function resolveKanji(idOrChar) {
  if (mongoose.Types.ObjectId.isValid(idOrChar)) {
    const byId = await Kanji.findById(idOrChar).lean();
    if (byId) return byId;
  }
  return Kanji.findOne({ character: decodeURIComponent(idOrChar) }).lean();
}

function serializeKanjiWithProgress(kanji, progressDoc) {
  const progress = progressDoc ? { ...defaultProgress(kanji), ...progressDoc } : defaultProgress(kanji);
  return {
    ...kanji,
    progress,
  };
}

function summarizeGroup(items) {
  const total = items.length;
  let mastered = 0;
  let weak = 0;
  let inProgress = 0;
  let strokeDone = 0;
  let handwritingDone = 0;
  let readingsDone = 0;
  let quizDone = 0;

  for (const item of items) {
    const p = item.progress || {};
    if (p.strokeOrderWatched) strokeDone++;
    if ((p.handwritingAttempts || 0) >= 10) handwritingDone++;
    if (p.readingsLearned) readingsDone++;
    if (p.quizCompleted) quizDone++;
    if (p.status === 'mastered') mastered++;
    else if (p.status === 'weak') weak++;
    else if (p.status === 'in_progress') inProgress++;
  }

  return {
    total,
    mastered,
    weak,
    inProgress,
    completed: mastered + weak, // finished all 5 steps (weak still flagged for revision)
    strokeDone,
    handwritingDone,
    readingsDone,
    quizDone,
    percent: total ? Math.round(((mastered + weak) / total) * 100) : 0,
  };
}

// GET /api/kanji/lessons
exports.getKanjiLessons = asyncHandler(async (req, res) => {
  const [kanjis, progresses] = await Promise.all([
    Kanji.find().sort({ lesson: 1, orderInLesson: 1 }).lean(),
    KanjiProgress.find().lean(),
  ]);

  const progressMap = new Map(progresses.map((p) => [String(p.kanjiId), p]));
  const grouped = new Map();

  for (const k of kanjis) {
    if (!grouped.has(k.lesson)) {
      grouped.set(k.lesson, {
        lesson: k.lesson,
        lessonTitleJa: k.lessonTitleJa,
        lessonTitleEn: k.lessonTitleEn,
        items: [],
      });
    }
    grouped.get(k.lesson).items.push(serializeKanjiWithProgress(k, progressMap.get(String(k._id))));
  }

  const lessons = Array.from(grouped.values()).map((g) => {
    const partA = g.items.filter((i) => i.subGroup === 'A');
    const partB = g.items.filter((i) => i.subGroup === 'B');
    return {
      lesson: g.lesson,
      lessonTitleJa: g.lessonTitleJa,
      lessonTitleEn: g.lessonTitleEn,
      characters: g.items.map((i) => ({
        _id: i._id,
        character: i.character,
        meaning: i.meaning,
        status: i.progress.status,
        currentPhase: i.progress.currentPhase,
        handwritingAttempts: i.progress.handwritingAttempts,
        subGroup: i.subGroup,
        isWeak: i.progress.isWeak,
      })),
      partAStats: summarizeGroup(partA),
      partBStats: summarizeGroup(partB),
      stats: summarizeGroup(g.items),
    };
  });

  const allItems = kanjis.map((k) => serializeKanjiWithProgress(k, progressMap.get(String(k._id))));
  const overall = summarizeGroup(allItems);
  const groupResults = await KanjiGroupResult.find().lean();
  const groupTestAvg = groupResults.length
    ? Math.round(groupResults.reduce((s, r) => s + r.scorePercent, 0) / groupResults.length)
    : 0;
  const readingScores = progresses.filter((p) => p.quizCompleted && p.readingAccuracy >= 0);
  const overallReadingAccuracy = readingScores.length
    ? Math.round(readingScores.reduce((s, p) => s + (p.readingAccuracy || Math.round((p.quizScore / Math.max(1, p.quizTotal || 5)) * 100)), 0) / readingScores.length)
    : 0;

  res.json({
    success: true,
    data: {
      lessons,
      overall,
      weakCount: allItems.filter((i) => i.progress.isWeak).length,
      learnedCount: allItems.filter((i) => i.progress.quizCompleted || i.progress.readingsLearned).length,
      overallReadingAccuracy,
      groupTestCount: groupResults.length,
      groupTestAvg,
    },
  });
});

// GET /api/kanji/schedule
exports.getKanjiSchedule = asyncHandler(async (req, res) => {
  const [kanjis, progresses] = await Promise.all([
    Kanji.find().sort({ day: 1, globalOrder: 1 }).lean(),
    KanjiProgress.find().lean(),
  ]);

  const progressMap = new Map(progresses.map((p) => [String(p.kanjiId), p]));
  const byDay = new Map();

  for (const k of kanjis) {
    if (!byDay.has(k.day)) {
      byDay.set(k.day, { day: k.day, lessons: new Set(), lessonLabels: new Set(), items: [] });
    }
    const entry = byDay.get(k.day);
    entry.lessons.add(k.lesson);
    entry.lessonLabels.add(`L${k.lesson} ${k.lessonTitleEn}`);
    entry.items.push(serializeKanjiWithProgress(k, progressMap.get(String(k._id))));
  }

  const days = Array.from(byDay.values()).map((d) => ({
    day: d.day,
    lessons: Array.from(d.lessons),
    lessonLabels: Array.from(d.lessonLabels),
    stats: summarizeGroup(d.items),
    characters: d.items.map((i) => ({
      _id: i._id,
      character: i.character,
      meaning: i.meaning,
      lesson: i.lesson,
      status: i.progress.status,
      currentPhase: i.progress.currentPhase,
      handwritingAttempts: i.progress.handwritingAttempts,
      isWeak: i.progress.isWeak,
    })),
  }));

  res.json({
    success: true,
    data: {
      days,
      totalDays: days.length,
    },
  });
});

// GET /api/kanji/lesson/:lessonNumber
exports.getKanjiLessonDetail = asyncHandler(async (req, res) => {
  const lessonNumber = Number(req.params.lessonNumber);
  if (!Number.isInteger(lessonNumber) || lessonNumber < 1 || lessonNumber > 20) {
    return res.status(400).json({ success: false, message: 'Lesson number must be between 1 and 20.' });
  }

  const kanjis = await Kanji.find({ lesson: lessonNumber }).sort({ orderInLesson: 1 }).lean();
  if (kanjis.length === 0) {
    return res.status(404).json({ success: false, message: `Kanji lesson ${lessonNumber} not found.` });
  }

  const ids = kanjis.map((k) => k._id);
  const progresses = await KanjiProgress.find({ kanjiId: { $in: ids } }).lean();
  const progressMap = new Map(progresses.map((p) => [String(p.kanjiId), p]));
  const items = kanjis.map((k) => serializeKanjiWithProgress(k, progressMap.get(String(k._id))));

  const partA = items.filter((i) => i.subGroup === 'A');
  const partB = items.filter((i) => i.subGroup === 'B');

  res.json({
    success: true,
    data: {
      lesson: lessonNumber,
      lessonTitleJa: kanjis[0].lessonTitleJa,
      lessonTitleEn: kanjis[0].lessonTitleEn,
      stats: summarizeGroup(items),
      partA: { label: 'Group A (Kanji 1–5)', stats: summarizeGroup(partA), items: partA },
      partB: { label: 'Group B (Kanji 6–10)', stats: summarizeGroup(partB), items: partB },
      prevLesson: lessonNumber > 1 ? lessonNumber - 1 : null,
      nextLesson: lessonNumber < 20 ? lessonNumber + 1 : null,
    },
  });
});

// GET /api/kanji/day/:day
exports.getKanjiDayDetail = asyncHandler(async (req, res) => {
  const day = Number(req.params.day);
  if (!Number.isInteger(day) || day < 1 || day > 30) {
    return res.status(400).json({ success: false, message: 'Day must be between 1 and 30.' });
  }

  const kanjis = await Kanji.find({ day }).sort({ globalOrder: 1 }).lean();
  if (kanjis.length === 0) {
    return res.status(404).json({ success: false, message: `Schedule day ${day} not found.` });
  }

  const ids = kanjis.map((k) => k._id);
  const progresses = await KanjiProgress.find({ kanjiId: { $in: ids } }).lean();
  const progressMap = new Map(progresses.map((p) => [String(p.kanjiId), p]));
  const items = kanjis.map((k) => serializeKanjiWithProgress(k, progressMap.get(String(k._id))));

  res.json({
    success: true,
    data: {
      day,
      stats: summarizeGroup(items),
      items,
      prevDay: day > 1 ? day - 1 : null,
      nextDay: day < 30 ? day + 1 : null,
    },
  });
});

// GET /api/kanji/:id (NEVER marks kanji completed just by opening it!)
exports.getSingleKanji = asyncHandler(async (req, res) => {
  const kanji = await resolveKanji(req.params.id);
  if (!kanji) {
    return res.status(404).json({ success: false, message: 'Kanji not found.' });
  }

  const [progressDoc, prevKanji, nextKanji, lessonSiblings] = await Promise.all([
    KanjiProgress.findOne({ kanjiId: kanji._id }).lean(),
    Kanji.findOne({ globalOrder: kanji.globalOrder - 1 }).select('_id character lesson day').lean(),
    Kanji.findOne({ globalOrder: kanji.globalOrder + 1 }).select('_id character lesson day').lean(),
    Kanji.find({ lesson: kanji.lesson }).sort({ orderInLesson: 1 }).select('_id character orderInLesson subGroup').lean(),
  ]);

  res.json({
    success: true,
    data: {
      ...serializeKanjiWithProgress(kanji, progressDoc),
      prevKanji,
      nextKanji,
      lessonSiblings,
    },
  });
});

async function getOrCreateProgress(kanji) {
  let doc = await KanjiProgress.findOne({ kanjiId: kanji._id });
  if (!doc) {
    doc = new KanjiProgress({
      kanjiId: kanji._id,
      character: kanji.character,
      lesson: kanji.lesson,
      day: kanji.day,
    });
  }
  return doc;
}

// POST /api/kanji/:id/stroke-complete
exports.completeStrokeOrder = asyncHandler(async (req, res) => {
  const kanji = await resolveKanji(req.params.id);
  if (!kanji) return res.status(404).json({ success: false, message: 'Kanji not found.' });

  const progress = await getOrCreateProgress(kanji);
  progress.strokeOrderWatched = true;
  progress.strokeOrderWatchCount += 1;
  progress.lastPractised = new Date();
  progress.recomputePhaseAndStatus();
  await progress.save();

  res.json({ success: true, data: progress.toObject() });
});

// POST /api/kanji/:id/handwriting-attempt
exports.submitHandwritingAttempt = asyncHandler(async (req, res) => {
  const kanji = await resolveKanji(req.params.id);
  if (!kanji) return res.status(404).json({ success: false, message: 'Kanji not found.' });

  const progress = await getOrCreateProgress(kanji);
  if (!progress.strokeOrderWatched) {
    return res.status(400).json({
      success: false,
      message: 'Please complete the stroke-order teaching first before handwriting practice.',
    });
  }

  const { userStrokeCount = 0, inkPixels = 0, score = 0, passed = false, mode = 'trace' } = req.body || {};

  // Strictly block blank/empty submissions!
  if (Number(userStrokeCount) < 1 || Number(inkPixels) < 40) {
    return res.status(400).json({
      success: false,
      message: 'Please draw the kanji on the practice grid before submitting an attempt.',
    });
  }

  const numericScore = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  const isPass = Boolean(passed) && numericScore >= 40;

  progress.handwritingAttempts += 1;
  if (isPass) {
    progress.handwritingPassedCount += 1;
  } else {
    progress.handwritingErrors += 1;
  }
  if (numericScore > progress.handwritingBestScore) {
    progress.handwritingBestScore = numericScore;
  }

  progress.handwritingHistory.push({
    attemptNumber: progress.handwritingAttempts,
    score: numericScore,
    passed: isPass,
    mode: String(mode || 'trace'),
  });
  if (progress.handwritingHistory.length > 30) {
    progress.handwritingHistory = progress.handwritingHistory.slice(-30);
  }

  progress.lastPractised = new Date();
  progress.recomputePhaseAndStatus();
  await progress.save();

  res.json({
    success: true,
    data: {
      progress: progress.toObject(),
      attemptNumber: progress.handwritingAttempts,
      remainingToUnlock: Math.max(0, 10 - progress.handwritingAttempts),
      passed: isPass,
      score: numericScore,
    },
  });
});

// POST /api/kanji/:id/readings-complete
exports.completeReadings = asyncHandler(async (req, res) => {
  const kanji = await resolveKanji(req.params.id);
  if (!kanji) return res.status(404).json({ success: false, message: 'Kanji not found.' });

  const progress = await getOrCreateProgress(kanji);
  if (!progress.strokeOrderWatched) {
    return res.status(400).json({
      success: false,
      message: 'Complete stroke-order teaching first.',
    });
  }
  if (progress.handwritingAttempts < 10) {
    return res.status(400).json({
      success: false,
      message: `Complete at least 10 handwriting attempts first (${progress.handwritingAttempts}/10 done).`,
    });
  }

  progress.readingsLearned = true;
  progress.lastPractised = new Date();
  progress.recomputePhaseAndStatus();
  await progress.save();

  res.json({ success: true, data: progress.toObject() });
});

async function buildTenQuestions(kanji) {
  // Draw distractors from same lesson first, then nearby lessons
  const sameLesson = await Kanji.find({ lesson: kanji.lesson, _id: { $ne: kanji._id } }).lean();
  const extra =
    sameLesson.length >= 8
      ? []
      : await Kanji.find({ lesson: { $ne: kanji.lesson } }).limit(24).lean();
  const distractorPool = shuffle([...sameLesson, ...extra]);

  const pickDistinct = (count, fn, excludeVal) => {
    const out = [];
    const seen = new Set([excludeVal]);
    for (const d of distractorPool) {
      const val = fn(d);
      if (val && !seen.has(val)) {
        seen.add(val);
        out.push(val);
        if (out.length === count) break;
      }
    }
    return out;
  };

  const cleanKun = (kanji.kunYomi || []).map((r) => r.replace(/\./g, '')).filter(Boolean);
  const cleanOn = (kanji.onYomi || []).filter(Boolean);
  const mainHiraReading = cleanKun[0] || kanji.vocab?.[0]?.reading || cleanOn[0] || '';
  const mainReadPair = primaryReading(kanji);
  const vocab0 = kanji.vocab?.[0] || { word: kanji.character, reading: mainHiraReading, meaning: kanji.meaning };
  const vocab1 = kanji.vocab?.[1] || vocab0;
  const vocab2 = kanji.vocab?.[2] || vocab1;
  const plainSent = sentencePlainText(kanji.sentence);

  // Q1: Kanji meaning recognition (Kanji → English meaning)
  const q1Correct = kanji.meaning;
  const q1Options = shuffle([q1Correct, ...pickDistinct(3, (d) => d.meaning, q1Correct)]);

  // Q2: Meaning identification (English meaning → choose correct kanji)
  const q2Correct = kanji.character;
  const q2Options = shuffle([q2Correct, ...pickDistinct(3, (d) => d.character, q2Correct)]);

  // Q3: Match kanji to meaning pair
  const q3Correct = `${kanji.character} = ${kanji.meaning}`;
  const q3Distractors = pickDistinct(3, (d) => `${d.character} = ${d.meaning}`, q3Correct);
  // Make sure distractors mix wrong pairings too
  const q3Alt = distractorPool.slice(0, 3).map((d) => `${kanji.character} = ${d.meaning}`);
  const q3Options = shuffle([q3Correct, ...(q3Alt.length === 3 ? q3Alt : q3Distractors)]);

  // Q4: Context recognition (pick kanji that fits the simple vocab meaning clue)
  const q4Correct = kanji.character;
  const q4Options = shuffle([q4Correct, ...pickDistinct(3, (d) => d.character, q4Correct)]);

  // Q5: Listening recognition in context (audio hidden text initially)
  const q5Distractors = [];
  const seenWords = new Set([vocab0.meaning]);
  for (const d of distractorPool) {
    const v = d.vocab?.[0];
    if (v && !seenWords.has(v.meaning)) {
      seenWords.add(v.meaning);
      q5Distractors.push({ value: v.word, label: v.meaning, reveal: `${v.word}（${v.reading}）` });
      if (q5Distractors.length === 3) break;
    }
  }
  const q5Options = shuffle([
    { value: vocab0.word, label: vocab0.meaning, reveal: `${vocab0.word}（${vocab0.reading}）` },
    ...q5Distractors,
  ]);

  // Q6: Furigana reading (Kanji → primary hiragana/reading)
  const q6Correct = mainHiraReading;
  const q6Options = shuffle([
    q6Correct,
    ...pickDistinct(
      3,
      (d) => ((d.kunYomi || [])[0] || d.vocab?.[0]?.reading || (d.onYomi || [])[0] || '').replace(/\./g, ''),
      q6Correct
    ),
  ]);

  // Q7: Kun-yomi & On-yomi recognition
  const q7Correct = mainReadPair;
  const q7Options = shuffle([q7Correct, ...pickDistinct(3, (d) => primaryReading(d), q7Correct)]);

  // Q8: Vocabulary pronunciation (word → correct hiragana reading)
  const q8Target = vocab1;
  const q8Correct = q8Target.reading;
  const q8Options = shuffle([
    q8Correct,
    ...pickDistinct(3, (d) => d.vocab?.[1]?.reading || d.vocab?.[0]?.reading, q8Correct),
  ]);

  // Q9: Identify kanji from hiragana reading
  const q9Correct = kanji.character;
  const q9Options = shuffle([q9Correct, ...pickDistinct(3, (d) => d.character, q9Correct)]);

  // Q10: Understand the kanji in a full sentence with furigana
  const q10Correct = kanji.sentence?.english || '';
  const q10Options = shuffle([
    q10Correct,
    ...pickDistinct(3, (d) => d.sentence?.english, q10Correct),
  ]);

  return [
    // Questions 1–5: Recognition & Meaning
    {
      index: 1,
      group: 'meaning',
      type: 'meaning_recognition',
      title: 'Question 1 of 10 · Meaning Recognition',
      prompt: 'What is the English meaning of this kanji?',
      displayKanji: kanji.character,
      options: q1Options.map((v) => ({ value: v, label: v })),
      correctAnswer: q1Correct,
      pronounceText: mainHiraReading,
      hint: `Think of the word ${vocab0.word} (${vocab0.reading}).`,
      explanation: `${kanji.character} means "${kanji.meaning}". Reading: ${mainReadPair}.`,
    },
    {
      index: 2,
      group: 'meaning',
      type: 'meaning_to_kanji',
      title: 'Question 2 of 10 · Meaning Identification',
      prompt: `Which kanji means "${kanji.meaning}"?`,
      displayMeaning: kanji.meaning,
      options: q2Options.map((v) => ({ value: v, label: v, isKanji: true })),
      correctAnswer: q2Correct,
      pronounceText: mainHiraReading,
      hint: `Remember the ${kanji.strokeCount}-stroke kanji you just wrote 10 times!`,
      explanation: `Yes! ${kanji.character} means "${kanji.meaning}".`,
    },
    {
      index: 3,
      group: 'meaning',
      type: 'kanji_match',
      title: 'Question 3 of 10 · Match Kanji & Meaning',
      prompt: `Choose the correct match for ${kanji.character}.`,
      displayKanji: kanji.character,
      options: q3Options.map((v) => ({ value: v, label: v })),
      correctAnswer: q3Correct,
      pronounceText: mainHiraReading,
      hint: `Look closely at the kanji ${kanji.character} and recall its lesson theme (${kanji.lessonTitleEn}).`,
      explanation: `Correct! ${kanji.character} matches "${kanji.meaning}".`,
    },
    {
      index: 4,
      group: 'meaning',
      type: 'context_recognition',
      title: 'Question 4 of 10 · Context Recognition',
      prompt: `You want to say "${vocab2.meaning}" (${vocab2.reading}). Which kanji belongs to this word?`,
      displayMeaning: vocab2.meaning,
      options: q4Options.map((v) => ({ value: v, label: v, isKanji: true })),
      correctAnswer: q4Correct,
      pronounceText: vocab2.reading,
      hint: `This word uses ${kanji.character} meaning "${kanji.meaning}".`,
      explanation: `${vocab2.word}（${vocab2.reading}）uses ${kanji.character} and means "${vocab2.meaning}".`,
    },
    {
      index: 5,
      group: 'meaning',
      type: 'audio_vocab_meaning',
      title: 'Question 5 of 10 · Listening in Context',
      prompt: 'Listen to this word! What does it mean?',
      audioText: vocab0.reading || vocab0.word,
      hideTextUntilAnswered: true,
      options: q5Options,
      correctAnswer: vocab0.word,
      pronounceText: vocab0.reading || vocab0.word,
      hint: 'Tap Play Word again slowly and match the sound to its English meaning.',
      explanation: `You heard ${vocab0.word}（${vocab0.reading}）, which means "${vocab0.meaning}".`,
    },
    // Questions 6–10: Reading, Furigana & Sentence
    {
      index: 6,
      group: 'reading',
      type: 'furigana_reading',
      title: 'Question 6 of 10 · Furigana Reading',
      prompt: `Which hiragana reading belongs to ${kanji.character}?`,
      displayKanji: kanji.character,
      options: q6Options.map((v) => ({ value: v, label: v })),
      correctAnswer: q6Correct,
      pronounceText: q6Correct,
      hint: `${kanji.kunUsageNote || kanji.onUsageNote || `Think of ${vocab0.reading}.`}`,
      explanation: `${kanji.character} is read "${q6Correct}". ${kanji.kunUsageNote || ''}`.trim(),
    },
    {
      index: 7,
      group: 'reading',
      type: 'kun_on_recognition',
      title: 'Question 7 of 10 · Kun-yomi & On-yomi',
      prompt: `Choose the correct kun-yomi / on-yomi pair for ${kanji.character}.`,
      displayKanji: kanji.character,
      options: q7Options.map((v) => ({ value: v, label: v })),
      correctAnswer: q7Correct,
      pronounceText: mainHiraReading,
      hint: `Kun-yomi is written in hiragana; on-yomi is written in katakana.`,
      explanation: `${kanji.character} has kun-yomi: ${(kanji.kunYomi || []).join(', ') || 'none'} and on-yomi: ${(kanji.onYomi || []).join(', ') || 'none'}.`,
    },
    {
      index: 8,
      group: 'reading',
      type: 'vocab_pronunciation',
      title: 'Question 8 of 10 · Vocabulary Pronunciation',
      prompt: `How do you pronounce the word ${q8Target.word} (${q8Target.meaning})?`,
      displayKanji: q8Target.word,
      options: q8Options.map((v) => ({ value: v, label: v })),
      correctAnswer: q8Correct,
      pronounceText: q8Correct,
      hint: q8Target.howToRead || `Listen carefully to each syllable of ${q8Target.word}.`,
      explanation: `${q8Target.word} is read "${q8Correct}" (${q8Target.meaning}). ${q8Target.howToRead || ''}`.trim(),
    },
    {
      index: 9,
      group: 'reading',
      type: 'hiragana_to_kanji',
      title: 'Question 9 of 10 · Hiragana to Kanji',
      prompt: `Which kanji matches the reading "${mainHiraReading}"?`,
      displayFurigana: mainHiraReading,
      options: q9Options.map((v) => ({ value: v, label: v, isKanji: true })),
      correctAnswer: q9Correct,
      pronounceText: mainHiraReading,
      hint: `It means "${kanji.meaning}".`,
      explanation: `${kanji.character} is read "${mainHiraReading}" and means "${kanji.meaning}".`,
    },
    {
      index: 10,
      group: 'reading',
      type: 'sentence_understanding',
      title: 'Question 10 of 10 · Sentence Understanding',
      prompt: 'Read the sentence with furigana. What does it mean?',
      sentenceParts: kanji.sentence?.parts || [],
      audioText: plainSent,
      options: q10Options.map((v) => ({ value: v, label: v })),
      correctAnswer: q10Correct,
      pronounceText: plainSent,
      hint: `Find ${kanji.character} (${kanji.meaning}) inside the sentence!`,
      explanation: `"${plainSent}" means "${q10Correct}".`,
    },
  ];
}

// GET /api/kanji/:id/quiz
exports.getKanjiQuiz = asyncHandler(async (req, res) => {
  const kanji = await resolveKanji(req.params.id);
  if (!kanji) return res.status(404).json({ success: false, message: 'Kanji not found.' });

  const progress = await KanjiProgress.findOne({ kanjiId: kanji._id }).lean();
  if (!progress || !progress.readingsLearned) {
    return res.status(400).json({
      success: false,
      message: 'Please complete stroke order, 10 handwriting attempts, and the furigana & readings lesson before starting the 10 questions.',
    });
  }

  const questions = await buildTenQuestions(kanji);
  res.json({
    success: true,
    data: {
      kanjiId: kanji._id,
      character: kanji.character,
      meaning: kanji.meaning,
      total: 10,
      questions,
    },
  });
});

// POST /api/kanji/:id/quiz
exports.submitKanjiQuiz = asyncHandler(async (req, res) => {
  const kanji = await resolveKanji(req.params.id);
  if (!kanji) return res.status(404).json({ success: false, message: 'Kanji not found.' });

  const progress = await getOrCreateProgress(kanji);
  if (!progress.strokeOrderWatched || progress.handwritingAttempts < 10 || !progress.readingsLearned) {
    return res.status(400).json({
      success: false,
      message: 'Please finish Stroke Order, 10 Handwriting Attempts, and Readings before submitting the quiz.',
    });
  }

  const { answers = [] } = req.body || {};
  if (!Array.isArray(answers) || answers.length !== 10) {
    return res.status(400).json({
      success: false,
      message: 'Exactly 10 question answers are required.',
    });
  }

  const sanitized = answers.map((a) => ({
    questionType: String(a.questionType || 'unknown'),
    selected: String(a.selected || ''),
    isCorrect: Boolean(a.isCorrect),
    attempts: Math.max(1, Number(a.attempts) || 1),
  }));

  const score = sanitized.filter((a) => a.isCorrect && a.attempts === 1).length;
  const totalWrong = sanitized.reduce((sum, a) => sum + (a.isCorrect ? a.attempts - 1 : a.attempts), 0);
  const readingQs = sanitized.slice(5);
  const readingFirstTry = readingQs.filter((a) => a.isCorrect && a.attempts === 1).length;
  const readingAccuracy = Math.round((readingFirstTry / Math.max(1, readingQs.length)) * 100);

  progress.quizCompleted = true;
  progress.quizScore = score;
  progress.quizTotal = 10;
  progress.quizBestScore = Math.max(progress.quizBestScore || 0, score);
  progress.quizWrongCount += totalWrong;
  progress.readingAccuracy = readingAccuracy;
  progress.quizAnswers = sanitized;
  progress.lastPractised = new Date();
  progress.recomputePhaseAndStatus();
  await progress.save();

  res.json({
    success: true,
    data: {
      score,
      total: 10,
      readingAccuracy,
      wrongAttempts: totalWrong,
      status: progress.status,
      isWeak: progress.isWeak,
      progress: progress.toObject(),
    },
  });
});

// GET /api/kanji/weak
exports.getWeakKanji = asyncHandler(async (req, res) => {
  const weakProgresses = await KanjiProgress.find({
    $or: [{ isWeak: true }, { handwritingErrors: { $gte: 3 } }, { quizWrongCount: { $gte: 2 } }],
  })
    .sort({ quizWrongCount: -1, handwritingErrors: -1, lastPractised: 1 })
    .lean();

  if (weakProgresses.length === 0) {
    return res.json({ success: true, data: { items: [] } });
  }

  const ids = weakProgresses.map((p) => p.kanjiId);
  const kanjis = await Kanji.find({ _id: { $in: ids } }).lean();
  const kMap = new Map(kanjis.map((k) => [String(k._id), k]));

  const items = weakProgresses
    .map((p) => {
      const k = kMap.get(String(p.kanjiId));
      return k ? serializeKanjiWithProgress(k, p) : null;
    })
    .filter(Boolean);

  res.json({ success: true, data: { items } });
});

// GET /api/kanji/revision
exports.getKanjiRevision = asyncHandler(async (req, res) => {
  const limit = Math.min(20, Math.max(1, Number(req.query.count) || 8));

  const learnedProgresses = await KanjiProgress.find({
    $or: [{ quizCompleted: true }, { readingsLearned: true }, { handwritingAttempts: { $gte: 1 } }],
  })
    .sort({ isWeak: -1, lastPractised: 1 })
    .lean();

  if (learnedProgresses.length === 0) {
    return res.json({
      success: true,
      data: {
        eligibleCount: 0,
        weakCount: 0,
        tasks: [],
        message: 'Complete at least one kanji lesson first to unlock Daily Kanji Revision!',
      },
    });
  }

  const ids = learnedProgresses.map((p) => p.kanjiId);
  const [learnedKanjis, allKanjis] = await Promise.all([
    Kanji.find({ _id: { $in: ids } }).lean(),
    Kanji.find().select('_id character meaning kunYomi onYomi lesson vocab').lean(),
  ]);
  const kMap = new Map(learnedKanjis.map((k) => [String(k._id), k]));

  // Prioritize weak kanji, then oldest practiced
  const ordered = learnedProgresses
    .map((p) => {
      const k = kMap.get(String(p.kanjiId));
      return k ? { kanji: k, progress: p } : null;
    })
    .filter(Boolean);

  const selected = ordered.slice(0, limit);
  const taskTypes = ['recognition', 'reading', 'handwriting'];

  const tasks = selected.map(({ kanji, progress }, idx) => {
    const type = taskTypes[idx % taskTypes.length];
    const distractors = shuffle(allKanjis.filter((d) => String(d._id) !== String(kanji._id)));

    if (type === 'handwriting') {
      return {
        kanjiId: kanji._id,
        character: kanji.character,
        meaning: kanji.meaning,
        lesson: kanji.lesson,
        strokeCount: kanji.strokeCount,
        type: 'handwriting',
        prompt: `Write the kanji for "${kanji.meaning}" (${primaryReading(kanji)}) from memory.`,
        isWeak: progress.isWeak,
      };
    }

    if (type === 'reading') {
      const correct = primaryReading(kanji);
      const opts = [correct];
      const seen = new Set([correct]);
      for (const d of distractors) {
        const r = primaryReading(d);
        if (r && !seen.has(r)) {
          seen.add(r);
          opts.push(r);
          if (opts.length === 4) break;
        }
      }
      return {
        kanjiId: kanji._id,
        character: kanji.character,
        meaning: kanji.meaning,
        lesson: kanji.lesson,
        type: 'reading',
        prompt: `What is the reading of ${kanji.character}?`,
        options: shuffle(opts),
        correctAnswer: correct,
        explanation: `${kanji.character} means "${kanji.meaning}". Kun: ${(kanji.kunYomi || []).join(', ') || '—'} · On: ${(kanji.onYomi || []).join(', ') || '—'}`,
        isWeak: progress.isWeak,
      };
    }

    // recognition
    const correct = kanji.meaning;
    const opts = [correct];
    const seen = new Set([correct]);
    for (const d of distractors) {
      if (d.meaning && !seen.has(d.meaning)) {
        seen.add(d.meaning);
        opts.push(d.meaning);
        if (opts.length === 4) break;
      }
    }
    return {
      kanjiId: kanji._id,
      character: kanji.character,
      meaning: kanji.meaning,
      lesson: kanji.lesson,
      type: 'recognition',
      prompt: `What does ${kanji.character} mean?`,
      options: shuffle(opts),
      correctAnswer: correct,
      explanation: `${kanji.character} (${primaryReading(kanji)}) means "${kanji.meaning}".`,
      isWeak: progress.isWeak,
    };
  });

  res.json({
    success: true,
    data: {
      eligibleCount: ordered.length,
      weakCount: ordered.filter((o) => o.progress.isWeak).length,
      tasks,
    },
  });
});

// POST /api/kanji/:id/revision-answer
exports.submitRevisionAnswer = asyncHandler(async (req, res) => {
  const kanji = await resolveKanji(req.params.id);
  if (!kanji) return res.status(404).json({ success: false, message: 'Kanji not found.' });

  const { isCorrect = false, type = 'recognition' } = req.body || {};
  const progress = await getOrCreateProgress(kanji);
  progress.revisionCount += 1;
  if (isCorrect) {
    progress.revisionCorrect += 1;
  } else {
    progress.revisionWrong += 1;
    if (type === 'handwriting') progress.handwritingErrors += 1;
  }
  progress.lastPractised = new Date();
  progress.recomputePhaseAndStatus();
  await progress.save();

  res.json({ success: true, data: progress.toObject() });
});

// ==========================================================================
// PROGRESSIVE CUMULATIVE GROUP TESTING (Groups 1..30: 7, 14, 21, 28... 200)
// ==========================================================================

// GET /api/kanji/groups
exports.getKanjiGroups = asyncHandler(async (req, res) => {
  const [kanjis, progresses, results] = await Promise.all([
    Kanji.find().sort({ globalOrder: 1 }).lean(),
    KanjiProgress.find().lean(),
    KanjiGroupResult.find().sort({ completedAt: -1 }).lean(),
  ]);

  const progressMap = new Map(progresses.map((p) => [String(p.kanjiId), p]));
  const resultsByGroup = new Map();
  for (const r of results) {
    if (!resultsByGroup.has(r.groupNumber)) resultsByGroup.set(r.groupNumber, []);
    resultsByGroup.get(r.groupNumber).push(r);
  }

  const groups = [];
  for (let day = 1; day <= 30; day++) {
    const groupKanjis = kanjis.filter((k) => k.day === day);
    const cumulativeKanjis = kanjis.filter((k) => k.day <= day);
    const learnedInGroup = groupKanjis.filter((k) => progressMap.get(String(k._id))?.quizCompleted).length;
    const learnedCumulative = cumulativeKanjis.filter((k) => progressMap.get(String(k._id))?.quizCompleted).length;
    const gResults = resultsByGroup.get(day) || [];
    const bestScore = gResults.length ? Math.max(...gResults.map((r) => r.scorePercent)) : null;
    const lastResult = gResults[0] || null;

    groups.push({
      groupNumber: day,
      label: `Group ${day}`,
      groupCount: groupKanjis.length,
      cumulativeStart: 1,
      cumulativeEnd: cumulativeKanjis.length,
      learnedInGroup,
      learnedCumulative,
      characters: groupKanjis.map((k) => ({
        _id: k._id,
        character: k.character,
        meaning: k.meaning,
        lesson: k.lesson,
        status: progressMap.get(String(k._id))?.status || 'not_started',
      })),
      attempts: gResults.length,
      bestScore,
      lastScore: lastResult ? lastResult.scorePercent : null,
      lastCompletedAt: lastResult ? lastResult.completedAt : null,
      passed: bestScore !== null && bestScore >= 70,
      weakKanji: lastResult ? lastResult.weakKanji : [],
      strongKanji: lastResult ? lastResult.strongKanji : [],
    });
  }

  const avgScore = results.length
    ? Math.round(results.reduce((s, r) => s + r.scorePercent, 0) / results.length)
    : 0;

  res.json({
    success: true,
    data: {
      groups,
      totalTestsTaken: results.length,
      cumulativeAccuracy: avgScore,
    },
  });
});

// GET /api/kanji/group-test/:groupNumber
exports.getKanjiGroupTest = asyncHandler(async (req, res) => {
  const groupNumber = Number(req.params.groupNumber);
  if (!Number.isInteger(groupNumber) || groupNumber < 1 || groupNumber > 30) {
    return res.status(400).json({ success: false, message: 'Group number must be between 1 and 30.' });
  }

  const allKanjis = await Kanji.find().sort({ globalOrder: 1 }).lean();
  const cumulativePool = allKanjis.filter((k) => k.day <= groupNumber);
  const currentGroupPool = allKanjis.filter((k) => k.day === groupNumber);
  const earlierPool = allKanjis.filter((k) => k.day < groupNumber);

  if (cumulativePool.length === 0) {
    return res.status(404).json({ success: false, message: 'No kanji found for this group.' });
  }

  // Question count scales progressively while ensuring both latest & earlier kanji appear
  const desiredCount = Math.min(28, Math.max(10, cumulativePool.length <= 14 ? cumulativePool.length : 18 + Math.min(10, Math.floor(groupNumber / 2))));
  const selected = [];
  const usedIds = new Set();

  // Guarantee coverage of the current group's kanji first
  for (const k of shuffle(currentGroupPool)) {
    if (selected.length < desiredCount && !usedIds.has(String(k._id))) {
      usedIds.add(String(k._id));
      selected.push(k);
    }
  }
  // Fill remaining (and for Group 2+, majority!) from previously learned groups
  for (const k of shuffle(earlierPool)) {
    if (selected.length < desiredCount && !usedIds.has(String(k._id))) {
      usedIds.add(String(k._id));
      selected.push(k);
    }
  }
  // If Group 1 has 7 kanji and desiredCount is 10, cycle 3 kanji with different question types
  const cycled = [...selected];
  let extraIdx = 0;
  while (cycled.length < desiredCount) {
    cycled.push(cumulativePool[extraIdx % cumulativePool.length]);
    extraIdx++;
  }

  const mixedItems = shuffle(cycled);
  const types = [
    'kanji_recognition',
    'meaning_id',
    'reading',
    'vocabulary',
    'furigana_to_kanji',
    'sentence_understanding',
  ];

  const pickOpts = (targetVal, pool, fn) => {
    const out = [targetVal];
    const seen = new Set([targetVal]);
    for (const d of shuffle(pool)) {
      const val = fn(d);
      if (val && !seen.has(val)) {
        seen.add(val);
        out.push(val);
        if (out.length === 4) break;
      }
    }
    return shuffle(out);
  };

  const questions = mixedItems.map((kanji, i) => {
    const qType = types[i % types.length];
    const distractorSource = cumulativePool.length >= 8 ? cumulativePool : allKanjis.slice(0, 20);
    const otherPool = distractorSource.filter((d) => String(d._id) !== String(kanji._id));
    const cleanKun = (kanji.kunYomi || []).map((r) => r.replace(/\./g, '')).filter(Boolean);
    const mainRead = cleanKun[0] || kanji.vocab?.[0]?.reading || (kanji.onYomi || [])[0] || '';
    const v0 = kanji.vocab?.[0] || { word: kanji.character, reading: mainRead, meaning: kanji.meaning };
    const plainSent = sentencePlainText(kanji.sentence);

    if (qType === 'kanji_recognition') {
      const opts = pickOpts(kanji.character, otherPool, (d) => d.character);
      return {
        index: i + 1,
        kanjiId: kanji._id,
        character: kanji.character,
        groupDay: kanji.day,
        lesson: kanji.lesson,
        type: qType,
        label: 'Kanji Recognition',
        prompt: `Which kanji means "${kanji.meaning}"?`,
        displayMeaning: kanji.meaning,
        options: opts.map((v) => ({ value: v, label: v, isKanji: true })),
        correctAnswer: kanji.character,
        pronounceText: mainRead,
        hint: `From Group ${kanji.day} (Lesson ${kanji.lesson}: ${kanji.lessonTitleEn}).`,
        explanation: `${kanji.character} means "${kanji.meaning}" (reading: ${primaryReading(kanji)}).`,
      };
    }

    if (qType === 'meaning_id') {
      const opts = pickOpts(kanji.meaning, otherPool, (d) => d.meaning);
      return {
        index: i + 1,
        kanjiId: kanji._id,
        character: kanji.character,
        groupDay: kanji.day,
        lesson: kanji.lesson,
        type: qType,
        label: 'Meaning Identification',
        prompt: `What does ${kanji.character} mean?`,
        displayKanji: kanji.character,
        options: opts.map((v) => ({ value: v, label: v })),
        correctAnswer: kanji.meaning,
        pronounceText: mainRead,
        hint: `Think of ${v0.word} (${v0.reading}).`,
        explanation: `${kanji.character} means "${kanji.meaning}". Reading: ${primaryReading(kanji)}.`,
      };
    }

    if (qType === 'reading') {
      const correct = primaryReading(kanji);
      const opts = pickOpts(correct, otherPool, (d) => primaryReading(d));
      return {
        index: i + 1,
        kanjiId: kanji._id,
        character: kanji.character,
        groupDay: kanji.day,
        lesson: kanji.lesson,
        type: qType,
        label: 'Reading',
        prompt: `Which reading belongs to ${kanji.character}?`,
        displayKanji: kanji.character,
        options: opts.map((v) => ({ value: v, label: v })),
        correctAnswer: correct,
        pronounceText: mainRead,
        hint: `Kun-yomi in hiragana, on-yomi in katakana.`,
        explanation: `${kanji.character} (${kanji.meaning}) is read: ${correct}.`,
      };
    }

    if (qType === 'vocabulary') {
      const correct = v0.reading;
      const opts = pickOpts(correct, otherPool, (d) => d.vocab?.[0]?.reading);
      return {
        index: i + 1,
        kanjiId: kanji._id,
        character: kanji.character,
        groupDay: kanji.day,
        lesson: kanji.lesson,
        type: qType,
        label: 'Vocabulary Reading',
        prompt: `How do you read ${v0.word} (${v0.meaning})?`,
        displayKanji: v0.word,
        options: opts.map((v) => ({ value: v, label: v })),
        correctAnswer: correct,
        pronounceText: v0.reading,
        hint: v0.howToRead || `Listen to ${kanji.character} inside this word.`,
        explanation: `${v0.word} is read "${v0.reading}" (${v0.meaning}).`,
      };
    }

    if (qType === 'furigana_to_kanji') {
      const opts = pickOpts(kanji.character, otherPool, (d) => d.character);
      return {
        index: i + 1,
        kanjiId: kanji._id,
        character: kanji.character,
        groupDay: kanji.day,
        lesson: kanji.lesson,
        type: qType,
        label: 'Furigana → Kanji',
        prompt: `Choose the kanji that matches "${mainRead}" (${kanji.meaning}).`,
        displayFurigana: mainRead,
        options: opts.map((v) => ({ value: v, label: v, isKanji: true })),
        correctAnswer: kanji.character,
        pronounceText: mainRead,
        hint: `Look for the ${kanji.strokeCount}-stroke kanji from Lesson ${kanji.lesson}.`,
        explanation: `${kanji.character} is read "${mainRead}" and means "${kanji.meaning}".`,
      };
    }

    // sentence_understanding
    const correct = kanji.sentence?.english || '';
    const opts = pickOpts(correct, otherPool, (d) => d.sentence?.english);
    return {
      index: i + 1,
      kanjiId: kanji._id,
      character: kanji.character,
      groupDay: kanji.day,
      lesson: kanji.lesson,
      type: qType,
      label: 'Sentence Understanding',
      prompt: 'What does this sentence mean?',
      sentenceParts: kanji.sentence?.parts || [],
      audioText: plainSent,
      options: opts.map((v) => ({ value: v, label: v })),
      correctAnswer: correct,
      pronounceText: plainSent,
      hint: `Spot ${kanji.character} (${kanji.meaning}) inside the sentence!`,
      explanation: `"${plainSent}" means "${correct}".`,
    };
  });

  res.json({
    success: true,
    data: {
      groupNumber,
      cumulativeStart: 1,
      cumulativeEnd: cumulativePool.length,
      coveredGroups: Array.from({ length: groupNumber }, (_, i) => i + 1),
      totalQuestions: questions.length,
      questions,
    },
  });
});

// POST /api/kanji/group-test/:groupNumber/submit
exports.submitKanjiGroupTest = asyncHandler(async (req, res) => {
  const groupNumber = Number(req.params.groupNumber);
  if (!Number.isInteger(groupNumber) || groupNumber < 1 || groupNumber > 30) {
    return res.status(400).json({ success: false, message: 'Group number must be between 1 and 30.' });
  }

  const { breakdown = [] } = req.body || {};
  if (!Array.isArray(breakdown) || breakdown.length === 0) {
    return res.status(400).json({ success: false, message: 'Quiz breakdown is required.' });
  }

  const allCumulative = await Kanji.countDocuments({ day: { $lte: groupNumber } });
  const totalQuestions = breakdown.length;
  const correctAnswers = breakdown.filter((b) => Boolean(b.isCorrect)).length;
  const scorePercent = Math.round((correctAnswers / totalQuestions) * 100);

  const byChar = new Map();
  for (const b of breakdown) {
    const ch = String(b.character || '');
    if (!ch) continue;
    if (!byChar.has(ch)) byChar.set(ch, { kanjiId: b.kanjiId, ok: 0, fail: 0 });
    const entry = byChar.get(ch);
    if (b.isCorrect) entry.ok += 1;
    else entry.fail += 1;
  }

  const strongKanji = [];
  const weakKanji = [];
  for (const [ch, stats] of byChar.entries()) {
    if (stats.fail > 0) weakKanji.push(ch);
    else if (stats.ok > 0) strongKanji.push(ch);
  }

  const resultDoc = await KanjiGroupResult.create({
    groupNumber,
    kanjiRangeStart: 1,
    kanjiRangeEnd: allCumulative,
    totalQuestions,
    correctAnswers,
    scorePercent,
    strongKanji,
    weakKanji,
    breakdown: breakdown.map((b) => ({
      kanjiId: mongoose.Types.ObjectId.isValid(b.kanjiId) ? b.kanjiId : undefined,
      character: String(b.character || ''),
      questionType: String(b.questionType || 'unknown'),
      isCorrect: Boolean(b.isCorrect),
    })),
  });

  // Update individual kanji revision stats without wiping any existing history
  for (const b of breakdown) {
    if (!b.character) continue;
    const kDoc = await Kanji.findOne({ character: b.character }).lean();
    if (!kDoc) continue;
    const prog = await getOrCreateProgress(kDoc);
    prog.revisionCount += 1;
    if (b.isCorrect) prog.revisionCorrect += 1;
    else prog.revisionWrong += 1;
    prog.lastPractised = new Date();
    prog.recomputePhaseAndStatus();
    await prog.save();
  }

  res.json({
    success: true,
    data: {
      result: resultDoc.toObject(),
      scorePercent,
      correctAnswers,
      totalQuestions,
      strongKanji,
      weakKanji,
      passed: scorePercent >= 70,
    },
  });
});
