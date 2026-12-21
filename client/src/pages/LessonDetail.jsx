import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  Upload,
  PlayCircle,
  CheckCircle2,
  Pencil,
  Trash2,
  Star,
  BookOpen,
  Search,
  Trophy,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { api } from '../services/api';
import { useJapaneseVoice } from '../hooks/useJapaneseVoice';
import { useSettings } from '../hooks/useSettings';
import { useToast } from '../components/Toast';
import VoiceControls from '../components/VoiceControls';
import WordModal from '../components/WordModal';
import ImportModal from '../components/ImportModal';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import PracticeEngine from '../components/PracticeEngine';
import SpeakingPracticeEngine from '../components/SpeakingPracticeEngine';
import LearnLessonMode from '../components/LearnLessonMode';
import ProgressiveLessonPlayer from '../components/ProgressiveLessonPlayer';
import { getStatusMeta } from '../utils/formatters';

export default function LessonDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const voice = useJapaneseVoice();
  const { settings } = useSettings();
  const { toast } = useToast();

  const [lesson, setLesson] = useState(null);
  const [allLessons, setAllLessons] = useState([]);
  const [vocabulary, setVocabulary] = useState([]);
  const [roadmap, setRoadmap] = useState(null);
  const [activeTab, setActiveTab] = useState('path'); // 'path' | 'words'
  const [activeGroupSession, setActiveGroupSession] = useState(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [wordModalOpen, setWordModalOpen] = useState(false);
  const [editingWord, setEditingWord] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [learningMode, setLearningMode] = useState(false);
  const [practiceQuestions, setPracticeQuestions] = useState(null);
  const [practiceMode, setPracticeMode] = useState('speaking'); // 'speaking' | 'choice'
  const [startingPractice, setStartingPractice] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [detailRes, lessonsRes, roadmapRes] = await Promise.all([
        api.getLesson(id, true),
        api.getLessons(),
        api.getLessonRoadmap(id),
      ]);
      setLesson(detailRes.data.lesson);
      setVocabulary(detailRes.data.vocabulary || []);
      setAllLessons(lessonsRes.data || []);
      setRoadmap(roadmapRes.data.roadmap);
    } catch (err) {
      toast.error(err.message || 'Could not load lesson.');
      navigate('/lessons');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveWord = async (payload) => {
    if (editingWord) {
      await api.updateVocabulary(editingWord._id, payload);
      toast.success('Vocabulary word updated.');
    } else {
      await api.createVocabulary({ ...payload, lessonId: payload.lessonId || id });
      toast.success('Vocabulary word added.');
    }
    setEditingWord(null);
    await loadData();
  };

  const handleDeleteWord = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteVocabulary(deleteTarget._id);
      toast.success(`Removed "${deleteTarget.word}".`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(err.message || 'Failed to delete word.');
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleDifficult = async (vocab) => {
    try {
      const res = await api.toggleDifficult(vocab._id);
      toast.info(res.message);
      await loadData();
    } catch (err) {
      toast.error(err.message || 'Could not update difficulty flag.');
    }
  };

  const handleToggleCompleted = async () => {
    if (!lesson) return;
    try {
      await api.updateLesson(lesson._id, { isCompleted: !lesson.isCompleted });
      toast.success(
        !lesson.isCompleted
          ? 'Lesson marked as completed! It is now included in Daily Mixed Practice.'
          : 'Lesson marked as in progress.'
      );
      await loadData();
    } catch (err) {
      toast.error(err.message || 'Could not update lesson completion.');
    }
  };

  const handleStartPractice = async (modeOverride) => {
    const mode = modeOverride || practiceMode;
    setStartingPractice(true);
    try {
      const res = await api.getLessonPractice(id, settings.targetQuestionsPerWord || 5, mode);
      if (!res.data.questions || res.data.questions.length === 0) {
        toast.info(res.data.message || 'Add vocabulary words before starting practice.');
        return;
      }
      setPracticeMode(mode);
      setLearningMode(false);
      setPracticeQuestions(res.data.questions);
    } catch (err) {
      toast.error(err.message || 'Unable to generate practice session.');
    } finally {
      setStartingPractice(false);
    }
  };

  const handleRetryDifficult = async (vocabIds) => {
    if (!vocabIds?.length) return;
    setStartingPractice(true);
    try {
      const res = await api.getRevisionPractice(vocabIds, 3, 'speaking');
      if (res.data.questions?.length) {
        setPracticeMode('speaking');
        setPracticeQuestions(res.data.questions);
      }
    } catch (err) {
      toast.error(err.message || 'Could not start retry session.');
    } finally {
      setStartingPractice(false);
    }
  };

  const handleStartGroup = async (groupIdx) => {
    setStartingPractice(true);
    try {
      const res = await api.getGroupSession(id, groupIdx);
      setActiveGroupSession(res.data.session);
    } catch (err) {
      toast.error(err.message || 'Could not start group session.');
    } finally {
      setStartingPractice(false);
    }
  };

  const handleStartCheckpoint = async (upToGroupIdx) => {
    setStartingPractice(true);
    try {
      const res = await api.getCheckpointSession(id, upToGroupIdx);
      setActiveGroupSession(res.data.session);
    } catch (err) {
      toast.error(err.message || 'Could not start checkpoint.');
    } finally {
      setStartingPractice(false);
    }
  };

  const handleStartFinalTest = async () => {
    setStartingPractice(true);
    try {
      const res = await api.getFinalTestSession(id);
      setActiveGroupSession(res.data.session);
    } catch (err) {
      toast.error(err.message || 'Could not start final test.');
    } finally {
      setStartingPractice(false);
    }
  };

  const handleResetPath = async () => {
    try {
      const res = await api.resetLessonGroups(id);
      setRoadmap(res.data.roadmap);
      toast.success('Lesson path reset to Group 1.');
    } catch (err) {
      toast.error(err.message || 'Could not reset path.');
    }
  };

  if (activeGroupSession) {
    return (
      <ProgressiveLessonPlayer
        lessonId={lesson?._id}
        lessonTitle={`Lesson ${lesson?.lessonNumber} – ${lesson?.lessonName}`}
        initialSession={activeGroupSession}
        initialRoadmap={roadmap}
        onStartNextGroup={handleStartGroup}
        onStartCheckpoint={handleStartCheckpoint}
        onStartFinalTest={handleStartFinalTest}
        onGoDaily={() => navigate('/daily-practice')}
        onExit={(updatedRoadmap) => {
          setActiveGroupSession(null);
          if (updatedRoadmap) setRoadmap(updatedRoadmap);
          loadData();
        }}
      />
    );
  }

  if (learningMode && vocabulary.length > 0) {
    return (
      <LearnLessonMode
        lessonTitle={`Lesson ${lesson?.lessonNumber} – ${lesson?.lessonName}`}
        vocabulary={vocabulary}
        onStartPractice={() => handleStartPractice('speaking')}
        onExit={() => setLearningMode(false)}
      />
    );
  }

  if (practiceQuestions) {
    if (practiceMode === 'speaking') {
      return (
        <SpeakingPracticeEngine
          title={`Lesson ${lesson?.lessonNumber} – ${lesson?.lessonName}`}
          subtitle={`~${settings.targetQuestionsPerWord || 5} speaking questions per word • Hiragana only`}
          practiceType="lesson"
          lessonId={lesson?._id}
          lessonIds={lesson ? [lesson._id] : []}
          initialQuestions={practiceQuestions}
          onExit={() => {
            setPracticeQuestions(null);
            loadData();
          }}
          onRestart={() => handleStartPractice('speaking')}
          onRetryDifficult={handleRetryDifficult}
          onGoDaily={() => navigate('/daily-practice')}
        />
      );
    }

    return (
      <PracticeEngine
        title={`Lesson ${lesson?.lessonNumber} – ${lesson?.lessonName}`}
        subtitle={`~${settings.targetQuestionsPerWord || 5} mixed questions per word • Hiragana only`}
        practiceType="lesson"
        lessonId={lesson?._id}
        lessonIds={lesson ? [lesson._id] : []}
        initialQuestions={practiceQuestions}
        onExit={() => {
          setPracticeQuestions(null);
          loadData();
        }}
        onRestart={() => handleStartPractice('choice')}
      />
    );
  }

  if (loading || !lesson) {
    return (
      <div className="flex flex-col items-center justify-center gap-3" style={{ minHeight: '50vh' }}>
        <div className="spinner" />
        <p className="muted text-sm">Opening lesson...</p>
      </div>
    );
  }

  const filteredVocab = vocabulary.filter((v) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      v.word?.toLowerCase().includes(q) ||
      v.kanji?.toLowerCase().includes(q) ||
      v.reading?.toLowerCase().includes(q) ||
      v.english?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="page-enter flex-col gap-6">
      <div>
        <button type="button" className="btn btn-ghost btn-sm mb-3" onClick={() => navigate('/lessons')}>
          <ArrowLeft size={16} />
          Back to My Lessons
        </button>

        <div className="page-header" style={{ marginBottom: 0 }}>
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="badge badge-rose">Lesson {lesson.lessonNumber}</span>
              {lesson.isCompleted && (
                <span className="badge badge-matcha">
                  <CheckCircle2 size={12} />
                  Completed
                </span>
              )}
            </div>
            <h1 className="page-title">{lesson.lessonName}</h1>
            {lesson.description && <p className="page-subtitle">{lesson.description}</p>}
          </div>

          <div className="flex wrap gap-2">
            <button
              type="button"
              className={`btn ${lesson.isCompleted ? 'btn-matcha' : 'btn-outline'}`}
              onClick={handleToggleCompleted}
            >
              <CheckCircle2 size={16} />
              {lesson.isCompleted ? 'Lesson Completed' : 'Mark Completed'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setImportOpen(true)}>
              <Upload size={16} />
              Import Words
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setEditingWord(null);
                setWordModalOpen(true);
              }}
            >
              <Plus size={16} />
              Add Word
            </button>
          </div>
        </div>
      </div>

      {/* Progress & Progressive Group Launch Bar */}
      <div className="card-soft flex items-center justify-between wrap gap-5">
        <div style={{ flex: 1, minWidth: 260 }}>
          <div className="flex wrap gap-4 text-sm mb-2">
            <span><strong>{roadmap?.wordsCompleted || 0} / {vocabulary.length}</strong> words learned</span>
            <span><strong>{roadmap?.completedGroupCount || 0} / {roadmap?.totalGroups || 0}</strong> groups done</span>
            <span><strong>{lesson.stats?.needsRevision || 0}</strong> needs revision</span>
          </div>
          <div className="progress-track">
            <div
              className={`progress-fill ${lesson.isCompleted ? 'matcha' : ''}`}
              style={{
                width: `${
                  vocabulary.length > 0
                    ? Math.round(((roadmap?.wordsCompleted || 0) / vocabulary.length) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
          <p className="text-xs muted mt-2">
            <strong>Duolingo-style 3-word steps:</strong> Learn just <strong>3 hiragana words</strong> at a time, immediately practise with <strong>Matching Pairs, Speaking, Listening, Missing Hiragana &amp; Quick Choice</strong>, then unlock mixed revision checkpoints!
          </p>
        </div>

        <div className="flex wrap gap-2">
          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={vocabulary.length === 0 || startingPractice}
            onClick={() => handleStartGroup(roadmap?.resumeGroupIndex || 0)}
          >
            <PlayCircle size={19} />
            {startingPractice
              ? 'Loading...'
              : roadmap?.allGroupsCompleted
              ? `Practice Group ${(roadmap?.resumeGroupIndex || 0) + 1}`
              : (roadmap?.completedGroupCount || 0) > 0
              ? `Continue Group ${(roadmap?.resumeGroupIndex || 0) + 1} (3 Words)`
              : 'Start Group 1 (3 Words)'}
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={vocabulary.length === 0 || startingPractice}
            onClick={handleStartFinalTest}
          >
            <Trophy size={15} />
            Final Test
          </button>
        </div>
      </div>

      {/* Tabs: Learning Path vs Word List */}
      <div className="flex items-center justify-between wrap gap-3">
        <div className="tabs">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'path' ? 'active' : ''}`}
            onClick={() => setActiveTab('path')}
          >
            <Sparkles size={15} />
            Learning Path ({roadmap?.totalGroups || 0} Groups)
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'words' ? 'active' : ''}`}
            onClick={() => setActiveTab('words')}
          >
            <BookOpen size={15} />
            All Words ({vocabulary.length})
          </button>
        </div>

        {activeTab === 'path' && (roadmap?.completedGroupCount || 0) > 0 && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleResetPath}>
            <RotateCcw size={14} />
            Restart Path
          </button>
        )}
      </div>

      {/* Voice Availability Warning */}
      {!voice.hasJapaneseVoice && (
        <div className="voice-notice">
          <span>
            <strong>Japanese voice notice:</strong> No <code>ja-JP</code> voice is currently detected in your browser. Pronunciation buttons will show guidance when clicked. Try Microsoft Edge or install the Windows Japanese Speech Pack.
          </span>
        </div>
      )}

      {/* TAB 1: PROGRESSIVE 3-WORD STEPPING-STONE ROADMAP */}
      {activeTab === 'path' && roadmap && vocabulary.length > 0 && (
        <div className="roadmap-list">
          {roadmap.groups.map((g) => {
            const isResume = !g.completed && g.groupIndex === roadmap.resumeGroupIndex;
            return (
              <React.Fragment key={g.groupIndex}>
                <button
                  type="button"
                  className={`roadmap-node ${g.completed ? 'completed' : ''} ${isResume ? 'active' : ''}`}
                  onClick={() => handleStartGroup(g.groupIndex)}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className={`badge ${g.completed ? 'badge-matcha' : isResume ? 'badge-rose' : 'badge-neutral'}`}>
                      {g.completed ? '✓ Done' : isResume ? '● Next Up' : `Group ${g.groupNumber}`}
                    </span>
                    <span className="text-xs muted">{g.wordRangeLabel}</span>
                  </div>

                  <div className="flex flex-col gap-1 mt-1">
                    {g.words.map((w) => (
                      <div key={w._id} className="flex items-center justify-between gap-2 text-sm">
                        <span className="jp" style={{ fontWeight: 700, color: 'var(--ink-900)' }}>
                          {w.hiragana}
                        </span>
                        <span className="text-xs muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 115 }}>
                          {w.english}
                        </span>
                      </div>
                    ))}
                  </div>
                </button>

                {g.hasCheckpointAfter && (
                  <button
                    type="button"
                    className={`roadmap-node checkpoint ${g.checkpointCompleted ? 'completed' : ''}`}
                    onClick={() => handleStartCheckpoint(g.groupIndex)}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className={`badge ${g.checkpointCompleted ? 'badge-matcha' : 'badge-amber'}`}>
                        <Star size={12} />
                        {g.checkpointCompleted ? 'Cleared' : 'Checkpoint'}
                      </span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--ink-900)' }}>
                      Mixed Revision Challenge
                    </div>
                    <p className="text-xs muted">
                      Mixes words from Groups 1–{g.groupNumber} with Matching Pairs, Speaking &amp; Missing Hiragana!
                    </p>
                  </button>
                )}
              </React.Fragment>
            );
          })}

          {/* Final Full-Lesson Test Node */}
          <button
            type="button"
            className={`roadmap-node final ${roadmap.finalReviewCompleted ? 'completed' : ''}`}
            onClick={handleStartFinalTest}
          >
            <div className="flex items-center justify-between w-full">
              <span className={`badge ${roadmap.finalReviewCompleted ? 'badge-matcha' : 'badge-rose'}`}>
                <Trophy size={12} />
                {roadmap.finalReviewCompleted ? 'Passed' : 'Final Test'}
              </span>
              <span className="text-xs muted">All {roadmap.totalWords} words</span>
            </div>
            <div style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--ink-900)' }}>
              Final Lesson Revision Test
            </div>
            <p className="text-xs muted">
              Covers every single word in Lesson {lesson.lessonNumber} and unlocks Daily Mixed Practice!
            </p>
          </button>
        </div>
      )}

      {/* TAB 2: SEARCH BAR & FULL HIRAGANA WORD LIST */}
      {activeTab === 'words' && vocabulary.length > 0 && (
        <div className="flex items-center justify-between wrap gap-3">
          <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: 420 }}>
            <Search
              size={16}
              color="#a39097"
              style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              className="input"
              style={{ paddingLeft: 40 }}
              placeholder="Filter hiragana word or English meaning..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <span className="text-xs muted">
            Showing {filteredVocab.length} of {vocabulary.length} word(s)
          </span>
        </div>
      )}

      {/* Vocabulary List */}
      {vocabulary.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No vocabulary words in this lesson yet"
          description="Import a CSV file directly into this lesson or add words one by one with their hiragana reading, English meaning, and example sentence."
          actions={
            <>
              <button type="button" className="btn btn-primary" onClick={() => setImportOpen(true)}>
                <Upload size={16} />
                Import CSV into Lesson
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setEditingWord(null);
                  setWordModalOpen(true);
                }}
              >
                <Plus size={16} />
                Add First Word
              </button>
            </>
          }
        />
      ) : activeTab === 'words' ? (
        <div className="vocab-grid">
          {filteredVocab.map((v) => {
            const statusMeta = getStatusMeta(v.progress?.status);
            const hira = v.hiragana || v.reading || v.word;
            const speakText = v.speakText || hira;
            return (
              <article key={v._id} className="vocab-card">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="vocab-word">{hira}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className={`icon-btn ${v.progress?.isDifficult ? 'active-star' : ''}`}
                      title={v.progress?.isDifficult ? 'Unmark difficult' : 'Mark as difficult for revision'}
                      onClick={() => handleToggleDifficult(v)}
                    >
                      <Star size={15} fill={v.progress?.isDifficult ? '#c98a1c' : 'none'} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Edit word"
                      onClick={() => {
                        setEditingWord(v);
                        setWordModalOpen(true);
                      }}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Delete word"
                      onClick={() => setDeleteTarget(v)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="vocab-english">{v.english}</div>

                {v.exampleSentence && (
                  <div className="vocab-sentence">
                    <div className="flex items-start justify-between gap-2">
                      <div className="vocab-sentence-jp">{v.exampleSentence}</div>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 28, height: 28, flexShrink: 0 }}
                        title="Pronounce sentence"
                        onClick={() => voice.speak(v.exampleSentence)}
                      >
                        <PlayCircle size={15} color="#bc6277" />
                      </button>
                    </div>
                    {v.exampleTranslation && (
                      <div className="vocab-sentence-en">{v.exampleTranslation}</div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between wrap gap-2 mt-auto pt-1" style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                  <VoiceControls voice={voice} text={speakText} compact label="Listen" />
                  <div className="flex items-center gap-2">
                    <span className={`badge ${statusMeta.className}`}>{statusMeta.label}</span>
                    {v.progress?.attempts > 0 && (
                      <span className="text-xs subtle">
                        {v.progress.correctCount}/{v.progress.attempts}
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : null}

      <WordModal
        open={wordModalOpen}
        initialWord={editingWord}
        lessonId={id}
        lessons={allLessons}
        onSave={handleSaveWord}
        onClose={() => {
          setWordModalOpen(false);
          setEditingWord(null);
        }}
      />

      <ImportModal
        open={importOpen}
        lessons={allLessons}
        defaultTargetLessonId={id}
        onImported={() => {
          loadData();
          toast.success('Words imported into lesson.');
        }}
        onClose={() => setImportOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Vocabulary Word?"
        message={`Remove "${deleteTarget?.word}" (${deleteTarget?.english}) from this lesson?`}
        confirmLabel="Delete Word"
        loading={deleting}
        onConfirm={handleDeleteWord}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
