const mongoose = require('mongoose');

const FuriganaPartSchema = new mongoose.Schema(
  {
    t: { type: String, required: true },
    rt: { type: String, default: '' },
  },
  { _id: false }
);

const KanjiVocabSchema = new mongoose.Schema(
  {
    word: { type: String, required: true },
    reading: { type: String, required: true },
    meaning: { type: String, required: true },
    howToRead: { type: String, default: '' },
    parts: { type: [FuriganaPartSchema], default: [] },
  },
  { _id: false }
);

const KanjiSentenceSchema = new mongoose.Schema(
  {
    parts: { type: [FuriganaPartSchema], default: [] },
    english: { type: String, required: true },
  },
  { _id: false }
);

const KanjiSchema = new mongoose.Schema(
  {
    character: { type: String, required: true, unique: true, index: true },
    globalOrder: { type: Number, required: true, unique: true, index: true },
    lesson: { type: Number, required: true, min: 1, max: 20, index: true },
    lessonTitleJa: { type: String, required: true },
    lessonTitleEn: { type: String, required: true },
    orderInLesson: { type: Number, required: true, min: 1, max: 10 },
    subGroup: { type: String, enum: ['A', 'B'], required: true },
    day: { type: Number, required: true, min: 1, max: 30, index: true },
    meaning: { type: String, required: true },
    kunYomi: { type: [String], default: [] },
    onYomi: { type: [String], default: [] },
    kunUsageNote: { type: String, default: '' },
    onUsageNote: { type: String, default: '' },
    vocab: { type: [KanjiVocabSchema], default: [] },
    sentence: { type: KanjiSentenceSchema, required: true },
    strokeCount: { type: Number, required: true, min: 1 },
  },
  {
    collection: 'kanjis',
    timestamps: true,
  }
);

KanjiSchema.index({ lesson: 1, orderInLesson: 1 });
KanjiSchema.index({ day: 1, globalOrder: 1 });

module.exports = mongoose.model('Kanji', KanjiSchema);
