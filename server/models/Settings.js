const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'default',
      unique: true,
    },
    preferredSpeechRate: {
      type: Number,
      default: 1.0,
      min: 0.5,
      max: 1.5,
    },
    preferredVoiceName: {
      type: String,
      default: '',
      trim: true,
    },
    dailyQuestionCount: {
      type: Number,
      default: 20,
      min: 5,
      max: 100,
    },
    targetQuestionsPerWord: {
      type: Number,
      default: 5,
      min: 3,
      max: 7,
    },
    soundEnabled: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Settings', settingsSchema);
