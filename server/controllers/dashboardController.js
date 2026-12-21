const Lesson = require('../models/Lesson');
const Vocabulary = require('../models/Vocabulary');
const LearningProgress = require('../models/LearningProgress');
const QuizResult = require('../models/QuizResult');
const {
  getLessonStatsMap,
  enrichLesson,
  buildDailyActivitySeries,
} = require('../services/progressService');
const { cleanLessonDescription } = require('../utils/hiragana');

async function getDashboard(req, res, next) {
  try {
    const [lessons, totalWords, progressDocs, quizCount, activitySeries, recentQuizzes] =
      await Promise.all([
        Lesson.find({}).sort({ order: 1, lessonNumber: 1 }).lean(),
        Vocabulary.countDocuments({}),
        LearningProgress.find({}).lean(),
        QuizResult.countDocuments({}),
        buildDailyActivitySeries(14),
        QuizResult.find({})
          .sort({ completedAt: -1 })
          .limit(5)
          .populate('lessonId', 'lessonNumber lessonName')
          .lean(),
      ]);

    const totalLessons = lessons.length;
    const completedLessons = lessons.filter((l) => l.isCompleted).length;

    let wordsLearned = 0;
    let wordsLearning = 0;
    let wordsNeedsRevision = 0;
    let wordsPractised = 0;
    let totalAttempts = 0;
    let totalCorrect = 0;
    let lastStudyDate = null;

    for (const p of progressDocs) {
      if (p.attempts > 0) wordsPractised += 1;
      if (p.status === 'mastered') wordsLearned += 1;
      else if (p.status === 'needs_revision') wordsNeedsRevision += 1;
      else if (p.status === 'learning') wordsLearning += 1;
      totalAttempts += p.attempts || 0;
      totalCorrect += p.correctCount || 0;
      if (p.lastPractised && (!lastStudyDate || p.lastPractised > lastStudyDate)) {
        lastStudyDate = p.lastPractised;
      }
    }

    if (recentQuizzes.length > 0 && (!lastStudyDate || recentQuizzes[0].completedAt > lastStudyDate)) {
      lastStudyDate = recentQuizzes[0].completedAt;
    }

    const wordsRemaining = Math.max(0, totalWords - wordsLearned);
    const overallProgressPercent =
      totalWords > 0
        ? Math.min(100, Math.round(((wordsLearned + wordsLearning * 0.5) / totalWords) * 100))
        : 0;
    const overallAccuracy =
      totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

    // Today's practice stats
    const todayKey = new Date().toISOString().slice(0, 10);
    const todayActivity = activitySeries.find((d) => d.date === todayKey) || {
      questions: 0,
      correct: 0,
      sessions: 0,
      averageScore: 0,
    };

    // Streak calculation (consecutive days with >= 1 session ending today or yesterday)
    let studyStreak = 0;
    for (let i = activitySeries.length - 1; i >= 0; i--) {
      if (activitySeries[i].sessions > 0) {
        studyStreak += 1;
      } else if (i < activitySeries.length - 1) {
        break;
      }
    }

    // Recently studied lesson (or first incomplete lesson as fallback)
    const statsMap = await getLessonStatsMap();
    const enrichedLessons = lessons.map((l) => ({
      ...enrichLesson(l, statsMap),
      description: cleanLessonDescription(l.description),
    }));
    const recentlyStudiedLesson =
      enrichedLessons
        .filter((l) => l.lastStudiedAt)
        .sort((a, b) => new Date(b.lastStudiedAt) - new Date(a.lastStudiedAt))[0] ||
      enrichedLessons.find((l) => !l.isCompleted) ||
      enrichedLessons[0] ||
      null;

    // Eligible words in completed lessons for Daily Practice
    const completedLessonIds = lessons.filter((l) => l.isCompleted).map((l) => l._id);
    const dailyEligibleWordCount = completedLessonIds.length
      ? await Vocabulary.countDocuments({ lessonId: { $in: completedLessonIds } })
      : 0;

    res.json({
      success: true,
      data: {
        totalWords,
        totalLessons,
        completedLessons,
        wordsLearned,
        wordsLearning,
        wordsNeedsRevision,
        wordsPractised,
        wordsRemaining,
        overallProgressPercent,
        overallAccuracy,
        quizCount,
        studyStreak,
        lastStudyDate,
        todayActivity,
        dailyEligibleWordCount,
        recentlyStudiedLesson,
        activitySeries,
        recentQuizzes,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getDashboard };
