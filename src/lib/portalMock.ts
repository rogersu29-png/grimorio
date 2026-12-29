// Maqueta: precios de Grimorio del 22 al 29 dic 2026; torneos y noticias consultados el 29 dic 2026.
export interface Mover { id: string; name: string; set: string; price: number; pct: number }
export const UP: Mover[] = [
  { id: "0ebb1d26-13d1-4907-95d6-8766b233fc73", name: "Flesh Duplicate", set: "Doctor Who", price: 14.25, pct: 52.4 },
  { id: "a073459e-1f00-47e0-a1b3-d30203aa35d1", name: "Convocadora de la Garra", set: "Legions", price: 9.02, pct: 49.6 },
  { id: "d06b486e-14c5-4368-b4e6-7b942f400b25", name: "Griselbrand", set: "Innistrad Remastered", price: 38.72, pct: 48.3 },
  { id: "fc6fbf54-698d-4a99-ad98-b0115df403a0", name: "Howling Mine", set: "Revised Edition", price: 8.43, pct: 44.1 }
];
export const DOWN: Mover[] = [
  { id: "x", name: "Slashing Tiger", set: "Portal Three Kingdoms", price: 5.79, pct: -43.2 },
  { id: "x", name: "Juramento de druidas", set: "Exodus", price: 21.76, pct: -32.8 },
  { id: "x", name: "Conocimiento ancestral", set: "Weatherlight", price: 5.39, pct: -22 },
  { id: "x", name: "Ira de Dios", set: "Seventh Edition", price: 6.42, pct: -21.6 }
];
export const RANDOM: Mover[] = [
  { id: "470ca3f4-29aa-4c4c-8ff2-8cdd70c69943", name: "Cañón de los muertos", set: "Core Set 2020", price: 29.98, pct: 4.2 },
  { id: "a9407b60-8921-4531-bdbe-9a82aaa38d28", name: "Señor de la Atlántida", set: "Time Spiral Timeshifted", price: 7.17, pct: 3.6 },
  { id: "c8505bc8-218f-4b56-be78-ebde535ebaa0", name: "Tutor vampírico", set: "Classic Sixth Edition", price: 43.76, pct: 0.3 },
  { id: "x", name: "Peste Propagadora", set: "Invasion", price: 6.46, pct: -4.3 }
];
export type Format = "Commander" | "Standard" | "Modern" | "Pioneer" | "Legacy" | "Pauper";
export const FORMATS: Record<Format, string> = {
  Commander: "100 cartas sin repetir, mesas de cuatro", Standard: "60 cartas, solo expansiones recientes", Modern: "60 cartas, desde 2003",
  Pioneer: "60 cartas, desde 2012", Legacy: "60 cartas de cualquier época", Pauper: "60 cartas, solo comunes"
};
export interface Event { day: string; month: string; name: string; city: string; place: string; format: Format; time?: string; big?: string }
export const EVENTS: Event[] = [
  { day: "9", month: "ene", name: "Commander Budget", city: "Barcelona", place: "Magic Barcelona", format: "Commander", time: "10:30" },
  { day: "16", month: "ene", name: "Legacy Saturday Night Magic", city: "Getxo", place: "Kizuna Hub", format: "Legacy", time: "17:00" },
  { day: "19", month: "ene", name: "Pauper", city: "Las Palmas", place: "Librería Moebius", format: "Pauper", time: "17:50" },
  { day: "26", month: "ene", name: "Modern", city: "Sevilla", place: "Empire Games", format: "Modern", time: "17:00" },
  { day: "12-14", month: "feb", name: "Regional Championship", city: "Bilbao", place: "BEC", format: "Standard", big: "Hay que clasificarse, pero hay pruebas abiertas" },
  { day: "15-17", month: "oct", name: "Magic Spotlight: Zhalfir", city: "Valencia", place: "", format: "Pioneer", big: "Abierto a todos" }
];
export const NEWS: { title: string; source: string; date: string; lang: "es" | "en"; rumor?: boolean }[] = [
  { title: "Arena Direct de Avatar: The Last Airbender en MTG Arena del 5 al 11 de enero", source: "GodCards", date: "28 dic", lang: "es" },
  { title: "Ranking All Commander Decks from 2026", source: "MTGGoldfish", date: "28 dic", lang: "en" },
  { title: "World of Warcraft podría ser una de las colecciones de Magic en 2027", source: "GodCards", date: "20 dic", lang: "es", rumor: true },
  { title: "Feldon's Candy Cane es la carta promocional navideña de 2026", source: "GodCards", date: "15 dic", lang: "es" }
];
export const NEXT = [
  { id: "89906965-c35a-444e-8f18-535e8b428dfe", name: "Nauctis: The Sunken Realm", date: "5 feb 2027", days: 38 },
  { id: "7082199e-318e-4e4e-9102-61e79af8a10c", name: "Marvel: Darkhold Destiny", date: "9 abr 2027", days: 101 }
];
