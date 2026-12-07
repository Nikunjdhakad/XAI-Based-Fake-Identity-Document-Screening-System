import { Check, CircleDot, Loader2, Upload, XCircle } from 'lucide-react';
import styles from './StatusBadge.module.css';

type Status = 'UPLOADED' | 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'PARTIALLY_COMPLETED';

interface Props {
  status: Status;
}

const MAP: Record<Status, { label: string; cls: string; icon: typeof Check }> = {
  UPLOADED:              { label: 'Uploaded',    cls: 'uploaded',   icon: Upload },
  QUEUED:                { label: 'Queued',      cls: 'queued',     icon: CircleDot },
  PROCESSING:            { label: 'Processing',  cls: 'processing', icon: Loader2 },
  COMPLETED:             { label: 'Completed',   cls: 'completed',  icon: Check },
  FAILED:                { label: 'Failed',       cls: 'failed',     icon: XCircle },
  PARTIALLY_COMPLETED:   { label: 'Partial',      cls: 'partial',    icon: Check },
};

export function StatusBadge({ status }: Props) {
  const { label, cls, icon: Icon } = MAP[status] ?? { label: status, cls: 'uploaded', icon: CircleDot };
  return (
    <span className={`${styles.badge} ${styles[cls as keyof typeof styles]}`}>
      <Icon size={10} />
      {label}
    </span>
  );
}
