// Hiasan buah kakao (garis tipis) di pojok kanan atas panel. Murni SVG, tidak butuh file gambar.
export default function PodDeco({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 220 220" aria-hidden="true" focusable="false">
      <g fill="#ecefd2" stroke="#dfe4bb" strokeWidth="2">
        <path d="M150 12c40 6 62 44 52 92-9 44-44 84-90 98-24-34-26-86-8-128 12-30 26-52 46-62z" />
        <path d="M60 4c24 10 36 34 32 62-4 26-20 46-40 56C32 94 28 52 40 22 44 12 52 6 60 4z" fill="#eef1d9" />
      </g>
      <g fill="none" stroke="#dfe4bb" strokeWidth="2" strokeLinecap="round">
        <path d="M150 20c-22 46-26 110-34 172" />
        <path d="M168 26c-14 50-18 104-30 158" />
        <path d="M184 44c-8 44-14 86-28 128" />
      </g>
    </svg>
  );
}
