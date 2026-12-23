const mongoose = require('mongoose');

const GroupResultItemSchema = new mongoose.Schema(
  {
    kanjiId: { type: mongoose.Schema.Types.ObjectId, ref: 'Kanji' },
    character: { type: String, required: true },
    questionType: { type: String, required: true },
    isCorrect: { type: Boolean, required: true },
  },
  { _id: false }
);

const KanjiGroupResultSchema = new mongoose.Schema(
  {
    groupNumber: { type: Number, required: true, min: 1, max: 30, index: true },
    kanjiRangeStart: { type: Number, default: 1 },
    kanjiRangeEnd: { type: Number, required: true }, // e.g., 7, 14, 21, 28, ... 200
    totalQuestions: { type: Number, required: true },
    correctAnswers: { type: Number, required: true },
    scorePercent: { type: Number, required: true },
    strongKanji: { type: [String], default: [] },
    weakKanji: { type: [String], default: [] },
    breakdown: { type: [GroupResultItemSchema], default: [] },
    completedAt: { type: Date, default: Date.now },
  },
  {
    collection: 'kanjigroupresults',
    timestamps: true,
  }
);

KanjiGroupResultSchema.index({ groupNumber: 1, completedAt: -1 });

module.exports = mongoose.model('KanjiGroupResult', KanjiGroupResultSchema);
