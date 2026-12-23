import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, CalendarDays, RotateCcw, AlertTriangle, ArrowRight, Sparkles, Trophy } from 'lucide-react';
import { api } from '../services/api';
import { useKanjiVoice } from '../hooks/useKanjiVoice';
import AnimeSensei from '../components/kanji/AnimeSensei';

export default function Kanji() {
  const voice = useKanjiVoice();
  const [tab, setTab] = useState('lessons'); // lessons | schedule | groups | weak
  const [lessonsData, setLessonsData] = useState(null);
  const [scheduleData, setScheduleData] = useState(null);
  const [groupsData, setGroupsData] = useState(null);
  const [weakItems, setWeakItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([api.getKanjiLessons(), api.getKanjiSchedule(), api.getKanjiGroups(), api.getWeakKanji()])
      .then(([lRes, sRes, gRes, wRes]) => {
        if (!active) return;
        setLessonsData(lRes.data);
        setScheduleData(sRes.data);
        setGroupsData(gRes.data);
        setWeakItems(wRes.data.items || []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Could not load Kanji curriculum.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const overall = lessonsData?.overall || { total: 200, mastered: 0, weak: 0, inProgress: 0, completed: 0, percent: 0 };

  return (
    <div className="kanji-page">
      {/* Hero Banner */}
      <section className="kanji-hero">
        <div>
          <span className="kanji-hero-badge">
            <Sparkles size={13} /> Part 2 · N4 かんじ 200
          </span>
          <h1>Kanji Studio</h1>
          <p>
            Learn all 200 JLPT N4 kanji lesson-by-lesson or across a gentle 30-day plan. Every kanji follows the exact sequence:
            <strong> Stroke Order → 10 Handwriting Attempts → Furigana & Readings → 5 Questions.</strong>
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <Link to="/kanji/revision" className="btn btn-primary">
            <RotateCcw size={16} /> Daily Revision
          </Link>
          <Link to="/kanji/lesson/1" className="btn btn-secondary">
            Start Lesson 1 <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {/* Expressive Anime Companion Welcome */}
      <AnimeSensei
        mood="welcome"
        message="Okaeri! I'm Hana-sensei, your anime Kanji tutor! Let's write, listen, learn readings step-by-step, and ace every cumulative test together! 🌸"
        subText="Every kanji includes stroke animation, 10 interactive voiced writing attempts, auto-teaching furigana readings, and 10 questions."
        jpBadge="がんばろう！"
        isSpeaking={voice.isSpeaking}
        muted={voice.muted}
        onToggleMute={voice.toggleMute}
        rate={voice.rate}
        onChangeRate={voice.setRate}
        onReplay={() =>
          voice.speakSequence([
            { lang: 'ja', text: 'おかえりなさい！一緒に漢字を勉強しましょう！' },
            { lang: 'en', text: "Welcome back! Pick a lesson or a cumulative group test whenever you're ready." },
          ], { force: true })
        }
        showControls
      />

      {/* Overall Stats */}
      <section className="kanji-stats-row">
        <div className="kanji-stat-pill">
          <div className="kanji-stat-val">{overall.mastered}/{overall.total}</div>
          <div className="kanji-stat-label">Kanji Mastered</div>
        </div>
        <div className="kanji-stat-pill">
          <div className="kanji-stat-val matcha">{lessonsData?.overallReadingAccuracy || 0}%</div>
          <div className="kanji-stat-label">Reading Accuracy</div>
        </div>
        <div className="kanji-stat-pill">
          <div className="kanji-stat-val rose">{groupsData?.cumulativeAccuracy || 0}%</div>
          <div className="kanji-stat-label">Group Test Avg ({groupsData?.totalTestsTaken || 0})</div>
        </div>
        <div className="kanji-stat-pill">
          <div className="kanji-stat-val amber">{weakItems.length}</div>
          <div className="kanji-stat-label">Weak Kanji</div>
        </div>
      </section>

      {/* View Switch Tabs */}
      <div className="kanji-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'lessons'}
          className={`kanji-tab ${tab === 'lessons' ? 'active' : ''}`}
          onClick={() => setTab('lessons')}
        >
          <BookOpen size={16} /> By Lesson (1–20)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'schedule'}
          className={`kanji-tab ${tab === 'schedule' ? 'active' : ''}`}
          onClick={() => setTab('schedule')}
        >
          <CalendarDays size={16} /> 30-Day Schedule
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'groups'}
          className={`kanji-tab ${tab === 'groups' ? 'active' : ''}`}
          onClick={() => setTab('groups')}
        >
          <Trophy size={16} /> Cumulative Tests
          <span className="kanji-tab-badge">{groupsData?.totalTestsTaken || 0}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'weak'}
          className={`kanji-tab ${tab === 'weak' ? 'active' : ''}`}
          onClick={() => setTab('weak')}
        >
          <AlertTriangle size={16} /> Weak Kanji
          <span className="kanji-tab-badge">{weakItems.length}</span>
        </button>
        <Link to="/kanji/revision" className="kanji-tab">
          <RotateCcw size={16} /> Daily Revision
        </Link>
      </div>

      {error && <div className="hw-feedback-box retry">{error}</div>}
      {loading && <div style={{ padding: 36, textAlign: 'center', color: 'var(--ink-500)' }}>Loading 200 JLPT N4 kanji...</div>}

      {/* Tab 1: Lesson-Wise View (Lessons 1–20) */}
      {!loading && tab === 'lessons' && lessonsData && (
        <div className="kanji-card-grid">
          {lessonsData.lessons.map((lesson) => (
            <Link key={lesson.lesson} to={`/kanji/lesson/${lesson.lesson}`} className="kanji-lesson-card">
              <div className="kanji-lesson-head">
                <div>
                  <span className="kanji-lesson-num">Lesson {lesson.lesson}</span>
                  <div className="kanji-lesson-title">
                    <span>{lesson.lessonTitleEn}</span>
                    <span className="kanji-lesson-ja" lang="ja">{lesson.lessonTitleJa}</span>
                  </div>
                </div>
                <span className={`k-badge ${lesson.stats.percent === 100 ? 'mastered' : lesson.stats.inProgress > 0 ? 'in_progress' : 'not_started'}`}>
                  {lesson.stats.completed}/{lesson.stats.total}
                </span>
              </div>

              <div className="kanji-char-chips">
                {lesson.characters.map((ch) => (
                  <span key={ch._id} className={`kanji-char-chip ${ch.status}`} lang="ja" title={`${ch.character} — ${ch.meaning}`}>
                    {ch.character}
                  </span>
                ))}
              </div>

              <div className="kanji-subgroup-split">
                <span className="kanji-subgroup-pill">Group A: {lesson.partAStats.completed}/5</span>
                <span className="kanji-subgroup-pill">Group B: {lesson.partBStats.completed}/5</span>
              </div>

              <div className="kanji-progress-bar">
                <div
                  className={`kanji-progress-fill ${lesson.stats.percent === 100 ? 'matcha' : ''}`}
                  style={{ width: `${lesson.stats.percent}%` }}
                />
              </div>

              <div className="kanji-lesson-meta">
                <span>{lesson.stats.percent}% complete</span>
                <span style={{ color: 'var(--rose-600)' }}>Open Lesson →</span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Tab 2: 30-Day Schedule View */}
      {!loading && tab === 'schedule' && scheduleData && (
        <div className="kanji-card-grid">
          {scheduleData.days.map((d) => (
            <Link key={d.day} to={`/kanji/day/${d.day}`} className="kanji-lesson-card">
              <div className="kanji-lesson-head">
                <div>
                  <span className="kanji-lesson-num">Day {d.day} of 30</span>
                  <div className="kanji-lesson-title" style={{ fontSize: '0.96rem' }}>
                    {d.lessonLabels.join(' · ')}
                  </div>
                </div>
                <span className={`k-badge ${d.stats.percent === 100 ? 'mastered' : d.stats.inProgress > 0 ? 'in_progress' : 'not_started'}`}>
                  {d.stats.completed}/{d.stats.total}
                </span>
              </div>

              <div className="kanji-char-chips">
                {d.characters.map((ch) => (
                  <span key={ch._id} className={`kanji-char-chip ${ch.status}`} lang="ja" title={`L${ch.lesson}: ${ch.character} — ${ch.meaning}`}>
                    {ch.character}
                  </span>
                ))}
              </div>

              <div className="kanji-progress-bar">
                <div
                  className={`kanji-progress-fill ${d.stats.percent === 100 ? 'matcha' : ''}`}
                  style={{ width: `${d.stats.percent}%` }}
                />
              </div>

              <div className="kanji-lesson-meta">
                <span>{d.stats.total} kanji · {d.stats.percent}% done</span>
                <span style={{ color: 'var(--rose-600)' }}>Start Day {d.day} →</span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Tab 3: Progressive Cumulative Group Tests (7, 14, 21, 28 ... 200) */}
      {!loading && tab === 'groups' && groupsData && (
        <div className="kanji-card-grid">
          {groupsData.groups.map((g) => (
            <div key={g.groupNumber} className="kanji-lesson-card">
              <div className="kanji-lesson-head">
                <div>
                  <span className="kanji-lesson-num">Group {g.groupNumber} Test</span>
                  <div className="kanji-lesson-title">
                    Kanji 1–{g.cumulativeEnd} Mixed
                  </div>
                </div>
                <span className={`k-badge ${g.passed ? 'mastered' : g.attempts > 0 ? 'weak' : 'not_started'}`}>
                  {g.bestScore !== null ? `Best ${g.bestScore}%` : 'Not Taken'}
                </span>
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--ink-500)' }}>
                Covers all <strong>{g.cumulativeEnd} kanji</strong> from Groups 1–{g.groupNumber} mixed randomly ({g.learnedCumulative}/{g.cumulativeEnd} learned individually).
              </div>
              <div className="kanji-char-chips">
                {g.characters.map((ch) => (
                  <span key={ch._id} className={`kanji-char-chip ${ch.status}`} lang="ja">
                    {ch.character}
                  </span>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: 4 }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--ink-500)', fontWeight: 600 }}>
                  Attempts: {g.attempts}
                </span>
                <Link to={`/kanji/group-test/${g.groupNumber}`} className="btn btn-primary btn-sm">
                  <Trophy size={14} /> Take Test →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 4: Weak Kanji List */}
      {!loading && tab === 'weak' && (
        <div className="kanji-group-section">
          <div className="kanji-group-header">
            <h2>Weak Kanji Needing Extra Practice</h2>
            <Link to="/kanji/revision" className="btn btn-primary btn-sm">
              <RotateCcw size={14} /> Revise Weak Kanji
            </Link>
          </div>
          {weakItems.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--ink-500)' }}>
              No weak kanji yet! As you practice handwriting and quizzes, any kanji with mistakes will appear here automatically.
            </div>
          ) : (
            <div className="kanji-item-list">
              {weakItems.map((item) => (
                <Link key={item._id} to={`/kanji/study/${item._id}`} className="kanji-item-card">
                  <div className="kanji-item-top">
                    <div className="kanji-item-glyph" lang="ja">{item.character}</div>
                    <div>
                      <div className="kanji-item-meaning">{item.meaning}</div>
                      <div className="kanji-item-sub">Lesson {item.lesson} · Day {item.day}</div>
                      <div className="kanji-item-sub" style={{ color: 'var(--amber-ink)', fontWeight: 700 }}>
                        HW errors: {item.progress.handwritingErrors} · Quiz errors: {item.progress.quizWrongCount}
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="kanji-attribution">
        Stroke order animations and handwriting paths powered by{' '}
        <a href="https://kanjivg.tagaini.net/" target="_blank" rel="noreferrer">
          KanjiVG
        </a>{' '}
        (CC BY-SA 3.0). Curriculum preserves Part 2: N4 かんじ 200 (Lessons 1–20).
      </div>
    </div>
  );
}
