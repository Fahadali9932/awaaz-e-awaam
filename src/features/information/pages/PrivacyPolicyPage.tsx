import React from 'react';
import { CinematicInfoLayout } from '../components/CinematicInfoLayout';
import { privacyContent } from '../content/privacyContent';

export const PrivacyPolicyPage: React.FC = () => {
  return <CinematicInfoLayout content={privacyContent} />;
};

export default PrivacyPolicyPage;
