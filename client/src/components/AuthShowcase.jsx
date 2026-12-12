import { BellRing, Globe, KeyRound, Lock, ShieldCheck } from 'lucide-react';

export default function AuthShowcase({
  pill = 'Expiry Intelligence',
  title = 'Every certificate, domain, and API key under calm control.',
  subtitle = 'Live TLS inspection with SSRF protection, criticality-based thresholds, and grouped daily alerts via email, Slack, or Discord.',
}) {
  return (
    <aside className="auth-showcase-pane" aria-label="Product preview">
      <div className="showcase-wrap">
        <div className="showcase-pill">
          <ShieldCheck size={14} color="#60a5fa" />
          <span>{pill}</span>
        </div>

        <h2 className="showcase-title">{title}</h2>
        <p className="showcase-subtitle">{subtitle}</p>

        <div className="showcase-board">
          <div className="showcase-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
              <Lock size={16} color="#60a5fa" />
              <div>
                <div className="showcase-row-title">api.production.cloud</div>
                <div className="showcase-row-meta mono">TLS 1.3 · Port 443 · High</div>
              </div>
            </div>
            <span className="showcase-tag showcase-tag-critical">4d left · Critical</span>
          </div>

          <div className="showcase-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
              <KeyRound size={16} color="#fbbf24" />
              <div>
                <div className="showcase-row-title">Stripe Production Secret</div>
                <div className="showcase-row-meta">API Key · Medium criticality</div>
              </div>
            </div>
            <span className="showcase-tag showcase-tag-soon">14d left · Expiring</span>
          </div>

          <div className="showcase-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
              <Globe size={16} color="#34d399" />
              <div>
                <div className="showcase-row-title">frigga-platform.io</div>
                <div className="showcase-row-meta">Primary Domain · Auto-renew</div>
              </div>
            </div>
            <span className="showcase-tag showcase-tag-ok">148d left · OK</span>
          </div>
        </div>

        <div className="showcase-footer">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <BellRing size={13} color="#60a5fa" />
            Grouped daily digest · Resend + Slack/Discord
          </span>
          <span>Zero duplicate alerts</span>
        </div>
      </div>
    </aside>
  );
}
