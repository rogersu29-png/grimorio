import { IconAjustes, IconArchivo, IconForja, IconOraculo, IconSantuario, IconTesoro } from "../components/ui";

export type NavRoute = "home" | "expansions" | "collection" | "search" | "prices" | "system";

/** Nombre propio de cada sala y qué se hace en ella. El nombre nunca aparece sin una descripción a mano. */
export const ROOMS: Record<NavRoute, { href: string; name: string; short: string; what: string; intro: string; Icon: React.FC<{ size?: number }> }> = {
  home: { href: "#/inicio", name: "El Santuario", short: "Santuario", what: "Inicio", intro: "Por dónde ibas y qué hay nuevo.", Icon: IconSantuario },
  expansions: { href: "#/expansiones", name: "El Archivo", short: "Archivo", what: "Todas las expansiones", intro: "Todas las expansiones y sus cartas.", Icon: IconArchivo },
  collection: { href: "#/coleccion", name: "El Tesoro", short: "Tesoro", what: "Tu colección", intro: "Las cartas que tienes.", Icon: IconTesoro },
  search: { href: "#/buscar", name: "El Oráculo", short: "Oráculo", what: "Buscar cartas", intro: "Busca cualquier carta por su nombre, en español o en inglés.", Icon: IconOraculo },
  prices: { href: "#/valoracion", name: "La Forja", short: "Forja", what: "Valor y análisis", intro: "Cuánto vale tu colección y de qué está hecha.", Icon: IconForja },
  system: { href: "#/ajustes", name: "Ajustes", short: "Ajustes", what: "Idioma, aspecto y cuenta", intro: "Idioma, aspecto, instalación y cuenta.", Icon: IconAjustes }
};
