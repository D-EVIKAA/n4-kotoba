const mongoose = require('mongoose');

const lessonSchema = new mongoose.Schema(
  {
    lessonNumber: {
      type: Number,
      required: [true, 'Lesson number is required'],
      unique: true,
      min: [1, 'Lesson number must be at least 1'],
    },
    lessonName: {
      type: String,
      required: [true, 'Lesson name is required'],
      trim: true,
      maxlength: [160, 'Lesson name cannot exceed 160 characters'],
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    vocabularyCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    order: {
      type: Number,
      required: true,
      index: true,
    },
    isCompleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    lastStudiedAt: {
      type: Date,
      default: null,
    },
    completedGroups: {
      type: [Number],
      default: [],
    },
    checkpointCompletedGroups: {
      type: [Number],
      default: [],
    },
    currentGroupIndex: {
      type: Number,
      default: 0,
      min: 0,
    },
    finalReviewCompleted: {
      type: Boolean,
      default: false,
    },
    groupSize: {
      type: Number,
      default: 3,
      min: 2,
      max: 10,
    },
  },
  { timestamps: true }
);

lessonSchema.index({ order: 1, lessonNumber: 1 });

module.exports = mongoose.model('Lesson', lessonSchema);
