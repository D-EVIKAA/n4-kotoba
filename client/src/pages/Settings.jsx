import React, { useState, useEffect } from 'react';
import {
  Volume2,
  Save,
  Download,
  RefreshCw,
  AlertTriangle,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../services/api';
import { useSettings } from '../hooks/useSettings';
import { useJapaneseVoice } from '../hooks/useJapaneseVoice';
import { useToast } from '../components/Toast';
import ConfirmDialog from '../components/ConfirmDialog';
import { downloadCsvTemplate } from '../utils/csvSample';

export default function Settings() {
  const { settings, saveSettings } = useSettings();
  const voice = useJapaneseVoice();
  const { toast } = useToast();

  const [form, setForm] = useState({
    preferredSpeechRate: 1.0,
    preferredVoiceName: '',
    dailyQuestionCount: 20,
    targetQuestionsPerWord: 5,
    soundEnabled: true,
  });
  const [saving, setSaving] = useState(false);
  const [resetMode, setResetMode] = useState(null); // 'progress' | 'all' | null
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    setForm({
      preferredSpeechRate: settings.preferredSpeechRate ?? 1.0,
      preferredVoiceName: settings.preferredVoiceName ?? '',
      dailyQuestionCount: settings.dailyQuestionCount ?? 20,
      targetQuestionsPerWord: settings.targetQuestionsPerWord ?? 5,
      soundEnabled: settings.soundEnabled ?? true,
    });
  }, [settings]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSettings({
        ...form,
        preferredSpeechRate: Number(form.preferredSpeechRate),
        dailyQuestionCount: Number(form.dailyQuestionCount),
        targetQuestionsPerWord: Number(form.targetQuestionsPerWord),
      });
      toast.success('Settings saved to MongoDB.');
    } catch (err) {
      toast.error(err.message || 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      if (resetMode === 'progress') {
        const res = await api.resetProgressOnly();
        toast.success(res.message);
      } else if (resetMode === 'all') {
        const res = await api.resetAllData();
        toast.success(res.message);
      }
      setResetMode(null);
    } catch (err) {
      toast.error(err.message || 'Reset failed.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="page-enter flex-col gap-6" style={{ maxWidth: 820 }}>
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <p className="page-kicker">Preferences</p>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Personalise Japanese pronunciation speed, voice selection, daily quiz length, and syllabus import tools.
          </p>
          <div className="mt-3">
            <span className="badge badge-rose" style={{ padding: '6px 14px', fontSize: '0.82rem' }}>
              Learning Level: 100% Hiragana + English (No Kanji)
            </span>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="flex-col gap-5">
        {/* Voice & Pronunciation */}
        <section className="card">
          <div className="flex items-center justify-between wrap gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="stat-icon">
                <Volume2 size={18} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.1rem' }}>Japanese Voice & Pronunciation</h3>
                <p className="text-xs muted">Powered by your browser’s free SpeechSynthesis API (ja-JP)</p>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                voice.reloadVoices();
                toast.info('Refreshed available system voices.');
              }}
            >
              <RefreshCw size={14} />
              Refresh Voices
            </button>
          </div>

          {voice.hasJapaneseVoice ? (
            <div
              className="flex items-center gap-2 text-sm mb-4"
              style={{
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--matcha-bg)',
                border: '1px solid var(--matcha-border)',
                color: 'var(--matcha-ink)',
              }}
            >
              <CheckCircle2 size={16} />
              <span>
                Detected <strong>{voice.voices.length}</strong> Japanese voice(s). Active:{' '}
                <strong>{voice.selectedVoice?.name}</strong>
              </span>
            </div>
          ) : (
            <div className="voice-notice mb-4">
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>No Japanese (ja-JP) voice found on this laptop.</strong>
                <p className="text-xs mt-1" style={{ lineHeight: 1.55 }}>
                  To enable natural Japanese pronunciation locally on Windows: open{' '}
                  <strong>Settings → Time &amp; language → Language &amp; region → Add a language → Japanese</strong>{' '}
                  and install Speech/Text-to-speech. Alternatively, open this site in <strong>Microsoft Edge</strong>{' '}
                  which includes high-quality Japanese voices (like Nanami).
                </p>
              </div>
            </div>
          )}

          <div className="flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Enable Audio Pronunciation</div>
                <div className="text-xs muted">Play Japanese words and sentences automatically in listening quizzes</div>
              </div>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={form.soundEnabled}
                  onChange={(e) => setForm((f) => ({ ...f, soundEnabled: e.target.checked }))}
                />
                <span className="switch-slider" />
              </label>
            </div>

            {voice.hasJapaneseVoice && (
              <div className="field">
                <label htmlFor="voiceSelect">Preferred Japanese Voice</label>
                <select
                  id="voiceSelect"
                  className="select"
                  value={form.preferredVoiceName}
                  onChange={(e) => setForm((f) => ({ ...f, preferredVoiceName: e.target.value }))}
                >
                  <option value="">Auto-select best Japanese voice</option>
                  {voice.voices.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="field">
              <div className="flex justify-between">
                <label htmlFor="speechRate">Preferred Speech Rate</label>
                <span className="badge badge-rose">{Number(form.preferredSpeechRate).toFixed(2)}×</span>
              </div>
              <input
                id="speechRate"
                type="range"
                min="0.5"
                max="1.5"
                step="0.05"
                value={form.preferredSpeechRate}
                onChange={(e) => setForm((f) => ({ ...f, preferredSpeechRate: Number(e.target.value) }))}
                style={{ accentColor: '#bc6277' }}
              />
              <div className="flex justify-between text-xs subtle">
                <span>0.5× (Very Slow)</span>
                <span>1.0× (Normal)</span>
                <span>1.5× (Fast)</span>
              </div>
            </div>

            <div className="flex wrap gap-2">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => voice.speak('こんにちは。きょうもがんばりましょう。', { rate: form.preferredSpeechRate, ignoreSoundSetting: true })}
              >
                <Volume2 size={15} />
                Test Selected Speed
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => voice.speak('こんにちは。きょうもがんばりましょう。', { rate: 0.65, ignoreSoundSetting: true })}
              >
                Test Slow (0.65×)
              </button>
            </div>
          </div>
        </section>

        {/* Study Defaults */}
        <section className="card">
          <h3 style={{ fontSize: '1.1rem' }} className="mb-4">Practice Defaults</h3>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="dailyCount">Default Daily Mixed Questions</label>
              <input
                id="dailyCount"
                type="number"
                min="5"
                max="100"
                className="input"
                value={form.dailyQuestionCount}
                onChange={(e) => setForm((f) => ({ ...f, dailyQuestionCount: Number(e.target.value) }))}
              />
            </div>

            <div className="field">
              <label htmlFor="perWord">Questions per Word (Lesson Practice)</label>
              <input
                id="perWord"
                type="number"
                min="3"
                max="7"
                className="input"
                value={form.targetQuestionsPerWord}
                onChange={(e) => setForm((f) => ({ ...f, targetQuestionsPerWord: Number(e.target.value) }))}
              />
              <span className="text-xs subtle">Recommended: 5 questions per word</span>
            </div>
          </div>

          <div className="flex mt-5" style={{ justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={16} />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </section>
      </form>

      {/* CSV Template */}
      <section className="card">
        <div className="flex items-center justify-between wrap gap-3">
          <div>
            <h3 style={{ fontSize: '1.08rem' }}>CSV Syllabus Template</h3>
            <p className="text-xs muted mt-1">
              Download the blank UTF-8 BOM template to prepare your JLPT N4 vocabulary lessons cleanly in Excel or Google Sheets.
            </p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={downloadCsvTemplate}>
            <Download size={16} />
            Download Template
          </button>
        </div>
      </section>

      {/* Data Management */}
      <section className="card" style={{ borderColor: 'var(--plum-border)' }}>
        <h3 style={{ fontSize: '1.08rem', color: 'var(--plum-ink)' }} className="mb-2">
          Data Management
        </h3>
        <p className="text-xs muted mb-4">
          Use these actions carefully. Changes are immediately applied to your local MongoDB database (<code>n4_kotoba</code>).
        </p>
        <div className="flex wrap gap-3">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setResetMode('progress')}>
            <RefreshCw size={14} />
            Reset Progress Only
          </button>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => setResetMode('all')}>
            <Trash2 size={14} />
            Clear All Lessons &amp; Words
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(resetMode)}
        title={resetMode === 'progress' ? 'Reset All Learning Progress?' : 'Clear All Data?'}
        message={
          resetMode === 'progress'
            ? 'This clears quiz history, attempts, and completion marks, while keeping all your lessons and vocabulary words intact.'
            : 'This permanently deletes ALL lessons, vocabulary words, quiz results, and progress from MongoDB. This cannot be undone.'
        }
        confirmLabel={resetMode === 'progress' ? 'Reset Progress' : 'Delete Everything'}
        loading={resetting}
        onConfirm={handleReset}
        onCancel={() => setResetMode(null)}
      />
    </div>
  );
}
