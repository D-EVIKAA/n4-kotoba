const Lesson = require('../models/Lesson');
const Vocabulary = require('../models/Vocabulary');
const LearningProgress = require('../models/LearningProgress');
const QuizResult = require('../models/QuizResult');

/**
 * Computes mastery status strictly: a word is NEVER marked mastered after 1 correct answer.
 * Mastered requires at least 5 attempts, >= 4 correct, >= 80% accuracy, and last 2 answers correct.
 */
function computeMasteryStatus({ attempts, correctCount, incorrectCount, recentStreak, lastAnswerCorrect, isDifficult }) {
  if (attempts === 0) return 'new';

  const accuracy = correctCount / attempts;

  if (
    attempts >= 5 &&
    correctCount >= 4 &&
    accuracy >= 0.8 &&
    recentStreak >= 2 &&
    lastAnswerCorrect === true
  ) {
    return 'mastered';
  }

  if (isDifficult || lastAnswerCorrect === false || (incorrectCount > 0 && accuracy < 0.7)) {
    return 'needs_revision';
  }

  return 'learning';
}

async function syncLessonVocabCount(lessonId) {
  if (!lessonId) return;
  const count = await Vocabulary.countDocuments({ lessonId });
  await Lesson.findByIdAndUpdate(lessonId, { vocabularyCount: count });
  return count;
}

async function recordAnswerProgress({ vocabularyId, lessonId, isCorrect }) {
  let progress = await LearningProgress.findOne({ vocabularyId });
  if (!progress) {
    progress = new LearningProgress({
      vocabularyId,
      lessonId,
      status: 'new',
      correctCount: 0,
      incorrectCount: 0,
      attempts: 0,
      recentStreak: 0,
      isDifficult: false,
    });
  }

  progress.lessonId = lessonId;
  progress.attempts += 1;
  progress.lastAnswerCorrect = Boolean(isCorrect);
  progress.lastPractised = new Date();

  if (isCorrect) {
    progress.correctCount += 1;
    progress.recentStreak += 1;
    // Schedule next review further out as streak grows
    const daysAhead = Math.min(14, Math.max(1, progress.recentStreak));
    progress.nextReviewAt = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
    // Clear manual difficult flag only when mastered with strong streak
    if (progress.attempts >= 5 && progress.recentStreak >= 3) {
      progress.isDifficult = false;
    }
  } else {
    progress.incorrectCount += 1;
    progress.recentStreak = 0;
    progress.nextReviewAt = new Date(Date.now() + 10 * 60 * 1000); // review soon
  }

  progress.status = computeMasteryStatus(progress);
  await progress.save();

  await Lesson.findByIdAndUpdate(lessonId, { lastStudiedAt: new Date() });

  return progress;
}

async function getLessonStatsMap() {
  const progressDocs = await LearningProgress.find({}).lean();
  const map = new Map();

  for (const p of progressDocs) {
    const key = String(p.lessonId);
    if (!map.has(key)) {
      map.set(key, {
        mastered: 0,
        learning: 0,
        needsRevision: 0,
        practised: 0,
        correctTotal: 0,
        incorrectTotal: 0,
        attemptsTotal: 0,
      });
    }
    const stat = map.get(key);
    if (p.attempts > 0) stat.practised += 1;
    if (p.status === 'mastered') stat.mastered += 1;
    else if (p.status === 'needs_revision') stat.needsRevision += 1;
    else if (p.status === 'learning') stat.learning += 1;
    stat.correctTotal += p.correctCount || 0;
    stat.incorrectTotal += p.incorrectCount || 0;
    stat.attemptsTotal += p.attempts || 0;
  }

  return map;
}

function enrichLesson(lesson, statsMap) {
  const stat = statsMap.get(String(lesson._id)) || {
    mastered: 0,
    learning: 0,
    needsRevision: 0,
    practised: 0,
    correctTotal: 0,
    incorrectTotal: 0,
    attemptsTotal: 0,
  };
  const totalWords = lesson.vocabularyCount || 0;
  const wordsLearned = stat.mastered;
  const wordsPractised = stat.practised;
  const progressPercent =
    totalWords > 0
      ? Math.round(((stat.mastered + stat.learning * 0.5) / totalWords) * 100)
      : 0;
  const accuracy =
    stat.attemptsTotal > 0 ? Math.round((stat.correctTotal / stat.attemptsTotal) * 100) : 0;

  return {
    ...lesson,
    stats: {
      totalWords,
      wordsLearned,
      wordsPractised,
      needsRevision: stat.needsRevision,
      learning: stat.learning,
      remaining: Math.max(0, totalWords - wordsLearned),
      progressPercent: Math.min(100, progressPercent),
      accuracy,
      attemptsTotal: stat.attemptsTotal,
    },
  };
}

async function buildDailyActivitySeries(days = 14) {
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - (days - 1));

  const results = await QuizResult.find({ completedAt: { $gte: since } }).lean();
  const dayMap = new Map();

  for (let i = 0; i < days; i++) {
    const d = new Date(since);
    d.setDate(since.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    dayMap.set(key, {
      date: key,
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      questions: 0,
      correct: 0,
      sessions: 0,
      averageScore: 0,
      scoreSum: 0,
    });
  }

  for (const r of results) {
    const key = new Date(r.completedAt).toISOString().slice(0, 10);
    const bucket = dayMap.get(key);
    if (!bucket) continue;
    bucket.questions += r.totalQuestions || 0;
    bucket.correct += r.correctAnswers || 0;
    bucket.sessions += 1;
    bucket.scoreSum += r.score || 0;
  }

  return Array.from(dayMap.values()).map((b) => ({
    date: b.date,
    label: b.label,
    questions: b.questions,
    correct: b.correct,
    sessions: b.sessions,
    averageScore: b.sessions > 0 ? Math.round(b.scoreSum / b.sessions) : 0,
  }));
}

module.exports = {
  computeMasteryStatus,
  syncLessonVocabCount,
  recordAnswerProgress,
  getLessonStatsMap,
  enrichLesson,
  buildDailyActivitySeries,
};
