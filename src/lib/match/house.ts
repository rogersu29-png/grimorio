// Mazos de la casa, inventados para Grimorio. Todas sus cartas las juega la app enteras.
import type { CardData } from "./cards.ts";

/** Copias, dibujo, nombre, coste, tipo, texto de reglas en inglés y fuerza/resistencia. */
type Row = [copies: number, key: string, name: string, cost: string, type: string, rules?: string, pt?: string];
export interface HouseCard extends CardData { art: string }
export interface HouseDeck { id: string; name: string; about: string; cards: HouseCard[] }

const deck = (id: string, name: string, about: string, rows: Row[]): HouseDeck => ({ id, name, about, cards: rows.flatMap(([copies, key, n, cost, type, rules = "", pt = ""]) => {
  const [power, toughness] = pt.split("/");
  return Array.from({ length: copies }, () => ({ key: `${id}-${key}`, art: key, name: n, mana_cost: cost, type_line: type, oracle_text: rules.replaceAll("~", n), power: power || null, toughness: toughness || null }));
}) });
const land = (copies: number, type: string, name: string, c: string): Row => [copies, type.toLowerCase(), name, "", `Basic Land — ${type}`, `({T}: Add {${c}}.)`];

export const HOUSE = {
  bosque: deck("bosque", "Senda del Bosque", "Verde. Criaturas grandes que crecen turno a turno.", [
    land(24, "Forest", "Bosque", "G"),
    [4, "brote", "Aprendiz de brotes", "{G}", "Creature — Elf Druid", "{T}: Add {G}.", "1/1"],
    [4, "tejon", "Tejón terco", "{1}{G}", "Creature — Badger", "{2}{G}: ~ gets +2/+2 until end of turn.", "2/2"],
    [4, "arana", "Tejedora del dosel", "{1}{G}", "Creature — Spider", "Reach", "1/3"],
    [4, "ciervo", "Ciervo de las nieblas", "{2}{G}", "Creature — Elk", "Vigilance\nWhen ~ enters, you gain 2 life.", "3/2"],
    [4, "oso", "Oso de las cavernas", "{2}{G}", "Creature — Bear", "", "3/3"],
    [3, "jabali", "Jabalí de roca", "{3}{G}", "Creature — Boar", "Trample", "4/3"],
    [4, "guardian", "Guardián de corteza", "{3}{G}", "Creature — Treefolk", "Reach\nWhen ~ dies, create a 1/1 green Sapling creature token.", "2/4"],
    [2, "coloso", "Coloso del claro", "{5}{G}", "Creature — Giant", "Trample", "6/6"],
    [4, "impulso", "Brote repentino", "{G}", "Instant", "Target creature gets +3/+3 until end of turn."],
    [3, "manantial", "Manantial oculto", "{2}{G}", "Sorcery", "You gain 4 life.\nDraw a card."],
  ]),
  forja: deck("forja", "Forja de Ceniza", "Rojo. Ataca pronto y quema lo que se pone delante.", [
    land(24, "Mountain", "Montaña", "R"),
    [4, "chispa", "Chispa viva", "{R}", "Creature — Elemental", "Haste", "1/1"],
    [4, "herrera", "Herrera errante", "{1}{R}", "Creature — Human Artificer", "{3}{R}, {T}: ~ deals 1 damage to any target.", "2/2"],
    [4, "mastin", "Mastín de brasas", "{1}{R}", "Creature — Dog", "Haste", "2/1"],
    [4, "duelista", "Duelista de ceniza", "{2}{R}", "Creature — Human Rogue", "First strike", "2/2"],
    [4, "ogro", "Ogro del yunque", "{2}{R}", "Creature — Ogre", "When ~ enters, it deals 1 damage to each opponent.", "3/2"],
    [3, "bandada", "Bandada incendiaria", "{3}{R}", "Creature — Bird", "Flying", "3/2"],
    [2, "martillo", "Martillo al rojo", "{1}{R}", "Artifact — Equipment", "Equipped creature gets +2/+0 and has trample.\nEquip {2}"],
    [2, "ariete", "Ariete de hierro", "{4}{R}", "Artifact Creature — Construct", "Menace", "4/4"],
    [2, "draco", "Draco de la fragua", "{4}{R}{R}", "Creature — Drake", "Flying, haste", "4/4"],
    [4, "descarga", "Descarga", "{R}", "Instant", "~ deals 3 damage to any target."],
    [3, "colada", "Colada", "{2}{R}", "Sorcery", "~ deals 4 damage to target creature."],
  ]),
  marea: deck("marea", "Marea de Tinta", "Azul. Vuela, roba cartas y anula lo que intenta el rival.", [
    land(24, "Island", "Isla", "U"),
    [4, "pez", "Pez linterna", "{U}", "Creature — Fish", "Flash", "1/2"],
    [4, "gaviota", "Gaviota mensajera", "{1}{U}", "Creature — Bird", "Flying", "2/1"],
    [4, "escriba", "Escriba de mareas", "{2}{U}", "Creature — Human Wizard", "When ~ enters, draw a card.", "1/3"],
    [4, "tortuga", "Tortuga de los archivos", "{2}{U}", "Creature — Turtle", "Vigilance", "2/4"],
    [4, "manta", "Manta celeste", "{3}{U}", "Creature — Fish", "Flying\nWhenever ~ deals combat damage to a player, draw a card.", "2/3"],
    [3, "leviatan", "Leviatán de tinta", "{5}{U}", "Creature — Leviathan", "Hexproof", "6/6"],
    [4, "anular", "Tachar", "{1}{U}{U}", "Instant", "Counter target spell."],
    [3, "ola", "Ola de regreso", "{1}{U}", "Instant", "Return target creature to its owner's hand."],
    [3, "estudio", "Noche de estudio", "{2}{U}", "Sorcery", "Draw two cards."],
    [3, "alas", "Alas de papel", "{1}{U}", "Enchantment — Aura", "Enchant creature\nEnchanted creature gets +1/+1 and has flying."],
  ]),
} satisfies Record<string, HouseDeck>;
export type HouseId = keyof typeof HOUSE;
