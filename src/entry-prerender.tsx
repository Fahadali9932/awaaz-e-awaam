import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter, Routes, Route } from 'react-router-dom';
import { LanguageProvider } from './context/LanguageContext';
import { AppLayout } from './components/layout/AppLayout';
import { LandingPage } from './features/landing/LandingPage';

// Deliberately excludes auth providers, Supabase, classifier, staff and account data.
export function renderPublicHomepage(): string {
  return renderToStaticMarkup(
    <div data-home-snapshot="true">
      <StaticRouter location="/">
        <LanguageProvider>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/" element={<LandingPage />} />
            </Route>
          </Routes>
        </LanguageProvider>
      </StaticRouter>
    </div>,
  );
}
