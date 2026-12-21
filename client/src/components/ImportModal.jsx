import React, { useState, useRef } from 'react';
import { X, UploadCloud, Download, CheckCircle2, AlertTriangle, FileSpreadsheet } from 'lucide-react';
import { api } from '../services/api';
import { downloadCsvTemplate } from '../utils/csvSample';

export default function ImportModal({ open, lessons = [], defaultTargetLessonId = '', onImported, onClose }) {
  const [mode, setMode] = useState('file'); // 'file' | 'paste'
  const [file, setFile] = useState(null);
  const [csvText, setCsvText] = useState('');
  const [targetLessonId, setTargetLessonId] = useState(defaultTargetLessonId);
  const [preview, setPreview] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  if (!open) return null;

  const resetAll = () => {
    setFile(null);
    setCsvText('');
    setPreview(null);
    setReport(null);
    setError('');
  };

  const buildPayload = () => {
    if (mode === 'file' && file) {
      const fd = new FormData();
      fd.append('file', file);
      if (targetLessonId) fd.append('targetLessonId', targetLessonId);
      return fd;
    }
    return {
      csvText,
      ...(targetLessonId ? { targetLessonId } : {}),
    };
  };

  const handlePreview = async () => {
    setError('');
    setReport(null);
    if (mode === 'file' && !file) {
      setError('Please choose a CSV file first.');
      return;
    }
    if (mode === 'paste' && !csvText.trim()) {
      setError('Please paste CSV content first.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.previewCsvImport(buildPayload());
      setPreview(res.data);
    } catch (err) {
      setError(err.message || 'Unable to preview CSV.');
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async () => {
    setError('');
    if (mode === 'file' && !file) return setError('Please select a CSV file.');
    if (mode === 'paste' && !csvText.trim()) return setError('Please paste CSV text.');

    setLoading(true);
    try {
      const res = await api.importCsv(buildPayload());
      setReport(res.data);
      setPreview(null);
      if (onImported) onImported(res.data);
    } catch (err) {
      setError(err.message || 'CSV import failed.');
      if (err.payload?.data) setReport(err.payload.data);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="flex items-center gap-3">
            <div className="stat-icon">
              <FileSpreadsheet size={18} />
            </div>
            <div>
              <h3>Import N4 Syllabus (CSV)</h3>
              <p className="text-xs muted">UTF-8 Japanese Unicode preserved • Duplicate-safe • Order preserved</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <div className="flex items-center justify-between wrap gap-3 mb-4">
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${mode === 'file' ? 'active' : ''}`}
              onClick={() => { setMode('file'); setPreview(null); setError(''); }}
            >
              Upload CSV File
            </button>
            <button
              type="button"
              className={`tab-btn ${mode === 'paste' ? 'active' : ''}`}
              onClick={() => { setMode('paste'); setPreview(null); setError(''); }}
            >
              Paste CSV Text
            </button>
          </div>

          <button type="button" className="btn btn-outline btn-sm" onClick={downloadCsvTemplate}>
            <Download size={14} />
            Download CSV Template
          </button>
        </div>

        <div className="card" style={{ padding: 14, background: 'var(--cream-bg)', boxShadow: 'none', marginBottom: 16 }}>
          <div className="text-xs" style={{ color: 'var(--ink-700)', lineHeight: 1.6 }}>
            <strong>Supported columns:</strong>{' '}
            <code>lessonNumber, lessonName, description, word, kanji, reading, english, exampleSentence, exampleTranslation</code>
            <br />
            <span className="muted">
              Only <strong>word</strong> and <strong>english</strong> are required per row. Include{' '}
              <strong>lessonNumber</strong> to auto-create lessons in order, or choose a single target lesson below.
            </span>
          </div>
        </div>

        <div className="field mb-4">
          <label htmlFor="targetLesson">Target Lesson (optional — leave blank to use the CSV lessonNumber column)</label>
          <select
            id="targetLesson"
            className="select"
            value={targetLessonId}
            onChange={(e) => setTargetLessonId(e.target.value)}
          >
            <option value="">Use lessonNumber column from CSV (recommended for full syllabus)</option>
            {lessons.map((l) => (
              <option key={l._id} value={l._id}>
                Lesson {l.lessonNumber} – {l.lessonName}
              </option>
            ))}
          </select>
        </div>

        {mode === 'file' ? (
          <div
            className="dropzone mb-4"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) {
                setFile(dropped);
                setPreview(null);
                setReport(null);
              }
            }}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv,text/plain"
              style={{ display: 'none' }}
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setPreview(null);
                setReport(null);
              }}
            />
            <UploadCloud size={30} color="#bc6277" style={{ marginBottom: 8 }} />
            <div style={{ fontWeight: 600 }}>
              {file ? file.name : 'Click to choose a .csv file or drag & drop it here'}
            </div>
            <div className="text-xs muted mt-1">
              UTF-8 encoded CSV files up to 5 MB (Excel UTF-8 CSV exports supported)
            </div>
          </div>
        ) : (
          <div className="field mb-4">
            <label htmlFor="csvPaste">Paste CSV rows (including header row)</label>
            <textarea
              id="csvPaste"
              className="textarea jp"
              style={{ minHeight: 160, fontFamily: 'monospace, var(--font-jp)', fontSize: '0.84rem' }}
              placeholder="lessonNumber,lessonName,word,kanji,reading,english,exampleSentence,exampleTranslation"
              value={csvText}
              onChange={(e) => { setCsvText(e.target.value); setPreview(null); }}
            />
          </div>
        )}

        {error && (
          <div
            className="voice-notice mb-4"
            style={{ background: 'var(--plum-bg)', borderColor: 'var(--plum-border)', color: 'var(--plum-ink)' }}
          >
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        )}

        {/* Preview Table */}
        {preview && preview.previewRows?.length > 0 && (
          <div className="card mb-4" style={{ padding: 16, boxShadow: 'none', background: 'var(--surface-tint)' }}>
            <div className="flex items-center justify-between mb-2">
              <strong className="text-sm">Preview ({preview.totalRows} row(s) detected)</strong>
              <span className="badge badge-rose">Showing first {preview.previewRows.length}</span>
            </div>
            <div className="table-wrap">
              <table className="table" style={{ fontSize: '0.82rem' }}>
                <thead>
                  <tr>
                    <th>Lesson</th>
                    <th>Word</th>
                    <th>Reading</th>
                    <th>English</th>
                    <th>Sentence</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.previewRows.map((row, idx) => (
                    <tr key={idx}>
                      <td>{row.lessonNumber || '—'}</td>
                      <td className="jp" style={{ fontWeight: 600 }}>{row.word}</td>
                      <td className="jp muted">{row.reading || '—'}</td>
                      <td>{row.english}</td>
                      <td className="jp muted">{row.exampleSentence ? 'Yes' : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Import Report */}
        {report && (
          <div
            className="card mb-4"
            style={{
              padding: 18,
              boxShadow: 'none',
              background: report.importedCount > 0 ? 'var(--matcha-bg)' : 'var(--amber-bg)',
              borderColor: report.importedCount > 0 ? 'var(--matcha-border)' : 'var(--amber-border)',
            }}
          >
            <div className="flex items-center gap-2 mb-2" style={{ fontWeight: 700 }}>
              <CheckCircle2 size={18} />
              <span>Import Report</span>
            </div>
            <div className="flex wrap gap-4 text-sm">
              <span><strong>{report.importedCount}</strong> imported</span>
              <span><strong>{report.skippedDuplicates}</strong> duplicate(s) skipped</span>
              <span><strong>{report.createdLessons?.length || 0}</strong> new lesson(s) created</span>
              <span><strong>{report.errors?.length || 0}</strong> error(s)</span>
            </div>
            {report.errors?.length > 0 && (
              <ul className="text-xs mt-3" style={{ margin: '10px 0 0', paddingLeft: 18 }}>
                {report.errors.slice(0, 10).map((e, idx) => (
                  <li key={idx}>
                    Row {e.row}: {e.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex wrap gap-3" style={{ justifyContent: 'flex-end' }}>
          {(file || csvText || preview || report) && (
            <button type="button" className="btn btn-ghost" onClick={resetAll} disabled={loading}>
              Clear
            </button>
          )}
          <button type="button" className="btn btn-outline" onClick={handlePreview} disabled={loading}>
            Preview Rows
          </button>
          <button type="button" className="btn btn-primary" onClick={handleImport} disabled={loading}>
            {loading ? 'Importing...' : 'Import to Database'}
          </button>
        </div>
      </div>
    </div>
  );
}
