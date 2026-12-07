import { AlertCircle } from 'lucide-react';
import styles from './ErrorMessage.module.css';

interface ErrorMessageProps {
  message: string;
}

export default function ErrorMessage({ message }: ErrorMessageProps) {
  return (
    <div className={styles.container} role="alert">
      <span className={styles.icon} aria-hidden="true">
        <AlertCircle size={16} />
      </span>
      <span className={styles.text}>{message}</span>
    </div>
  );
}
