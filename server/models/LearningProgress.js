const mongoose = require('mongoose');

const learningProgressSchema = new mongoose.Schema(
  {
    vocabularyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vocabulary',
      required: true,
      unique: true,
    },
    lessonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lesson',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['new', 'learning', 'needs_revision', 'mastered'],
      default: 'new',
      index: true,
    },
    correctCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    incorrectCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    recentStreak: {
      type: Number,
      default: 0,
      min: 0,
    },
    isDifficult: {
      type: Boolean,
      default: false,
      index: true,
    },
    lastAnswerCorrect: {
      type: Boolean,
      default: null,
    },
    lastPractised: {
      type: Date,
      default: null,
      index: true,
    },
    nextReviewAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

learningProgressSchema.index({ lessonId: 1, status: 1 });

module.exports = mongoose.model('LearningProgress', learningProgressSchema);
