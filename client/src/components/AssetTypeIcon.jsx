import { CreditCard, FileText, Globe, KeyRound, Lock } from 'lucide-react';

const ICON_MAP = {
  ssl: Lock,
  domain: Globe,
  api_key: KeyRound,
  subscription: CreditCard,
  other: FileText,
};

export default function AssetTypeIcon({ type }) {
  const Icon = ICON_MAP[type] || FileText;
  return (
    <span className={`asset-icon asset-icon-${type || 'other'}`} aria-hidden="true">
      <Icon size={16} />
    </span>
  );
}
