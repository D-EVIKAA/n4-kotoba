/**
 * Idempotently seed the 200 JLPT N4 Kanji (Part 2: Lessons 1–20) into the `kanjis` collection ONLY.
 * NEVER modifies lessons, vocabularies, learningprogresses, quizresults, settings, or kanjiprogresses.
 *
 * Usage:
 *   node server/scripts/seedKanji.js               (uses MONGO_URI from server/.env or localhost)
 *   node server/scripts/seedKanji.js "<atlasUri>"  (seeds target MongoDB Atlas cluster)
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');

const Kanji = require('../models/Kanji');
const lessons1 = require('../data/n4_kanji_lessons_1_10');
const lessons2 = require('../data/n4_kanji_lessons_11_20');
const strokesMap = require('../data/kanjiStrokes.json');

function computeDay(globalOrder) {
  // 200 kanji distributed cleanly across 30 days preserving Lesson 1→20 order:
  // Days 1–20: 7 kanji/day (140 total)
  // Days 21–30: 6 kanji/day (60 total)
  if (globalOrder <= 140) {
    return Math.ceil(globalOrder / 7);
  }
  return 20 + Math.ceil((globalOrder - 140) / 6);
}

async function seed() {
  const uri = process.argv[2] || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/n4_kotoba';
  console.log(`Connecting to MongoDB target (${uri.replace(/:\/\/([^:]+):[^@]+@/, '://$1:***@')})...`);

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  console.log(`Connected to DB: ${mongoose.connection.name}`);

  const allLessons = [...lessons1, ...lessons2].sort((a, b) => a.lesson - b.lesson);
  const ops = [];
  let globalOrder = 0;

  for (const lesson of allLessons) {
    lesson.items.forEach((item, idx) => {
      globalOrder += 1;
      const orderInLesson = idx + 1;
      const strokeData = strokesMap[item.character];
      if (!strokeData || !strokeData.strokes || strokeData.strokes.length === 0) {
        throw new Error(`Missing KanjiVG stroke data for ${item.character}`);
      }

      const doc = {
        character: item.character,
        globalOrder,
        lesson: lesson.lesson,
        lessonTitleJa: lesson.lessonTitleJa,
        lessonTitleEn: lesson.lessonTitleEn,
        orderInLesson,
        subGroup: orderInLesson <= 5 ? 'A' : 'B',
        day: computeDay(globalOrder),
        meaning: item.meaning,
        kunYomi: item.kunYomi || [],
        onYomi: item.onYomi || [],
        kunUsageNote: item.kunUsageNote || '',
        onUsageNote: item.onUsageNote || '',
        vocab: item.vocab || [],
        sentence: item.sentence,
        strokeCount: strokeData.strokes.length,
      };

      ops.push({
        updateOne: {
          filter: { character: item.character },
          update: { $set: doc },
          upsert: true,
        },
      });
    });
  }

  const res = await Kanji.bulkWrite(ops, { ordered: true });
  const count = await Kanji.countDocuments();
  console.log(
    `Seeded kanjis collection: total=${count}, upserted=${res.upsertedCount}, modified=${res.modifiedCount}, matched=${res.matchedCount}`
  );

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Kanji seed failed:', err.message);
  process.exit(1);
});
