// Los niveles de mesa: diez propios, por cómo juega el mazo, y los cinco oficiales de Commander. Cada oficial son dos de los nuestros.
export const LEVELS = ["Temático", "De paseo", "De tienda", "De tienda afinado", "Mejorado", "Fuerte", "Muy fuerte", "Alta potencia", "Casi de torneo", "De torneo"];
export const OFFICIAL = ["Exhibition", "Battlecruiser", "Clash", "High-Power", "Unlimited"];
export const RULES = "https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-december-14-2026";
export const levelOptions = [{ code: "", label: "El que salga" }, ...LEVELS.map((name, i) => ({ code: String(i + 1), label: `${i + 1}. ${name}` }))];
