import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { getDB } from '../db/init.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.post('/login', (req, res) => {
  const { email, password } = req.body
  if (!email || !password) return res.status(400).json({ error: 'E-Mail und Passwort erforderlich' })

  const db = getDB()
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email)
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Ungültige Zugangsdaten' })
  }

  req.session.userId = user.id
  res.json({ user: { id: user.id, name: user.name, email: user.email } })
})

router.post('/logout', (req, res) => {
  req.session.destroy()
  res.json({ ok: true })
})

router.get('/me', requireAuth, (req, res) => {
  const db = getDB()
  const user = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(req.session.userId)
  if (!user) return res.status(404).json({ error: 'Benutzer nicht gefunden' })
  res.json(user)
})

export default router
