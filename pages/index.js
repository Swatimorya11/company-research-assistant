import { useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import ProgressLog from '../components/ProgressLog';
import ResultCard from '../components/ResultCard';
import DiscordSettings from '../components/DiscordSettings';
import { DEFAULT_MODELS } from '../lib/openrouter';

let idCounter = 0;
const nextId = () => `m${++idCounter}`;

export default function Home() {
  const [input, setInput] = useState('');
  const [model, setModel] = useState(DEFAULT_MODELS[0]);
  const [serperKey, setSerperKey] = useState('');
  const [openrouterKey, setOpenrouterKey] = useState('');
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [discordConfig, setDiscordConfig] = useState({
    botToken: '',
    channelId: '',
    applicantName: '',
    applicantEmail: '',
  });

  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const showToast = (message, type = 'ok') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const updateAssistantMessage = (id, patch) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const appendLog = (id, line) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, logLines: [...m.logLines, line] } : m))
    );
  };

  async function handleSubmit(e) {
    e?.preventDefault();
    const value = input.trim();
    if (!value || busy) return;

    const userMsg = { id: nextId(), role: 'user', content: value };
    const assistantId = nextId();
    const assistantMsg = {
      id: assistantId,
      role: 'assistant',
      status: 'running',
      logLines: [{ message: `Received input: "${value}"` }],
      result: null,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput('');
    setBusy(true);

    try {
      const res = await fetch('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: value,
          model,
          serperApiKey: serperKey || undefined,
          openrouterApiKey: openrouterKey || undefined,
        }),
      });

      // If the server rejected the request before streaming started (e.g. missing
      // API keys), it responds with a plain JSON error body instead of NDJSON.
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || contentType.includes('application/json')) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `Request failed (HTTP ${res.status}).`);
      }

      if (!res.body) throw new Error('Streaming is not supported in this environment.');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const processLine = (line) => {
        if (!line.trim()) return;
        let event;
        try {
          event = JSON.parse(line);
        } catch {
          return;
        }

        if (event.type === 'progress') {
          appendLog(assistantId, { message: event.message });
        } else if (event.type === 'result') {
          updateAssistantMessage(assistantId, { status: 'done', result: event.data });
        } else if (event.type === 'error') {
          appendLog(assistantId, { message: event.message, type: 'error' });
          updateAssistantMessage(assistantId, { status: 'error' });
        }
      };

      while (true) {
        const { done, value: chunk } = await reader.read();
        if (done) {
          if (buffer.trim()) processLine(buffer);
          break;
        }
        buffer += decoder.decode(chunk, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) processLine(line);
      }
    } catch (err) {
      appendLog(assistantId, { message: err.message || 'Request failed.', type: 'error' });
      updateAssistantMessage(assistantId, { status: 'error' });
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadPDF(msgId, result) {
    updateAssistantMessage(msgId, { downloading: true });
    try {
      const res = await fetch('/api/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(result),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to generate PDF.');
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(result.companyName || 'company').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-research-report.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      updateAssistantMessage(msgId, { downloading: false });
    }
  }

  async function handleSendDiscord(msgId, result) {
    updateAssistantMessage(msgId, { sending: true });
    try {
      const res = await fetch('/api/discord', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          botToken: discordConfig.botToken,
          channelId: discordConfig.channelId,
          applicantName: discordConfig.applicantName,
          applicantEmail: discordConfig.applicantEmail,
          research: result,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to send to Discord.');
      showToast('Sent to Discord successfully.', 'ok');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      updateAssistantMessage(msgId, { sending: false });
    }
  }

  const discordReady = !!(discordConfig.botToken && discordConfig.channelId);

  return (
    <>
      <Head>
        <title>Company Research Assistant</title>
      </Head>

      <div className="app-shell">
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-mark">CR</div>
            <div>
              <div className="brand-title">COMPANY RESEARCH<br />ASSISTANT</div>
              <div className="brand-sub">AI · Serper.dev · OpenRouter</div>
            </div>
          </div>

          <div className="panel-block">
            <div className="panel-label">API Configuration</div>
            <div className="field">
              <label>Serper.dev API Key</label>
              <input
                type="text"
                placeholder="Leave blank to use server default"
                value={serperKey}
                onChange={(e) => setSerperKey(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="field">
              <label>OpenRouter API Key</label>
              <input
                type="text"
                placeholder="Leave blank to use server default"
                value={openrouterKey}
                onChange={(e) => setOpenrouterKey(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="field">
              <label>AI Model (OpenRouter)</label>
              <select value={model} onChange={(e) => setModel(e.target.value)}>
                {DEFAULT_MODELS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
              <div className="field-hint">Any OpenRouter-supported model id works — edit the list in lib/openrouter.js.</div>
            </div>
          </div>

          <DiscordSettings config={discordConfig} onChange={setDiscordConfig} />
        </aside>

        <main className="main">
          <div className="main-header">
            <h1>company-research-assistant</h1>
            <span className="tagline">Enter a company name or website URL to begin</span>
          </div>

          <div className="chat-scroll" ref={scrollRef}>
            {messages.length === 0 && (
              <div className="empty-state">
                <div className="scan-ring" />
                <h2>Ready to research</h2>
                <p>Try "Stripe", "tesla.com", or any company name or URL.</p>
                <p>The assistant will crawl the site, search the web, and generate a full report with competitor analysis.</p>
              </div>
            )}

            {messages.map((m) =>
              m.role === 'user' ? (
                <div className="msg-row user" key={m.id}>
                  <div className="msg-avatar">You</div>
                  <div className="msg-bubble">{m.content}</div>
                </div>
              ) : (
                <div className="msg-row assistant" key={m.id}>
                  <div className="msg-avatar">AI</div>
                  <div className="msg-bubble" style={{ maxWidth: 640 }}>
                    <ProgressLog lines={m.logLines} active={m.status === 'running'} />
                    {m.status === 'done' && m.result && (
                      <div style={{ marginTop: 14 }}>
                        <ResultCard
                          data={m.result}
                          onDownloadPDF={() => handleDownloadPDF(m.id, m.result)}
                          onSendDiscord={() => handleSendDiscord(m.id, m.result)}
                          discordReady={discordReady}
                          downloading={!!m.downloading}
                          sending={!!m.sending}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
          </div>

          <form className="input-bar" onSubmit={handleSubmit}>
            <div className="input-wrap">
              <input
                type="text"
                placeholder="Company name or website URL (e.g. Stripe, tesla.com)"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={busy}
              />
            </div>
            <button type="submit" className="send-btn" disabled={busy || !input.trim()}>
              {busy ? 'Researching…' : 'Research →'}
            </button>
          </form>
        </main>
      </div>

      {toast && <div className={`toast ${toast.type === 'error' ? 'error' : ''}`}>{toast.message}</div>}
    </>
  );
}
