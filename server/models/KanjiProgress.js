const mongoose = require('mongoose');

const QuizAnswerRecordSchema = new mongoose.Schema(
  {
    questionType: { type: String, required: true },
    selected: { type: String, default: '' },
    isCorrect: { type: Boolean, required: true },
    attempts: { type: Number, default: 1 },
  },
  { _id: false }
);

const KanjiProgressSchema = new mongoose.Schema(
  {
    kanjiId: { type: mongoose.Schema.Types.ObjectId, ref: 'Kanji', required: true, unique: true, index: true },
    character: { type: String, required: true, index: true },
    lesson: { type: Number, required: true, index: true },
    day: { type: Number, required: true, index: true },

    // Phase 2: Stroke order teaching
    strokeOrderWatched: { type: Boolean, default: false },
    strokeOrderWatchCount: { type: Number, default: 0 },

    // Phase 3: Handwriting training (must reach at least 10 real attempts)
    handwritingAttempts: { type: Number, default: 0 },
    handwritingPassedCount: { type: Number, default: 0 },
    handwritingErrors: { type: Number, default: 0 },
    handwritingBestScore: { type: Number, default: 0 },
    handwritingHistory: {
      type: [
        new mongoose.Schema(
          {
            attemptNumber: Number,
            score: Number,
            passed: Boolean,
            mode: String,
            createdAt: { type: Date, default: Date.now },
          },
          { _id: false }
        ),
      ],
      default: [],
    },

    // Phase 4: Furigana & reading lesson
    readingsLearned: { type: Boolean, default: false },

    // Phase 5: Exactly 10 reading & recognition questions (preserves legacy 5-question history)
    quizCompleted: { type: Boolean, default: false },
    quizScore: { type: Number, default: 0 },
    quizTotal: { type: Number, default: 10 },
    quizBestScore: { type: Number, default: 0 },
    quizWrongCount: { type: Number, default: 0 },
    quizAnswers: { type: [QuizAnswerRecordSchema], default: [] },
    readingAccuracy: { type: Number, default: 0 },

    // Overall progress & revision tracking
    currentPhase: {
      type: String,
      enum: ['stroke_order', 'handwriting', 'readings', 'quiz', 'completed'],
      default: 'stroke_order',
    },
    status: {
      type: String,
      enum: ['not_started', 'in_progress', 'weak', 'mastered'],
      default: 'not_started',
      index: true,
    },
    isWeak: { type: Boolean, default: false, index: true },
    revisionCount: { type: Number, default: 0 },
    revisionCorrect: { type: Number, default: 0 },
    revisionWrong: { type: Number, default: 0 },
    lastPractised: { type: Date, default: null },
  },
  {
    collection: 'kanjiprogresses',
    timestamps: true,
  }
);

KanjiProgressSchema.methods.recomputePhaseAndStatus = function recomputePhaseAndStatus() {
  const hwDone = this.handwritingAttempts >= 10;
  if (!this.strokeOrderWatched) {
    this.currentPhase = 'stroke_order';
  } else if (!hwDone) {
    this.currentPhase = 'handwriting';
  } else if (!this.readingsLearned) {
    this.currentPhase = 'readings';
  } else if (!this.quizCompleted) {
    this.currentPhase = 'quiz';
  } else {
    this.currentPhase = 'completed';
  }

  const weakByHandwriting = this.handwritingErrors >= 4 && this.handwritingPassedCount < 5;
  const totalQ = Math.max(1, this.quizTotal || 10);
  const weakByQuiz = this.quizCompleted && this.quizScore / totalQ < 0.7;
  const weakByRevision = this.revisionWrong > 0 && this.revisionWrong >= this.revisionCorrect;
  this.isWeak = Boolean(weakByHandwriting || weakByQuiz || weakByRevision);

  if (this.quizCompleted && this.strokeOrderWatched && hwDone && this.readingsLearned) {
    this.status = this.isWeak ? 'weak' : 'mastered';
  } else if (
    this.strokeOrderWatched ||
    this.handwritingAttempts > 0 ||
    this.readingsLearned ||
    this.quizCompleted
  ) {
    this.status = this.isWeak ? 'weak' : 'in_progress';
  } else {
    this.status = 'not_started';
  }
};

module.exports = mongoose.model('KanjiProgress', KanjiProgressSchema);
