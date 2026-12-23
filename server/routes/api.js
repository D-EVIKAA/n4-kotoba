const express = require('express');
const multer = require('multer');

const { getDashboard } = require('../controllers/dashboardController');
const {
  getLessons,
  getLessonById,
  createLesson,
  updateLesson,
  deleteLesson,
  reorderLessons,
} = require('../controllers/lessonController');
const {
  getVocabulary,
  createVocabulary,
  updateVocabulary,
  deleteVocabulary,
  toggleDifficultFlag,
  previewCsvImport,
  importCsv,
} = require('../controllers/vocabularyController');
const {
  getLessonPractice,
  getDailyPractice,
  getDailyPracticeOverview,
  getRevisionPractice,
  submitAnswer,
  saveQuizResult,
} = require('../controllers/practiceController');
const {
  getLessonRoadmap,
  getGroupSession,
  completeGroup,
  getCheckpointSession,
  completeCheckpoint,
  getFinalTestSession,
  completeFinalTest,
  resetLessonGroups,
} = require('../controllers/groupController');
const { getRevisionWords } = require('../controllers/revisionController');
const { getProgressOverview } = require('../controllers/progressController');
const {
  getSettings,
  updateSettings,
  resetProgressOnly,
  resetAllData,
} = require('../controllers/settingsController');
const {
  getKanjiLessons,
  getKanjiSchedule,
  getKanjiLessonDetail,
  getKanjiDayDetail,
  getSingleKanji,
  completeStrokeOrder,
  submitHandwritingAttempt,
  completeReadings,
  getKanjiQuiz,
  submitKanjiQuiz,
  getWeakKanji,
  getKanjiRevision,
  submitRevisionAnswer,
  getKanjiGroups,
  getKanjiGroupTest,
  submitKanjiGroupTest,
} = require('../controllers/kanjiController');

const router = express.Router();

// Memory upload for CSV files (5 MB max)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['text/csv', 'application/vnd.ms-excel', 'text/plain', 'application/csv'];
    const isCsvExt = file.originalname && file.originalname.toLowerCase().endsWith('.csv');
    if (allowed.includes(file.mimetype) || isCsvExt) {
      cb(null, true);
    } else {
      cb(new Error('Only .csv or plain text files are supported.'));
    }
  },
});

// Health
router.get('/health', (req, res) => {
  res.json({ success: true, status: 'ok', service: 'n4-kotoba-api', timestamp: new Date().toISOString() });
});

// Dashboard
router.get('/dashboard', getDashboard);

// Lessons
router.get('/lessons', getLessons);
router.post('/lessons', createLesson);
router.put('/lessons/reorder', reorderLessons);
router.get('/lessons/:id', getLessonById);
router.put('/lessons/:id', updateLesson);
router.delete('/lessons/:id', deleteLesson);

// Vocabulary & CSV Import
router.get('/vocabulary', getVocabulary);
router.post('/vocabulary', createVocabulary);
router.post('/vocabulary/import/preview', upload.single('file'), previewCsvImport);
router.post('/vocabulary/import', upload.single('file'), importCsv);
router.put('/vocabulary/:id', updateVocabulary);
router.patch('/vocabulary/:id/difficult', toggleDifficultFlag);
router.delete('/vocabulary/:id', deleteVocabulary);

// Practice & Quiz Engine
router.get('/practice/lesson/:lessonId/roadmap', getLessonRoadmap);
router.get('/practice/lesson/:lessonId/group/:groupIndex', getGroupSession);
router.post('/practice/lesson/:lessonId/group/:groupIndex/complete', completeGroup);
router.get('/practice/lesson/:lessonId/checkpoint/:upToGroupIndex', getCheckpointSession);
router.post('/practice/lesson/:lessonId/checkpoint/:upToGroupIndex/complete', completeCheckpoint);
router.get('/practice/lesson/:lessonId/final', getFinalTestSession);
router.post('/practice/lesson/:lessonId/final/complete', completeFinalTest);
router.post('/practice/lesson/:lessonId/reset-groups', resetLessonGroups);
router.get('/practice/lesson/:lessonId', getLessonPractice);
router.get('/practice/daily/overview', getDailyPracticeOverview);
router.get('/practice/daily', getDailyPractice);
router.post('/practice/revision', getRevisionPractice);
router.post('/practice/answer', submitAnswer);
router.post('/practice/results', saveQuizResult);

// Revision
router.get('/revision', getRevisionWords);

// Progress
router.get('/progress', getProgressOverview);

// Settings
router.get('/settings', getSettings);
router.put('/settings', updateSettings);
router.post('/settings/reset-progress', resetProgressOnly);
router.post('/settings/reset-all', resetAllData);

// Standalone Kanji Studio Module (isolated collections: kanjis, kanjiprogresses)
router.get('/kanji/lessons', getKanjiLessons);
router.get('/kanji/schedule', getKanjiSchedule);
router.get('/kanji/groups', getKanjiGroups);
router.get('/kanji/group-test/:groupNumber', getKanjiGroupTest);
router.post('/kanji/group-test/:groupNumber/submit', submitKanjiGroupTest);
router.get('/kanji/lesson/:lessonNumber', getKanjiLessonDetail);
router.get('/kanji/day/:day', getKanjiDayDetail);
router.get('/kanji/revision', getKanjiRevision);
router.get('/kanji/weak', getWeakKanji);
router.get('/kanji/:id', getSingleKanji);
router.post('/kanji/:id/stroke-complete', completeStrokeOrder);
router.post('/kanji/:id/handwriting-attempt', submitHandwritingAttempt);
router.post('/kanji/:id/readings-complete', completeReadings);
router.get('/kanji/:id/quiz', getKanjiQuiz);
router.post('/kanji/:id/quiz', submitKanjiQuiz);
router.post('/kanji/:id/revision-answer', submitRevisionAnswer);

module.exports = router;
