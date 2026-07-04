import { generateReportPDF } from '../../lib/pdfGenerator';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const data = req.body;
    if (!data || !data.companyName) {
      return res.status(400).json({ error: 'Missing research data.' });
    }

    const pdfBuffer = await generateReportPDF(data);
    const safeName = (data.companyName || 'company').replace(/[^a-z0-9]+/gi, '-').toLowerCase();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}-research-report.pdf"`);
    res.status(200).send(pdfBuffer);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to generate PDF.' });
  }
}
