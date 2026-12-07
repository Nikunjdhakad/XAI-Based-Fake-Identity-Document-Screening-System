import { AlertTriangle, CheckCircle2, Minus, ShieldAlert } from 'lucide-react';
import styles from './RiskBadge.module.css';

interface Props {
  level: string | null;
}

export function RiskBadge({ level }: Props) {
  if (!level) return <span className={`${styles.badge} ${styles.pending}`}><Minus size={10} /> —</span>;
  const cls = level === 'HIGH' ? styles.high : level === 'MEDIUM' ? styles.medium : styles.low;
  const Icon = level === 'HIGH' ? ShieldAlert : level === 'MEDIUM' ? AlertTriangle : CheckCircle2;
  return <span className={`${styles.badge} ${cls}`}><Icon size={10} /> {level}</span>;
}
