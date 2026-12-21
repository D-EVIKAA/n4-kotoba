const Lesson = require('../models/Lesson');
const Vocabulary = require('../models/Vocabulary');
const { syncLessonVocabCount } = require('./progressService');

/**
 * RFC 4180-compatible CSV parser handling UTF-8 BOM, quoted fields,
 * escaped double quotes, commas inside fields, CRLF/LF, and Japanese Unicode.
 */
function parseCsvText(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];

  // Strip UTF-8 BOM if present
  let text = rawText.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (char === '"') {
        if (next === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field.trim());
      field = '';
    } else if (char === '\r') {
      if (next === '\n') i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else if (char === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell !== '')) rows.push(row);

  return rows;
}

function normalizeHeader(header) {
  return String(header || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s\-_]+/g, '');
}

const HEADER_ALIASES = {
  lessonnumber: 'lessonNumber',
  lesson: 'lessonNumber',
  lessonno: 'lessonNumber',
  lessonnum: 'lessonNumber',
  chapter: 'lessonNumber',

  lessonname: 'lessonName',
  lessontitle: 'lessonName',
  title: 'lessonName',

  description: 'description',
  lessondescription: 'description',

  word: 'word',
  japanese: 'word',
  japaneseword: 'word',
  vocabulary: 'word',
  term: 'word',

  kanji: 'kanji',

  reading: 'reading',
  hiragana: 'reading',
  kana: 'reading',
  furigana: 'reading',

  english: 'english',
  meaning: 'english',
  englishmeaning: 'english',
  translation: 'english',

  examplesentence: 'exampleSentence',
  sentence: 'exampleSentence',
  example: 'exampleSentence',
  japanesesentence: 'exampleSentence',

  exampletranslation: 'exampleTranslation',
  sentencetranslation: 'exampleTranslation',
  englishtranslation: 'exampleTranslation',
  sentenceenglish: 'exampleTranslation',
};

function mapCsvToRecords(rawText) {
  const matrix = parseCsvText(rawText);
  if (matrix.length < 2) {
    return {
      headers: [],
      records: [],
      errors: [{ row: 1, message: 'CSV must include a header row and at least one vocabulary row.' }],
    };
  }

  const rawHeaders = matrix[0];
  const mappedHeaders = rawHeaders.map((h) => HEADER_ALIASES[normalizeHeader(h)] || null);

  if (!mappedHeaders.includes('word') && !mappedHeaders.includes('kanji') && !mappedHeaders.includes('reading')) {
    return {
      headers: rawHeaders,
      records: [],
      errors: [
        {
          row: 1,
          message:
            'Missing Japanese word column. Please include a header named "word" (or "japanese" / "vocabulary").',
        },
      ],
    };
  }

  if (!mappedHeaders.includes('english')) {
    return {
      headers: rawHeaders,
      records: [],
      errors: [
        {
          row: 1,
          message:
            'Missing English meaning column. Please include a header named "english" (or "meaning").',
        },
      ],
    };
  }

  const records = [];
  for (let r = 1; r < matrix.length; r++) {
    const cells = matrix[r];
    const obj = { rowNumber: r + 1 };
    for (let c = 0; c < mappedHeaders.length; c++) {
      const key = mappedHeaders[c];
      if (!key) continue;
      obj[key] = cells[c] !== undefined ? String(cells[c]).trim() : '';
    }

    // Ensure word fallback if user only provided kanji or reading
    if (!obj.word) {
      obj.word = obj.kanji || obj.reading || '';
    }
    if (!obj.reading && obj.word && !/[\u4E00-\u9FAF\u3400-\u4DBF]/.test(obj.word)) {
      obj.reading = obj.word;
    }

    records.push(obj);
  }

  return {
    headers: rawHeaders,
    mappedFields: mappedHeaders.filter(Boolean),
    records,
    errors: [],
  };
}

/**
 * Validates and imports CSV rows into MongoDB while preserving exact lesson order,
 * preserving Japanese Unicode, and preventing duplicates.
 */
async function importVocabularyFromCsv({ rawText, targetLessonId = null, defaultLessonNumber = null, defaultLessonName = '' }) {
  const parsed = mapCsvToRecords(rawText);
  if (parsed.errors.length > 0) {
    return {
      success: false,
      importedCount: 0,
      skippedDuplicates: 0,
      createdLessons: [],
      errors: parsed.errors,
      totalRows: 0,
    };
  }

  const errors = [];
  const createdLessons = [];
  const touchedLessonIds = new Set();
  let importedCount = 0;
  let skippedDuplicates = 0;

  // Cache existing lessons
  const existingLessons = await Lesson.find({}).sort({ order: 1, lessonNumber: 1 });
  const lessonByNumber = new Map();
  let maxOrder = 0;
  for (const lesson of existingLessons) {
    lessonByNumber.set(lesson.lessonNumber, lesson);
    if (lesson.order > maxOrder) maxOrder = lesson.order;
  }

  let targetLesson = null;
  if (targetLessonId) {
    targetLesson = existingLessons.find((l) => String(l._id) === String(targetLessonId)) || null;
    if (!targetLesson) {
      return {
        success: false,
        importedCount: 0,
        skippedDuplicates: 0,
        createdLessons: [],
        errors: [{ row: 0, message: 'Selected target lesson was not found.' }],
        totalRows: parsed.records.length,
      };
    }
  }

  // Track next orderInLesson per lesson
  const vocabOrderMap = new Map();
  const existingVocabSet = new Set();

  const existingVocabs = await Vocabulary.find({}, { lessonId: 1, word: 1, reading: 1, orderInLesson: 1 }).lean();
  for (const v of existingVocabs) {
    const lid = String(v.lessonId);
    existingVocabSet.add(`${lid}::${v.word.trim()}::${(v.reading || '').trim()}`);
    const prevMax = vocabOrderMap.get(lid) || 0;
    if ((v.orderInLesson || 0) >= prevMax) {
      vocabOrderMap.set(lid, (v.orderInLesson || 0) + 1);
    }
  }

  async function resolveLesson(rec) {
    if (targetLesson) return targetLesson;

    const rawNum = rec.lessonNumber || (defaultLessonNumber ? String(defaultLessonNumber) : '');
    const parsedNum = Number(String(rawNum).replace(/[^\d.]/g, ''));
    if (!rawNum || !Number.isFinite(parsedNum) || parsedNum < 1) {
      return null;
    }

    const lessonNum = Math.floor(parsedNum);
    if (lessonByNumber.has(lessonNum)) {
      return lessonByNumber.get(lessonNum);
    }

    maxOrder += 1;
    const lessonName = (rec.lessonName || defaultLessonName || `Lesson ${lessonNum}`).trim();
    const newLesson = await Lesson.create({
      lessonNumber: lessonNum,
      lessonName,
      description: (rec.description || '').trim(),
      order: maxOrder,
      vocabularyCount: 0,
    });
    lessonByNumber.set(lessonNum, newLesson);
    createdLessons.push({
      _id: newLesson._id,
      lessonNumber: newLesson.lessonNumber,
      lessonName: newLesson.lessonName,
    });
    return newLesson;
  }

  for (const rec of parsed.records) {
    const row = rec.rowNumber;
    if (!rec.word) {
      errors.push({ row, message: 'Missing Japanese word.' });
      continue;
    }
    if (!rec.english) {
      errors.push({ row, message: `Missing English meaning for "${rec.word}".` });
      continue;
    }

    const lesson = await resolveLesson(rec);
    if (!lesson) {
      errors.push({
        row,
        message: `Missing or invalid lessonNumber for "${rec.word}". Provide a lessonNumber column or select a target lesson.`,
      });
      continue;
    }

    const lid = String(lesson._id);
    const word = rec.word.trim();
    const reading = (rec.reading || '').trim();
    const dupKey = `${lid}::${word}::${reading}`;

    if (existingVocabSet.has(dupKey)) {
      skippedDuplicates += 1;
      continue;
    }

    const orderInLesson = vocabOrderMap.get(lid) || 0;
    vocabOrderMap.set(lid, orderInLesson + 1);

    try {
      await Vocabulary.create({
        word,
        kanji: (rec.kanji || '').trim(),
        reading,
        english: rec.english.trim(),
        exampleSentence: (rec.exampleSentence || '').trim(),
        exampleTranslation: (rec.exampleTranslation || '').trim(),
        lessonId: lesson._id,
        orderInLesson,
      });
      existingVocabSet.add(dupKey);
      touchedLessonIds.add(lid);
      importedCount += 1;
    } catch (err) {
      if (err.code === 11000) {
        skippedDuplicates += 1;
      } else {
        errors.push({ row, message: err.message || `Failed to save "${word}".` });
      }
    }
  }

  for (const lid of touchedLessonIds) {
    await syncLessonVocabCount(lid);
  }

  return {
    success: true,
    totalRows: parsed.records.length,
    importedCount,
    skippedDuplicates,
    createdLessons,
    errors,
  };
}

module.exports = {
  parseCsvText,
  mapCsvToRecords,
  importVocabularyFromCsv,
};
