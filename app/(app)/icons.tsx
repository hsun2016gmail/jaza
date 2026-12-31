const PATHS = {
  home: "M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5",
  sell: "M3 4h2l2.4 11.5h10.8L20.5 7H6M9 20h.01M17 20h.01",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  report: "M4 20h16M7 20v-7M12 20V5M17 20v-10",
  wallet: "M4 7h15a1 1 0 011 1v11a1 1 0 01-1 1H5a1 1 0 01-1-1zM4 7l11-4v4M16 13.5h.01",
  manage: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",
  cash: "M3 6h18v12H3zM12 14.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5M6.5 12h.01M17.5 12h.01",
  card: "M3 6h18v12H3zM3 10h18M7 15h3",
  transfer: "M4 8h15l-4-4M20 16H5l4 4",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12M12 14.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5",
  menu: "M4 6h16M4 12h16M4 18h16",
  check: "M5 12.5l4.5 4.5L19 7.5",
  close: "M6 6l12 12M18 6L6 18",
  down: "M6 9l6 6 6-6",
  box: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18v2M18 18h2v2h-2z",
  clock: "M12 21a9 9 0 100-18 9 9 0 000 18M12 7v5l3.5 2",
  cup: "M5 9h12v6a5 5 0 01-5 5h-2a5 5 0 01-5-5zM17 10.5h1.5a2.5 2.5 0 010 5H17M8.5 3v3M13 3v3",
  stock: "M3 9l9-5 9 5v11H3zM7 20v-7h10v7M7 16.5h10",
  badge: "M3 5h18v14H3zM9 12a2 2 0 100-4 2 2 0 000 4M6 16a3 3 0 016 0M15 9h3M15 13h3",
  people: "M9 11a3 3 0 100-6 3 3 0 000 6M3 19a6 6 0 0112 0M16 11a3 3 0 000-6M18 14a6 6 0 013 5",
  help: "M12 21a9 9 0 100-18 9 9 0 000 18M9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.2M12 17h.01",
  spark: "M12 3l2 6.5L20.5 12 14 14.5 12 21l-2-6.5L3.5 12 10 9.5zM19 3v4M17 5h4",
  task: "M4 6l1.5 1.5L8 5M4 12.5L5.5 14 8 11.5M4 19l1.5 1.5L8 18M11.5 6.5H20M11.5 13H20M11.5 19.5H20",
  debt: "M5 3h14v18H5zM9 3v18M12.5 8h3.5M12.5 12h3.5",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-6" }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      <path d={PATHS[name]} />
    </svg>
  );
}
