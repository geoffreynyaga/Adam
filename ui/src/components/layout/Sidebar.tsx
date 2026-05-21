import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { getMe } from '@/api/accounts.api';
import { useQuery } from '@tanstack/react-query';
import { CalendarGlyph } from '@/components/ui/CalendarGlyph';

function getCsrfToken(): string {
  const match = document.cookie.match(/csrftoken=([^;]+)/);
  return match ? match[1] : '';
}

function signOut() {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = '/accounts/logout/';
  const csrf = document.createElement('input');
  csrf.type = 'hidden';
  csrf.name = 'csrfmiddlewaretoken';
  csrf.value = getCsrfToken();
  form.appendChild(csrf);
  document.body.appendChild(form);
  form.submit();
}

const nav = [
  {
    to: '/ui/',
    end: true,
    label: 'War Room',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
        <rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
      </svg>
    ),
  },
  {
    to: '/ui/tasks/',
    label: 'Tasks',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="9 11 12 14 22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
    ),
  },
  {
    to: '/ui/projects/',
    label: 'Projects',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <path d="M3 11h18" />
      </svg>
    ),
  },
   {
    to: '/ui/finance/',
    label: 'Finance',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="12" y1="1" x2="12" y2="23" />
        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
      </svg>
    ),
  },


  {
    to: '/ui/calendar/',
    label: 'Calendar',
    icon: (
      <CalendarGlyph />
    ),
  },
  {
    to: '/ui/suggestions/',
    label: 'Suggestions',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
    ),
  },
  {
    to: '/ui/focus/',
    label: 'Focus',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
      </svg>
    ),
  },


  {
    to: '/ui/people/',
    label: 'People',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    to: '/ui/github/',
    label: 'GitHub',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
      </svg>
    ),
  },
  {
    to: '/ui/notes/',
    label: 'Notes',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" />
        <polyline points="10 9 9 9 8 9" />
      </svg>
    ),
  },
  {
    to: '/ui/singularity',
    label: 'Singularity',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <circle cx="12" cy="12" r="8" strokeDasharray="2 3" />
        <line x1="12" y1="2" x2="12" y2="4" />
        <line x1="12" y1="20" x2="12" y2="22" />
        <line x1="2" y1="12" x2="4" y2="12" />
        <line x1="20" y1="12" x2="22" y2="12" />
      </svg>
    ),
  },
  {
    to: '/ui/metrics/',
    label: 'Metrics',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" />
        <line x1="6" y1="20" x2="6" y2="14" />
      </svg>
    ),
  },
  {
    to: '/ui/reports/',
    label: 'Reports',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 3h18v18H3z" />
        <path d="M7 8h10" />
        <path d="M7 12h10" />
        <path d="M7 16h7" />
      </svg>
    ),
  },



  {
    to: '/ui/settings/',
    label: 'Settings',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    ),
  },
];

interface SidebarProps {
  onClose?: () => void;
}

export function Sidebar({ onClose }: SidebarProps) {
  const { data: me } = useQuery({ queryKey: ['me'], queryFn: getMe, staleTime: Infinity });

  const initial = me?.first_name?.[0]?.toUpperCase() ?? '·';

  return (
    <aside
      className="relative z-10 flex flex-col flex-shrink-0 w-56 h-full px-4 py-5 border-r border-ink/10 backdrop-blur-md"
      style={{
        background: 'linear-gradient(180deg, rgba(255,255,255,.45) 0%, rgba(255,255,255,.20) 100%)',
      }}
    >
      {/* Brand */}
      <div className="flex items-center justify-between px-2 pb-5">
        <span className="flex items-baseline gap-2.5">
          <span
            className="text-[28px] leading-none text-ink"
            style={{ fontFamily: 'Fraunces, ui-serif', fontWeight: 400, fontVariationSettings: '"opsz" 144, "SOFT" 60' }}
          >
            ADAM
          </span>
          <span
            className="brand-dot inline-block w-2 h-2 rounded-full bg-primary"
            style={{ boxShadow: '0 0 0 4px rgba(232,84,13,.18)' }}
            aria-hidden="true"
          />
        </span>
        {onClose && (
          <button
            onClick={onClose}
            className="p-1 -mr-1 transition-colors md:hidden text-mute hover:text-ink"
            aria-label="Close menu"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex flex-col flex-1 gap-px overflow-y-auto">
        {nav.map(({ to, end, label, icon }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onClose}
            className={({ isActive }) =>
              cn(
                'relative flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-[13.5px] transition-all duration-300',
                isActive
                  ? 'text-ink bg-white/[0.78] shadow-[0_1px_0_rgba(42,36,64,.06),0_8px_22px_-12px_rgba(42,36,64,.18)] before:absolute before:left-[-16px] before:top-[9px] before:bottom-[9px] before:w-[3px] before:rounded-[2px] before:bg-primary before:content-[""]'
                  : 'text-ink-2/80 hover:bg-white/[0.55] hover:text-ink'
              )
            }
            style={{ fontFamily: 'Geist, ui-sans-serif' }}
          >
            <span className="inline-flex items-center justify-center w-4 h-4 opacity-85">{icon}</span>
            {label}
          </NavLink>
        ))}
      </nav>

      {/* User + sign out */}
      <div className="flex flex-col gap-1.5 pt-3.5 mt-auto border-t border-dashed border-ink/15">
        <div className="flex items-center gap-2.5 px-2.5 py-2">
          <span
            className="flex items-center justify-center flex-shrink-0 rounded-full w-[30px] h-[30px] text-ink"
            style={{
              background: 'linear-gradient(135deg, #C8B6D8, #FBD3B5)',
              fontFamily: 'Fraunces, ui-serif',
              fontSize: 14,
              fontWeight: 500,
            }}
          >
            {initial}
          </span>
          <span className="text-[13px] text-ink truncate" style={{ fontFamily: 'Geist, ui-sans-serif' }}>
            {me?.first_name || '…'}
          </span>
        </div>
        <button
          onClick={signOut}
          className="flex items-center gap-3 px-3 py-2 text-[13px] rounded-[10px] text-ink-2/70 hover:bg-white/[0.55] hover:text-ink transition-colors"
          style={{ fontFamily: 'Geist, ui-sans-serif' }}
        >
          <span className="inline-flex items-center justify-center w-4 h-4 opacity-85">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
          </span>
          Sign out
        </button>
      </div>
    </aside>
  );
}
