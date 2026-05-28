# Twitch_Trends_Tracker
A lightweight analytics tool that queries the Twitch API for any game and logs the most popular live streams — including viewership counts and stream metadata — directly into a Google Sheets dashboard.

## Table of Contents
 
- [Overview](#overview)
- [Features](#features)
- [How It Works](#how-it-works)
- [Tech Stack](#tech-stack)
- [Setup](#setup)
- [Example Output](#example-output)
---
 
## Overview
 
Ever wanted to know which streamers are dominating a game right now — and track that data over time? This tool lets you search by game name and automatically populates a Google Sheet with live results, making it easy to spot trends, compare streamers, and build a historical record.
 
---
 
## Features
 
- Search any game by name using the Twitch API
- Retrieves top live streams sorted by current viewership
- Captures streamer name, stream title, viewer count, and language
- Logs results directly to a connected Google Sheet
- Rerunnable — each query appends a timestamped snapshot for trend tracking
---
 
## How It Works
 
1. Enter a game name to search
2. The tool authenticates with the Twitch API and fetches live stream data
3. Results are parsed and written to a designated Google Sheet via the Sheets API
4. Each run appends a new timestamped batch of results
---
 
## Tech Stack
 
| Tool | Purpose |
|---|---|
| JavaScript | Primary language |
| Twitch Helix API | Live stream data |
| Google Sheets API | Data logging |
| OAuth 2.0 | Twitch authentication |
| Google Service Account | Sheets authentication |
 
---
 
## Setup
 
1. Clone the repo
   ```bash
   git clone https://github.com/yourusername/twitch-trends-tracker.git
   cd twitch-trends-tracker
   ```
 
2. Install dependencies
   ```bash
   npm install
   ```
 
3. Create a Twitch Developer app at [dev.twitch.tv](https://dev.twitch.tv) and note your `client_id` and `client_secret`
4. Set up a Google Cloud project, enable the Sheets API, and download your service account credentials JSON
5. Create a `.env` file in the root directory
   ```
   TWITCH_CLIENT_ID=your_client_id
   TWITCH_CLIENT_SECRET=your_client_secret
   GOOGLE_SHEET_ID=your_sheet_id
   GOOGLE_CREDENTIALS_PATH=./credentials.json
   ```
 
6. Run the tracker
   ```bash
   node tracker.js --game "Valorant"
   ```
 
---
 
## Example Output
 
| Timestamp | Game | Streamer | Title | Viewers | Language |
|---|---|---|---|---|---|
| 2025-05-28 | Valorant | shroud | Ranked Grind | 48,203 | en |
| 2025-05-28 | Valorant | tarik | PRO SCRIMS | 31,540 | en |
 
 
