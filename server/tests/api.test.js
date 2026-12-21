const assert = require('assert');
const http = require('http');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { createApp } = require('../server');

const TEST_URI = 'mongodb://127.0.0.1:27017/n4_kotoba_test';

function request(baseUrl, path, { method = 'GET', body } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const data = body !== undefined ? JSON.stringify(body) : null;
    const req = http.request(
      url,
      {
        method,
        headers: data
          ? {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(data),
            }
          : {},
      },
      (res) => {
        let chunks = '';
        res.setEncoding('utf8');
        res.on('data', (c) => (chunks += c));
        res.on('end', () => {
          let json = null;
          try {
            json = JSON.parse(chunks);
          } catch {
            // leave null
          }
          resolve({ status: res.statusCode, json, raw: chunks });
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function runTests() {
  let server;
  let passed = 0;
  const pass = (name) => {
    passed += 1;
    console.log(`  PASS: ${name}`);
  };

  try {
    console.log('Connecting to isolated test database:', TEST_URI);
    await connectDB(TEST_URI);
    await mongoose.connection.dropDatabase();

    const app = createApp();
    server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;
    console.log(`Test server running at ${baseUrl}\n`);

    // 1. Health & Empty Dashboard
    const health = await request(baseUrl, '/api/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.json.status, 'ok');
    pass('API health check');

    const emptyDash = await request(baseUrl, '/api/dashboard');
    assert.strictEqual(emptyDash.status, 200);
    assert.strictEqual(emptyDash.json.data.totalWords, 0);
    assert.strictEqual(emptyDash.json.data.totalLessons, 0);
    pass('Dashboard starts clean with zero fake data');

    // 2. CSV Import (BOM + Japanese Unicode + Quoted commas + Multiple lessons + Duplicates)
    const testCsv =
      '\uFEFFlessonNumber,lessonName,description,word,kanji,reading,english,exampleSentence,exampleTranslation\n' +
      '1,Test Lesson One,Basic nature nouns,水,水,みず,water,毎日水を飲みます。,I drink water every day.\n' +
      '1,Test Lesson One,Basic nature nouns,山,山,やま,mountain,あの山は高いです。,That mountain is tall.\n' +
      '1,Test Lesson One,Basic nature nouns,川,川,かわ,river,家の近くに川があります。,There is a river near my house.\n' +
      '1,Test Lesson One,Basic nature nouns,花,花,はな,flower,公園にきれいな花があります。,There are pretty flowers in the park.\n' +
      '1,Test Lesson One,Basic nature nouns,本,本,ほん,book,図書館で本を借りました。,I borrowed a book at the library.\n' +
      // Duplicate row inside CSV
      '1,Test Lesson One,Basic nature nouns,水,水,みず,water,毎日水を飲みます。,I drink water every day.\n' +
      // Lesson 2 (will remain incomplete to verify Daily Practice rule!)
      '2,Test Lesson Two,Time & place,駅,駅,えき,station,駅まで歩いて行きます。,I walk to the station.\n' +
      '2,Test Lesson Two,Time & place,時間,時間,じかん,time,今日は時間がありません。,I do not have time today.\n' +
      '2,Test Lesson Two,Time & place,電車,電車,でんしゃ,train,電車で会社へ行きます。,I go to work by train.\n' +
      '2,Test Lesson Two,Time & place,天気,天気,てんき,weather,今日はいい天気ですね。,Today has nice weather.\n';

    const importRes = await request(baseUrl, '/api/vocabulary/import', {
      method: 'POST',
      body: { csvText: testCsv },
    });
    assert.strictEqual(importRes.status, 200);
    assert.strictEqual(importRes.json.data.importedCount, 9);
    assert.strictEqual(importRes.json.data.skippedDuplicates, 1);
    assert.strictEqual(importRes.json.data.createdLessons.length, 2);
    pass('CSV import preserves Japanese Unicode, lesson order, and skips duplicates');

    // Re-importing the exact same CSV should skip all 9
    const reImport = await request(baseUrl, '/api/vocabulary/import', {
      method: 'POST',
      body: { csvText: testCsv },
    });
    assert.strictEqual(reImport.json.data.importedCount, 0);
    assert.strictEqual(reImport.json.data.skippedDuplicates, 10);
    pass('Duplicate prevention works across repeated imports');

    // 3. Lesson order & word retrieval
    const lessonsRes = await request(baseUrl, '/api/lessons');
    assert.strictEqual(lessonsRes.json.data.length, 2);
    assert.strictEqual(lessonsRes.json.data[0].lessonNumber, 1);
    assert.strictEqual(lessonsRes.json.data[0].vocabularyCount, 5);
    assert.strictEqual(lessonsRes.json.data[1].lessonNumber, 2);
    assert.strictEqual(lessonsRes.json.data[1].vocabularyCount, 4);
    const lesson1Id = lessonsRes.json.data[0]._id;
    const lesson2Id = lessonsRes.json.data[1]._id;
    pass('Lessons retrieved in exact order with accurate word counts');

    const lesson1Detail = await request(baseUrl, `/api/lessons/${lesson1Id}`);
    assert.strictEqual(lesson1Detail.json.data.vocabulary.length, 5);
    assert.strictEqual(lesson1Detail.json.data.vocabulary[0].word, '水');
    const lesson1Words = lesson1Detail.json.data.vocabulary;
    pass('Lesson vocabulary order preserved');

    // 4. Repeated Question Generation (~5 questions/word, NO consecutive same word, NO duplicate signatures)
    const pracRes = await request(baseUrl, `/api/practice/lesson/${lesson1Id}?perWord=5`);
    assert.strictEqual(pracRes.status, 200);
    const questions = pracRes.json.data.questions;
    assert.ok(questions.length >= 20, `Expected ~25 questions, got ${questions.length}`);

    const perWordCount = {};
    const signatures = new Set();
    let consecutiveDupes = 0;
    const formatSet = new Set();

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      perWordCount[q.vocabularyId] = (perWordCount[q.vocabularyId] || 0) + 1;
      formatSet.add(q.type);
      assert.ok(!signatures.has(q.signature), `Duplicate signature detected: ${q.signature}`);
      signatures.add(q.signature);
      if (i > 0 && questions[i - 1].vocabularyId === q.vocabularyId) {
        consecutiveDupes += 1;
      }
      assert.ok(q.options.some((o) => o.isCorrect), `Question missing correct option: ${q.type}`);
      assert.ok(q.options.length >= 2, `Question missing distractors: ${q.type}`);
    }

    assert.strictEqual(consecutiveDupes, 0, 'Consecutive duplicate vocabularyId found!');
    assert.ok(formatSet.has('jp_to_en') || formatSet.has('en_to_jp'));
    assert.ok(formatSet.has('listening'), 'Listening format missing');
    assert.ok(formatSet.has('sentence_completion'), 'Sentence completion format missing');
    assert.ok(formatSet.has('kanji_recognition'), 'Kanji recognition format missing');
    for (const w of lesson1Words) {
      assert.strictEqual(perWordCount[w._id], 5, `Word ${w.word} expected 5 questions, got ${perWordCount[w._id]}`);
    }
    pass(`Repeated practice generated ${questions.length} unique questions (5/word, 0 consecutive repeats, ${formatSet.size} formats)`);

    // 5. Answer evaluation & mastery rules
    const targetWord = lesson1Words[0]; // 水
    const wrongWord = lesson1Words[1]; // 山

    // 1 correct answer must NOT master the word
    const ans1 = await request(baseUrl, '/api/practice/answer', {
      method: 'POST',
      body: { vocabularyId: targetWord._id, isCorrect: true, questionType: 'jp_to_en' },
    });
    assert.strictEqual(ans1.json.data.progress.status, 'learning');
    pass('1 correct answer does NOT mark word as mastered');

    // 4 more correct answers (5 total, 5/5 correct, streak 5) => mastered
    for (let k = 0; k < 4; k++) {
      await request(baseUrl, '/api/practice/answer', {
        method: 'POST',
        body: { vocabularyId: targetWord._id, isCorrect: true, questionType: 'en_to_jp' },
      });
    }
    const checkMastered = await request(baseUrl, `/api/lessons/${lesson1Id}`);
    const masteredProgress = checkMastered.json.data.vocabulary.find((v) => v._id === targetWord._id).progress;
    assert.strictEqual(masteredProgress.status, 'mastered');
    pass('Word reaches mastered only after 5+ strong attempts');

    // Wrong answer sets needs_revision AND returns a follow-up question in a different format
    const wrongAns = await request(baseUrl, '/api/practice/answer', {
      method: 'POST',
      body: { vocabularyId: wrongWord._id, isCorrect: false, questionType: 'jp_to_en' },
    });
    assert.strictEqual(wrongAns.json.data.progress.status, 'needs_revision');
    assert.ok(wrongAns.json.data.followUpQuestion, 'Expected follow-up question on wrong answer');
    assert.notStrictEqual(wrongAns.json.data.followUpQuestion.type, 'jp_to_en');
    pass('Incorrect answer marks needs_revision and schedules different-format follow-up');

    // 6. Daily Mixed Practice MUST ignore incomplete lessons
    const dailyLocked = await request(baseUrl, '/api/practice/daily?count=10');
    assert.strictEqual(dailyLocked.json.data.questions.length, 0);
    pass('Daily Practice blocks when no lessons are completed');

    // Mark ONLY Lesson 1 as completed; Lesson 2 remains incomplete
    await request(baseUrl, `/api/lessons/${lesson1Id}`, {
      method: 'PUT',
      body: { isCompleted: true },
    });

    const dailyOpen = await request(baseUrl, '/api/practice/daily?count=10');
    assert.strictEqual(dailyOpen.json.data.questions.length, 10);
    assert.ok(
      dailyOpen.json.data.questions.every((q) => q.lessonId === lesson1Id),
      'Daily Practice leaked a word from an incomplete lesson!'
    );
    pass('Daily Practice mixes ONLY completed lessons (never incomplete lessons)');

    // 7. Save QuizResult & verify Dashboard + Progress persistence
    const savedQuiz = await request(baseUrl, '/api/practice/results', {
      method: 'POST',
      body: {
        practiceType: 'daily',
        lessonIds: [lesson1Id],
        totalQuestions: 10,
        correctAnswers: 8,
        incorrectAnswers: 2,
      },
    });
    assert.strictEqual(savedQuiz.status, 201);
    assert.strictEqual(savedQuiz.json.data.score, 80);

    const dashAfter = await request(baseUrl, '/api/dashboard');
    assert.strictEqual(dashAfter.json.data.totalWords, 9);
    assert.strictEqual(dashAfter.json.data.completedLessons, 1);
    assert.strictEqual(dashAfter.json.data.wordsLearned, 1);
    assert.strictEqual(dashAfter.json.data.wordsNeedsRevision, 1);
    assert.strictEqual(dashAfter.json.data.quizCount, 1);
    pass('Dashboard stats accurately reflect live MongoDB data');

    // 8. Revision endpoints & difficult flag
    await request(baseUrl, `/api/vocabulary/${lesson1Words[2]._id}/difficult`, {
      method: 'PATCH',
      body: { isDifficult: true },
    });
    const revRes = await request(baseUrl, '/api/revision');
    assert.strictEqual(revRes.json.data.counts.incorrect, 1);
    assert.strictEqual(revRes.json.data.counts.difficult, 1);
    assert.strictEqual(revRes.json.data.counts.learned, 1);
    pass('Revision buckets accurately track incorrect, difficult, and learned words');

    const revQuiz = await request(baseUrl, '/api/practice/revision', {
      method: 'POST',
      body: { vocabularyIds: [wrongWord._id, lesson1Words[2]._id], perWord: 3 },
    });
    assert.strictEqual(revQuiz.status, 200);
    assert.ok(revQuiz.json.data.questions.length >= 6);
    pass('Targeted revision practice session generated');

    // 9. Progress overview
    const progRes = await request(baseUrl, '/api/progress');
    assert.strictEqual(progRes.status, 200);
    assert.strictEqual(progRes.json.data.quizHistory.length, 1);
    assert.strictEqual(progRes.json.data.wordPerformance.length, 9);
    pass('Progress overview returns lesson breakdown, word accuracy, and quiz history');

    // 10. Settings persistence
    const setRes = await request(baseUrl, '/api/settings', {
      method: 'PUT',
      body: { preferredSpeechRate: 0.85, dailyQuestionCount: 30, soundEnabled: true },
    });
    assert.strictEqual(setRes.status, 200);
    assert.strictEqual(setRes.json.data.preferredSpeechRate, 0.85);
    assert.strictEqual(setRes.json.data.dailyQuestionCount, 30);
    pass('Settings persisted to MongoDB');

    // 11. Manual vocabulary CRUD
    const manualCreate = await request(baseUrl, '/api/vocabulary', {
      method: 'POST',
      body: {
        lessonId: lesson2Id,
        word: '雨',
        kanji: '雨',
        reading: 'あめ',
        english: 'rain',
        exampleSentence: '明日は雨です。',
        exampleTranslation: 'It will rain tomorrow.',
      },
    });
    assert.strictEqual(manualCreate.status, 201);
    const createdWordId = manualCreate.json.data._id;

    const manualUpdate = await request(baseUrl, `/api/vocabulary/${createdWordId}`, {
      method: 'PUT',
      body: { english: 'rain / rainfall' },
    });
    assert.strictEqual(manualUpdate.status, 200);
    assert.strictEqual(manualUpdate.json.data.english, 'rain / rainfall');

    const manualDelete = await request(baseUrl, `/api/vocabulary/${createdWordId}`, {
      method: 'DELETE',
    });
    assert.strictEqual(manualDelete.status, 200);
    pass('Manual vocabulary create, edit, and delete work cleanly');

    console.log(`\nALL ${passed} TESTS PASSED SUCCESSFULLY!`);
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  }
}

runTests().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
