import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { SettingsProvider } from './hooks/useSettings';
import { ToastProvider } from './components/Toast';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Lessons from './pages/Lessons';
import LessonDetail from './pages/LessonDetail';
import DailyPractice from './pages/DailyPractice';
import Revision from './pages/Revision';
import Progress from './pages/Progress';
import Settings from './pages/Settings';
import Kanji from './pages/Kanji';
import KanjiLesson from './pages/KanjiLesson';
import KanjiStudy from './pages/KanjiStudy';
import KanjiRevision from './pages/KanjiRevision';
import KanjiGroupTest from './pages/KanjiGroupTest';

export default function App() {
  return (
    <BrowserRouter>
      <SettingsProvider>
        <ToastProvider>
          <Layout>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/lessons" element={<Lessons />} />
              <Route path="/lessons/:id" element={<LessonDetail />} />
              <Route path="/daily-practice" element={<DailyPractice />} />
              <Route path="/revision" element={<Revision />} />
              <Route path="/progress" element={<Progress />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/kanji" element={<Kanji />} />
              <Route path="/kanji/lesson/:lessonNumber" element={<KanjiLesson mode="lesson" />} />
              <Route path="/kanji/day/:day" element={<KanjiLesson mode="day" />} />
              <Route path="/kanji/study/:id" element={<KanjiStudy />} />
              <Route path="/kanji/group-test/:groupNumber" element={<KanjiGroupTest />} />
              <Route path="/kanji/revision" element={<KanjiRevision />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </ToastProvider>
      </SettingsProvider>
    </BrowserRouter>
  );
}
