// Inline SVG icons. All use currentColor and are hidden from assistive tech;
// the buttons that hold them carry the accessible name.
import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

const base: IconProps = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: false,
};

/** The wordmark: three solid links and a dashed one, the missing link. */
export function LogoMark(props: IconProps) {
  return (
    <svg {...base} viewBox="0 0 64 24" width={56} height={21} strokeWidth={3} {...props}>
      <rect x="2" y="5" width="20" height="14" rx="7" />
      <rect x="15" y="5" width="20" height="14" rx="7" />
      <rect x="28" y="5" width="20" height="14" rx="7" />
      <rect x="41" y="5" width="20" height="14" rx="7" strokeDasharray="3.2 3.2" />
    </svg>
  );
}

/** A single link between two words. */
export function LinkGlyph(props: IconProps) {
  return (
    <svg {...base} viewBox="0 0 24 12" width={18} height={9} strokeWidth={2.2} {...props}>
      <rect x="1.5" y="1.5" width="12" height="9" rx="4.5" />
      <rect x="10.5" y="1.5" width="12" height="9" rx="4.5" />
    </svg>
  );
}

export function ShuffleIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 7h3.5c2.5 0 3.9 1.3 5.2 3.6l1.6 2.8C14.6 15.7 16 17 18.5 17H21" />
      <path d="M3 17h3.5c1.6 0 2.7-.6 3.6-1.6" />
      <path d="M14.4 8.6C15.3 7.6 16.4 7 18 7h3" />
      <path d="m18 4 3 3-3 3" />
      <path d="m18 14 3 3-3 3" />
    </svg>
  );
}

export function HelpIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9.4 9.3a2.7 2.7 0 0 1 5.2.9c0 1.8-2.6 2.4-2.6 4" />
      <circle cx="12" cy="17.4" r="0.6" fill="currentColor" />
    </svg>
  );
}

export function ContrastIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 2.5a9.5 9.5 0 0 1 0 19z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function DeleteIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M8.5 5H20a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 20 19H8.5L2.5 12z" />
      <path d="m11.5 9.5 5 5M16.5 9.5l-5 5" />
    </svg>
  );
}

export function EnterIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M20 5v7a3 3 0 0 1-3 3H5" />
      <path d="m9 11-4 4 4 4" />
    </svg>
  );
}

export function BulbIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" />
    </svg>
  );
}

export function ShareIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M12 3v12" />
      <path d="m7.5 7.5 4.5-4.5 4.5 4.5" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}

export function BackIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M15 5 8 12l7 7" />
    </svg>
  );
}
