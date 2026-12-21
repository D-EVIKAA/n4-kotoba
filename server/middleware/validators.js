const mongoose = require('mongoose');

function isValidObjectId(id) {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id);
}

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function sanitizeString(value, maxLen = 500) {
  if (value === undefined || value === null) return '';
  return String(value).trim().slice(0, maxLen);
}

function normalizeDisplayWord(vocab) {
  if (!vocab) return '';
  return (vocab.word || vocab.kanji || vocab.reading || '').trim();
}

function normalizeReading(vocab) {
  if (!vocab) return '';
  return (vocab.reading || vocab.word || '').trim();
}

module.exports = {
  isValidObjectId,
  createHttpError,
  sanitizeString,
  normalizeDisplayWord,
  normalizeReading,
};
