import React, { useState, useEffect, useCallback } from 'react';
import {
  RotateCcw,
  Star,
  AlertCircle,
  CheckCircle2,
  PlayCircle,
  BookOpen,
} from 'lucide-react';
import { api } from '../services/api';
import { useJapaneseVoice } from '../hooks/useJapaneseVoice';
import { useToast } from '../components/Toast';
import VoiceControls from '../components/VoiceControls';
import EmptyState from '../components/EmptyState';
import SpeakingPracticeEngine from '../components/SpeakingPracticeEngine';
import { getStatusMeta, calcAccuracy } from '../utils/formatters';

const TABS = [
  { key: 'incorrect', label: 'Incorrect Answers', icon: AlertCircle },
  { key: 'difficult', label: 'Difficult Words', icon: Star },
  { key: 'needsPractice', label: 'Needs More Practice', icon: RotateCcw },
  { key: 'learned', label: 'Previously Learned', icon: CheckCircle2 },
];

export default function Revision() {
  const voice = useJapaneseVoice();
  const { toast } = useToast();

  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState('incorrect');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [sessionQuestions, setSessionQuestions] = useState(null);

  const loadRevision = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getRevision();
      setData(res.data);
    } catch (err) {
      toast.error(err.message || 'Could not load revision words.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadRevision();
  }, [loadRevision]);

  const currentList = data?.[activeTab] || [];

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    const allSelected = currentList.length > 0 && currentList.every((w) => selectedIds.has(w._id));
    if (allSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        currentList.forEach((w) => next.delete(w._id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        currentList.forEach((w) => next.add(w._id));
        return next;
      });
    }
  };

  const handleToggleDifficult = async (vocab) => {
    try {
      const res = await api.toggleDifficult(vocab._id);
      toast.info(res.message);
      await loadRevision();
    } catch (err) {
      toast.error(err.message || 'Could not update flag.');
    }
  };

  const startRevisionPractice = async (ids) => {
    const list = ids && ids.length ? ids : Array.from(selectedIds);
    if (list.length === 0) {
      toast.info('Select at least one word to practise.');
      return;
    }

    setStarting(true);
    try {
      const res = await api.getRevisionPractice(list, 3, 'speaking');
      if (!res.data.questions?.length) {
        toast.info('Could not generate revision questions for the selected words.');
        return;
      }
      setSessionQuestions(res.data.questions);
    } catch (err) {
      toast.error(err.message || 'Failed to start revision session.');
    } finally {
      setStarting(false);
    }
  };

  if (sessionQuestions) {
    return (
      <SpeakingPracticeEngine
        title="Targeted Revision Session"
        subtitle="Speaking practice • Hiragana only"
        practiceType="revision"
        initialQuestions={sessionQuestions}
        onExit={() => {
          setSessionQuestions(null);
          setSelectedIds(new Set());
          loadRevision();
        }}
        onRestart={() => startRevisionPractice(Array.from(selectedIds))}
      />
    );
  }

  return (
    <div className="page-enter flex-col gap-6">
      <div className="page-header">
        <div>
          <p className="page-kicker">Focused Review</p>
          <h1 className="page-title">Revision</h1>
          <p className="page-subtitle">
            Revisit missed, starred, or tricky words separately from new lesson learning. Select any words to launch a targeted mixed revision quiz.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          disabled={selectedIds.size === 0 || starting}
          onClick={() => startRevisionPractice()}
        >
          <PlayCircle size={17} />
          {starting ? 'Building...' : `Practise Selected (${selectedIds.size})`}
        </button>
      </div>

      {/* Category Tabs */}
      <div className="tabs">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            className={`tab-btn ${activeTab === key ? 'active' : ''}`}
            onClick={() => setActiveTab(key)}
          >
            <Icon size={15} />
            <span>{label}</span>
            <span className="badge badge-rose" style={{ padding: '1px 8px', fontSize: '0.72rem' }}>
              {data?.counts?.[key] || 0}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3" style={{ minHeight: '38vh' }}>
          <div className="spinner" />
          <p className="muted text-sm">Loading revision list...</p>
        </div>
      ) : currentList.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={
            activeTab === 'incorrect'
              ? 'No incorrect words right now'
              : activeTab === 'difficult'
              ? 'No words starred as difficult yet'
              : activeTab === 'needsPractice'
              ? 'Nothing currently waiting for more practice'
              : 'No mastered words yet'
          }
          description={
            activeTab === 'difficult'
              ? 'Star any vocabulary word inside a lesson to keep it pinned in your Difficult Words list.'
              : 'As you complete lesson practices and daily quizzes, words automatically sort into these revision buckets based on your accuracy.'
          }
        />
      ) : (
        <>
          <div className="flex items-center justify-between wrap gap-3">
            <div className="flex items-center gap-3">
              <button type="button" className="btn btn-outline btn-sm" onClick={selectAllVisible}>
                {currentList.every((w) => selectedIds.has(w._id)) ? 'Deselect All' : 'Select All Visible'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  const ids = currentList.slice(0, 15).map((w) => w._id);
                  setSelectedIds(new Set(ids));
                  startRevisionPractice(ids);
                }}
              >
                <PlayCircle size={15} />
                Quick Practise Tab ({Math.min(15, currentList.length)})
              </button>
            </div>
            <span className="text-xs muted">{currentList.length} word(s)</span>
          </div>

          <div className="vocab-grid">
            {currentList.map((v) => {
              const checked = selectedIds.has(v._id);
              const meta = getStatusMeta(v.progress?.status);
              const acc = calcAccuracy(v.progress?.correctCount, v.progress?.attempts);
              return (
                <article
                  key={v._id}
                  className="vocab-card"
                  style={{
                    borderColor: checked ? 'var(--rose-500)' : undefined,
                    background: checked ? 'var(--sakura-50)' : undefined,
                    cursor: 'pointer',
                  }}
                  onClick={() => toggleSelect(v._id)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(v._id)}
                        onClick={(e) => e.stopPropagation()}
                        style={{ marginTop: 6, width: 17, height: 17, accentColor: '#bc6277' }}
                        aria-label={`Select ${v.word}`}
                      />
                      <div>
                        <div className="vocab-word" style={{ fontSize: '1.45rem' }}>{v.word}</div>
                        {v.reading && v.reading !== v.word && (
                          <div className="vocab-reading">{v.reading}</div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      className={`icon-btn ${v.progress?.isDifficult ? 'active-star' : ''}`}
                      title="Toggle difficult star"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleDifficult(v);
                      }}
                    >
                      <Star size={15} fill={v.progress?.isDifficult ? '#c98a1c' : 'none'} />
                    </button>
                  </div>

                  <div className="vocab-english">{v.english}</div>

                  <div className="flex wrap gap-2 text-xs">
                    {v.lessonId && (
                      <span className="badge badge-neutral">L{v.lessonId.lessonNumber}</span>
                    )}
                    <span className={`badge ${meta.className}`}>{meta.label}</span>
                    <span className="badge badge-plum">Missed {v.progress?.incorrectCount || 0}×</span>
                    <span className="badge badge-sky">{acc}% acc</span>
                  </div>

                  <div onClick={(e) => e.stopPropagation()}>
                    <VoiceControls voice={voice} text={v.reading || v.word} compact label="Listen" />
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
