import { Router } from 'express'
import multer from 'multer'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { getDB } from '../db/init.js'
import { requireAuth } from '../middleware/auth.js'
import { uploadToDrive } from './drive.js'
import fs from 'fs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const UPLOAD_DIR = join(__dirname, '../../uploads')
fs.mkdirSync(UPLOAD_DIR, { recursive: true })

const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, UPLOAD_DIR),
  filename: (_, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e6)
    cb(null, unique + '-' + file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_'))
  }
})
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } })

const router = Router()

router.get('/', requireAuth, (req, res) => {
  const db = getDB()
  const files = db.prepare(`
    SELECT f.*, u.name as uploader_name
    FROM files f
    LEFT JOIN users u ON f.uploaded_by = u.id
    ORDER BY f.created_at DESC
  `).all()
  res.json(files)
})

router.post('/upload', requireAuth, upload.array('files', 10), async (req, res) => {
  const db = getDB()
  const results = []

  for (const file of req.files) {
    let driveId = null, driveUrl = null

    // Try Google Drive upload if token exists
    try {
      const token = db.prepare('SELECT * FROM drive_tokens WHERE user_id = ?').get(req.session.userId)
      if (token) {
        const driveResult = await uploadToDrive(token, file)
        driveId = driveResult?.id || null
        driveUrl = driveResult?.webViewLink || null
      }
    } catch (e) {
      console.warn('Drive upload übersprungen:', e.message)
    }

    const result = db.prepare(`
      INSERT INTO files (name, size, mime_type, local_path, drive_id, drive_url, uploaded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(file.originalname, file.size, file.mimetype, file.path, driveId, driveUrl, req.session.userId)

    results.push(db.prepare('SELECT f.*, u.name as uploader_name FROM files f LEFT JOIN users u ON f.uploaded_by = u.id WHERE f.id = ?').get(result.lastInsertRowid))
  }

  res.status(201).json(results)
})

router.delete('/:id', requireAuth, (req, res) => {
  const db = getDB()
  const file = db.prepare('SELECT * FROM files WHERE id = ?').get(req.params.id)
  if (!file) return res.status(404).json({ error: 'Datei nicht gefunden' })

  // Delete local file
  if (file.local_path) {
    try { fs.unlinkSync(file.local_path) } catch {}
  }

  db.prepare('DELETE FROM files WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

export default router
