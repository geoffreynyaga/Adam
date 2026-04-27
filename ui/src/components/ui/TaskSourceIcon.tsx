import { ReactElement } from 'react';
import { TaskSource } from '@/types';

// ─── Per-service config ───────────────────────────────────────────────────────
// Brand color backgrounds, white icons inside.
// Inspired by Raycast/Spark — icon is the identity signal, card stays white.

interface SourceConfig {
  bg: string;
  label: string;
  icon: (size: number) => ReactElement;
}

const CONFIGS: Record<TaskSource, SourceConfig> = {
  github: {
    bg: '#24292E',
    label: 'GitHub',
    icon: (s) => (
      // Official GitHub Invertocat mark — viewBox 0 0 16 16
      <svg width={s} height={s} viewBox="0 0 16 16" fill="white" aria-hidden="true">
        <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
      </svg>
    ),
  },

  gmail: {
    bg: '#EA4335',
    label: 'Gmail',
    icon: (s) => (
      // Envelope outline + M-peak fold — Gmail's unmistakable silhouette
      <svg width={s} height={s} viewBox="0 0 16 16" fill="none" stroke="white" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="1" y="3.5" width="14" height="10" rx="1.2" />
        <polyline points="1,4.5 5,8.5 8,11 11,8.5 15,4.5" />
      </svg>
    ),
  },

  meet: {
    bg: '#1A73E8',
    label: 'Google Meet',
    icon: (s) => (
      // Video camera — rect body + chevron lens shape
      <svg width={s} height={s} viewBox="0 0 16 16" fill="none" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="1" y="4.5" width="9.5" height="7" rx="1.2" />
        <polyline points="10.5,7 15,4.5 15,11.5 10.5,9" />
      </svg>
    ),
  },

  mattermost: {
    bg: '#0072C6',
    label: 'Mattermost',
    icon: (s) => (
      // Speech bubble with three dots — messaging identity
      <svg width={s} height={s} viewBox="0 0 16 16" fill="none" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 2.5h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H5.5L2 14V3.5a1 1 0 0 1 1-1z" />
        <circle cx="5.5" cy="7" r="0.75" fill="white" stroke="none" />
        <circle cx="8" cy="7" r="0.75" fill="white" stroke="none" />
        <circle cx="10.5" cy="7" r="0.75" fill="white" stroke="none" />
      </svg>
    ),
  },

  calendar: {
    bg: '#4285F4',
    label: 'Calendar',
    icon: (s) => (
      // Calendar grid — month/event icon
      <svg width={s} height={s} viewBox="0 0 16 16" fill="none" stroke="white" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="1.5" y="2.5" width="13" height="12" rx="1.2" />
        <line x1="1.5" y1="6.5" x2="14.5" y2="6.5" />
        <line x1="5" y1="1.5" x2="5" y2="4" />
        <line x1="11" y1="1.5" x2="11" y2="4" />
        <rect x="4" y="9" width="2" height="2" rx="0.3" fill="white" stroke="none" />
        <rect x="7" y="9" width="2" height="2" rx="0.3" fill="white" stroke="none" />
        <rect x="10" y="9" width="2" height="2" rx="0.3" fill="white" stroke="none" />
      </svg>
    ),
  },

  manual: {
    bg: '#9CA3AF',
    label: 'Manual',
    icon: (s) => (
      // Pencil — manually entered task
      <svg width={s} height={s} viewBox="0 0 16 16" fill="none" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M11 2l3 3L5 14H2v-3L11 2z" />
        <line x1="9" y1="4" x2="12" y2="7" />
      </svg>
    ),
  },

  ai_meeting_extract: {
    bg: '#7C3AED',
    label: 'AI Meeting Extract',
    icon: (s) => (
      // Sparkle — AI-generated from meeting notes
      <svg width={s} height={s} viewBox="0 0 16 16" fill="white" aria-hidden="true">
        <path d="M8 1l1.5 4.5L14 7l-4.5 1.5L8 13l-1.5-4.5L2 7l4.5-1.5z" />
      </svg>
    ),
  },
};

// ─── Component ────────────────────────────────────────────────────────────────

interface TaskSourceIconProps {
  source?: TaskSource;
  size?: number;
}

export function TaskSourceIcon({ source = 'manual', size = 24 }: TaskSourceIconProps) {
  const config = CONFIGS[source];
  const iconInnerSize = Math.round(size * 0.58); // icon fills ~58% of chip
  const radius = Math.round(size * 0.28);        // rounded-lg feel, scales with size

  return (
    <div
      title={config.label}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: config.bg,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {config.icon(iconInnerSize)}
    </div>
  );
}
