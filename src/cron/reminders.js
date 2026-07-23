import cron from 'node-cron'
import nodemailer from 'nodemailer'
import { getDB } from '../db/init.js'

function getTransporter() {
  if (!process.env.SMTP_HOST) return null
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: false,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  })
}

async function sendReminderEmail(to, name, reminder) {
  const transporter = getTransporter()
  if (!transporter) return

  await transporter.sendMail({
    from: `"TeamSpace" <${process.env.SMTP_USER}>`,
    to,
    subject: `⏰ Reminder: ${reminder.title}`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto">
        <div style="background:#E86B2C;padding:20px;border-radius:12px 12px 0 0">
          <h2 style="color:#fff;margin:0">⏰ TeamSpace Reminder</h2>
        </div>
        <div style="background:#f9f9f9;padding:24px;border-radius:0 0 12px 12px;border:1px solid #eee">
          <p style="font-size:16px;color:#111">Hallo ${name},</p>
          <p style="color:#555">du hast heute einen Termin:</p>
          <div style="background:#fff;border-left:4px solid #E86B2C;padding:16px;border-radius:8px;margin:16px 0">
            <strong style="font-size:18px;color:#111">${reminder.title}</strong><br/>
            <span style="color:#888">📅 ${reminder.date} um ${reminder.time} Uhr</span>
          </div>
          <p style="color:#aaa;font-size:12px">TeamSpace – Dein Team-Organisationstool</p>
        </div>
      </div>
    `
  })
}

export function reminderCron() {
  // Run every morning at 08:00
  cron.schedule('0 8 * * *', async () => {
    const db = getDB()
    const today = new Date().toISOString().split('T')[0]

    const todayReminders = db.prepare(`
      SELECT r.*, u.name as user_name, u.email as user_email
      FROM reminders r
      LEFT JOIN users u ON (r.assignee_id = u.id OR r.assignee_id IS NULL)
      WHERE r.date = ? AND r.notified = 0
    `).all(today)

    for (const r of todayReminders) {
      if (r.user_email) {
        try {
          await sendReminderEmail(r.user_email, r.user_name, r)
          console.log(`📧 Reminder-E-Mail gesendet an ${r.user_email}: ${r.title}`)
        } catch (e) {
          console.error('E-Mail Fehler:', e.message)
        }
      }
      db.prepare('UPDATE reminders SET notified = 1 WHERE id = ?').run(r.id)
    }
  }, { timezone: 'Europe/Berlin' })

  console.log('⏰ Reminder-Cronjob aktiv (täglich 08:00 Uhr)')
}
