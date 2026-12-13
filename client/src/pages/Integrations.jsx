import { Link } from 'react-router-dom';
import { ArrowRight, Cloud, KeyRound, ShieldCheck } from 'lucide-react';

const CLOUD_CARDS = [
  {
    id: 'aws',
    title: 'Amazon Web Services (AWS)',
    description:
      'Discover ACM certificates and Route 53 domains automatically using a read-only AssumeRole + External ID.',
    badge: 'Coming soon',
    tone: 'accent',
  },
  {
    id: 'gcp',
    title: 'Google Cloud (GCP)',
    description:
      'Discover managed SSL certificates and domains automatically using a read-only service account.',
    badge: 'Coming soon',
    tone: 'violet',
  },
  {
    id: 'azure',
    title: 'Microsoft Azure',
    description:
      'Discover Key Vault and App Service certificates automatically using a multi-tenant read-only app.',
    badge: 'Coming soon',
    tone: 'soon',
  },
];

export default function Integrations() {
  return (
    <div className="container">
      <div className="page-header page-header-stacked">
        <div>
          <span className="eyebrow">Connections</span>
          <h1>Integrations</h1>
          <p className="page-subtitle">
            Connect a cloud account to discover expiring assets automatically — or push metadata
            today with an API key.
          </p>
        </div>
      </div>

      <div className="integrations-grid">
        <section className="card integration-card" aria-labelledby="push-api-title">
          <div>
            <div className="integration-card-top">
              <span className="group-icon" data-tone="ok" aria-hidden="true">
                <KeyRound size={19} />
              </span>
              <span className="badge" data-tone="ok">
                Available now
              </span>
            </div>
            <h2 className="integration-card-title" id="push-api-title">
              Push via API
            </h2>
            <p className="integration-card-desc">
              Push expiry metadata from GitHub Actions, CI pipelines, or cron jobs using scoped{' '}
              <code>ew_live_</code> API keys. Works with any cloud or registrar today.
            </p>
          </div>
          <div>
            <Link to="/settings/api-keys" className="btn btn-primary btn-sm">
              Manage API keys
              <ArrowRight size={15} />
            </Link>
          </div>
        </section>

        {CLOUD_CARDS.map((card) => (
          <section
            key={card.id}
            className="card integration-card"
            aria-labelledby={`${card.id}-title`}
          >
            <div>
              <div className="integration-card-top">
                <span className="group-icon" data-tone={card.tone} aria-hidden="true">
                  <Cloud size={19} />
                </span>
                <span className="badge" data-tone="unknown">
                  {card.badge}
                </span>
              </div>
              <h2 className="integration-card-title" id={`${card.id}-title`}>
                {card.title}
              </h2>
              <p className="integration-card-desc">{card.description}</p>
            </div>
            <div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled
                title="Coming soon"
              >
                Connect
              </button>
            </div>
          </section>
        ))}
      </div>

      <div className="integration-note">
        <ShieldCheck size={18} aria-hidden="true" />
        <span>
          Cloud connections use read-only access and store expiry metadata only — never private
          keys, certificates, or secret values.
        </span>
      </div>
    </div>
  );
}
