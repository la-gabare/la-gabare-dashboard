import 'server-only'
import nodemailer from 'nodemailer'
import { avecSignature } from '@/lib/signature-mail'
import { supabaseAdmin } from '@/lib/supabase-admin'

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 465),
  secure: true,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASSWORD,
  },
})

export async function sendMail(to: string, subject: string, html: string, options: { fromName?: string; replyTo?: string; signature?: boolean; attachments?: { filename: string; content: Buffer; contentType?: string; cid?: string }[] } = {}) {
  const fromName = (options.fromName || 'La Gabare').replace(/["<>]/g, '')
  const message = {
    from: `"${fromName}" <${process.env.SMTP_USER}>`,
    to,
    subject,
    html: avecSignature(html, to, options.fromName, options.signature),
    replyTo: options.replyTo,
    attachments: options.attachments,
  }
  const envoyer = async () => {
    try {
      await transporter.sendMail(message)
    } catch (e) {
      // Le serveur SMTP coupe parfois la connexion (« Connection closed unexpectedly ») : un seul nouvel essai
      const code = (e as { code?: string }).code
      if (!['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'ECONNRESET'].includes(code || '')) throw e
      await new Promise(r => setTimeout(r, 1500))
      await transporter.sendMail(message)
    }
  }
  try {
    await envoyer()
    await tracer(to, subject, message.html, 'envoye')
  } catch (e) {
    await tracer(to, subject, message.html, 'echec', e)
    throw e
  }
}

export { paymentLinkEmail } from '@/lib/mail-paiement'

// Historique des envois (fiche client). Best-effort : sans la table, l'envoi du mail n'est jamais gêné.
async function tracer(to: string, objet: string, html: string, statut: 'envoye' | 'echec', e?: unknown) {
  try {
    await supabaseAdmin.from('mails_envoyes').insert({ destinataire: to, objet, html, statut, erreur: e ? String((e as Error).message || e).slice(0, 500) : null })
  } catch { /* historique facultatif */ }
}
