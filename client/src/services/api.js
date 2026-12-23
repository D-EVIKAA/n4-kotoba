const API_BASE = import.meta.env.VITE_API_URL || '/api';

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const isFormData = options.body instanceof FormData;

  const headers = isFormData
    ? { ...(options.headers || {}) }
    : {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      };

  const response = await fetch(url, {
    ...options,
    headers,
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Unexpected response from server (${response.status})`);
  }

  if (!response.ok || payload.success === false) {
    const err = new Error(payload.message || `Request failed (${response.status})`);
    err.status = response.status;
    err.payload = payload;
    throw err;
  }

  return payload;
}

export const api = {
  health: () => request('/health'),
  getDashboard: () => request('/dashboard'),

  // Lessons
  getLessons: () => request('/lessons'),
  getLesson: (id, touch = false) => request(`/lessons/${id}${touch ? '?touch=true' : ''}`),
  createLesson: (data) => request('/lessons', { method: 'POST', body: JSON.stringify(data) }),
  updateLesson: (id, data) => request(`/lessons/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteLesson: (id) => request(`/lessons/${id}`, { method: 'DELETE' }),
  reorderLessons: (orderedIds) =>
    request('/lessons/reorder', { method: 'PUT', body: JSON.stringify({ orderedIds }) }),

  // Vocabulary
  getVocabulary: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/vocabulary${qs ? `?${qs}` : ''}`);
  },
  createVocabulary: (data) => request('/vocabulary', { method: 'POST', body: JSON.stringify(data) }),
  updateVocabulary: (id, data) => request(`/vocabulary/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteVocabulary: (id) => request(`/vocabulary/${id}`, { method: 'DELETE' }),
  toggleDifficult: (id, isDifficult) =>
    request(`/vocabulary/${id}/difficult`, {
      method: 'PATCH',
      body: JSON.stringify(isDifficult !== undefined ? { isDifficult } : {}),
    }),

  // CSV Import
  previewCsvImport: (formDataOrJson) =>
    request('/vocabulary/import/preview', {
      method: 'POST',
      body: formDataOrJson instanceof FormData ? formDataOrJson : JSON.stringify(formDataOrJson),
    }),
  importCsv: (formDataOrJson) =>
    request('/vocabulary/import', {
      method: 'POST',
      body: formDataOrJson instanceof FormData ? formDataOrJson : JSON.stringify(formDataOrJson),
    }),

  // Progressive 3-word Duolingo-style groups
  getLessonRoadmap: (lessonId) => request(`/practice/lesson/${lessonId}/roadmap`),
  getGroupSession: (lessonId, groupIndex) =>
    request(`/practice/lesson/${lessonId}/group/${groupIndex}`),
  completeGroup: (lessonId, groupIndex, stats = {}) =>
    request(`/practice/lesson/${lessonId}/group/${groupIndex}/complete`, {
      method: 'POST',
      body: JSON.stringify(stats),
    }),
  getCheckpointSession: (lessonId, upToGroupIndex) =>
    request(`/practice/lesson/${lessonId}/checkpoint/${upToGroupIndex}`),
  completeCheckpoint: (lessonId, upToGroupIndex, stats = {}) =>
    request(`/practice/lesson/${lessonId}/checkpoint/${upToGroupIndex}/complete`, {
      method: 'POST',
      body: JSON.stringify(stats),
    }),
  getFinalTestSession: (lessonId) => request(`/practice/lesson/${lessonId}/final`),
  completeFinalTest: (lessonId, stats = {}) =>
    request(`/practice/lesson/${lessonId}/final/complete`, {
      method: 'POST',
      body: JSON.stringify(stats),
    }),
  resetLessonGroups: (lessonId) =>
    request(`/practice/lesson/${lessonId}/reset-groups`, { method: 'POST' }),

  // Practice
  getLessonPractice: (lessonId, perWord, mode = 'speaking') =>
    request(`/practice/lesson/${lessonId}?mode=${encodeURIComponent(mode)}${perWord ? `&perWord=${perWord}` : ''}`),
  getDailyOverview: () => request('/practice/daily/overview'),
  getDailyPractice: (count, mode = 'speaking') =>
    request(`/practice/daily?count=${count}&mode=${encodeURIComponent(mode)}`),
  getRevisionPractice: (vocabularyIds, perWord = 3, mode = 'speaking') =>
    request('/practice/revision', {
      method: 'POST',
      body: JSON.stringify({ vocabularyIds, perWord, mode }),
    }),
  submitAnswer: (data) => request('/practice/answer', { method: 'POST', body: JSON.stringify(data) }),
  saveQuizResult: (data) => request('/practice/results', { method: 'POST', body: JSON.stringify(data) }),

  // Revision
  getRevision: () => request('/revision'),

  // Progress
  getProgress: () => request('/progress'),

  // Settings
  getSettings: () => request('/settings'),
  updateSettings: (data) => request('/settings', { method: 'PUT', body: JSON.stringify(data) }),
  resetProgressOnly: () => request('/settings/reset-progress', { method: 'POST' }),
  resetAllData: () => request('/settings/reset-all', { method: 'POST' }),

  // Standalone Kanji Studio
  getKanjiLessons: () => request('/kanji/lessons'),
  getKanjiSchedule: () => request('/kanji/schedule'),
  getKanjiGroups: () => request('/kanji/groups'),
  getKanjiGroupTest: (groupNumber) => request(`/kanji/group-test/${groupNumber}`),
  submitKanjiGroupTest: (groupNumber, breakdown) =>
    request(`/kanji/group-test/${groupNumber}/submit`, {
      method: 'POST',
      body: JSON.stringify({ breakdown }),
    }),
  getKanjiLessonDetail: (lessonNumber) => request(`/kanji/lesson/${lessonNumber}`),
  getKanjiDayDetail: (day) => request(`/kanji/day/${day}`),
  getKanjiDetail: (id) => request(`/kanji/${encodeURIComponent(id)}`),
  completeKanjiStrokeOrder: (id) =>
    request(`/kanji/${encodeURIComponent(id)}/stroke-complete`, { method: 'POST' }),
  submitKanjiHandwriting: (id, payload) =>
    request(`/kanji/${encodeURIComponent(id)}/handwriting-attempt`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  completeKanjiReadings: (id) =>
    request(`/kanji/${encodeURIComponent(id)}/readings-complete`, { method: 'POST' }),
  getKanjiQuiz: (id) => request(`/kanji/${encodeURIComponent(id)}/quiz`),
  submitKanjiQuiz: (id, answers) =>
    request(`/kanji/${encodeURIComponent(id)}/quiz`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    }),
  getWeakKanji: () => request('/kanji/weak'),
  getKanjiRevision: (count = 8) => request(`/kanji/revision?count=${count}`),
  submitKanjiRevisionAnswer: (id, payload) =>
    request(`/kanji/${encodeURIComponent(id)}/revision-answer`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
