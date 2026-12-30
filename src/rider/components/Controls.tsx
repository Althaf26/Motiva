'use client';

import { useEffect, useId, useRef, useState, type ComponentPropsWithRef, type ReactNode } from 'react';
import styles from './controls.module.css';

type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: 'primary' | 'secondary' | 'tertiary' | 'destructive';
  compact?: boolean;
  loadingLabel?: string;
};

export function Button({ variant = 'primary', compact, loadingLabel, disabled, children,
  type = 'button', className = '', ...props }: ButtonProps) {
  return (
    <button {...props} type={type} className={`${styles.button} ${className}`}
      disabled={disabled || !!loadingLabel} aria-busy={loadingLabel ? true : undefined}
      data-variant={variant} data-compact={compact}>
      <span>{loadingLabel || children}</span>
    </button>
  );
}

type FieldProps = ComponentPropsWithRef<'input'> & {
  label: string;
  hint?: string;
  error?: string;
  unit?: string;
};

export function TextField({ label, hint, error, id, type = 'text', unit, ...props }: FieldProps) {
  const generated = useId();
  const field = id ?? generated;
  const [visible, setVisible] = useState(false);
  const password = type === 'password';
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const form = toggle.current?.form;
    if (!form) return;
    const hide = () => setVisible(false);
    form.addEventListener('reset', hide);
    return () => form.removeEventListener('reset', hide);
  }, [password]);
  const description = [props['aria-describedby'], hint && field + '-hint',
    error && field + '-error'].filter(Boolean).join(' ');
  return (
    <div className={styles.field}>
      <label htmlFor={field}>{label}</label>
      <div className={styles.control} data-invalid={!!error}>
        <input {...props} id={field} type={password && visible ? 'text' : type}
          aria-invalid={error ? true : undefined} aria-describedby={description || undefined} />
        {unit && <span>{unit}</span>}
        {password && (
          <button ref={toggle} type="button" disabled={props.disabled} aria-controls={field}
            aria-label={visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
            onClick={() => setVisible(!visible)}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.75" aria-hidden="true">
              <path d="M2 12Q12 -1 22 12Q12 25 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              {visible && <path d="M3 3L21 21" />}
            </svg>
          </button>
        )}
      </div>
      {hint && <span id={field + '-hint'}>{hint}</span>}
      {error && <span role="alert" id={field + '-error'}>{error}</span>}
    </div>
  );
}

type DialogProps = {
  trigger: string;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  destructive?: boolean;
};

export function ConfirmDialog({ trigger, title, children, confirmLabel, onConfirm, destructive }: DialogProps) {
  const id = useId();
  const modal = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const variant = destructive ? 'destructive' : 'primary';
  return (
    <>
      <Button variant={variant} ref={opener} aria-haspopup="dialog" onClick={() => {
        modal.current?.showModal();
        cancel.current?.focus();
      }}>{trigger}</Button>
      <dialog ref={modal} className={styles.dialog} aria-labelledby={id} aria-describedby={id + '-body'}
        onClose={() => opener.current?.focus()}
        onKeyDown={event => {
          if (event.key !== 'Tab') return;
          if (event.shiftKey && event.target === cancel.current) {
            event.preventDefault();
            confirm.current?.focus();
          } else if (!event.shiftKey && event.target === confirm.current) {
            event.preventDefault();
            cancel.current?.focus();
          }
        }}>
        <h3 id={id}>{title}</h3>
        <div id={id + '-body'}>{children}</div>
        <footer className={styles.actions}>
          <Button ref={cancel} variant="secondary" onClick={() => modal.current?.close()}>Batal</Button>
          <Button ref={confirm} variant={variant} onClick={() => {
            modal.current?.close();
            onConfirm();
          }}>{confirmLabel}</Button>
        </footer>
      </dialog>
    </>
  );
}

type StateProps =
  | { state: 'loading'; message: string }
  | { state: 'empty' | 'error'; message: string; actionLabel: string; onAction: () => void };

export function ContentState(props: StateProps) {
  return (
    <div className={styles.feedback} data-state={props.state}>
      <strong role={props.state === 'error' ? 'alert' : 'status'}>{props.message}</strong>
      {props.state === 'loading' ? (
        <>
          <div aria-hidden="true" className={styles.skeleton}><span /><span /></div>
          <Button compact variant="tertiary" loadingLabel="Memuat…" />
        </>
      ) : (
        <Button compact variant="tertiary" onClick={props.onAction}>{props.actionLabel}</Button>
      )}
    </div>
  );
}
