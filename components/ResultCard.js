export default function ResultCard({ data, onDownloadPDF, onSendDiscord, discordReady, downloading, sending }) {
  return (
    <div className="result-card">
      <div className="result-grid">
        <div className="result-field">
          <div className="k">Company Name</div>
          <div className="v">{data.companyName || '—'}</div>
        </div>
        <div className="result-field">
          <div className="k">Website</div>
          <div className="v"><a href={data.website} target="_blank" rel="noreferrer">{data.website || '—'}</a></div>
        </div>
        <div className="result-field">
          <div className="k">Phone Number</div>
          <div className="v">{data.phone || 'Not available'}</div>
        </div>
        <div className="result-field">
          <div className="k">Address</div>
          <div className="v">{data.address || 'Not available'}</div>
        </div>
      </div>

      <div className="section-heading">Summary</div>
      <p style={{ fontSize: 13.5, lineHeight: 1.6, margin: 0 }}>{data.summary || 'Not available.'}</p>

      <div className="section-heading">Products &amp; Services</div>
      <ul className="bullet-list">
        {(data.productsServices || []).length > 0
          ? data.productsServices.map((p, i) => <li key={i}>{p}</li>)
          : <li style={{ color: 'var(--text-faint)' }}>Not available.</li>}
      </ul>

      <div className="section-heading">AI-Generated Pain Points</div>
      <ul className="bullet-list pain-points">
        {(data.painPoints || []).length > 0
          ? data.painPoints.map((p, i) => <li key={i}>{p}</li>)
          : <li style={{ color: 'var(--text-faint)' }}>Not available.</li>}
      </ul>

      <div className="section-heading">Competitors</div>
      {(data.competitors || []).length > 0 ? (
        <div className="competitor-list">
          {data.competitors.map((c, i) => (
            <div className="competitor-item" key={i}>
              <div className="name">{c.name}</div>
              {c.website && <div className="site">{c.website}</div>}
              {c.reason && <div className="reason">{c.reason}</div>}
            </div>
          ))}
        </div>
      ) : (
        <p style={{ color: 'var(--text-faint)', fontSize: 13 }}>No competitors identified.</p>
      )}

      <div className="result-actions">
        <button className="btn btn-solid" onClick={onDownloadPDF} disabled={downloading}>
          {downloading ? 'Generating PDF…' : '⬇ Download PDF Report'}
        </button>
        {discordReady && (
          <button className="btn" onClick={onSendDiscord} disabled={sending}>
            {sending ? 'Sending…' : '➜ Send to Discord'}
          </button>
        )}
      </div>
    </div>
  );
}
