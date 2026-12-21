const Lesson = require('../models/Lesson');
const Vocabulary = require('../models/Vocabulary');
const LearningProgress = require('../models/LearningProgress');
const QuizResult = require('../models/QuizResult');
const Settings = require('../models/Settings');
const { isValidObjectId, createHttpError } = require('../middleware/validators');
const { recordAnswerProgress } = require('../services/progressService');
const {
  generateLessonPracticeSession,
  generateDailyMixedSession,
  generateRevisionSession,
  generateFollowUpQuestion,
} = require('../services/questionGenerator');
const { cleanLessonDescription } = require('../utils/hiragana');

async function getLessonPractice(req, res, next) {
  try {
    const { lessonId } = req.params;
    if (!isValidObjectId(lessonId)) throw createHttpError(400, 'Invalid lesson ID.');

    const lesson = await Lesson.findById(lessonId).lean();
    if (!lesson) throw createHttpError(404, 'Lesson not found.');

    const [lessonVocab, allVocab, settings] = await Promise.all([
      Vocabulary.find({ lessonId }).sort({ orderInLesson: 1, createdAt: 1 }).lean(),
      Vocabulary.find({}).lean(),
      Settings.findOne({ key: 'default' }).lean(),
    ]);

    if (lessonVocab.length === 0) {
      return res.json({
        success: true,
        data: {
          lesson: { ...lesson, description: cleanLessonDescription(lesson.description) },
          questions: [],
          totalQuestions: 0,
          targetPerWord: settings?.targetQuestionsPerWord || 5,
          message: 'This lesson has no vocabulary words yet. Add or import words to start practising.',
        },
      });
    }

    const requestedPerWord = Number(req.query.perWord);
    const targetPerWord =
      Number.isFinite(requestedPerWord) && requestedPerWord >= 1 && requestedPerWord <= 7
        ? Math.floor(requestedPerWord)
        : settings?.targetQuestionsPerWord || 5;
    const mode = req.query.mode === 'choice' ? 'choice' : 'speaking';

    const questions = generateLessonPracticeSession(lessonVocab, allVocab, targetPerWord, mode);

    await Lesson.findByIdAndUpdate(lessonId, { lastStudiedAt: new Date() });

    res.json({
      success: true,
      data: {
        practiceType: 'lesson',
        mode,
        lesson: { ...lesson, description: cleanLessonDescription(lesson.description) },
        wordCount: lessonVocab.length,
        targetPerWord,
        totalQuestions: questions.length,
        questions,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getDailyPractice(req, res, next) {
  try {
    const completedLessons = await Lesson.find({ isCompleted: true })
      .sort({ order: 1, lessonNumber: 1 })
      .lean();

    if (completedLessons.length === 0) {
      return res.json({
        success: true,
        data: {
          practiceType: 'daily',
          completedLessons: [],
          eligibleWordCount: 0,
          totalQuestions: 0,
          questions: [],
          message:
            'No completed lessons yet. Complete at least one lesson first to unlock Daily Mixed Practice.',
        },
      });
    }

    const completedIds = completedLessons.map((l) => l._id);
    const [completedVocab, progressDocs, settings] = await Promise.all([
      Vocabulary.find({ lessonId: { $in: completedIds } }).lean(),
      LearningProgress.find({ lessonId: { $in: completedIds } }).lean(),
      Settings.findOne({ key: 'default' }).lean(),
    ]);

    if (completedVocab.length === 0) {
      return res.json({
        success: true,
        data: {
          practiceType: 'daily',
          completedLessons,
          eligibleWordCount: 0,
          totalQuestions: 0,
          questions: [],
          message: 'Your completed lessons do not contain any vocabulary words yet.',
        },
      });
    }

    const requestedCount = Number(req.query.count) || settings?.dailyQuestionCount || 20;
    const count = Math.max(1, Math.min(100, Math.floor(requestedCount)));
    const mode = req.query.mode === 'choice' ? 'choice' : 'speaking';

    const progressMap = new Map(progressDocs.map((p) => [String(p.vocabularyId), p]));
    const questions = generateDailyMixedSession(completedVocab, progressMap, count, mode);

    res.json({
      success: true,
      data: {
        practiceType: 'daily',
        mode,
        completedLessons,
        eligibleWordCount: completedVocab.length,
        requestedCount: count,
        totalQuestions: questions.length,
        questions,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getRevisionPractice(req, res, next) {
  try {
    const { vocabularyIds, perWord, mode: rawMode } = req.body;
    if (!Array.isArray(vocabularyIds) || vocabularyIds.length === 0) {
      throw createHttpError(400, 'Please select at least one word to practise.');
    }

    const validIds = vocabularyIds.filter((id) => isValidObjectId(id));
    if (validIds.length === 0) throw createHttpError(400, 'No valid vocabulary IDs provided.');

    const [selectedVocab, allVocab] = await Promise.all([
      Vocabulary.find({ _id: { $in: validIds } }).lean(),
      Vocabulary.find({}).lean(),
    ]);

    if (selectedVocab.length === 0) {
      throw createHttpError(404, 'Selected vocabulary words were not found.');
    }

    const questionsPerWord =
      Number.isFinite(Number(perWord)) && Number(perWord) >= 1 && Number(perWord) <= 5
        ? Math.floor(Number(perWord))
        : 3;
    const mode = rawMode === 'choice' ? 'choice' : 'speaking';

    const questions = generateRevisionSession(selectedVocab, allVocab, questionsPerWord, mode);

    res.json({
      success: true,
      data: {
        practiceType: 'revision',
        mode,
        wordCount: selectedVocab.length,
        totalQuestions: questions.length,
        questions,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function submitAnswer(req, res, next) {
  try {
    const { vocabularyId, isCorrect, questionType, includeFollowUp, mode } = req.body;
    if (!isValidObjectId(vocabularyId)) throw createHttpError(400, 'Invalid vocabularyId.');

    const vocab = await Vocabulary.findById(vocabularyId).lean();
    if (!vocab) throw createHttpError(404, 'Vocabulary word not found.');

    const progress = await recordAnswerProgress({
      vocabularyId: vocab._id,
      lessonId: vocab.lessonId,
      isCorrect: Boolean(isCorrect),
    });

    let followUpQuestion = null;
    if (!isCorrect && includeFollowUp !== false) {
      let pool = await Vocabulary.find({ lessonId: vocab.lessonId }).lean();
      if (pool.length < 4) {
        pool = await Vocabulary.find({}).lean();
      }
      followUpQuestion = generateFollowUpQuestion(
        vocab,
        pool,
        questionType || '',
        mode === 'choice' ? 'choice' : 'speaking'
      );
    }

    res.json({
      success: true,
      data: {
        progress,
        followUpQuestion,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function saveQuizResult(req, res, next) {
  try {
    const {
      practiceType,
      lessonId,
      lessonIds,
      totalQuestions,
      correctAnswers,
      incorrectAnswers,
      bestStreak,
      questionBreakdown,
    } = req.body;

    if (!['lesson', 'daily', 'revision'].includes(practiceType)) {
      throw createHttpError(400, 'Invalid practiceType. Must be lesson, daily, or revision.');
    }

    const total = Math.max(0, Math.floor(Number(totalQuestions) || 0));
    const correct = Math.max(0, Math.floor(Number(correctAnswers) || 0));
    const incorrect = Math.max(0, Math.floor(Number(incorrectAnswers) || Math.max(0, total - correct)));
    const score = total > 0 ? Math.min(100, Math.round((correct / total) * 100)) : 0;
    const streak = Math.max(0, Math.floor(Number(bestStreak) || 0));

    const cleanLessonId = lessonId && isValidObjectId(lessonId) ? lessonId : null;
    const cleanLessonIds = Array.isArray(lessonIds)
      ? lessonIds.filter((id) => isValidObjectId(id))
      : cleanLessonId
      ? [cleanLessonId]
      : [];

    const breakdown = Array.isArray(questionBreakdown)
      ? questionBreakdown
          .filter((b) => b && isValidObjectId(b.vocabularyId))
          .map((b) => ({
            vocabularyId: b.vocabularyId,
            questionType: String(b.questionType || ''),
            isCorrect: Boolean(b.isCorrect),
          }))
      : [];

    const result = await QuizResult.create({
      practiceType,
      lessonId: cleanLessonId,
      lessonIds: cleanLessonIds,
      totalQuestions: total,
      correctAnswers: correct,
      incorrectAnswers: incorrect,
      score,
      bestStreak: streak,
      questionBreakdown: breakdown,
      completedAt: new Date(),
    });

    if (cleanLessonId) {
      await Lesson.findByIdAndUpdate(cleanLessonId, { lastStudiedAt: new Date() });
    }

    res.status(201).json({
      success: true,
      message: 'Practice result saved.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function getDailyPracticeOverview(req, res, next) {
  try {
    const [completedLessons, history] = await Promise.all([
      Lesson.find({ isCompleted: true }).sort({ order: 1, lessonNumber: 1 }).lean(),
      QuizResult.find({ practiceType: 'daily' }).sort({ completedAt: -1 }).limit(30).lean(),
    ]);

    const completedIds = completedLessons.map((l) => l._id);
    const [eligibleWordCount, needsRevisionCount] = completedIds.length
      ? await Promise.all([
          Vocabulary.countDocuments({ lessonId: { $in: completedIds } }),
          LearningProgress.countDocuments({
            lessonId: { $in: completedIds },
            $or: [{ status: 'needs_revision' }, { isDifficult: true }],
          }),
        ])
      : [0, 0];

    res.json({
      success: true,
      data: {
        completedLessons,
        eligibleWordCount,
        needsRevisionCount,
        history,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getLessonPractice,
  getDailyPractice,
  getDailyPracticeOverview,
  getRevisionPractice,
  submitAnswer,
  saveQuizResult,
};
