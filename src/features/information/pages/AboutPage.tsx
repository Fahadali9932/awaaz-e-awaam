import React from 'react';
import { CinematicInfoLayout } from '../components/CinematicInfoLayout';
import { aboutContent } from '../content/aboutContent';

export const AboutPage: React.FC = () => {
  return <CinematicInfoLayout content={aboutContent} />;
};

export default AboutPage;
