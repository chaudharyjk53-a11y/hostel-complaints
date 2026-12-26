# Hostel & Mess Complaint System

Students file complaints (with an optional photo) and track them. The warden assigns staff,
updates status, posts announcements and sees charts. Data is stored in PostgreSQL.

## Run on your laptop
1. Install Node.js (LTS) from nodejs.org
2. Open a terminal in the `backend` folder and run:
   npm install
   npm start
3. Open http://localhost:3000

With no DATABASE_URL set, the app uses a temporary database in memory. It works for testing,
but everything is lost when the server stops.

## Keep your data (real database)
Create a free PostgreSQL database (for example on Neon or Supabase) and copy its connection string.
Start the server with it:
  Windows (PowerShell):  $env:DATABASE_URL="your-connection-string"; npm start
  Mac/Linux:             DATABASE_URL="your-connection-string" npm start
The tables, the warden account and the staff list are created automatically the first time.

## Environment variables (set these on the hosting site)
DATABASE_URL     connection string of your PostgreSQL database
JWT_SECRET       any long random text (keeps logins safe)
ADMIN_PASSWORD   password for admin@hostel.com (used when the database is first created)
ANTHROPIC_API_KEY (optional) smarter categories and summaries

## Hosting (Render)
Build command:  cd backend && npm install
Start command:  cd backend && node server.js

## Folders
backend/server.js   API, login, database, AI
frontend/           pages, styles, scripts, app files (manifest.json, sw.js, icons/)
