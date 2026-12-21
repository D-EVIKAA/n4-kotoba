const Settings = require('../models/Settings');
const Lesson = require('../models/Lesson');
const Vocabulary = require('../models/Vocabulary');
const LearningProgress = require('../models/LearningProgress');
const QuizResult = require('../models/QuizResult');
const { sanitizeString } = require('../middleware/validators');

async function getOrCreateSettings() {
  let settings = await Settings.findOne({ key: 'default' });
  if (!settings) {
    settings = await Settings.create({ key: 'default' });
  }
  return settings;
}

async function getSettings(req, res, next) {
  try {
    const settings = await getOrCreateSettings();
    res.json({ success: true, data: settings });
  } catch (err) {
    next(err);
  }
}

async function updateSettings(req, res, next) {
  try {
    const settings = await getOrCreateSettings();

    if (req.body.preferredSpeechRate !== undefined) {
      const rate = Number(req.body.preferredSpeechRate);
      if (Number.isFinite(rate)) {
        settings.preferredSpeechRate = Math.min(1.5, Math.max(0.5, Number(rate.toFixed(2))));
      }
    }
    if (req.body.preferredVoiceName !== undefined) {
      settings.preferredVoiceName = sanitizeString(req.body.preferredVoiceName, 200);
    }
    if (req.body.dailyQuestionCount !== undefined) {
      const count = Math.floor(Number(req.body.dailyQuestionCount));
      if (Number.isFinite(count)) {
        settings.dailyQuestionCount = Math.min(100, Math.max(5, count));
      }
    }
    if (req.body.targetQuestionsPerWord !== undefined) {
      const t = Math.floor(Number(req.body.targetQuestionsPerWord));
      if (Number.isFinite(t)) {
        settings.targetQuestionsPerWord = Math.min(7, Math.max(3, t));
      }
    }
    if (req.body.soundEnabled !== undefined) {
      settings.soundEnabled = Boolean(req.body.soundEnabled);
    }

    await settings.save();
    res.json({
      success: true,
      message: 'Settings saved.',
      data: settings,
    });
  } catch (err) {
    next(err);
  }
}

async function resetProgressOnly(req, res, next) {
  try {
    await Promise.all([
      LearningProgress.deleteMany({}),
      QuizResult.deleteMany({}),
      Lesson.updateMany({}, { $set: { isCompleted: false, completedAt: null, lastStudiedAt: null } }),
    ]);

    res.json({
      success: true,
      message: 'All learning progress and quiz history have been reset. Your lessons and vocabulary are untouched.',
    });
  } catch (err) {
    next(err);
  }
}

async function resetAllData(req, res, next) {
  try {
    await Promise.all([
      LearningProgress.deleteMany({}),
      QuizResult.deleteMany({}),
      Vocabulary.deleteMany({}),
      Lesson.deleteMany({}),
    ]);

    res.json({
      success: true,
      message: 'All lessons, vocabulary, and progress have been cleared.',
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getSettings,
  updateSettings,
  resetProgressOnly,
  resetAllData,
};
