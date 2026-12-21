require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Lesson = require('../models/Lesson');
const Vocabulary = require('../models/Vocabulary');
const { syncLessonVocabCount } = require('../services/progressService');

const batch1 = require('../data/lessons_26_30');
const batch2 = require('../data/lessons_31_35');
const batch3 = require('../data/lessons_36_40');
const batch4 = require('../data/lessons_41_45');
const batch5 = require('../data/lessons_46_50');

const ALL_LESSONS = [...batch1, ...batch2, ...batch3, ...batch4, ...batch5];

function cleanWord(str) {
  return String(str || '').replace(/（L\d+）/g, '').trim();
}

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

async function main() {
  await connectDB();
  console.log(`Connected to MongoDB: ${mongoose.connection.name}`);

  let createdLessons = 0;
  let importedWords = 0;
  let skippedDuplicates = 0;

  const csvLines = [
    'lessonNumber,lessonName,description,word,kanji,reading,english,exampleSentence,exampleTranslation',
  ];

  for (let i = 0; i < ALL_LESSONS.length; i++) {
    const def = ALL_LESSONS[i];
    const order = i + 1;

    let lesson = await Lesson.findOne({ lessonNumber: def.lessonNumber });
    if (!lesson) {
      lesson = await Lesson.create({
        lessonNumber: def.lessonNumber,
        lessonName: def.lessonName,
        description: def.description,
        order,
        vocabularyCount: 0,
      });
      createdLessons += 1;
    } else {
      lesson.lessonName = def.lessonName;
      lesson.description = def.description;
      lesson.order = order;
      await lesson.save();
    }

    const existing = await Vocabulary.find(
      { lessonId: lesson._id },
      { word: 1, reading: 1 }
    ).lean();
    const seen = new Set(existing.map((v) => `${v.word}::${v.reading || ''}`));

    let lessonAdded = 0;
    for (let j = 0; j < def.words.length; j++) {
      const raw = def.words[j];
      const word = cleanWord(raw.word);
      const kanji = String(raw.kanji || '').trim();
      const reading = String(raw.reading || word).trim();
      const english = String(raw.english || '').trim();
      const exampleSentence = String(raw.exampleSentence || '').trim();
      const exampleTranslation = String(raw.exampleTranslation || '').trim();

      csvLines.push(
        [
          def.lessonNumber,
          def.lessonName,
          def.description,
          word,
          kanji,
          reading,
          english,
          exampleSentence,
          exampleTranslation,
        ]
          .map(csvEscape)
          .join(',')
      );

      const key = `${word}::${reading}`;
      if (seen.has(key)) {
        skippedDuplicates += 1;
        continue;
      }

      await Vocabulary.create({
        word,
        kanji,
        reading,
        english,
        exampleSentence,
        exampleTranslation,
        lessonId: lesson._id,
        orderInLesson: j,
      });
      seen.add(key);
      importedWords += 1;
      lessonAdded += 1;
    }

    const totalCount = await syncLessonVocabCount(lesson._id);
    console.log(
      `  Lesson ${def.lessonNumber} (${def.lessonName}): +${lessonAdded} new, ${totalCount} total words`
    );
  }

  // Write UTF-8 BOM CSV backup in workspace root
  const csvPath = path.join(__dirname, '..', '..', 'minna-no-nihongo-n4-lessons-26-50.csv');
  fs.writeFileSync(csvPath, '\uFEFF' + csvLines.join('\n') + '\n', 'utf8');

  console.log('\n--- IMPORT SUMMARY ---');
  console.log(`Lessons created: ${createdLessons}`);
  console.log(`Words imported:  ${importedWords}`);
  console.log(`Duplicates skipped: ${skippedDuplicates}`);
  console.log(`Total lessons in DB: ${await Lesson.countDocuments({})}`);
  console.log(`Total words in DB:   ${await Vocabulary.countDocuments({})}`);
  console.log(`CSV backup saved:    ${csvPath}`);

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Import failed:', err);
  process.exit(1);
});
