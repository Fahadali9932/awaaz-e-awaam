import { useEffect } from 'react';

export function isOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function classifyCitizenFailure(cause: unknown): 'offline' | 'service' | 'other' {
  if (isOffline()) return 'offline';
  const failure = cause as { status?: number; message?: string; name?: string; code?: string } | null;
  if (failure?.status === 0 || (typeof failure?.status === 'number' && failure.status >= 500) || /fetch|network|timeout|service unavailable|failed to load|could not be loaded/i.test(failure?.message || '') || failure?.code === 'SUBMISSION_UNAVAILABLE') return 'service';
  return 'other';
}

export function safeCitizenReturn(value: unknown, fallback = '/dashboard') {
  if (typeof value !== 'string') return fallback;
  // Only allow known citizen destinations; never return to staff, external URLs or auth loops.
  return /^\/(dashboard|account|submit)(?:\?[^#]*)?$/.test(value) && !/[\\\r\n]/.test(value) ? value : fallback;
}

export function useUnsavedComplaintWarning(dirty: boolean, message: string) {
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    const onLink = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(target instanceof HTMLAnchorElement) || target.target === '_blank' || target.hasAttribute('download')) return;
      const destination = new URL(target.href, window.location.href);
      if (destination.origin !== window.location.origin || destination.pathname === window.location.pathname) return;
      if (!window.confirm(message)) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('click', onLink, true);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('click', onLink, true);
    };
  }, [dirty, message]);
}
