import React from 'react';
import { CinematicInfoLayout } from '../components/CinematicInfoLayout';
import { contactContent } from '../content/contactContent';

export const ContactPage: React.FC = () => {
  return <CinematicInfoLayout content={contactContent} />;
};

export default ContactPage;
