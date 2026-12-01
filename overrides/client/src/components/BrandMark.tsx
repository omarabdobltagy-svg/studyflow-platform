import type { SVGProps } from "react";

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
      <rect x="5" y="5" width="54" height="54" rx="14" fill="#111214" stroke="#D9B66E" strokeWidth="1.6" />
      <path d="M13 17.5H51" stroke="#D9B66E" strokeOpacity=".42" strokeWidth="1" />
      <text
        x="32"
        y="40"
        fill="#F0D99B"
        fontFamily="Arial, Helvetica, sans-serif"
        fontSize="19"
        fontWeight="800"
        letterSpacing="-1.2"
        textAnchor="middle"
      >SIE</text>
      <circle cx="49.5" cy="14.5" r="2" fill="#F0D99B" />
    </svg>
  );
}
