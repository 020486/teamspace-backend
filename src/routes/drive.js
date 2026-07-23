import { Router } from 'express'
import { google } from 'googleapis'
import { getDB } from '../db/init.js'
import { requireAuth } from '../middleware/auth.js'
import fs from 'fs'

const router = Router()

function getOAuthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3001/api/drive/callback'
  )
}

// Check Drive connection status
router.get('/status', requireAuth, (req, res) => {
  const db = getDB()
  const token = db.prepare('SELECT id FROM drive_tokens WHERE user_id = ?').get(req.session.userId)
  res.json({ connected: !!token })
})

// Start OAuth2 flow
router.get('/auth', requireAuth, (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID) {
    return res.status(503).json({ error: 'Google Drive nicht konfiguriert. Bitte GOOGLE_CLIENT_ID in .env setzen.' })
  }
  const oauth2Client = getOAuthClient()
  const url = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: ['https://www.googleapis.com/auth/drive.file'],
    state: String(req.session.userId)
  })
  res.redirect(url)
})

// OAuth2 callback
router.get('/callback', async (req, res) => {
  const { code, state } = req.query
  if (!code) return res.status(400).send('Kein Code erhalten')

  try {
    const oauth2Client = getOAuthClient()
    const { tokens } = await oauth2Client.getToken(code)
    const db = getDB()
    db.prepare(`
      INSERT INTO drive_tokens (user_id, access_token, refresh_token, expiry_date)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        access_token = excluded.access_token,
        refresh_token = COALESCE(excluded.refresh_token, refresh_token),
        expiry_date = excluded.expiry_date
    `).run(Number(state), tokens.access_token, tokens.refresh_token, tokens.expiry_date)

    res.send('<script>window.close(); window.opener.location.reload()</script>')
  } catch (e) {
    console.error('OAuth Callback Fehler:', e)
    res.status(500).send('Authentifizierung fehlgeschlagen')
  }
})

// Disconnect Drive
router.delete('/disconnect', requireAuth, (req, res) => {
  const db = getDB()
  db.prepare('DELETE FROM drive_tokens WHERE user_id = ?').run(req.session.userId)
  res.json({ ok: true })
})

// Upload a file to Google Drive (used internally)
export async function uploadToDrive(tokenRow, file) {
  const oauth2Client = getOAuthClient()
  oauth2Client.setCredentials({
    access_token: tokenRow.access_token,
    refresh_token: tokenRow.refresh_token,
    expiry_date: tokenRow.expiry_date
  })

  const drive = google.drive({ version: 'v3', auth: oauth2Client })

  // Ensure TeamSpace folder exists
  let folderId = null
  const folderSearch = await drive.files.list({
    q: "name='TeamSpace' and mimeType='application/vnd.google-apps.folder' and trashed=false",
    fields: 'files(id)'
  })
  if (folderSearch.data.files.length > 0) {
    folderId = folderSearch.data.files[0].id
  } else {
    const folder = await drive.files.create({
      requestBody: { name: 'TeamSpace', mimeType: 'application/vnd.google-apps.folder' },
      fields: 'id'
    })
    folderId = folder.data.id
  }

  const response = await drive.files.create({
    requestBody: { name: file.originalname, parents: folderId ? [folderId] : [] },
    media: { mimeType: file.mimetype, body: fs.createReadStream(file.path) },
    fields: 'id, webViewLink'
  })

  return response.data
}

export default router
