require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Vocabulary = require('../models/Vocabulary');
const {
  buildHiraganaExample,
  buildSimpleExplanation,
  isHiraganaOnly,
} = require('../utils/hiragana');

async function run() {
  await connectDB();
  console.log(`Connected to MongoDB: ${mongoose.connection.name}`);

  const vocabs = await Vocabulary.find({});
  let updated = 0;
  let violations = 0;

  for (const v of vocabs) {
    const ex = buildHiraganaExample(v);
    const explanation = buildSimpleExplanation(v);
    v.hiraganaExample = ex.hiraganaExample;
    v.hiraganaExampleTranslation = ex.exampleTranslation;
    v.simpleExplanation = explanation;

    if (!isHiraganaOnly(v.hiraganaExample)) {
      violations += 1;
      console.warn(`Kanji/Katakana detected in hiraganaExample for ${v.reading}: ${v.hiraganaExample}`);
    }

    await v.save();
    updated += 1;
  }

  console.log(`Enriched ${updated} vocabulary words with 100% Hiragana examples & beginner explanations.`);
  console.log(`Non-hiragana violations: ${violations}`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
