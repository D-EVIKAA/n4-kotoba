const mongoose = require('mongoose');

const quizResultSchema = new mongoose.Schema({
  practiceType: {
    type: String,
    enum: ['lesson', 'daily', 'revision'],
    required: true,
    index: true,
  },
  lessonId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Lesson',
    default: null,
    index: true,
  },
  lessonIds: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lesson',
    },
  ],
  totalQuestions: {
    type: Number,
    required: true,
    min: 0,
  },
  correctAnswers: {
    type: Number,
    required: true,
    min: 0,
  },
  incorrectAnswers: {
    type: Number,
    required: true,
    min: 0,
  },
  score: {
    type: Number,
    required: true,
    min: 0,
    max: 100,
  },
  bestStreak: {
    type: Number,
    default: 0,
    min: 0,
  },
  questionBreakdown: [
    {
      vocabularyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vocabulary' },
      questionType: { type: String },
      isCorrect: { type: Boolean },
    },
  ],
  completedAt: {
    type: Date,
    default: Date.now,
    index: true,
  },
});

module.exports = mongoose.model('QuizResult', quizResultSchema);
