const Lesson = require('../models/Lesson');
const Vocabulary = require('../models/Vocabulary');
const LearningProgress = require('../models/LearningProgress');
const { isValidObjectId, createHttpError, sanitizeString } = require('../middleware/validators');
const { syncLessonVocabCount, computeMasteryStatus } = require('../services/progressService');
const { mapCsvToRecords, importVocabularyFromCsv } = require('../services/csvImportService');
const { sanitizeVocabForHiraganaUI } = require('../utils/hiragana');

async function getVocabulary(req, res, next) {
  try {
    const filter = {};
    if (req.query.lessonId) {
      if (!isValidObjectId(req.query.lessonId)) throw createHttpError(400, 'Invalid lessonId.');
      filter.lessonId = req.query.lessonId;
    }

    if (req.query.search) {
      const q = sanitizeString(req.query.search, 100);
      if (q) {
        const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [{ word: rx }, { kanji: rx }, { reading: rx }, { english: rx }];
      }
    }

    const [vocabs, progressDocs] = await Promise.all([
      Vocabulary.find(filter)
        .populate('lessonId', 'lessonNumber lessonName isCompleted order')
        .sort({ orderInLesson: 1, createdAt: 1 })
        .lean(),
      LearningProgress.find({}).lean(),
    ]);

    const progressMap = new Map(progressDocs.map((p) => [String(p.vocabularyId), p]));
    let result = vocabs.map((v) =>
      sanitizeVocabForHiraganaUI(v, progressMap.get(String(v._id)))
    );

    if (req.query.status && ['new', 'learning', 'needs_revision', 'mastered'].includes(req.query.status)) {
      result = result.filter((v) => v.progress.status === req.query.status);
    }

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

async function createVocabulary(req, res, next) {
  try {
    const lessonId = req.body.lessonId;
    if (!isValidObjectId(lessonId)) throw createHttpError(400, 'A valid lesson must be selected.');

    const lesson = await Lesson.findById(lessonId);
    if (!lesson) throw createHttpError(404, 'Selected lesson not found.');

    const word = sanitizeString(req.body.word, 120);
    const kanji = sanitizeString(req.body.kanji, 120);
    const reading = sanitizeString(req.body.reading, 160);
    const english = sanitizeString(req.body.english, 240);
    const exampleSentence = sanitizeString(req.body.exampleSentence, 500);
    const exampleTranslation = sanitizeString(req.body.exampleTranslation, 500);

    if (!word) throw createHttpError(400, 'Japanese word is required.');
    if (!english) throw createHttpError(400, 'English meaning is required.');

    const lastWord = await Vocabulary.findOne({ lessonId }).sort({ orderInLesson: -1 }).lean();
    const orderInLesson = lastWord ? (lastWord.orderInLesson || 0) + 1 : 0;

    const vocab = await Vocabulary.create({
      word,
      kanji,
      reading: reading || (!/[\u4E00-\u9FAF\u3400-\u4DBF]/.test(word) ? word : ''),
      english,
      exampleSentence,
      exampleTranslation,
      lessonId,
      orderInLesson,
    });

    await syncLessonVocabCount(lessonId);

    res.status(201).json({
      success: true,
      message: 'Vocabulary word added.',
      data: {
        ...vocab.toObject(),
        progress: {
          status: 'new',
          correctCount: 0,
          incorrectCount: 0,
          attempts: 0,
          recentStreak: 0,
          isDifficult: false,
          lastPractised: null,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

async function updateVocabulary(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw createHttpError(400, 'Invalid vocabulary ID.');

    const vocab = await Vocabulary.findById(id);
    if (!vocab) throw createHttpError(404, 'Vocabulary word not found.');

    const previousLessonId = String(vocab.lessonId);

    if (req.body.word !== undefined) {
      const w = sanitizeString(req.body.word, 120);
      if (!w) throw createHttpError(400, 'Japanese word cannot be empty.');
      vocab.word = w;
    }
    if (req.body.kanji !== undefined) vocab.kanji = sanitizeString(req.body.kanji, 120);
    if (req.body.reading !== undefined) vocab.reading = sanitizeString(req.body.reading, 160);
    if (req.body.english !== undefined) {
      const e = sanitizeString(req.body.english, 240);
      if (!e) throw createHttpError(400, 'English meaning cannot be empty.');
      vocab.english = e;
    }
    if (req.body.exampleSentence !== undefined) {
      vocab.exampleSentence = sanitizeString(req.body.exampleSentence, 500);
    }
    if (req.body.exampleTranslation !== undefined) {
      vocab.exampleTranslation = sanitizeString(req.body.exampleTranslation, 500);
    }
    if (req.body.lessonId !== undefined && String(req.body.lessonId) !== previousLessonId) {
      if (!isValidObjectId(req.body.lessonId)) throw createHttpError(400, 'Invalid target lessonId.');
      const newLesson = await Lesson.findById(req.body.lessonId);
      if (!newLesson) throw createHttpError(404, 'Target lesson not found.');
      vocab.lessonId = req.body.lessonId;
    }

    await vocab.save();

    if (String(vocab.lessonId) !== previousLessonId) {
      await LearningProgress.updateMany({ vocabularyId: vocab._id }, { $set: { lessonId: vocab.lessonId } });
      await syncLessonVocabCount(previousLessonId);
      await syncLessonVocabCount(vocab.lessonId);
    }

    const progress = await LearningProgress.findOne({ vocabularyId: vocab._id }).lean();

    res.json({
      success: true,
      message: 'Vocabulary word updated.',
      data: {
        ...vocab.toObject(),
        progress: progress || {
          status: 'new',
          correctCount: 0,
          incorrectCount: 0,
          attempts: 0,
          recentStreak: 0,
          isDifficult: false,
          lastPractised: null,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

async function deleteVocabulary(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw createHttpError(400, 'Invalid vocabulary ID.');

    const vocab = await Vocabulary.findByIdAndDelete(id);
    if (!vocab) throw createHttpError(404, 'Vocabulary word not found.');

    await LearningProgress.deleteMany({ vocabularyId: id });
    await syncLessonVocabCount(vocab.lessonId);

    res.json({
      success: true,
      message: `Deleted "${vocab.word}".`,
    });
  } catch (err) {
    next(err);
  }
}

async function toggleDifficultFlag(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) throw createHttpError(400, 'Invalid vocabulary ID.');

    const vocab = await Vocabulary.findById(id);
    if (!vocab) throw createHttpError(404, 'Vocabulary word not found.');

    let progress = await LearningProgress.findOne({ vocabularyId: id });
    if (!progress) {
      progress = new LearningProgress({
        vocabularyId: vocab._id,
        lessonId: vocab.lessonId,
        status: 'new',
        isDifficult: false,
      });
    }

    progress.isDifficult =
      req.body.isDifficult !== undefined ? Boolean(req.body.isDifficult) : !progress.isDifficult;

    if (progress.isDifficult && progress.status !== 'mastered') {
      progress.status = 'needs_revision';
    } else {
      progress.status = computeMasteryStatus(progress);
    }

    await progress.save();

    res.json({
      success: true,
      message: progress.isDifficult
        ? `"${vocab.word}" marked as difficult for revision.`
        : `"${vocab.word}" removed from difficult list.`,
      data: progress,
    });
  } catch (err) {
    next(err);
  }
}

async function previewCsvImport(req, res, next) {
  try {
    const rawText = req.file ? req.file.buffer.toString('utf8') : req.body.csvText || '';
    if (!rawText.trim()) {
      throw createHttpError(400, 'Please upload a CSV file or paste CSV content.');
    }

    const parsed = mapCsvToRecords(rawText);
    res.json({
      success: parsed.errors.length === 0,
      data: {
        headers: parsed.headers,
        mappedFields: parsed.mappedFields || [],
        totalRows: parsed.records.length,
        previewRows: parsed.records.slice(0, 15),
        errors: parsed.errors,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function importCsv(req, res, next) {
  try {
    const rawText = req.file ? req.file.buffer.toString('utf8') : req.body.csvText || '';
    if (!rawText.trim()) {
      throw createHttpError(400, 'Please upload a CSV file or paste CSV content.');
    }

    const targetLessonId = req.body.targetLessonId ? sanitizeString(req.body.targetLessonId, 64) : null;
    if (targetLessonId && !isValidObjectId(targetLessonId)) {
      throw createHttpError(400, 'Invalid target lesson ID.');
    }

    const defaultLessonNumber = req.body.defaultLessonNumber ? Number(req.body.defaultLessonNumber) : null;
    const defaultLessonName = sanitizeString(req.body.defaultLessonName, 160);

    const report = await importVocabularyFromCsv({
      rawText,
      targetLessonId,
      defaultLessonNumber,
      defaultLessonName,
    });

    res.status(report.success ? 200 : 400).json({
      success: report.success,
      message: report.success
        ? `Imported ${report.importedCount} word(s). Skipped ${report.skippedDuplicates} duplicate(s).`
        : report.errors[0]?.message || 'CSV import failed.',
      data: report,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getVocabulary,
  createVocabulary,
  updateVocabulary,
  deleteVocabulary,
  toggleDifficultFlag,
  previewCsvImport,
  importCsv,
};
