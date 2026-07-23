import { Router } from 'express'
import { getDB } from '../db/init.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.get('/', requireAuth, (req, res) => {
  const db = getDB()
  const reminders = db.prepare(`
    SELECT r.*, u.name as assignee_name
    FROM reminders r
    LEFT JOIN users u ON r.assignee_id = u.id
    ORDER BY r.date ASC, r.time ASC
  `).all()
  res.json(reminders)
})

router.post('/', requireAuth, (req, res) => {
  const { title, date, time, color, assignee_id } = req.body
  if (!title || !date || !time) return res.status(400).json({ error: 'Titel, Datum und Uhrzeit erforderlich' })

  const db = getDB()
  const result = db.prepare(`
    INSERT INTO reminders (title, date, time, color, assignee_id, created_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(title, date, time, color || '#E86B2C', assignee_id || null, req.session.userId)

  const reminder = db.prepare('SELECT r.*, u.name as assignee_name FROM reminders r LEFT JOIN users u ON r.assignee_id = u.id WHERE r.id = ?').get(result.lastInsertRowid)
  res.status(201).json(reminder)
})

router.delete('/:id', requireAuth, (req, res) => {
  const db = getDB()
  db.prepare('DELETE FROM reminders WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

export default router
