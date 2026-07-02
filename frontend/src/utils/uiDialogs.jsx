import { useState } from 'react';
import toast from 'react-hot-toast';

const baseWrap = {
  width: 'min(420px, calc(100vw - 24px))',
  background: 'var(--bg-surface)',
  border: '1px solid var(--bg-border)',
  borderRadius: 14,
  boxShadow: '0 12px 36px rgba(0,0,0,0.35)',
  padding: 14,
};

export const confirmAction = ({
  title = 'Confirm action',
  message = '',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  danger = false,
} = {}) =>
  new Promise((resolve) => {
    toast.custom(
      (t) => (
        <div style={baseWrap}>
          <p style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 14 }}>{title}</p>
          {message && <p style={{ color: 'var(--text-faint)', fontSize: 13, marginTop: 6 }}>{message}</p>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
            <button
              type="button"
              onClick={() => {
                toast.dismiss(t.id);
                resolve(false);
              }}
              style={{
                border: '1px solid var(--bg-border)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-faint)',
                borderRadius: 10,
                padding: '8px 12px',
                cursor: 'pointer',
              }}
            >
              {cancelText}
            </button>
            <button
              type="button"
              onClick={() => {
                toast.dismiss(t.id);
                resolve(true);
              }}
              style={{
                border: 'none',
                background: danger ? 'color-mix(in srgb, var(--danger) 22%, var(--bg-elevated))' : 'var(--accent)',
                color: danger ? 'var(--danger)' : '#fff',
                borderRadius: 10,
                padding: '8px 12px',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              {confirmText}
            </button>
          </div>
        </div>
      ),
      {
        duration: Infinity,
        position: 'top-center',
      },
    );
  });

function PromptToast({ t, title, placeholder, defaultValue, confirmText, cancelText, danger, onResolve }) {
  const [value, setValue] = useState(defaultValue || '');

  return (
    <div style={baseWrap}>
      <p style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 14 }}>{title}</p>
      <input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        style={{
          width: '100%',
          marginTop: 10,
          background: 'var(--bg-elevated)',
          border: '1px solid var(--bg-border)',
          borderRadius: 10,
          padding: '9px 12px',
          color: 'var(--text-primary)',
          fontSize: 13,
          outline: 'none',
          boxSizing: 'border-box',
        }}
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
        <button
          type="button"
          onClick={() => {
            toast.dismiss(t.id);
            onResolve(null);
          }}
          style={{
            border: '1px solid var(--bg-border)',
            background: 'var(--bg-elevated)',
            color: 'var(--text-faint)',
            borderRadius: 10,
            padding: '8px 12px',
            cursor: 'pointer',
          }}
        >
          {cancelText}
        </button>
        <button
          type="button"
          onClick={() => {
            toast.dismiss(t.id);
            onResolve(value.trim());
          }}
          style={{
            border: 'none',
            background: danger ? 'color-mix(in srgb, var(--danger) 22%, var(--bg-elevated))' : 'var(--accent)',
            color: danger ? 'var(--danger)' : '#fff',
            borderRadius: 10,
            padding: '8px 12px',
            cursor: 'pointer',
            fontWeight: 600,
          }}
        >
          {confirmText}
        </button>
      </div>
    </div>
  );
}

export const promptInput = ({
  title = 'Enter value',
  placeholder = '',
  defaultValue = '',
  confirmText = 'Save',
  cancelText = 'Cancel',
  danger = false,
} = {}) =>
  new Promise((resolve) => {
    toast.custom(
      (t) => (
        <PromptToast
          t={t}
          title={title}
          placeholder={placeholder}
          defaultValue={defaultValue}
          confirmText={confirmText}
          cancelText={cancelText}
          danger={danger}
          onResolve={resolve}
        />
      ),
      {
        duration: Infinity,
        position: 'top-center',
      },
    );
  });

