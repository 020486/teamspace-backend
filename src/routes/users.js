import { Router } from 'express'
import { getDB } from '../db/init.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.get('/', requireAuth, (req, res) => {
  const db = getDB()
  const users = db.prepare('SELECT id, name, email FROM users').all()
  res.json(users)
})

export default router
