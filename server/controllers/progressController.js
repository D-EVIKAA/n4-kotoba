const Lesson = require('../models/Lesson');
const Vocabulary = require('../models/Vocabulary');
const LearningProgress = require('../models/LearningProgress');
const QuizResult = require('../models/QuizResult');
const {
  getLessonStatsMap,
  enrichLesson,
  buildDailyActivitySeries,
} = require('../services/progressService');
const { toDisplayHiragana, cleanLessonDescription } = require('../utils/hiragana');

async function getProgressOverview(req, res, next) {
  try {
    const [lessons, vocabs, progressDocs, quizHistory, activitySeries] = await Promise.all([
      Lesson.find({}).sort({ order: 1, lessonNumber: 1 }).lean(),
      Vocabulary.find({})
        .populate('lessonId', 'lessonNumber lessonName isCompleted')
        .sort({ orderInLesson: 1, createdAt: 1 })
        .lean(),
      LearningProgress.find({}).lean(),
      QuizResult.find({})
        .sort({ completedAt: -1 })
        .limit(50)
        .populate('lessonId', 'lessonNumber lessonName')
        .lean(),
      buildDailyActivitySeries(14),
    ]);

    const statsMap = await getLessonStatsMap();
    const lessonBreakdown = lessons.map((l) => ({
      ...enrichLesson(l, statsMap),
      description: cleanLessonDescription(l.description),
    }));

    const progressMap = new Map(progressDocs.map((p) => [String(p.vocabularyId), p]));
    const wordPerformance = vocabs.map((v) => {
      const p = progressMap.get(String(v._id)) || {
        status: 'new',
        correctCount: 0,
        incorrectCount: 0,
        attempts: 0,
        recentStreak: 0,
        isDifficult: false,
        lastPractised: null,
      };
      const accuracy =
        p.attempts > 0 ? Math.round((p.correctCount / p.attempts) * 100) : null;
      const hiragana = toDisplayHiragana(v.reading || v.word);
      return {
        _id: v._id,
        word: hiragana,
        reading: hiragana,
        hiragana,
        english: v.english,
        lesson: v.lessonId,
        ...p,
        accuracy,
      };
    });

    const summary = {
      totalWords: vocabs.length,
      mastered: wordPerformance.filter((w) => w.status === 'mastered').length,
      learning: wordPerformance.filter((w) => w.status === 'learning').length,
      needsRevision: wordPerformance.filter((w) => w.status === 'needs_revision').length,
      unseen: wordPerformance.filter((w) => w.status === 'new').length,
      totalQuizSessions: quizHistory.length,
      averageQuizScore:
        quizHistory.length > 0
          ? Math.round(quizHistory.reduce((s, q) => s + (q.score || 0), 0) / quizHistory.length)
          : 0,
      dailySessions: quizHistory.filter((q) => q.practiceType === 'daily').length,
    };

    res.json({
      success: true,
      data: {
        summary,
        lessonBreakdown,
        wordPerformance,
        quizHistory,
        activitySeries,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getProgressOverview };
