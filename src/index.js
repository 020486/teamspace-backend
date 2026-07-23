import express from 'express'
import session from 'express-session'
import cors from 'cors'
import dotenv from 'dotenv'
import { initDB } from './db/init.js'
import authRoutes from './routes/auth.js'
import taskRoutes from './routes/tasks.js'
import fileRoutes from './routes/files.js'
import reminderRoutes from './routes/reminders.js'
import driveRoutes from './routes/drive.js'
import userRoutes from './routes/users.js'
import { reminderCron } from './cron/reminders.js'

dotenv.config()

const app = express()
const PORT = process.env.PORT || 3001

// Middleware
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173', credentials: true }))
app.use(express.json())
app.use(express.urlencoded({ extended: true }))
app.use(session({
  secret: process.env.SESSION_SECRET || 'teamspace-dev-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: process.env.NODE_ENV === 'production', maxAge: 7 * 24 * 60 * 60 * 1000 }
}))

// Routes
app.use('/api/auth', authRoutes)
app.use('/api/tasks', taskRoutes)
app.use('/api/files', fileRoutes)
app.use('/api/reminders', reminderRoutes)
app.use('/api/drive', driveRoutes)
app.use('/api/users', userRoutes)

// Health check
app.get('/api/health', (_, res) => res.json({ status: 'ok', ts: new Date().toISOString() }))

// Init DB + start
initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`✅ TeamSpace Backend läuft auf http://localhost:${PORT}`)
    reminderCron()
  })
}).catch(err => {
  console.error('DB Init Fehler:', err)
  process.exit(1)
})
