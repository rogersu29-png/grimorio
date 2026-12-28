interface IconProps {
  size?: number;
  className?: string;
}

const baseProps = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className,
  "aria-hidden": true as const
});

export function IconHome({ size = 18, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M3 10.5L12 3l9 7.5" />
      <path d="M5 9.5V20h14V9.5" />
      <path d="M9.5 20v-6h5v6" />
    </svg>
  );
}

export function IconCollection({ size = 18, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="4" y="4" width="7" height="9" rx="1.5" />
      <rect x="13" y="4" width="7" height="9" rx="1.5" />
      <rect x="4" y="15" width="16" height="5" rx="1.5" />
    </svg>
  );
}

export function IconAlbums({ size = 18, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M5 4h13a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z" />
      <path d="M8 4v16" />
      <path d="M4 9h2M4 15h2" />
    </svg>
  );
}

export function IconExpansions({ size = 18, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M12 3l7.5 4.3v9.4L12 21l-7.5-4.3V7.3L12 3Z" />
      <path d="M12 8l4 4-4 4-4-4 4-4Z" />
    </svg>
  );
}

export function IconScanner({ size = 18, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8" />
      <path d="M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8" />
      <path d="M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16" />
      <path d="M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" />
      <rect x="8.5" y="7" width="7" height="10" rx="1" />
    </svg>
  );
}

export function IconMarket({ size = 18, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4 18h16" />
      <path d="M5 14l4-4 3.5 3L19 7" />
      <path d="M15.5 7H19v3.5" />
    </svg>
  );
}

export function IconSystem({ size = 18, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.6 1.6 0 0 0 .32 1.76l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.6 1.6 0 0 0-1.76-.32 1.6 1.6 0 0 0-1 1.46V21a2 2 0 1 1-4 0v-.09a1.6 1.6 0 0 0-1-1.46 1.6 1.6 0 0 0-1.76.32l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.6 1.6 0 0 0 .32-1.76 1.6 1.6 0 0 0-1.46-1H3a2 2 0 1 1 0-4h.09a1.6 1.6 0 0 0 1.46-1 1.6 1.6 0 0 0-.32-1.76l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.6 1.6 0 0 0 1.76.32H9a1.6 1.6 0 0 0 1-1.46V3a2 2 0 1 1 4 0v.09a1.6 1.6 0 0 0 1 1.46 1.6 1.6 0 0 0 1.76-.32l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.6 1.6 0 0 0-.32 1.76V9c0 .66.39 1.25 1 1.46H21a2 2 0 1 1 0 4h-.09a1.6 1.6 0 0 0-1.51 1Z" />
    </svg>
  );
}

export function IconSearch({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </svg>
  );
}

export function IconGrid({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="4" y="4" width="6" height="6" rx="1" />
      <rect x="14" y="4" width="6" height="6" rx="1" />
      <rect x="4" y="14" width="6" height="6" rx="1" />
      <rect x="14" y="14" width="6" height="6" rx="1" />
    </svg>
  );
}

export function IconList({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
    </svg>
  );
}

export function IconFilter({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M3 5h18l-7 8v5l-4 2v-7L3 5Z" />
    </svg>
  );
}

export function IconPlus({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function IconMinus({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M5 12h14" />
    </svg>
  );
}

export function IconClose({ size = 18, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

export function IconRefresh({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M20 11a8 8 0 1 0 2.3 5.7" />
      <path d="M20 4v7h-7" />
    </svg>
  );
}

export function IconMenu({ size = 20, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

export function IconChevronLeft({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}

export function IconChevronRight({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

export function IconLock({ size = 14, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

export function IconCheck({ size = 14, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

export function IconExternal({ size = 14, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M14 5h5v5" />
      <path d="M10 14L19 5" />
      <path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" />
    </svg>
  );
}

export function IconTrash({ size = 14, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4 7h16" />
      <path d="M10 11v6M14 11v6" />
      <path d="M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12" />
      <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

export function IconCamera({ size = 16, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" />
      <circle cx="12" cy="12.5" r="3.2" />
    </svg>
  );
}

export function IconUpload({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M12 15V4" />
      <path d="M7.5 8.5L12 4l4.5 4.5" />
      <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
    </svg>
  );
}

export function IconFlash({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8Z" />
    </svg>
  );
}

// Iconos propios de cada sala: trazo recto y una sola chispa, la del emblema.
const BrandIcon = (line: string, spark: string) => ({ size = 20, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" className={`room ${className ?? ""}`} aria-hidden="true">
    <path d={line} fill="none" stroke="currentColor" strokeWidth={1.7} strokeMiterlimit={8} /><path className="spark" d={spark} />
  </svg>
);
export const IconSantuario = BrandIcon("M4 21V10.5L12 3.5l8 7V21", "M12 10.6Q12.58 13.62 15.6 14.2Q12.58 14.78 12 17.8Q11.42 14.78 8.4 14.2Q11.42 13.62 12 10.6Z");
export const IconArchivo = BrandIcon("M3.5 4h5v16.5h-5zM8.5 4h5v16.5h-5zM14.6 5.6l3.9-1.1 3 15-3.9 1.1zM3.5 16.5h10", "M11 7.5Q11.32 9.18 13 9.5Q11.32 9.82 11 11.5Q10.68 9.82 9 9.5Q10.68 9.18 11 7.5Z");
export const IconOraculo = BrandIcon("M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM15.2 15.2L21 21", "M10.5 7.1Q11.04 9.96 13.9 10.5Q11.04 11.04 10.5 13.9Q9.96 11.04 7.1 10.5Q9.96 9.96 10.5 7.1Z");
export const IconTesoro = BrandIcon("M3.5 7h11.5v14h-11.5zM7.5 7V3.5h13v14H15", "M9.25 10.6Q9.79 13.46 12.65 14Q9.79 14.54 9.25 17.4Q8.71 14.54 5.85 14Q8.71 13.46 9.25 10.6Z");
export const IconForja = BrandIcon("M3 20.5h18M6.5 20.5V15M12 20.5V11M17.5 20.5v-6.5", "M17.5 3Q18.14 6.36 21.5 7Q18.14 7.64 17.5 11Q16.86 7.64 13.5 7Q16.86 6.36 17.5 3Z");
export const IconLaboratorio = BrandIcon("M8.5 3.5h7M10 3.5V9.5L4.5 20.5h15L14 9.5V3.5", "M12 13Q12.48 15.52 15 16Q12.48 16.48 12 19Q11.52 16.48 9 16Q11.52 15.52 12 13Z");
export const IconArchivista = BrandIcon("M12 21C9.5 19.2 6.5 18.6 3 18.6V8.4C6.5 8.4 9.5 9 12 11C14.5 9 17.5 8.4 21 8.4V18.6C17.5 18.6 14.5 19.2 12 21ZM12 11V21", "M12 1.2Q12.54 4.06 15.4 4.6Q12.54 5.14 12 8Q11.46 5.14 8.6 4.6Q11.46 4.06 12 1.2Z");
export const IconAjustes = BrandIcon("M3.5 8h3.200M12.300 8H20.500M3.5 16h8.200M17.300 16h3.200", "M9.5 4.8Q10.01 7.49 12.7 8Q10.01 8.51 9.5 11.2Q8.99 8.51 6.3 8Q8.99 7.49 9.5 4.8ZM14.5 12.8Q15.01 15.49 17.7 16Q15.01 16.51 14.5 19.2Q13.99 16.51 11.3 16Q13.99 15.49 14.5 12.8Z");
