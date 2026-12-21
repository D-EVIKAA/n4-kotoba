const Vocabulary = require('../models/Vocabulary');
const LearningProgress = require('../models/LearningProgress');
const { sanitizeVocabForHiraganaUI } = require('../utils/hiragana');

async function getRevisionWords(req, res, next) {
  try {
    const [vocabs, progressDocs] = await Promise.all([
      Vocabulary.find({})
        .populate('lessonId', 'lessonNumber lessonName isCompleted order')
        .sort({ createdAt: 1 })
        .lean(),
      LearningProgress.find({}).lean(),
    ]);

    const progressMap = new Map(progressDocs.map((p) => [String(p.vocabularyId), p]));

    const incorrect = [];
    const difficult = [];
    const needsPractice = [];
    const learned = [];

    for (const v of vocabs) {
      const p = progressMap.get(String(v._id));
      if (!p) continue;

      const enriched = sanitizeVocabForHiraganaUI(v, p);
      if (p.incorrectCount > 0) incorrect.push(enriched);
      if (p.isDifficult) difficult.push(enriched);
      if (p.status === 'needs_revision' || p.status === 'learning') needsPractice.push(enriched);
      if (p.status === 'mastered') learned.push(enriched);
    }

    // Sort incorrect by most incorrect first
    incorrect.sort((a, b) => (b.progress.incorrectCount || 0) - (a.progress.incorrectCount || 0));
    needsPractice.sort((a, b) => {
      const scoreA = (a.progress.incorrectCount || 0) * 2 - (a.progress.correctCount || 0);
      const scoreB = (b.progress.incorrectCount || 0) * 2 - (b.progress.correctCount || 0);
      return scoreB - scoreA;
    });
    learned.sort((a, b) => new Date(b.progress.lastPractised || 0) - new Date(a.progress.lastPractised || 0));

    res.json({
      success: true,
      data: {
        counts: {
          incorrect: incorrect.length,
          difficult: difficult.length,
          needsPractice: needsPractice.length,
          learned: learned.length,
        },
        incorrect,
        difficult,
        needsPractice,
        learned,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getRevisionWords };
