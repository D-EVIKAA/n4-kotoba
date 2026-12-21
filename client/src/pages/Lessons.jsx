import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Upload,
  BookOpen,
  CheckCircle2,
  ArrowRight,
  Trash2,
  Pencil,
  Download,
} from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../components/Toast';
import EmptyState from '../components/EmptyState';
import LessonModal from '../components/LessonModal';
import ImportModal from '../components/ImportModal';
import ConfirmDialog from '../components/ConfirmDialog';
import { downloadCsvTemplate } from '../utils/csvSample';

export default function Lessons() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [lessons, setLessons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadLessons = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getLessons();
      setLessons(res.data || []);
    } catch (err) {
      toast.error(err.message || 'Failed to load lessons.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadLessons();
  }, [loadLessons]);

  const handleSaveLesson = async (payload) => {
    if (editingLesson) {
      await api.updateLesson(editingLesson._id, payload);
      toast.success('Lesson updated.');
    } else {
      await api.createLesson(payload);
      toast.success('Lesson created.');
    }
    setEditingLesson(null);
    await loadLessons();
  };

  const handleDeleteLesson = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteLesson(deleteTarget._id);
      toast.success(`Deleted "${deleteTarget.lessonName}".`);
      setDeleteTarget(null);
      await loadLessons();
    } catch (err) {
      toast.error(err.message || 'Could not delete lesson.');
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleCompleted = async (e, lesson) => {
    e.stopPropagation();
    try {
      await api.updateLesson(lesson._id, { isCompleted: !lesson.isCompleted });
      toast.success(
        !lesson.isCompleted
          ? `Lesson ${lesson.lessonNumber} marked completed & added to Daily Practice.`
          : `Lesson ${lesson.lessonNumber} marked as in progress.`
      );
      await loadLessons();
    } catch (err) {
      toast.error(err.message || 'Could not update lesson status.');
    }
  };

  const nextLessonNumber =
    lessons.length > 0 ? Math.max(...lessons.map((l) => l.lessonNumber)) + 1 : 1;

  return (
    <div className="page-enter flex-col gap-6">
      <div className="page-header">
        <div>
          <p className="page-kicker">Lesson-wise Learning</p>
          <h1 className="page-title">My Lessons</h1>
          <p className="page-subtitle">
            Organised in your exact JLPT N4 syllabus order. Each lesson stores its own words, progress, and repeated practice sessions separately.
          </p>
        </div>

        <div className="flex wrap gap-2">
          <button type="button" className="btn btn-outline btn-sm" onClick={downloadCsvTemplate}>
            <Download size={15} />
            CSV Template
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setImportOpen(true)}>
            <Upload size={16} />
            Import CSV
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingLesson(null);
              setLessonModalOpen(true);
            }}
          >
            <Plus size={16} />
            New Lesson
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3" style={{ minHeight: '40vh' }}>
          <div className="spinner" />
          <p className="muted text-sm">Loading lessons...</p>
        </div>
      ) : lessons.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Your JLPT N4 syllabus is waiting"
          description="No placeholder or invented vocabulary has been added. Import your actual N4 vocabulary CSV to automatically create every lesson in order, or create lessons manually one by one."
          actions={
            <>
              <button type="button" className="btn btn-primary" onClick={() => setImportOpen(true)}>
                <Upload size={16} />
                Import Syllabus CSV
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setEditingLesson(null);
                  setLessonModalOpen(true);
                }}
              >
                <Plus size={16} />
                Create First Lesson
              </button>
            </>
          }
          note="Tip: Download the header-only CSV template to format your lessons with Japanese Unicode safely."
        />
      ) : (
        <div className="lessons-grid">
          {lessons.map((lesson) => {
            const pct = lesson.stats?.progressPercent || 0;
            return (
              <article
                key={lesson._id}
                className="card card-hover flex-col justify-between gap-4"
                style={{ cursor: 'pointer' }}
                onClick={() => navigate(`/lessons/${lesson._id}`)}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <span className="badge badge-rose">Lesson {lesson.lessonNumber}</span>
                    <div className="flex items-center gap-1">
                      {lesson.isCompleted && (
                        <span className="badge badge-matcha">
                          <CheckCircle2 size={12} />
                          Completed
                        </span>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        title="Edit lesson"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingLesson(lesson);
                          setLessonModalOpen(true);
                        }}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Delete lesson"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(lesson);
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  <h3 style={{ fontSize: '1.18rem', fontFamily: 'var(--font-display)', lineHeight: 1.3 }}>
                    {lesson.lessonName}
                  </h3>
                  {lesson.description && (
                    <p className="text-sm muted mt-1" style={{ lineHeight: 1.5 }}>
                      {lesson.description}
                    </p>
                  )}

                  <div className="flex wrap gap-2 mt-4 text-xs">
                    <span className="badge badge-neutral">{lesson.vocabularyCount} words</span>
                    <span className="badge badge-sky">
                      {(lesson.completedGroups?.length || 0)}/{Math.ceil((lesson.vocabularyCount || 0) / 3) || 0} groups
                    </span>
                    <span className="badge badge-matcha">{lesson.stats?.wordsLearned || 0} mastered</span>
                    {(lesson.stats?.needsRevision || 0) > 0 && (
                      <span className="badge badge-plum">{lesson.stats.needsRevision} to revise</span>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs muted mb-2">
                    <span>Mastery Progress</span>
                    <strong>{pct}%</strong>
                  </div>
                  <div className="progress-track mb-4">
                    <div
                      className={`progress-fill ${lesson.isCompleted ? 'matcha' : ''}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      className={`btn btn-sm ${lesson.isCompleted ? 'btn-matcha' : 'btn-outline'}`}
                      onClick={(e) => handleToggleCompleted(e, lesson)}
                    >
                      <CheckCircle2 size={14} />
                      {lesson.isCompleted ? 'Completed' : 'Mark Complete'}
                    </button>
                    <span className="flex items-center gap-1 text-sm" style={{ color: 'var(--rose-600)', fontWeight: 600 }}>
                      Open
                      <ArrowRight size={15} />
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <LessonModal
        open={lessonModalOpen}
        initialLesson={editingLesson}
        suggestedNumber={nextLessonNumber}
        onSave={handleSaveLesson}
        onClose={() => {
          setLessonModalOpen(false);
          setEditingLesson(null);
        }}
      />

      <ImportModal
        open={importOpen}
        lessons={lessons}
        onImported={() => {
          loadLessons();
          toast.success('CSV import processed.');
        }}
        onClose={() => setImportOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Lesson?"
        message={`This will permanently remove "${deleteTarget?.lessonName}" along with all ${deleteTarget?.vocabularyCount || 0} word(s) and their progress.`}
        confirmLabel="Delete Lesson"
        loading={deleting}
        onConfirm={handleDeleteLesson}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
