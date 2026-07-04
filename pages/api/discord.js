import fetch from 'node-fetch';
import FormData from 'form-data';
import { generateReportPDF } from '../../lib/pdfGenerator';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { botToken, channelId, applicantName, applicantEmail, research } = req.body || {};

    if (!botToken || !channelId) {
      return res.status(400).json({ error: 'Discord Bot Token and Channel ID are required.' });
    }
    if (!research || !research.companyName) {
      return res.status(400).json({ error: 'No research data to send yet — generate a report first.' });
    }

    const pdfBuffer = await generateReportPDF(research);
    const safeName = research.companyName.replace(/[^a-z0-9]+/gi, '-').toLowerCase();

    const embed = {
      title: `New Company Research Report: ${research.companyName}`,
      color: 0x2a6f6f,
      fields: [
        { name: 'Applicant Name', value: applicantName || 'Not provided', inline: true },
        { name: 'Applicant Email', value: applicantEmail || 'Not provided', inline: true },
        { name: 'Company Name', value: research.companyName || 'Not provided', inline: false },
        { name: 'Company Website', value: research.website || 'Not provided', inline: false },
      ],
      timestamp: new Date().toISOString(),
    };

    const form = new FormData();
    form.append('payload_json', JSON.stringify({ embeds: [embed] }));
    form.append('files[0]', pdfBuffer, {
      filename: `${safeName}-research-report.pdf`,
      contentType: 'application/pdf',
    });

    const discordRes = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${botToken}`,
        ...form.getHeaders(),
      },
      body: form,
    });

    if (!discordRes.ok) {
      const text = await discordRes.text().catch(() => '');
      throw new Error(`Discord API error (${discordRes.status}): ${text || discordRes.statusText}`);
    }

    res.status(200).json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to send message to Discord.' });
  }
}
