import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';

export default function WordModal({ open, initialWord, lessonId, lessons = [], onSave, onClose }) {
  const [form, setForm] = useState({
    lessonId: lessonId || '',
    word: '',
    kanji: '',
    reading: '',
    english: '',
    exampleSentence: '',
    exampleTranslation: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialWord) {
      setForm({
        lessonId: initialWord.lessonId?._id || initialWord.lessonId || lessonId || '',
        word: initialWord.word || '',
        kanji: initialWord.kanji || '',
        reading: initialWord.reading || '',
        english: initialWord.english || '',
        exampleSentence: initialWord.exampleSentence || '',
        exampleTranslation: initialWord.exampleTranslation || '',
      });
    } else {
      setForm({
        lessonId: lessonId || (lessons[0]?._id ?? ''),
        word: '',
        kanji: '',
        reading: '',
        english: '',
        exampleSentence: '',
        exampleTranslation: '',
      });
    }
  }, [open, initialWord, lessonId, lessons]);

  if (!open) return null;

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.word.trim()) return setError('Japanese word is required.');
    if (!form.english.trim()) return setError('English meaning is required.');
    if (!form.lessonId) return setError('Please select a lesson.');

    setSaving(true);
    try {
      await onSave({
        ...form,
        word: form.word.trim(),
        kanji: form.kanji.trim(),
        reading: form.reading.trim(),
        english: form.english.trim(),
        exampleSentence: form.exampleSentence.trim(),
        exampleTranslation: form.exampleTranslation.trim(),
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save vocabulary word.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{initialWord ? 'Edit Vocabulary Word' : 'Add Vocabulary Word'}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-col gap-4">
          {lessons.length > 0 && (
            <div className="field">
              <label htmlFor="wordLesson">Lesson *</label>
              <select
                id="wordLesson"
                className="select"
                value={form.lessonId}
                onChange={(e) => setField('lessonId', e.target.value)}
                required
              >
                {lessons.map((l) => (
                  <option key={l._id} value={l._id}>
                    Lesson {l.lessonNumber} – {l.lessonName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="jpWord">Japanese Word *</label>
              <input
                id="jpWord"
                className="input jp"
                placeholder="e.g. たべる"
                value={form.word}
                onChange={(e) => setField('word', e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="jpKanji">Kanji (optional — hidden in Beginner Hiragana Mode)</label>
              <input
                id="jpKanji"
                className="input jp"
                placeholder="Optional reference (not shown during learning)"
                value={form.kanji}
                onChange={(e) => setField('kanji', e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="jpReading">Hiragana Reading</label>
              <input
                id="jpReading"
                className="input jp"
                placeholder="e.g. たべる"
                value={form.reading}
                onChange={(e) => setField('reading', e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="enMeaning">English Meaning *</label>
              <input
                id="enMeaning"
                className="input"
                placeholder="e.g. to eat"
                value={form.english}
                onChange={(e) => setField('english', e.target.value)}
                required
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="jpSentence">Japanese Example Sentence</label>
            <textarea
              id="jpSentence"
              className="textarea jp"
              placeholder="Natural Japanese sentence using this word"
              value={form.exampleSentence}
              onChange={(e) => setField('exampleSentence', e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="enSentence">English Sentence Translation</label>
            <textarea
              id="enSentence"
              className="textarea"
              placeholder="English translation of the example sentence"
              value={form.exampleTranslation}
              onChange={(e) => setField('exampleTranslation', e.target.value)}
            />
          </div>

          {error && (
            <div className="voice-notice" style={{ background: 'var(--plum-bg)', borderColor: 'var(--plum-border)', color: 'var(--plum-ink)' }}>
              {error}
            </div>
          )}

          <div className="flex gap-3 mt-2" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : initialWord ? 'Save Changes' : 'Add Word'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
