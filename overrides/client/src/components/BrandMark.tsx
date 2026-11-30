import type { SVGProps } from "react";
export default function BrandMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 64 64" fill="none" role="img" aria-label="SIS" xmlns="http://www.w3.org/2000/svg" {...props}>
      <defs>
        <linearGradient id="sis-core" x1="13" y1="8" x2="52" y2="57" gradientUnits="userSpaceOnUse"><stop stopColor="#F6DFA2" /><stop offset=".48" stopColor="#D2AA60" /><stop offset="1" stopColor="#8E79DE" /></linearGradient>
        <linearGradient id="sis-flow" x1="8" y1="32" x2="56" y2="32" gradientUnits="userSpaceOnUse"><stop stopColor="#66D7BF" /><stop offset=".52" stopColor="#F0C978" /><stop offset="1" stopColor="#A99BFA" /></linearGradient>
        <filter id="sis-glow" x="-45%" y="-45%" width="190%" height="190%"><feGaussianBlur stdDeviation="2.1" result="blur" /><feComposite in="SourceGraphic" in2="blur" operator="over" /></filter>
      </defs>
      <circle cx="32" cy="32" r="25.5" stroke="url(#sis-core)" strokeWidth="1.35" opacity=".7" />
      <circle cx="32" cy="32" r="18.7" stroke="#9C91D9" strokeWidth="1" strokeDasharray="2.2 4.4" opacity=".72" />
      <path d="M10.5 32h9.8l5.3-8.4 8.7 16.8 6.2-10.1h13" stroke="url(#sis-flow)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" filter="url(#sis-glow)" />
      <circle cx="32" cy="32" r="6.8" fill="#151526" stroke="url(#sis-core)" strokeWidth="2.2" /><circle cx="32" cy="32" r="2.2" fill="#F4D78E" />
      <circle cx="10.5" cy="32" r="3.4" fill="#182B2B" stroke="#69D7BD" strokeWidth="1.8" /><circle cx="53.5" cy="30.3" r="3.4" fill="#221F37" stroke="#A99BFA" strokeWidth="1.8" />
      <circle cx="24" cy="12.6" r="2.7" fill="#27213D" stroke="#D6B66E" strokeWidth="1.5" /><circle cx="44" cy="51.7" r="2.7" fill="#1D3431" stroke="#69D7BD" strokeWidth="1.5" />
    </svg>
  );
}
