const Lesson = require('../models/Lesson');
const Vocabulary = require('../models/Vocabulary');
const LearningProgress = require('../models/LearningProgress');
const QuizResult = require('../models/QuizResult');
const { isValidObjectId, createHttpError, sanitizeString } = require('../middleware/validators');
const { getLessonStatsMap, enrichLesson, syncLessonVocabCount } = require('../services/progressService');
const { sanitizeVocabForHiraganaUI, cleanLessonDescription } = require('../utils/hiragana');

async function getLessons(req, res, next) {
  try {
    const [lessons, statsMap] = await Promise.all([
      Lesson.find({}).sort({ order: 1, lessonNumber: 1 }).lean(),
      getLessonStatsMap(),
    ]);

    res.json({
      success: true,
      data: lessons.map((l) => ({
        ...enrichLesson(l, statsMap),
        description: cleanLessonDescription(l.description),
      })),
    });
  } catch (err) {
    next(err);
  }
}

async function getLessonById(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw createHttpError(400, 'Invalid lesson ID.');

    const lesson = await Lesson.findById(id).lean();
    if (!lesson) throw createHttpError(404, 'Lesson not found.');

    const [vocabs, progressDocs, statsMap] = await Promise.all([
      Vocabulary.find({ lessonId: id }).sort({ orderInLesson: 1, createdAt: 1 }).lean(),
      LearningProgress.find({ lessonId: id }).lean(),
      getLessonStatsMap(),
    ]);

    const progressByVocab = new Map(progressDocs.map((p) => [String(p.vocabularyId), p]));
    const vocabulary = vocabs.map((v) =>
      sanitizeVocabForHiraganaUI(v, progressByVocab.get(String(v._id)))
    );

    // Update lastStudiedAt softly only if requested
    if (req.query.touch === 'true') {
      await Lesson.findByIdAndUpdate(id, { lastStudiedAt: new Date() });
    }

    res.json({
      success: true,
      data: {
        lesson: {
          ...enrichLesson(lesson, statsMap),
          description: cleanLessonDescription(lesson.description),
        },
        vocabulary,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function createLesson(req, res, next) {
  try {
    const lessonNumber = Number(req.body.lessonNumber);
    const lessonName = sanitizeString(req.body.lessonName, 160);
    const description = sanitizeString(req.body.description, 500);

    if (!Number.isFinite(lessonNumber) || lessonNumber < 1) {
      throw createHttpError(400, 'Please provide a valid lesson number (1 or greater).');
    }
    if (!lessonName) {
      throw createHttpError(400, 'Lesson name is required.');
    }

    const exists = await Lesson.findOne({ lessonNumber: Math.floor(lessonNumber) });
    if (exists) {
      throw createHttpError(409, `Lesson ${Math.floor(lessonNumber)} already exists.`);
    }

    const lastLesson = await Lesson.findOne({}).sort({ order: -1 }).lean();
    const order = req.body.order !== undefined ? Number(req.body.order) : (lastLesson ? lastLesson.order + 1 : 1);

    const lesson = await Lesson.create({
      lessonNumber: Math.floor(lessonNumber),
      lessonName,
      description,
      order: Number.isFinite(order) ? order : 1,
      vocabularyCount: 0,
    });

    const statsMap = await getLessonStatsMap();
    res.status(201).json({
      success: true,
      message: 'Lesson created successfully.',
      data: enrichLesson(lesson.toObject(), statsMap),
    });
  } catch (err) {
    next(err);
  }
}

async function updateLesson(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw createHttpError(400, 'Invalid lesson ID.');

    const lesson = await Lesson.findById(id);
    if (!lesson) throw createHttpError(404, 'Lesson not found.');

    if (req.body.lessonNumber !== undefined) {
      const num = Number(req.body.lessonNumber);
      if (!Number.isFinite(num) || num < 1) {
        throw createHttpError(400, 'Lesson number must be 1 or greater.');
      }
      lesson.lessonNumber = Math.floor(num);
    }
    if (req.body.lessonName !== undefined) {
      const name = sanitizeString(req.body.lessonName, 160);
      if (!name) throw createHttpError(400, 'Lesson name cannot be empty.');
      lesson.lessonName = name;
    }
    if (req.body.description !== undefined) {
      lesson.description = sanitizeString(req.body.description, 500);
    }
    if (req.body.order !== undefined && Number.isFinite(Number(req.body.order))) {
      lesson.order = Number(req.body.order);
    }
    if (req.body.isCompleted !== undefined) {
      const completed = Boolean(req.body.isCompleted);
      lesson.isCompleted = completed;
      lesson.completedAt = completed ? new Date() : null;
      if (completed) lesson.lastStudiedAt = new Date();
    }

    await lesson.save();
    await syncLessonVocabCount(lesson._id);

    const refreshed = await Lesson.findById(lesson._id).lean();
    const statsMap = await getLessonStatsMap();
    res.json({
      success: true,
      message: 'Lesson updated successfully.',
      data: enrichLesson(refreshed, statsMap),
    });
  } catch (err) {
    next(err);
  }
}

async function deleteLesson(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw createHttpError(400, 'Invalid lesson ID.');

    const lesson = await Lesson.findById(id);
    if (!lesson) throw createHttpError(404, 'Lesson not found.');

    await Promise.all([
      Vocabulary.deleteMany({ lessonId: id }),
      LearningProgress.deleteMany({ lessonId: id }),
      QuizResult.deleteMany({ lessonId: id }),
      Lesson.findByIdAndDelete(id),
    ]);

    res.json({
      success: true,
      message: `Deleted "${lesson.lessonName}" and its vocabulary.`,
    });
  } catch (err) {
    next(err);
  }
}

async function reorderLessons(req, res, next) {
  try {
    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      throw createHttpError(400, 'orderedIds array is required.');
    }

    const bulkOps = orderedIds
      .filter((id) => isValidObjectId(id))
      .map((id, idx) => ({
        updateOne: {
          filter: { _id: id },
          update: { $set: { order: idx + 1 } },
        },
      }));

    if (bulkOps.length > 0) {
      await Lesson.bulkWrite(bulkOps);
    }

    const [lessons, statsMap] = await Promise.all([
      Lesson.find({}).sort({ order: 1, lessonNumber: 1 }).lean(),
      getLessonStatsMap(),
    ]);

    res.json({
      success: true,
      message: 'Lesson order saved.',
      data: lessons.map((l) => enrichLesson(l, statsMap)),
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getLessons,
  getLessonById,
  createLesson,
  updateLesson,
  deleteLesson,
  reorderLessons,
};
