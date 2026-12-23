/**
 * Automated Verification for Standalone Kanji Studio Module
 * Runs against an isolated database (`n4_kotoba_kanji_test`) so user data is NEVER touched.
 */
const assert = require('assert');
const http = require('http');
const mongoose = require('mongoose');
const { createApp } = require('../server');
const Kanji = require('../models/Kanji');
const KanjiProgress = require('../models/KanjiProgress');
const lessons1 = require('../data/n4_kanji_lessons_1_10');
const lessons2 = require('../data/n4_kanji_lessons_11_20');
const strokesMap = require('../data/kanjiStrokes.json');

function reqJson(port, method, path, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {},
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, json: JSON.parse(raw) });
          } catch (e) {
            reject(new Error(`Invalid JSON (${res.statusCode}): ${raw}`));
          }
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

function computeDay(g) {
  return g <= 140 ? Math.ceil(g / 7) : 20 + Math.ceil((g - 140) / 6);
}

async function run() {
  const testUri = 'mongodb://127.0.0.1:27017/n4_kotoba_kanji_test';
  await mongoose.connect(testUri);
  await Kanji.deleteMany({});
  await KanjiProgress.deleteMany({});

  // Seed test kanji
  const allLessons = [...lessons1, ...lessons2].sort((a, b) => a.lesson - b.lesson);
  const docs = [];
  let g = 0;
  for (const lesson of allLessons) {
    lesson.items.forEach((item, idx) => {
      g += 1;
      docs.push({
        character: item.character,
        globalOrder: g,
        lesson: lesson.lesson,
        lessonTitleJa: lesson.lessonTitleJa,
        lessonTitleEn: lesson.lessonTitleEn,
        orderInLesson: idx + 1,
        subGroup: idx + 1 <= 5 ? 'A' : 'B',
        day: computeDay(g),
        meaning: item.meaning,
        kunYomi: item.kunYomi || [],
        onYomi: item.onYomi || [],
        kunUsageNote: item.kunUsageNote || '',
        onUsageNote: item.onUsageNote || '',
        vocab: item.vocab || [],
        sentence: item.sentence,
        strokeCount: strokesMap[item.character].strokes.length,
      });
    });
  }
  await Kanji.insertMany(docs);

  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();

  let passed = 0;
  const check = async (name, fn) => {
    await fn();
    console.log(`  PASS: ${name}`);
    passed++;
  };

  try {
    await check('GET /api/kanji/lessons returns exact 20 lessons / 200 kanji', async () => {
      const { status, json } = await reqJson(port, 'GET', '/api/kanji/lessons');
      assert.strictEqual(status, 200);
      assert.strictEqual(json.data.lessons.length, 20);
      assert.strictEqual(json.data.overall.total, 200);
      assert.strictEqual(json.data.lessons[0].lessonTitleEn, 'Address');
      assert.deepStrictEqual(
        json.data.lessons[0].characters.map((c) => c.character),
        ['住', '所', '京', '都', '府', '県', '市', '区', '町', '村']
      );
      assert.deepStrictEqual(
        json.data.lessons[19].characters.map((c) => c.character),
        ['引', '開', '閉', '去', '死', '集', '知', '売', '説', '思']
      );
    });

    await check('GET /api/kanji/schedule returns exact 30 days summing to 200 kanji', async () => {
      const { status, json } = await reqJson(port, 'GET', '/api/kanji/schedule');
      assert.strictEqual(status, 200);
      assert.strictEqual(json.data.days.length, 30);
      const total = json.data.days.reduce((s, d) => s + d.stats.total, 0);
      assert.strictEqual(total, 200);
      assert.strictEqual(json.data.days[0].stats.total, 7);
      assert.strictEqual(json.data.days[29].stats.total, 6);
    });

    await check('GET /api/kanji/lesson/1 splits into Group A (5) & Group B (5)', async () => {
      const { status, json } = await reqJson(port, 'GET', '/api/kanji/lesson/1');
      assert.strictEqual(status, 200);
      assert.strictEqual(json.data.partA.items.length, 5);
      assert.strictEqual(json.data.partB.items.length, 5);
    });

    const firstKanji = await Kanji.findOne({ character: '住' }).lean();
    const kid = String(firstKanji._id);

    await check('Opening kanji does NOT mark it started or completed', async () => {
      const { status, json } = await reqJson(port, 'GET', `/api/kanji/${kid}`);
      assert.strictEqual(status, 200);
      assert.strictEqual(json.data.progress.status, 'not_started');
      assert.strictEqual(json.data.progress.currentPhase, 'stroke_order');
      const count = await KanjiProgress.countDocuments();
      assert.strictEqual(count, 0);
    });

    await check('Handwriting rejected BEFORE stroke order watched', async () => {
      const { status } = await reqJson(port, 'POST', `/api/kanji/${kid}/handwriting-attempt`, {
        userStrokeCount: 5,
        inkPixels: 500,
        score: 80,
        passed: true,
      });
      assert.strictEqual(status, 400);
    });

    await check('POST stroke-complete unlocks handwriting phase', async () => {
      const { status, json } = await reqJson(port, 'POST', `/api/kanji/${kid}/stroke-complete`);
      assert.strictEqual(status, 200);
      assert.strictEqual(json.data.strokeOrderWatched, true);
      assert.strictEqual(json.data.currentPhase, 'handwriting');
    });

    await check('Empty handwriting submission strictly rejected (400)', async () => {
      const { status } = await reqJson(port, 'POST', `/api/kanji/${kid}/handwriting-attempt`, {
        userStrokeCount: 0,
        inkPixels: 0,
        score: 0,
        passed: false,
      });
      assert.strictEqual(status, 400);
    });

    await check('Readings locked before 10 handwriting attempts', async () => {
      const r1 = await reqJson(port, 'POST', `/api/kanji/${kid}/handwriting-attempt`, {
        userStrokeCount: 7,
        inkPixels: 900,
        score: 75,
        passed: true,
        mode: 'trace',
      });
      assert.strictEqual(r1.status, 200);
      assert.strictEqual(r1.json.data.attemptNumber, 1);

      const lockRes = await reqJson(port, 'POST', `/api/kanji/${kid}/readings-complete`);
      assert.strictEqual(lockRes.status, 400);
    });

    await check('Completing 10 real handwriting attempts unlocks readings', async () => {
      for (let i = 2; i <= 10; i++) {
        const res = await reqJson(port, 'POST', `/api/kanji/${kid}/handwriting-attempt`, {
          userStrokeCount: 7,
          inkPixels: 920,
          score: i <= 3 ? 65 : 82,
          passed: true,
          mode: i <= 8 ? 'trace' : 'freehand',
        });
        assert.strictEqual(res.status, 200);
      }
      const p = await KanjiProgress.findOne({ kanjiId: firstKanji._id }).lean();
      assert.strictEqual(p.handwritingAttempts, 10);
      assert.strictEqual(p.currentPhase, 'readings');
    });

    await check('Quiz locked before readingsLearned=true', async () => {
      const { status } = await reqJson(port, 'GET', `/api/kanji/${kid}/quiz`);
      assert.strictEqual(status, 400);
    });

    await check('Readings complete unlocks exact 5-question quiz', async () => {
      const rDone = await reqJson(port, 'POST', `/api/kanji/${kid}/readings-complete`);
      assert.strictEqual(rDone.status, 200);

      const { status, json } = await reqJson(port, 'GET', `/api/kanji/${kid}/quiz`);
      assert.strictEqual(status, 200);
      assert.strictEqual(json.data.questions.length, 5);
      assert.deepStrictEqual(
        json.data.questions.map((q) => q.type),
        ['meaning', 'reading', 'audio_vocab', 'furigana_to_kanji', 'sentence_meaning']
      );
      assert.strictEqual(json.data.questions[2].hideTextUntilAnswered, true);
    });

    await check('Submitting 5 quiz answers marks kanji mastered', async () => {
      const answers = [
        { questionType: 'meaning', selected: 'live, reside', isCorrect: true, attempts: 1 },
        { questionType: 'reading', selected: 'すむ / ジュウ', isCorrect: true, attempts: 1 },
        { questionType: 'audio_vocab', selected: '住む', isCorrect: true, attempts: 1 },
        { questionType: 'furigana_to_kanji', selected: '住', isCorrect: true, attempts: 1 },
        { questionType: 'sentence_meaning', selected: 'I live in Tokyo.', isCorrect: true, attempts: 1 },
      ];
      const { status, json } = await reqJson(port, 'POST', `/api/kanji/${kid}/quiz`, { answers });
      assert.strictEqual(status, 200);
      assert.strictEqual(json.data.score, 5);
      assert.strictEqual(json.data.status, 'mastered');
    });

    await check('Daily revision includes learned kanji with mixed task types', async () => {
      const { status, json } = await reqJson(port, 'GET', '/api/kanji/revision');
      assert.strictEqual(status, 200);
      assert.strictEqual(json.data.eligibleCount, 1);
      assert.strictEqual(json.data.tasks.length, 1);
    });

    console.log(`\nALL ${passed} KANJI STUDIO TESTS PASSED!`);
  } finally {
    server.close();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
