import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';

export default function LessonModal({ open, initialLesson, suggestedNumber = 1, onSave, onClose }) {
  const [lessonNumber, setLessonNumber] = useState(suggestedNumber);
  const [lessonName, setLessonName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialLesson) {
      setLessonNumber(initialLesson.lessonNumber || 1);
      setLessonName(initialLesson.lessonName || '');
      setDescription(initialLesson.description || '');
    } else {
      setLessonNumber(suggestedNumber);
      setLessonName('');
      setDescription('');
    }
  }, [open, initialLesson, suggestedNumber]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!lessonName.trim()) {
      setError('Please enter a lesson name.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        lessonNumber: Number(lessonNumber),
        lessonName: lessonName.trim(),
        description: description.trim(),
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save lesson.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{initialLesson ? 'Edit Lesson' : 'Create New Lesson'}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-col gap-4">
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="lessonNumber">Lesson Number *</label>
              <input
                id="lessonNumber"
                type="number"
                min="1"
                className="input"
                value={lessonNumber}
                onChange={(e) => setLessonNumber(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="lessonName">Lesson Name *</label>
              <input
                id="lessonName"
                type="text"
                className="input"
                placeholder="e.g. Lesson 26 – Daily Plans"
                value={lessonName}
                onChange={(e) => setLessonName(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="lessonDesc">Description (optional)</label>
            <textarea
              id="lessonDesc"
              className="textarea"
              placeholder="Short note about this lesson's topic or syllabus chapter"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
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
              {saving ? 'Saving...' : initialLesson ? 'Save Changes' : 'Create Lesson'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
