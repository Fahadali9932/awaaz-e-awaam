import { Component, useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, WifiOff, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';

const isStaff = (path: string) => /^\/(department|admin)(\/|$)/i.test(path);
const online = () => typeof navigator === 'undefined' || navigator.onLine !== false;
const action = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#681822] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#52131B] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#681822]';

function ErrorScreen({ kind, retry }: { kind: 'missing' | 'offline' | 'unexpected'; retry?: () => void }) {
  const { isRTL } = useLanguage();
  const ur = isRTL;
  const offline = kind === 'offline';
  const unexpected = kind === 'unexpected';
  return <main dir={ur ? 'rtl' : 'ltr'} className="flex min-h-[100svh] w-full flex-col bg-[#F7F6F3] px-5 py-7 text-[#141414] sm:px-12 sm:py-10">
    <div className="mx-auto flex w-full max-w-[1120px] items-center border-b border-[#D9D5D1] pb-5">
      <span className="font-display text-xl font-black tracking-tight">Awaaz-e-Awam</span>
    </div>
    <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col items-start justify-center py-14 sm:py-20">
      {offline ? <div className="mb-7 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#D9D5D1] text-[#681822]"><WifiOff size={30} aria-hidden="true"/></div> : <p aria-hidden="true" className="mb-3 font-display text-[clamp(5rem,18vw,10rem)] font-black leading-none tracking-[-0.07em] text-[#681822]">{unexpected ? "500" : "404"}</p>}
      <h1 className="font-display text-[clamp(2rem,5vw,3.4rem)] font-black leading-tight tracking-tight">{offline ? (ur ? 'انٹرنیٹ کنکشن دستیاب نہیں' : 'You’re offline.') : unexpected ? (ur ? 'کچھ غلط ہو گیا' : 'Something went wrong.') : (ur ? 'صفحہ نہیں ملا' : 'Page not found.')}</h1>
      <p className="mt-4 max-w-lg text-base leading-relaxed text-[#625D58] sm:text-lg">{offline ? (ur ? 'اپنا انٹرنیٹ کنکشن چیک کریں اور دوبارہ کوشش کریں۔' : 'Check your internet connection and try again.') : unexpected ? (ur ? 'صفحہ دوبارہ کھولنے کی کوشش کریں۔' : 'We couldn’t display this page. Try again.') : (ur ? 'یہ صفحہ موجود نہیں یا اس کا پتہ تبدیل ہو گیا ہے۔' : 'The page you’re looking for doesn’t exist or may have moved.')}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        {(offline || unexpected) ? <button type="button" onClick={retry} className={action}><RefreshCw size={17} aria-hidden="true"/>{ur ? 'دوبارہ کوشش کریں' : 'Try again'}</button> : <Link to="/" className={action}><ArrowLeft size={17} className={ur ? 'rotate-180' : ''} aria-hidden="true"/>{ur ? 'ہوم پر واپس جائیں' : 'Back to home'}</Link>}
        {unexpected && <a href="/" className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#D9D5D1] px-6 py-3 text-sm font-semibold text-[#681822] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#681822]">{ur ? 'ہوم پر واپس جائیں' : 'Back to home'}</a>}
      </div>
    </div>
    <div className="mx-auto w-full max-w-[1120px] border-t border-[#D9D5D1] pt-5 text-xs text-[#625D58]">{offline ? (ur ? 'کنکشن منقطع ہے' : 'No connection') : unexpected ? (ur ? 'صفحے کی خرابی' : 'Application error') : (ur ? 'خرابی 404' : 'Error 404')}</div>
  </main>;
}

export function CitizenNotFoundPage() {
  const { pathname } = useLocation();
  return isStaff(pathname) ? <Navigate to="/" replace /> : <ErrorScreen kind="missing" />;
}

export function CitizenOfflineRoute() {
  const navigate = useNavigate();
  return <ErrorScreen kind="offline" retry={() => { if (online()) navigate('/', { replace: true }); }} />;
}

export function CitizenConnectivityBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [connected, setConnected] = useState(online);
  useEffect(() => {
    const update = () => setConnected(online());
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  const disconnected = !connected && !isStaff(pathname);
  return <>
    <div hidden={disconnected} className={disconnected ? 'hidden' : 'contents'}>{children}</div>
    {disconnected && <ErrorScreen kind="offline" retry={() => setConnected(online())} />}
  </>;
}

class RenderRecovery extends Component<{ children: ReactNode; path: string; reloadPage: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidUpdate(previous: Readonly<{ children: ReactNode; path: string; reloadPage: () => void }>) {
    if (this.state.failed && previous.path !== this.props.path) this.setState({ failed: false });
  }
  render() {
    return this.state.failed ? <ErrorScreen kind="unexpected" retry={this.props.reloadPage} /> : this.props.children;
  }
}

export function CitizenRenderBoundary({ children, reloadPage = () => window.location.reload() }: { children: ReactNode; reloadPage?: () => void }) {
  const { pathname } = useLocation();
  return isStaff(pathname) ? <>{children}</> : <RenderRecovery path={pathname} reloadPage={reloadPage}>{children}</RenderRecovery>;
}
