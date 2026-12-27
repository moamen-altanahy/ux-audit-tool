'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

export function AuditForm() {
  const router = useRouter();
  const [url, setUrl] = useState('');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [state, setState] = useState<'idle' | 'running' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [engine, setEngine] = useState<'unknown' | 'up' | 'warming'>('unknown');
  const inputRef = useRef<HTMLInputElement>(null);

  // Wake a sleeping free-tier engine while the person types.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/engine/warm', { method: 'POST' })
      .then((response) => response.json())
      .then((data: { ok?: boolean; warming?: boolean }) => {
        if (cancelled) return;
        setEngine(data.ok ? 'up' : data.warming ? 'warming' : 'unknown');
      })
      .catch(() => {
        if (!cancelled) setEngine('unknown');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState('running');
    setError(null);
    try {
      const response = await fetch('/api/v1/audits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, viewport })
      });
      const payload = await response.json();
      if (!response.ok) {
        setState('error');
        setError(payload?.error?.message ?? 'The audit could not be completed.');
        return;
      }
      router.push(`/runs/${payload.audit.id}`);
    } catch {
      setState('error');
      setError('The request did not reach the server. Check the connection and try again.');
    }
  }

  return (
    <form className="audit-form" onSubmit={onSubmit} aria-describedby="audit-form-note">
      <div className="field-row">
        <div className="grow">
          <label className="field-label" htmlFor="audit-url">
            Page URL
          </label>
          <input
            id="audit-url"
            ref={inputRef}
            type="url"
            inputMode="url"
            required
            placeholder="https://example.org/volunteer"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            aria-describedby="audit-form-note"
          />
        </div>
        <div>
          <label className="field-label" htmlFor="audit-viewport">
            Viewport
          </label>
          <select
            id="audit-viewport"
            value={viewport}
            onChange={(event) => setViewport(event.target.value as 'desktop' | 'mobile')}
          >
            <option value="desktop">Desktop (1280 px)</option>
            <option value="mobile">Mobile (390 px)</option>
          </select>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end' }}>
          <button className="btn" type="submit" disabled={state === 'running'}>
            {state === 'running' ? 'Running audit...' : 'Run audit'}
          </button>
        </div>
      </div>
      <p className="form-note" id="audit-form-note">
        Public pages only. One page per run. Results are cached for 24 hours, and the same URL
        returns the stored report instead of a new fetch.
        {engine === 'warming' ? (
          <span>
            {' '}
            <span className="status-dot warming" aria-hidden="true" /> The audit engine is waking up;
            the first run can take up to a minute.
          </span>
        ) : null}
      </p>
      <div aria-live="polite">
        {state === 'error' && error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </form>
  );
}
