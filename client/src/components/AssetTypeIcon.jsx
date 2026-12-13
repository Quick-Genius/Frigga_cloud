import { CreditCard, FileText, Globe, KeyRound, Lock } from 'lucide-react';

export const ICON_MAP = {
  ssl: Lock,
  domain: Globe,
  api_key: KeyRound,
  subscription: CreditCard,
  other: FileText,
};

export default function AssetTypeIcon({ type, size = 'md' }) {
  const Icon = ICON_MAP[type] || FileText;
  const px = size === 'lg' ? 26 : size === 'sm' ? 15 : 18;
  return (
    <span
      className={`asset-icon asset-icon-${type || 'other'} asset-icon-${size}`}
      aria-hidden="true"
    >
      <Icon size={px} strokeWidth={2} />
    </span>
  );
}
