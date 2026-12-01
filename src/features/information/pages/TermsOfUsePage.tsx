import React from 'react';
import { CinematicInfoLayout } from '../components/CinematicInfoLayout';
import { termsContent } from '../content/termsContent';

export const TermsOfUsePage: React.FC = () => {
  return <CinematicInfoLayout content={termsContent} />;
};

export default TermsOfUsePage;
