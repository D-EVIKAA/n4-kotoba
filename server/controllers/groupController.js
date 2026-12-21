const Lesson = require('../models/Lesson');
const Vocabulary = require('../models/Vocabulary');
const LearningProgress = require('../models/LearningProgress');
const QuizResult = require('../models/QuizResult');
const { isValidObjectId, createHttpError } = require('../middleware/validators');
const { cleanLessonDescription } = require('../utils/hiragana');
const {
  buildLessonRoadmap,
  generateGroupSession,
  generateCheckpointSession,
  generateFinalLessonTest,
} = require('../services/groupSessionGenerator');

async function loadLessonContext(lessonId) {
  if (!isValidObjectId(lessonId)) throw createHttpError(400, 'Invalid lesson ID.');
  const lesson = await Lesson.findById(lessonId);
  if (!lesson) throw createHttpError(404, 'Lesson not found.');

  const [orderedVocab, progressDocs] = await Promise.all([
    Vocabulary.find({ lessonId }).sort({ orderInLesson: 1, createdAt: 1 }).lean(),
    LearningProgress.find({ lessonId }).lean(),
  ]);
  const progressMap = new Map(progressDocs.map((p) => [String(p.vocabularyId), p]));

  return { lesson, orderedVocab, progressMap };
}

async function getLessonRoadmap(req, res, next) {
  try {
    const { lesson, orderedVocab, progressMap } = await loadLessonContext(req.params.lessonId);
    const roadmap = buildLessonRoadmap(lesson.toObject(), orderedVocab, progressMap);
    res.json({
      success: true,
      data: {
        lesson: {
          ...lesson.toObject(),
          description: cleanLessonDescription(lesson.description),
        },
        roadmap,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getGroupSession(req, res, next) {
  try {
    const { lesson, orderedVocab, progressMap } = await loadLessonContext(req.params.lessonId);
    if (orderedVocab.length === 0) {
      throw createHttpError(400, 'This lesson has no vocabulary words yet.');
    }
    const groupIndex = Math.max(0, Math.floor(Number(req.params.groupIndex) || 0));
    const session = generateGroupSession(lesson.toObject(), orderedVocab, groupIndex, progressMap);
    await Lesson.findByIdAndUpdate(lesson._id, {
      lastStudiedAt: new Date(),
      currentGroupIndex: session.groupIndex,
    });

    res.json({
      success: true,
      data: {
        lesson: {
          ...lesson.toObject(),
          description: cleanLessonDescription(lesson.description),
        },
        session,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function completeGroup(req, res, next) {
  try {
    const { lesson, orderedVocab, progressMap } = await loadLessonContext(req.params.lessonId);
    const groupIndex = Math.max(0, Math.floor(Number(req.params.groupIndex) || 0));

    const completedSet = new Set(lesson.completedGroups || []);
    completedSet.add(groupIndex);
    lesson.completedGroups = Array.from(completedSet).sort((a, b) => a - b);

    const roadmapBefore = buildLessonRoadmap(lesson.toObject(), orderedVocab, progressMap);
    lesson.currentGroupIndex = Math.min(
      Math.max(0, roadmapBefore.totalGroups - 1),
      roadmapBefore.resumeGroupIndex
    );
    lesson.lastStudiedAt = new Date();
    await lesson.save();

    // Optionally record QuizResult summary
    if (req.body.totalQuestions > 0) {
      const total = Math.max(0, Math.floor(Number(req.body.totalQuestions) || 0));
      const correct = Math.max(0, Math.floor(Number(req.body.correctAnswers) || 0));
      const score = total > 0 ? Math.min(100, Math.round((correct / total) * 100)) : 0;
      await QuizResult.create({
        practiceType: 'lesson',
        lessonId: lesson._id,
        lessonIds: [lesson._id],
        totalQuestions: total,
        correctAnswers: correct,
        incorrectAnswers: Math.max(0, total - correct),
        score,
        bestStreak: Math.max(0, Math.floor(Number(req.body.bestStreak) || 0)),
        completedAt: new Date(),
      });
    }

    const roadmap = buildLessonRoadmap(lesson.toObject(), orderedVocab, progressMap);
    res.json({
      success: true,
      message: `Group ${groupIndex + 1} completed!`,
      data: { roadmap },
    });
  } catch (err) {
    next(err);
  }
}

async function getCheckpointSession(req, res, next) {
  try {
    const { lesson, orderedVocab, progressMap } = await loadLessonContext(req.params.lessonId);
    const upToGroupIndex = Math.max(0, Math.floor(Number(req.params.upToGroupIndex) || 0));
    const session = generateCheckpointSession(lesson.toObject(), orderedVocab, upToGroupIndex, progressMap);
    await Lesson.findByIdAndUpdate(lesson._id, { lastStudiedAt: new Date() });

    res.json({
      success: true,
      data: {
        lesson: {
          ...lesson.toObject(),
          description: cleanLessonDescription(lesson.description),
        },
        session,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function completeCheckpoint(req, res, next) {
  try {
    const { lesson, orderedVocab, progressMap } = await loadLessonContext(req.params.lessonId);
    const upTo = Math.max(0, Math.floor(Number(req.params.upToGroupIndex) || 0));
    const doneSet = new Set(lesson.checkpointCompletedGroups || []);
    doneSet.add(upTo);
    lesson.checkpointCompletedGroups = Array.from(doneSet).sort((a, b) => a - b);
    lesson.lastStudiedAt = new Date();
    await lesson.save();

    if (req.body.totalQuestions > 0) {
      const total = Math.max(0, Math.floor(Number(req.body.totalQuestions) || 0));
      const correct = Math.max(0, Math.floor(Number(req.body.correctAnswers) || 0));
      await QuizResult.create({
        practiceType: 'lesson',
        lessonId: lesson._id,
        lessonIds: [lesson._id],
        totalQuestions: total,
        correctAnswers: correct,
        incorrectAnswers: Math.max(0, total - correct),
        score: total > 0 ? Math.min(100, Math.round((correct / total) * 100)) : 0,
        bestStreak: Math.max(0, Math.floor(Number(req.body.bestStreak) || 0)),
        completedAt: new Date(),
      });
    }

    const roadmap = buildLessonRoadmap(lesson.toObject(), orderedVocab, progressMap);
    res.json({ success: true, data: { roadmap } });
  } catch (err) {
    next(err);
  }
}

async function getFinalTestSession(req, res, next) {
  try {
    const { lesson, orderedVocab, progressMap } = await loadLessonContext(req.params.lessonId);
    if (orderedVocab.length === 0) throw createHttpError(400, 'This lesson has no vocabulary words.');
    const session = generateFinalLessonTest(lesson.toObject(), orderedVocab, progressMap);
    await Lesson.findByIdAndUpdate(lesson._id, { lastStudiedAt: new Date() });

    res.json({
      success: true,
      data: {
        lesson: {
          ...lesson.toObject(),
          description: cleanLessonDescription(lesson.description),
        },
        session,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function completeFinalTest(req, res, next) {
  try {
    const { lesson, orderedVocab, progressMap } = await loadLessonContext(req.params.lessonId);
    lesson.finalReviewCompleted = true;
    lesson.isCompleted = true;
    lesson.completedAt = new Date();
    lesson.lastStudiedAt = new Date();
    await lesson.save();

    if (req.body.totalQuestions > 0) {
      const total = Math.max(0, Math.floor(Number(req.body.totalQuestions) || 0));
      const correct = Math.max(0, Math.floor(Number(req.body.correctAnswers) || 0));
      await QuizResult.create({
        practiceType: 'lesson',
        lessonId: lesson._id,
        lessonIds: [lesson._id],
        totalQuestions: total,
        correctAnswers: correct,
        incorrectAnswers: Math.max(0, total - correct),
        score: total > 0 ? Math.min(100, Math.round((correct / total) * 100)) : 0,
        bestStreak: Math.max(0, Math.floor(Number(req.body.bestStreak) || 0)),
        completedAt: new Date(),
      });
    }

    const roadmap = buildLessonRoadmap(lesson.toObject(), orderedVocab, progressMap);
    res.json({
      success: true,
      message: 'Final Lesson Test completed! Lesson unlocked in Daily Mixed Practice.',
      data: { roadmap },
    });
  } catch (err) {
    next(err);
  }
}

async function resetLessonGroups(req, res, next) {
  try {
    const { lesson, orderedVocab, progressMap } = await loadLessonContext(req.params.lessonId);
    lesson.completedGroups = [];
    lesson.checkpointCompletedGroups = [];
    lesson.currentGroupIndex = 0;
    lesson.finalReviewCompleted = false;
    await lesson.save();

    const roadmap = buildLessonRoadmap(lesson.toObject(), orderedVocab, progressMap);
    res.json({
      success: true,
      message: 'Lesson path reset to Group 1.',
      data: { roadmap },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getLessonRoadmap,
  getGroupSession,
  completeGroup,
  getCheckpointSession,
  completeCheckpoint,
  getFinalTestSession,
  completeFinalTest,
  resetLessonGroups,
};
