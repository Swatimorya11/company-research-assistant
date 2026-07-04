import { useState } from 'react';

export default function DiscordSettings({ config, onChange }) {
  const [saved, setSaved] = useState(false);

  const update = (key) => (e) => onChange({ ...config, [key]: e.target.value });

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  return (
    <div className="panel-block">
      <div className="panel-label">Discord Integration</div>

      <div className="field">
        <label>Discord Bot Token</label>
        <input
          type="text"
          placeholder="Bot Token"
          value={config.botToken}
          onChange={update('botToken')}
          autoComplete="off"
        />
      </div>

      <div className="field">
        <label>Discord Channel ID</label>
        <input
          type="text"
          placeholder="1234567890"
          value={config.channelId}
          onChange={update('channelId')}
          autoComplete="off"
        />
      </div>

      <div className="field">
        <label>Applicant Name</label>
        <input type="text" placeholder="Your name" value={config.applicantName} onChange={update('applicantName')} />
      </div>

      <div className="field">
        <label>Applicant Email Address</label>
        <input type="text" placeholder="you@example.com" value={config.applicantEmail} onChange={update('applicantEmail')} />
      </div>

      <button className="btn" onClick={handleSave}>
        {saved ? '✓ Saved' : 'Save Configuration'}
      </button>

      <div className="discord-note">
        After a report is generated, use "Send to Discord" to post the applicant
        details, company info, and the PDF to this channel. Nothing here is stored
        server-side — it stays in this browser tab only.
      </div>
    </div>
  );
}
