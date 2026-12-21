# N4 Kotoba – Japanese Vocabulary Learning Hub

A personal, single-user MERN web application for learning **JLPT N4 vocabulary** lesson by lesson, practising every word repeatedly across multiple question formats, reviewing completed lessons in Daily Mixed Practice, and training Japanese listening and pronunciation with the browser's `SpeechSynthesis` API (`ja-JP`).

No authentication, registration, admin panel, or paid external APIs. Everything runs locally on your Windows laptop.

---

## Features

- **Dashboard**: Live MongoDB statistics (total words, lessons, completed lessons, words mastered/remaining, needs revision, 14-day study activity chart, streak, recently studied lesson).
- **My Lessons (Syllabus-faithful)**: Preserves exact lesson order and original vocabulary. Starts with a clearly labelled empty state until you import or add your actual JLPT N4 syllabus.
- **CSV Syllabus Import**: Upload `.csv` files or paste CSV text with UTF-8 BOM & Japanese Unicode preservation, preview rows before importing, prevent accidental duplicates, and inspect a detailed success/error report.
- **Intelligent Repeated Lesson Practice (~5 questions/word)**:
  - Formats: **Japanese → English**, **English → Japanese**, **Multiple Choice / Reading Choice**, **Sentence Completion**, **Sentence Meaning**, **Kanji Recognition**, and **Listening**.
  - Shuffled and scheduled so the **same word never appears consecutively** and no identical questions repeat in a session.
  - Incorrect answers show the correct reading/meaning/pronunciation, flag the word for revision in MongoDB, and re-queue a different-format follow-up question later in the session.
  - Words are never marked *Mastered* after a single correct answer (requires 5+ attempts, ≥4 correct, ≥80% accuracy, and a 2+ correct streak).
- **Daily Mixed Practice**: Strictly pulls vocabulary from **completed lessons only**, mixes randomly across all completed lessons, prioritises previously missed/difficult words, and supports **10, 20, 30, or Custom** session lengths with saved score trends.
- **Japanese Voice & Pronunciation**: Uses browser `SpeechSynthesis` (`ja-JP`) with **Play**, **Replay**, **Slow (0.65×)**, and **Normal** controls throughout cards, lessons, practice, and listening quizzes (with clear guidance if no Japanese voice is installed).
- **Revision System**: Dedicated tabs for *Incorrect Answers*, *Difficult Words*, *Needs More Practice*, and *Previously Learned* with checkbox selection and targeted practice.
- **Progress Tracking & Settings**: Persistent MongoDB analytics, word-level accuracy table, quiz history, speech rate/voice preferences, and safe data reset controls.

---

## Prerequisites

- **Node.js** v18+ (tested with Node v22.18.0)
- **npm** v9+
- **MongoDB Community Server** running locally on `127.0.0.1:27017`
- Modern browser (**Microsoft Edge** or **Google Chrome** recommended for `ja-JP` voices)

---

## Installation

From the project root folder:

```bash
npm run install:all
```

Or install separately:

```bash
npm --prefix server install
npm --prefix client install
```

---

## MongoDB Setup

Make sure the local MongoDB service is running:

```powershell
Get-Service MongoDB
# If stopped:
Start-Service MongoDB
```

The backend connects to:

```
mongodb://127.0.0.1:27017/n4_kotoba
```

Collections (`lessons`, `vocabularies`, `learningprogresses`, `quizresults`, `settings`) are created automatically by Mongoose when you start using the app.

---

## Environment Configuration

The file `server/.env` is preconfigured for local use (see `.env.example` / `server/.env.example`):

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/n4_kotoba
CLIENT_URL=http://localhost:3000
NODE_ENV=development
```

---

## Running the Application

Open two terminal windows from the project root:

**1. Start the Backend (`http://localhost:5000`)**

```bash
npm run server
```

**2. Start the Frontend (`http://localhost:3000`)**

```bash
npm run client
```

Then open **http://localhost:3000** in your browser.

---

## Running Automated Backend Tests

Tests run against a temporary isolated database (`n4_kotoba_test`) and automatically drop it afterwards so your real `n4_kotoba` data stays untouched:

```bash
npm run test:api
```

---

## Importing Your JLPT N4 Syllabus (CSV)

1. Go to **My Lessons** → **CSV Template** to download a blank UTF-8 BOM template.
2. Fill in your lessons and vocabulary (saved as **CSV UTF-8**). Supported columns:
   - `lessonNumber` *(or `lesson`)* — preserves exact lesson order
   - `lessonName` *(or `title`)*
   - `description` *(optional)*
   - `word` *(required — Japanese word)*
   - `kanji` *(optional)*
   - `reading` *(optional — Hiragana reading)*
   - `english` *(required — English meaning)*
   - `exampleSentence` *(optional — natural Japanese sentence using the word)*
   - `exampleTranslation` *(optional — English sentence translation)*
3. Click **Import CSV** in **My Lessons** (or **Import Words** inside a specific lesson).
4. Click **Preview Rows** to verify Japanese Unicode characters, then click **Import to Database**.
5. You can also add or edit words manually inside any lesson.

---

## Enabling Natural Japanese Voice on Windows

If **Settings → Japanese Voice** reports that no `ja-JP` voice is installed:

1. Open **Windows Settings → Time & language → Language & region**.
2. Click **Add a language**, search for **Japanese**, and include **Text-to-speech**.
3. Restart your browser (or open **http://localhost:3000** in **Microsoft Edge**, which includes high-quality Japanese voices).
4. Click **Refresh Voices** in **Settings** and press **Test Selected Speed**.

---

## Project Structure

```text
jap/
├── client/                  # React + Vite frontend
│   └── src/
│       ├── components/      # Layout, PracticeEngine, ImportModal, VoiceControls, etc.
│       ├── hooks/           # useJapaneseVoice, useSettings
│       ├── pages/           # Dashboard, Lessons, LessonDetail, DailyPractice, Revision, Progress, Settings
│       ├── services/        # api.js REST client
│       ├── styles/          # theme.css, global.css, components.css
│       └── utils/           # formatters, csvSample
├── server/                  # Express + Mongoose backend
│   ├── config/              # db.js
│   ├── controllers/         # REST controllers for all modules
│   ├── middleware/          # errorHandler, validators
│   ├── models/              # Lesson, Vocabulary, LearningProgress, QuizResult, Settings
│   ├── routes/              # api.js
│   ├── services/            # questionGenerator, progressService, csvImportService
│   ├── tests/               # api.test.js automated integration test suite
│   └── server.js
├── .env.example
└── README.md
```

---

## Design Decisions

- **Strict no-fake-syllabus policy**: The database starts completely empty until you import or add your actual N4 vocabulary.
- **No consecutive word repeats**: Practice sessions use a greedy anti-adjacency spacer that distributes repeats evenly across the whole session.
- **Listening questions**: Written Japanese text stays hidden until an answer is submitted, then reveals word, reading, meaning, and audio replay.
- **Separate Daily Practice**: Only lessons explicitly marked **Completed** enter the Daily Mixed Practice pool.
- **Single-user local setup**: Zero login/auth friction; all state is persisted directly in local MongoDB.
