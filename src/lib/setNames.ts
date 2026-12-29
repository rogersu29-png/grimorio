import type { MtgSet } from "./api";

/**
 * Nombre en español de cada expansión. Scryfall solo los da en inglés.
 * De dónde salen: la web española de Wizards y, para las antiguas, los nombres de Cardmarket que recoge MTGJSON (licencia MIT).
 * Las que no están aquí ni siguen una de las reglas de abajo se venden en España con su nombre en inglés, y así se quedan.
 */
const NAMES: Record<string, string> = Object.fromEntries(`
lea:Edición limitada Alfa|leb:Edición limitada Beta|2ed:Edición ilimitada|3ed:Edición revisada|fbb:Edición revisada, borde negro|sum:Summer Magic|4ed:Cuarta Edición|4bb:Cuarta Edición, borde negro|5ed:Quinta Edición|6ed:Sexta Edición|7ed:Séptima Edición|8ed:Octava Edición|9ed:Novena Edición|10e:Décima Edición
ced:Edición para coleccionistas|cei:Edición internacional para coleccionistas|bchr:Chronicles, borde negro|30a:Edición del 30.º aniversario|ori:Magic Orígenes|m19:Colección básica 2019|m20:Colección básica 2020|m21:Colección básica 2021|fdn:Cimientos|j25:Cimientos Jumpstart
hml:Tierras natales|ice:Era glacial|all:Alianzas|csp:Ola de frío|cst:Mazos temáticos de Ola de frío|mir:Espejismo|vis:Visiones|wth:El Vientoligero|tmp:Tempestad|sth:Fortaleza|exo:Éxodo|p02:Portal Segunda Edad|ptk:Portal Tres Reinos
usg:La Saga de Urza|ulg:El Legado de Urza|uds:El Destino de Urza|mmq:Máscaras de Mercadia|nem:Némesis|pcy:Profecía|inv:Invasión|pls:Transmigración|apc:Apocalipsis|ody:Odisea|tor:Tormento|jud:Juicio|ons:Embestida|lgn:Legiones|scg:Azote
dst:Acero oscuro|5dn:Quinto Amanecer|chk:Campeones de Kamigawa|bok:Traidores de Kamigawa|sok:Salvadores de Kamigawa|rav:Rávnica: Ciudad de Gremios|gpt:El Pacto entre Gremios|dis:Discordia|tsp:Espiral del Tiempo|tsb:Espiral del Tiempo: Timeshifted|plc:Caos planar|fut:Visión del Futuro
mor:Alborada|shm:Páramo Sombrío|eve:Crepúsculo|ala:Fragmentos de Alara|arb:Alara renacida|wwk:Despertar del Mundo|roe:Levantamiento de los Eldrazi|som:Cicatrices de Mirrodin|mbs:Mirrodin sitiado|nph:Nueva Pirexia|dka:Ascenso siniestro|avr:Avacyn restituida
rtr:Regreso a Rávnica|gtc:Intrusión|dgm:El laberinto del dragón|bng:Nacidos de los dioses|jou:Travesía hacia Nyx|ktk:Khans de Tarkir|frf:Destino reescrito|dtk:Dragones de Tarkir|bfz:La batalla por Zendikar|ogw:El Juramento de los Guardianes|soi:Sombras sobre Innistrad|emn:Luna de horrores
aer:La revuelta del éter|hou:La Hora de la Devastación|rix:Rivales de Ixalan|e02:Exploradores de Ixalan|grn:Gremios de Rávnica|gk1:Kits de gremio de Gremios de Rávnica|rna:La lealtad de Rávnica|gk2:Kits de gremio de La lealtad de Rávnica|war:La Guerra de la Chispa
eld:El trono de Eldraine|thb:Theros: Más allá de la muerte|iko:Ikoria: Mundo de behemoths|znr:El resurgir de Zendikar|stx:Strixhaven: Academia de Magos|sta:Archivo místico de Strixhaven|afr:Aventuras en Forgotten Realms|mid:Innistrad: Cacería de medianoche|vow:Innistrad: Compromiso escarlata|dbl:Innistrad: Doble sesión
neo:Kamigawa: Dinastía de neón|snc:Calles de Nueva Capenna|dmu:Dominaria unida|bro:La Guerra de los Hermanos|brr:Artefactos retro de La Guerra de los Hermanos|one:Pirexia: Todos serán uno|mom:Marcha de las máquinas|mat:Marcha de las máquinas: Las secuelas|mul:Leyendas del Multiverso
ltr:El Señor de los Anillos: Relatos de la Tierra Media|woe:Las tierras salvajes de Eldraine|wot:Las tierras salvajes de Eldraine: Cuentos encantadores|lci:Las cavernas perdidas de Ixalan|rex:Colección de Jurassic World|mkm:Asesinatos en la mansión Karlov|clu:Rávnica: Edición Cluedo
otj:Forajidos de Cruce de Truenos|otp:Últimas noticias|big:El gran botín|dsk:Duskmourn: La casa de los horrores|tdm:Tarkir: Tormenta dracónica|eoe:El Confín de la Eternidad|eos:El Confín de la Eternidad: Vistas estelares|fca:Final Fantasy: A través de los tiempos|tla:Avatar: La leyenda de Aang
ecl:Lorwyn eclipsado|sos:Secretos de Strixhaven|soa:Archivo místico de Secretos de Strixhaven|pza:Teenage Mutant Ninja Turtles: Material original|hob:El Hobbit|fra:Realidad fracturada|nau:Nauctis: El reino sumergido|mdd:Marvel: Destino del Darkhold
mh1:Horizontes de Modern|h1r:Horizontes de Modern: Marco retro|mh2:Horizontes de Modern 2|h2r:Horizontes de Modern 2: Marco retro|mh3:Horizontes de Modern 3|dmr:Dominaria remasterizada|rvr:Rávnica remasterizada|inr:Innistrad remasterizada|tsr:Espiral del Tiempo remasterizada
cns:Conspiración|cn2:Conspiración: Toma la corona|cmr:Leyendas de Commander|clb:Leyendas de Commander: Batalla por Puerta de Baldur|scd:Mazos iniciales de Commander|cma:Antología de Commander|cm2:Antología de Commander, volumen II|cc1:Colección de Commander: Verde|cc2:Colección de Commander: Negro
plst:La Lista|ulst:La Lista, edición foil de Unfinity|spg:Invitados especiales|slx:Más acá del Multiverso|med:Edición mítica|puma:Cartas de caja de Ultimate Masters|exp:Expediciones de Zendikar|zne:Expediciones de El resurgir de Zendikar|mps:Inventos de Kaladesh|mp2:Invocaciones de Amonkhet
w16:Mazo de bienvenida 2016|w17:Mazo de bienvenida 2017|g17:Lote de regalo 2017|g18:Lote de regalo M19|itp:Juego de introducción para dos jugadores|mgb:Caja de regalo Multiverse|sunf:Pegatinas de Unfinity|hho:Felices fiestas|cmb1:Mystery Booster: Cartas de prueba 2019|cmb2:Mystery Booster: Cartas de prueba 2021
opca:Planos de la Antología de Planechase|pca:Antología de Planechase|opc2:Planos de Planechase 2012|ohop:Planos de Planechase|oarc:Cartas de villano de Archenemy|oe01:Cartas de villano de Archenemy: Nicol Bolas|pvan:Vanguard
pmei:Promos de prensa y colaboraciones|pgpx:Promos de Grand Prix|pwor:Promos del Campeonato Mundial|pwcs:Promos del Campeonato de Planeswalkers|sch:Campeonatos de tienda|gdy:Promos de Game Day|pnat:Promos de nacionales|p15a:Cartas del 15.º aniversario|pcel:Cartas conmemorativas|palp:Tierras de Asia y el Pacífico|pelp:Tierras europeas|psvc:Promos de vacaciones de verano 2022
p30a:Promos de juego del 30.º aniversario|p30h:Promos de la historia de Magic, 30.º aniversario|p30m:Otras promos del 30.º aniversario|p30t:Celebración del 30.º aniversario en Tokio|slp:Promos de Secret Lair|phpr:Promos de libros de HarperPrism|pidw:Cartas de los cómics de IDW|lmar:Cartas de Marvel Legends|ugin:El destino de Ugin
ovnt:Campeonato de Vintage|olgc:Campeonato de Legacy|olep:Premios de liga, gran formato|o90p:Promos de los 90, gran formato|ptc:Colección del Pro Tour|pmic:Promos de MicroProse|tdag:Derrota a un dios|tbth:Combate a la horda|tfth:Enfréntate a la hidra|phel:Abre el Helvault
`.trim().split(/[|\n]/).map((x) => [x.slice(0, x.indexOf(":")), x.slice(x.indexOf(":") + 1)]));

const YEARS: Record<string, string> = { Dog: "Perro", Pig: "Cerdo", Rat: "Rata", Ox: "Buey", Tiger: "Tigre", Rabbit: "Conejo", Dragon: "Dragón", Snake: "Serpiente", Horse: "Caballo", Goat: "Cabra", Monkey: "Mono", Rooster: "Gallo" };

/** Las que acompañan a otra: fichas, promos, Commander… «x» es el nombre español de la principal o, si no la hay, lo que queda del inglés. */
const RULES: [RegExp, (x: string, m: RegExpMatchArray) => string][] = [
  [/^Year of the (\w+) (\d+)$/, (_, m) => `Año ${m[1] === "Rat" || m[1] === "Snake" || m[1] === "Goat" ? "de la" : "del"} ${YEARS[m[1]] ?? m[1]} ${m[2]}`],
  [/^Judge Gift Cards (\d+)$/, (_, m) => `Cartas de regalo para jueces ${m[1]}`],
  [/^Magic Player Rewards (\d+)$/, (_, m) => `Recompensas para jugadores ${m[1]}`],
  [/^Arena League (\d+)$/, (_, m) => `Liga Arena ${m[1]}`],
  [/^League Tokens (\d+)$/, (_, m) => `Fichas de liga ${m[1]}`],
  [/^World Championship Decks (\d+)$/, (_, m) => `Mazos del Campeonato Mundial ${m[1]}`],
  [/^Regional Championship Qualifiers (\d+)$/, (_, m) => `Clasificatorios regionales ${m[1]}`],
  [/^(\d+) Heroes of the Realm$/, (_, m) => `Heroes of the Realm ${m[1]}`],
  [/ Southeast Asia Tokens$/, (x) => `Fichas del sudeste asiático de ${x}`],
  [/ (?:Japanese|Asia WPN) Promo Tokens$/, (x) => `Fichas promocionales de Asia de ${x}`],
  [/ Tokens$/, (x) => `Fichas de ${x}`],
  [/ Regional Promos$/, (x) => `Promos regionales de ${x}`],
  [/ Promo Packs$/, (x) => `Sobres promocionales de ${x}`],
  [/ Promos$/, (x) => `Promos de ${x}`],
  [/ Art Series$/, (x) => `Cartas de arte de ${x}`],
  [/ Scene Box$/, (x) => `Escenas de ${x}`],
  [/ Minigames$/, (x) => `Minijuegos de ${x}`],
  [/ Substitute Cards$/, (x) => `Cartas sustitutas de ${x}`],
  [/ Beginner Box Front Cards$/, (x) => `Portadas de la caja de principiante de ${x}`],
  [/ Jumpstart Front Cards$/, (x) => `Portadas de Jumpstart de ${x}`],
  [/ Front Cards$/, (x) => `Portadas de ${x}`],
  [/ Display Commanders$/, (x) => `Comandantes de exposición de ${x}`],
  [/ Oversized(?: Cards)?$/, (x) => `${x}, gran formato`],
  [/ Launch Party$/, (x) => `Fiesta de lanzamiento de ${x}`],
  [/ Hero's Path$/, (x) => `La senda del héroe de ${x}`],
  [/ (?:Standard Showdown|Standard Series)$/, (x) => `Standard Showdown de ${x}`],
  [/ Prerelease Challenge$/, (x) => `Desafío de presentación de ${x}`],
  [/ Eternal$/, (x) => `${x} Eternal`],
  [/ Clash Pack$/, (x) => `Clash Pack de ${x}`],
  [/ Commander(?: Deck)?$/, (x) => `Commander de ${x}`]
];

type Named = Pick<MtgSet, "code" | "name" | "parent_set_code">;
export function spanishSetName(set: Named, byCode: Map<string, Named>, depth = 0): string {
  if (NAMES[set.code]) return NAMES[set.code];
  for (const [rule, make] of RULES) {
    const m = set.name.match(rule);
    if (!m) continue;
    // Las fichas de un Commander cuelgan de ese Commander, y este de su expansión.
    const parent = set.parent_set_code && depth < 4 ? byCode.get(set.parent_set_code) : undefined;
    return make(parent ? spanishSetName(parent, byCode, depth + 1) : set.name.replace(rule, ""), m);
  }
  return set.name;
}

/** La lista con los nombres en español. El inglés se guarda aparte: también se busca por él. */
export function inSpanish(sets: MtgSet[]): MtgSet[] {
  const byCode = new Map(sets.map((s) => [s.code, s]));
  return sets.map((s) => ({ ...s, name: spanishSetName(s, byCode), name_en: s.name }));
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
/** Si el texto está en el nombre, en el nombre en inglés, o es el código. «q» llega sin acentos y en minúsculas. */
export const setMatches = (s: MtgSet, q: string) => plain(s.name).includes(q) || (!!s.name_en && plain(s.name_en).includes(q)) || s.code === q;
