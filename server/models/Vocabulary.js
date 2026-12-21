const mongoose = require('mongoose');

const vocabularySchema = new mongoose.Schema({
  word: {
    type: String,
    required: [true, 'Japanese word is required'],
    trim: true,
    maxlength: [120, 'Word cannot exceed 120 characters'],
  },
  kanji: {
    type: String,
    default: '',
    trim: true,
    maxlength: [120, 'Kanji cannot exceed 120 characters'],
  },
  reading: {
    type: String,
    default: '',
    trim: true,
    maxlength: [160, 'Reading cannot exceed 160 characters'],
  },
  english: {
    type: String,
    required: [true, 'English meaning is required'],
    trim: true,
    maxlength: [240, 'English meaning cannot exceed 240 characters'],
  },
  exampleSentence: {
    type: String,
    default: '',
    trim: true,
    maxlength: [500, 'Example sentence cannot exceed 500 characters'],
  },
  exampleTranslation: {
    type: String,
    default: '',
    trim: true,
    maxlength: [500, 'Example translation cannot exceed 500 characters'],
  },
  hiraganaExample: {
    type: String,
    default: '',
    trim: true,
    maxlength: [500, 'Hiragana example cannot exceed 500 characters'],
  },
  hiraganaExampleTranslation: {
    type: String,
    default: '',
    trim: true,
    maxlength: [500, 'Hiragana example translation cannot exceed 500 characters'],
  },
  simpleExplanation: {
    type: String,
    default: '',
    trim: true,
    maxlength: [500, 'Simple explanation cannot exceed 500 characters'],
  },
  lessonId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Lesson',
    required: [true, 'Lesson reference is required'],
    index: true,
  },
  orderInLesson: {
    type: Number,
    default: 0,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

vocabularySchema.index({ lessonId: 1, word: 1, reading: 1 }, { unique: true });
vocabularySchema.index({ lessonId: 1, orderInLesson: 1, createdAt: 1 });

module.exports = mongoose.model('Vocabulary', vocabularySchema);
