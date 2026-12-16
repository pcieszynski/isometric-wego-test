import React from 'react';
import { SkillCode, Stance } from '../sim/types';

export const StanceIcon: React.FC<{ stance: Stance; className?: string }> = ({
  stance,
  className = 'w-5 h-5',
}) => {
  if (stance === 'ADVANCE') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
        <path d="M12 3v18M3 12h18" strokeLinecap="round" />
        <path d="M12 3l-3 3m3-3l3 3M12 21l-3-3m3 3l3-3M3 12l3-3m-3 3l3 3M21 12l-3-3m3 3l-3 3" strokeLinecap="round" />
      </svg>
    );
  }
  if (stance === 'SPRINT') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
        <path d="M5 12h13m0 0l-5-5m5 5l-5 5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M3 8h6M3 16h5" strokeLinecap="round" opacity="0.65" />
      </svg>
    );
  }
  if (stance === 'OVERWATCH') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
        <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
      <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3Z" strokeLinejoin="round" />
      <path d="M12 3v18" opacity="0.45" />
    </svg>
  );
};

export const SkillIcon: React.FC<{ skillCode: SkillCode; className?: string }> = ({
  skillCode,
  className = 'w-5 h-5',
}) => {
  if (skillCode === 'BLADE_CLEAVE') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
        <path d="M5 18c5 1 11-2 13-8 1-3 0-6-2-7 1 3 0 7-3 9-3 3-6 4-8 6Z" fill="currentColor" fillOpacity="0.25" />
        <path d="M16 5l3 3M9 12l7-7" strokeLinecap="round" />
      </svg>
    );
  }
  if (skillCode === 'FRAG_GRENADE') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
        <circle cx="12" cy="14" r="6" />
        <path d="M10 8V5h4v3M14 5l3-2" strokeLinecap="round" />
        <path d="M9 14h6M12 11v6" opacity="0.6" />
      </svg>
    );
  }
  if (skillCode === 'MED_STIM') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={className}>
        <rect x="4" y="4" width="16" height="16" rx="3" />
        <path d="M12 8v8M8 12h8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" strokeLinecap="round" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
    </svg>
  );
};
