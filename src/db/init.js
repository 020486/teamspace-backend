import Database from 'better-sqlite3'
import bcrypt from 'bcryptjs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import fs from 'fs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DB_PATH = process.env.DB_PATH || join(__dirname, '../../data/teamspace.db')

// Ensure data directory exists
fs.mkdirSync(dirname(DB_PATH), { recursive: true })

let db

export function getDB() {
  if (!db) db = new Database(DB_PATH)
  return db
}

export async function initDB() {
  const db = getDB()
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      priority TEXT CHECK(priority IN ('high','med','low')) DEFAULT 'med',
      "column" TEXT DEFAULT 'Backlog',
      assignee_id INTEGER REFERENCES users(id),
      created_by INTEGER REFERENCES users(id),
      position INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      size INTEGER,
      mime_type TEXT,
      local_path TEXT,
      drive_id TEXT,
      drive_url TEXT,
      uploaded_by INTEGER REFERENCES users(id),
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      color TEXT DEFAULT '#E86B2C',
      assignee_id INTEGER REFERENCES users(id),
      created_by INTEGER REFERENCES users(id),
      notified INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS drive_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE REFERENCES users(id),
      access_token TEXT,
      refresh_token TEXT,
      expiry_date INTEGER
    );
  `)

  // Seed demo users if not exist
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get('alex@teamspace.app')
  if (!existing) {
    const hash1 = bcrypt.hashSync('demo123', 10)
    const hash2 = bcrypt.hashSync('demo123', 10)
    db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run('Alex', 'alex@teamspace.app', hash1)
    db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run('Maya', 'maya@teamspace.app', hash2)

    // Seed sample tasks
    const tasks = [
      { title: 'Drive API Integration', description: 'OAuth2 + File Upload implementieren', priority: 'high', column: 'In Progress', assignee_id: 1 },
      { title: 'Kanban Drag & Drop', description: 'DnD Kit Setup und Sortierung', priority: 'med', column: 'Done', assignee_id: 2 },
      { title: 'Reminder Benachrichtigungen', description: 'E-Mail Cronjob einrichten', priority: 'high', column: 'Review', assignee_id: 1 },
      { title: 'User Authentication', description: 'JWT Session Management', priority: 'high', column: 'Done', assignee_id: 2 },
      { title: 'Datei-Verschlüsselung', description: 'AES-256 at rest', priority: 'med', column: 'Backlog', assignee_id: 1 },
      { title: 'Mobile Ansicht', description: 'Responsive CSS Optimierung', priority: 'low', column: 'Backlog', assignee_id: 2 },
    ]
    const insertTask = db.prepare('INSERT INTO tasks (title, description, priority, "column", assignee_id, created_by) VALUES (@title, @description, @priority, @column, @assignee_id, 1)')
    tasks.forEach(t => insertTask.run(t))

    // Seed sample reminders
    const reminders = [
      { title: 'Sprint Planning', date: '2026-07-28', time: '10:00', color: '#378ADD', assignee_id: null },
      { title: 'Client Demo', date: '2026-07-30', time: '14:00', color: '#E86B2C', assignee_id: 2 },
      { title: 'Code Review Session', date: '2026-08-04', time: '11:00', color: '#1D9E75', assignee_id: 1 },
    ]
    const insertReminder = db.prepare('INSERT INTO reminders (title, date, time, color, assignee_id, created_by) VALUES (@title, @date, @time, @color, @assignee_id, 1)')
    reminders.forEach(r => insertReminder.run(r))

    console.log('✅ Demo-Daten angelegt (alex@teamspace.app / maya@teamspace.app — Passwort: demo123)')
  }

  console.log('✅ Datenbank initialisiert:', DB_PATH)
}
