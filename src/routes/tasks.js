import { Router } from 'express'
import { getDB } from '../db/init.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.get('/', requireAuth, (req, res) => {
  const db = getDB()
  const tasks = db.prepare(`
    SELECT t.*, u.name as assignee_name
    FROM tasks t
    LEFT JOIN users u ON t.assignee_id = u.id
    ORDER BY t.position ASC, t.created_at ASC
  `).all()
  res.json(tasks)
})

router.post('/', requireAuth, (req, res) => {
  const { title, description, priority, column, assignee_id } = req.body
  if (!title) return res.status(400).json({ error: 'Titel erforderlich' })

  const db = getDB()
  const maxPos = db.prepare('SELECT MAX(position) as m FROM tasks WHERE "column" = ?').get(column || 'Backlog')
  const position = (maxPos?.m ?? -1) + 1

  const result = db.prepare(`
    INSERT INTO tasks (title, description, priority, "column", assignee_id, created_by, position)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(title, description || null, priority || 'med', column || 'Backlog', assignee_id || null, req.session.userId, position)

  const task = db.prepare('SELECT t.*, u.name as assignee_name FROM tasks t LEFT JOIN users u ON t.assignee_id = u.id WHERE t.id = ?').get(result.lastInsertRowid)
  res.status(201).json(task)
})

router.patch('/:id', requireAuth, (req, res) => {
  const db = getDB()
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id)
  if (!task) return res.status(404).json({ error: 'Aufgabe nicht gefunden' })

  const { title, description, priority, column, assignee_id, position } = req.body
  db.prepare(`
    UPDATE tasks SET
      title = COALESCE(?, title),
      description = COALESCE(?, description),
      priority = COALESCE(?, priority),
      "column" = COALESCE(?, "column"),
      assignee_id = COALESCE(?, assignee_id),
      position = COALESCE(?, position),
      updated_at = datetime('now')
    WHERE id = ?
  `).run(title, description, priority, column, assignee_id, position, req.params.id)

  const updated = db.prepare('SELECT t.*, u.name as assignee_name FROM tasks t LEFT JOIN users u ON t.assignee_id = u.id WHERE t.id = ?').get(req.params.id)
  res.json(updated)
})

router.delete('/:id', requireAuth, (req, res) => {
  const db = getDB()
  db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

export default router
