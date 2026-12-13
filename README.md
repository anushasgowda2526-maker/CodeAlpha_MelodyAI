# MelodyAI – AI Music Generator

**MelodyAI** is a full-stack AI music generation web application built with React, TypeScript, Tailwind CSS, and Node.js/Express. It generates original MP3 audio tracks from user prompts and musical preferences using the official **Stability AI Stable Audio 3** API (`stable-audio-3`).

---

## Features

- **Composition Studio**:
  - Natural-language prompt input (`3–600` characters) with quick-fill presets
  - **Duration**: `30s`, `60s`, or `120s` (sent directly as the `duration` API parameter)
  - **Genre, Mood, Instruments, & Vocal Preference**: Woven into the descriptive prompt sent to Stable Audio 3 as creative direction (not independently enforced stems)
  - Real-time generation progress streamed via Server-Sent Events (SSE) with cancellation and clear error reporting
- **Studio Audio Player**:
  - Play / Pause controls with live Web Audio API spectrum visualizer
  - Seekable timeline scrubber with tabular timecodes (`MM:SS`)
  - Volume control and mute toggle
  - Direct MP3 download (`GET /api/tracks/:id/audio?download=1`)
  - One-click **Regenerate** using the track's configuration
- **My Music Library**:
  - Persistent server-side track storage (`data/tracks.json` + `data/audio/*.mp3`)
  - Search by title, prompt, or mood, and filter by genre
  - Replay, download, and two-step delete controls

---

## Stability AI Integration Details

- **Endpoint**: `POST https://api.stability.ai/v2beta/audio/stable-audio/text-to-audio`
- **Results Polling Endpoint**: `GET https://api.stability.ai/v2beta/audio/results/{id}`
- **Model**: `stable-audio-3`
- **Authentication**: `Authorization: Bearer $STABILITY_API_KEY` (kept strictly on the Node.js backend)
- **Request Format**: `multipart/form-data` containing only officially supported parameters:
  - `prompt`: User description enriched with selected genre, mood, instruments, and vocal cues
  - `model`: `stable-audio-3`
  - `duration`: `30`, `60`, or `120` (seconds)
  - `output_format`: `mp3`

> **API Parameter Note**: Stability AI's `stable-audio-3` endpoint enforces `duration` and `output_format` directly, while genre, mood, instruments, and vocal preferences act as descriptive text guidance inside `prompt`.

---

## Setup & Installation

### 1. Prerequisites

- **Node.js** v20+ (v22+ recommended)
- **npm** v9+
- A **Stability AI API key** (`STABILITY_API_KEY`) with available credits (Stable Audio 3 uses 8 credits per successful generation)

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Edit `.env` and add your Stability AI API key:

```env
STABILITY_API_KEY=sk-your-stability-api-key
APP_URL="http://localhost:3000"
PORT=3000
```

> **Security**: `STABILITY_API_KEY` is read exclusively by `server/stableAudio.ts` on the backend and is never exposed to the browser or committed to Git.

### 4. Run in Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### 5. Production Build & Start

```bash
npm run build
NODE_ENV=production npm start
```

---

## Backend API Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Returns server status, active provider (`stability-ai`), model (`stable-audio-3`), and whether `STABILITY_API_KEY` is configured |
| `GET` | `/api/tracks` | Lists all persistently saved tracks ordered newest first |
| `POST` | `/api/music/generate` | Submits a generation job to Stability AI (`?stream=1` for SSE progress, or standard JSON) |
| `GET` | `/api/tracks/:id/audio` | Streams MP3 audio with HTTP Range (`206`) support; append `?download=1` to download |
| `DELETE` | `/api/tracks/:id` | Removes a saved track and its MP3 file from disk |
