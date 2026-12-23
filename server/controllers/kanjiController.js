const mongoose = require('mongoose');
const Kanji = require('../models/Kanji');
const KanjiProgress = require('../models/KanjiProgress');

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
    quizTotal: 5,
    quizBestScore: 0,
    quizWrongCount: 0,
    quizAnswers: [],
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

  res.json({
    success: true,
    data: {
      lessons,
      overall,
      weakCount: allItems.filter((i) => i.progress.isWeak).length,
      learnedCount: allItems.filter((i) => i.progress.quizCompleted || i.progress.readingsLearned).length,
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

async function buildFiveQuestions(kanji) {
  // Draw distractors from same lesson first, then nearby lessons
  const sameLesson = await Kanji.find({ lesson: kanji.lesson, _id: { $ne: kanji._id } }).lean();
  const extra =
    sameLesson.length >= 6
      ? []
      : await Kanji.find({ lesson: { $ne: kanji.lesson } }).limit(20).lean();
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

  // Q1: Show kanji → ask meaning
  const q1Correct = kanji.meaning;
  const q1Options = shuffle([q1Correct, ...pickDistinct(3, (d) => d.meaning, q1Correct)]);

  // Q2: Show kanji → ask reading
  const q2Correct = primaryReading(kanji);
  const q2Options = shuffle([q2Correct, ...pickDistinct(3, (d) => primaryReading(d), q2Correct)]);

  // Q3: Play audio → ask which vocabulary word was spoken
  const targetVocab = kanji.vocab?.[0] || {
    word: kanji.character,
    reading: (kanji.kunYomi?.[0] || kanji.onYomi?.[0] || '').replace(/\./g, ''),
    meaning: kanji.meaning,
  };
  const q3Distractors = [];
  const seenWords = new Set([`${targetVocab.word} (${targetVocab.meaning})`]);
  for (const d of distractorPool) {
    const v = d.vocab?.[0];
    if (!v) continue;
    const label = `${v.word} (${v.meaning})`;
    if (!seenWords.has(label)) {
      seenWords.add(label);
      q3Distractors.push({ value: v.word, label, reading: v.reading, meaning: v.meaning });
      if (q3Distractors.length === 3) break;
    }
  }
  const q3Options = shuffle([
    {
      value: targetVocab.word,
      label: `${targetVocab.word} (${targetVocab.meaning})`,
      reading: targetVocab.reading,
      meaning: targetVocab.meaning,
    },
    ...q3Distractors,
  ]);

  // Q4: Show furigana → identify correct kanji
  const q4Reading = (kanji.kunYomi?.[0] || kanji.onYomi?.[0] || targetVocab.reading || '').replace(/\./g, '');
  const q4Correct = kanji.character;
  const q4Options = shuffle([q4Correct, ...pickDistinct(3, (d) => d.character, q4Correct)]);

  // Q5: Show sentence with furigana → identify its English meaning
  const q5Correct = kanji.sentence?.english || '';
  const q5Options = shuffle([
    q5Correct,
    ...pickDistinct(3, (d) => d.sentence?.english, q5Correct),
  ]);

  return [
    {
      index: 1,
      type: 'meaning',
      title: 'Question 1 of 5 · Meaning',
      prompt: `What is the meaning of this kanji?`,
      displayKanji: kanji.character,
      options: q1Options.map((v) => ({ value: v, label: v })),
      correctAnswer: q1Correct,
      explanation: `${kanji.character} means "${kanji.meaning}". ${kanji.kunUsageNote || ''}`.trim(),
    },
    {
      index: 2,
      type: 'reading',
      title: 'Question 2 of 5 · Reading',
      prompt: `Which reading belongs to ${kanji.character}?`,
      displayKanji: kanji.character,
      options: q2Options.map((v) => ({ value: v, label: v })),
      correctAnswer: q2Correct,
      explanation: `${kanji.character} is read: kun-yomi ${(kanji.kunYomi || []).join(', ') || '—'} · on-yomi ${(kanji.onYomi || []).join(', ') || '—'}.`,
    },
    {
      index: 3,
      type: 'audio_vocab',
      title: 'Question 3 of 5 · Listening',
      prompt: 'Listen carefully! Which vocabulary word was spoken?',
      audioText: targetVocab.reading || targetVocab.word,
      hideTextUntilAnswered: true,
      options: q3Options.map((o) => ({ value: o.value, label: o.meaning, reveal: `${o.value}（${o.reading}）` })),
      correctAnswer: targetVocab.word,
      explanation: `The spoken word was ${targetVocab.word}（${targetVocab.reading}）, meaning "${targetVocab.meaning}". ${targetVocab.howToRead || ''}`.trim(),
    },
    {
      index: 4,
      type: 'furigana_to_kanji',
      title: 'Question 4 of 5 · Kanji Recognition',
      prompt: `Which kanji matches the reading "${q4Reading}" (${kanji.meaning})?`,
      displayFurigana: q4Reading,
      options: q4Options.map((v) => ({ value: v, label: v, isKanji: true })),
      correctAnswer: q4Correct,
      explanation: `${kanji.character} is read "${q4Reading}" and means "${kanji.meaning}".`,
    },
    {
      index: 5,
      type: 'sentence_meaning',
      title: 'Question 5 of 5 · Sentence Reading',
      prompt: 'What does this sentence mean?',
      sentenceParts: kanji.sentence?.parts || [],
      audioText: sentencePlainText(kanji.sentence),
      options: q5Options.map((v) => ({ value: v, label: v })),
      correctAnswer: q5Correct,
      explanation: `"${sentencePlainText(kanji.sentence)}" means "${q5Correct}".`,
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
      message: 'Please complete stroke order, 10 handwriting attempts, and the furigana & readings lesson before starting the 5 questions.',
    });
  }

  const questions = await buildFiveQuestions(kanji);
  res.json({
    success: true,
    data: {
      kanjiId: kanji._id,
      character: kanji.character,
      meaning: kanji.meaning,
      total: 5,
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
  if (!Array.isArray(answers) || answers.length !== 5) {
    return res.status(400).json({
      success: false,
      message: 'Exactly 5 question answers are required.',
    });
  }

  const sanitized = answers.map((a) => ({
    questionType: String(a.questionType || 'unknown'),
    selected: String(a.selected || ''),
    isCorrect: Boolean(a.isCorrect),
    attempts: Math.max(1, Number(a.attempts) || 1),
  }));

  // Score counts first-try correct answers toward mastery, while requiring user to complete all 5
  const score = sanitized.filter((a) => a.isCorrect && a.attempts === 1).length;
  const totalWrong = sanitized.reduce((sum, a) => sum + (a.isCorrect ? a.attempts - 1 : a.attempts), 0);

  progress.quizCompleted = true;
  progress.quizScore = score;
  progress.quizTotal = 5;
  progress.quizBestScore = Math.max(progress.quizBestScore || 0, score);
  progress.quizWrongCount += totalWrong;
  progress.quizAnswers = sanitized;
  progress.lastPractised = new Date();
  progress.recomputePhaseAndStatus();
  await progress.save();

  res.json({
    success: true,
    data: {
      score,
      total: 5,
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
