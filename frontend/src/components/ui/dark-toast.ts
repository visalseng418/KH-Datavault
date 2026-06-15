import type { CSSProperties, ReactNode } from 'react';
import { toast } from 'sonner';

const STYLE: CSSProperties = {
  background: '#18181b',
  color: '#f4f4f5',
  border: 'none',
  boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
  width: 'fit-content',
};

const ERROR_STYLE: CSSProperties = {
  background: '#18181b',
  color: '#f87171',
  border: 'none',
  boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
  width: 'fit-content',
};

const ACTION_STYLE: CSSProperties = {
  background: 'transparent',
  color: '#f4f4f5',
  fontWeight: '600',
  border: 'none',
  padding: '0 4px',
  cursor: 'pointer',
};

export function darkToast(
  message: string,
  options?: {
    action?: { label: string; onClick: () => void };
    icon?: ReactNode;
    error?: boolean;
  }
) {
  return toast(message, {
    style: options?.error ? ERROR_STYLE : STYLE,
    icon: options?.icon,
    ...(options?.action && {
      action: {
        label: options.action.label,
        onClick: options.action.onClick,
        actionButtonStyle: ACTION_STYLE,
      },
    }),
  });
}
