import type { SVGProps } from "react";

/** SIE's custom mark: a continuous S-ribbon held inside an open knowledge lattice. */
export default function BrandMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label="SIE"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <defs>
        <linearGradient id="sie-gold" x1="11" y1="8" x2="52" y2="57" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F5D99A" />
          <stop offset=".48" stopColor="#C69A50" />
          <stop offset="1" stopColor="#8B622E" />
        </linearGradient>
        <linearGradient id="sie-wine" x1="15" y1="9" x2="50" y2="54" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8F3449" />
          <stop offset="1" stopColor="#421722" />
        </linearGradient>
        <filter id="sie-glow" x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="1.45" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      <path
        d="M32 4.8 53.2 16.7v25.8L32 59.2 10.8 42.5V16.7L32 4.8Z"
        stroke="url(#sie-gold)"
        strokeWidth="1.45"
        strokeLinejoin="round"
        opacity=".92"
      />
      <path
        d="M16.5 17.2h15.7c6 0 10.1 3.55 10.1 8.25s-4.1 8.3-10.1 8.3h-1.9c-6.1 0-10.3 3.55-10.3 8.25s4.2 8.3 10.3 8.3h17.2"
        stroke="#150F10"
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16.5 17.2h15.7c6 0 10.1 3.55 10.1 8.25s-4.1 8.3-10.1 8.3h-1.9c-6.1 0-10.3 3.55-10.3 8.25s4.2 8.3 10.3 8.3h17.2"
        stroke="url(#sie-gold)"
        strokeWidth="5.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#sie-glow)"
      />
      <path
        d="M27.4 33.7h4.7c4.3 0 7.2-2.1 8.8-5.2"
        stroke="url(#sie-wine)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path d="M32 6.6v8.3" stroke="url(#sie-gold)" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="32" cy="6.8" r="3.5" fill="#211518" stroke="url(#sie-gold)" strokeWidth="1.7" />
      <circle cx="32" cy="6.8" r="1.35" fill="#8F3449" />
      <path d="M11.4 18.1 17.3 21.5M52.6 42.8l-6-3.3" stroke="url(#sie-gold)" strokeWidth="1.5" strokeLinecap="round" opacity=".9" />
      <circle cx="11.2" cy="17.9" r="2.45" fill="#2A171D" stroke="url(#sie-gold)" strokeWidth="1.4" />
      <circle cx="52.8" cy="42.8" r="2.45" fill="#2A171D" stroke="url(#sie-gold)" strokeWidth="1.4" />
      <path d="m32 55.8 2.4-3.4-2.4-3.4-2.4 3.4 2.4 3.4Z" fill="url(#sie-wine)" stroke="url(#sie-gold)" strokeWidth=".8" />
    </svg>
  );
}
