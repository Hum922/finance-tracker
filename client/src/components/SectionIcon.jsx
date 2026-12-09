const paths = {
  income: <><path d="m3 16 6-6 4 4 8-8" /><path d="M15 6h6v6" /><path d="M4 21h16" /></>,
  expenses: <><path d="M5 3h14v18l-3-2-4 2-4-2-3 2z" /><path d="M8 8h8M8 12h8M8 16h4" /></>,
  investments: <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 6-7" /><path d="M15 6h5v5" /></>,
  savings: <><path d="M5 9.5A4.5 4.5 0 0 1 9.5 5h4A5.5 5.5 0 0 1 19 10.5V18h-3v-2H8v2H5v-4.5a4 4 0 0 1 0-4Z" /><path d="M19 10h1a2 2 0 0 1 0 4h-1" /><circle cx="15" cy="9" r=".7" fill="currentColor" stroke="none" /><path d="M9 5V3" /></>,
};

export default function SectionIcon({ name, size = 20 }) {
  return (
    <svg className="section-icon" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}
