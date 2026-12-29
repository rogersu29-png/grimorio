import type { Card } from "./api";

/** Tipos de criatura, artefacto, tierra y encantamiento, con la palabra de las cartas españolas. Los que se llaman igual no están. */
const SUBTYPES: Record<string, string> = Object.fromEntries(`
Adventure:Aventura|Advisor:Consejero|Aetherborn:Etergénito|Ally:Aliado|Angel:Ángel|Antelope:Antílope|Ape:Simio|Arcane:Arcano|Archer:Arquero|Archon:Arconte|Army:Ejército|Artificer:Artífice|Assassin:Asesino|Assembly-Worker:Operario
Attraction:Atracción|Aurochs:Uro|Automaton:Autómata|Background:Trasfondo|Badger:Tejón|Balloon:Globo|Barbarian:Bárbaro|Bard:Bardo|Basilisk:Basilisco|Bat:Murciélago|Bear:Oso|Beast:Bestia|Beaver:Castor|Beholder:Contemplador|Bird:Ave
Bison:Bisonte|Blood:Sangre|Boar:Jabalí|Bobblehead:Cabezón|Book:Libro|Brainiac:Cerebrito|Bringer:Adalid|Brushwagg:Yerbamala|Calix:Cálix|Camel:Camello|Capybara:Capibara|Carrier:Portador|Cartouche:Cartucho|Case:Caso|Cat:Felino
Cave:Cueva|Centaur:Centauro|Child:Niño|Chimera:Quimera|Citizen:Ciudadano|Class:Clase|Cleric:Clérigo|Clown:Payaso|Clue:Pista|Cockatrice:Cocatriz|Comet:Cometa|Construct:Constructo|Contract:Contrato|Coward:Cobarde|Crab:Cangrejo
Crocodile:Cocodrilo|Curse:Maldición|Cyclops:Cíclope|Dauthi:Dauti|Demigod:Semidiós|Demon:Demonio|Desert:Desierto|Devil:Diablo|Dinosaur:Dinosaurio|Dog:Perro|Dragon:Dragón|Drake:Draco|Dreadnought:Acorazado|Drone:Zángano|Druid:Druida
Dryad:Dríada|Dwarf:Enano|Echidna:Equidna|Efreet:Efrit|Egg:Huevo|Elder:Anciano|Elephant:Elefante|Elf:Elfo|Elk:Alce|Employee:Empleado|Equipment:Equipo|Eternal:Eterno|Eye:Ojo|Faerie:Hada|Ferret:Hurón|Fish:Pez|Flagbearer:Abanderado
Food:Comida|Forest:Bosque|Fortification:Fortificación|Fox:Zorro|Frog:Rana|Fungus:Hongo|Gamer:Jugador|Gargoyle:Gárgola|Gate:Portal|Germ:Germen|Giant:Gigante|Giraffe:Jirafa|Glimmer:Brillo|Gnome:Gnomo|Goat:Cabra|Goblin:Trasgo
God:Deidad|Gold:Oro|Golem:Gólem|Gorgon:Gorgona|Griffin:Grifo|Guest:Invitado|Hag:Bruja|Halfling:Mediano|Hamster:Hámster|Harpy:Arpía|Hedgehog:Erizo|Hellion:Infernal|Hero:Héroe|Hippo:Hipopótamo|Hippogriff:Hipogrifo|Homarid:Homárido
Homunculus:Homúnculo|Horse:Caballo|Human:Humano|Hydra:Hidra|Hyena:Hiena|Illusion:Ilusión|Imp:Diablillo|Incarnation:Encarnación|Incubator:Incubadora|Inquisitor:Inquisidor|Insect:Insecto|Island:Isla|Jackal:Chacal|Jellyfish:Medusa
Juggernaut:Destructor|Junk:Chatarra|Kangaroo:Canguro|Knight:Caballero|Kobold:Kóbold|Lair:Cubil|Lander:Aterrizador|Leech:Sanguijuela|Lesson:Lección|Leviathan:Leviatán|Lizard:Lagarto|Lobster:Langosta|Locus:Sitio|Lord:Señor
Manticore:Mantícora|Map:Mapa|Mercenary:Mercenario|Merfolk:Tritón|Metathran:Metathrán|Mine:Mina|Minion:Sicario|Minotaur:Minotauro|Mite:Ácaro|Mole:Topo|Monger:Traficante|Mongoose:Mangosta|Monk:Monje|Monkey:Primate
Moonfolk:Pueblo-lunar|Mount:Montura|Mountain:Montaña|Mouse:Ratón|Mutagen:Mutágeno|Mutant:Mutante|Mystic:Místico|Nautilus:Nautilo|Necron:Necrón|Nephilim:Nefilim|Nightmare:Pesadilla|Nightstalker:Acechador nocturno|Nomad:Nómada
Nymph:Ninfa|Octopus:Cefálido|Officer:Oficial|Ogre:Ogro|Omen:Presagio|Ooze:Cieno|Orc:Orco|Otter:Nutria|Ouphe:Oufé|Ox:Buey|Oyster:Ostra|Pangolin:Pangolín|Peasant:Plebeyo|Pegasus:Pegaso|Performer:Artista|Pest:Plaga|Phoenix:Fénix
Phyrexian:Pirexiano|Pilot:Piloto|Pirate:Pirata|Plains:Llanura|Planet:Planeta|Plant:Planta|Platypus:Ornitorrinco|Porcupine:Puercoespín|Possum:Zarigüeya|Power-Plant:Central de energía|Powerstone:Piedra de poder|Praetor:Magistrado
Primarch:Primarca|Processor:Metabolizador|Rabbit:Conejo|Raccoon:Mapache|Ranger:Guardabosque|Rat:Rata|Rebel:Rebelde|Reflection:Reflejo|Rhino:Rinoceronte|Rigger:Aparejador|Rogue:Bribón|Role:Papel|Room:Sala|Rune:Runa|Sable:Marta
Salamander:Salamandra|Samurai:Samurái|Sand:Arena|Saproling:Saprolín|Satyr:Sátiro|Scarecrow:Espantapájaros|Scientist:Científico|Scion:Vástago|Scorpion:Escorpión|Scout:Explorador|Sculpture:Escultura|Seal:Foca|Serf:Siervo
Serpent:Serpiente|Shade:Sombra|Shaman:Chamán|Shapeshifter:Metamorfo|Shard:Esquirla|Shark:Tiburón|Sheep:Oveja|Shrine:Altar|Siege:Asedio|Siren:Sirena|Skeleton:Esqueleto|Skunk:Mofeta|Slith:Slit|Sliver:Fragmentado|Sloth:Perezoso
Slug:Babosa|Snail:Caracol|Snake:Víbora|Soldier:Soldado|Spacecraft:Nave espacial|Spawn:Engendro|Specter:Espectro|Spellshaper:Cambiahechizos|Sphere:Esfera|Sphinx:Esfinge|Spider:Araña|Spike:Perforador|Spirit:Espíritu|Sponge:Esponja
Spy:Espía|Squid:Calamar|Squirrel:Ardilla|Starfish:Estrella-de-mar|Stone:Piedra|Survivor:Superviviente|Swamp:Pantano|Symbiote:Simbionte|Teddy:Peluche|Tentacle:Tentáculo|Thopter:Tóptero|Time:Tiempo|Tower:Torre|Town:Ciudad|Toy:Juguete
Trap:Trampa|Treasure:Tesoro|Treefolk:Pueblo-arbóreo|Trilobite:Trilobites|Troll:Trol|Turtle:Tortuga|Tyranid:Tiránido|Unicorn:Unicornio|Vampire:Vampiro|Varmint:Alimaña|Vehicle:Vehículo|Villain:Villano|Wall:Muro|Walrus:Morsa
Warlock:Brujo|Warrior:Guerrero|Weasel:Comadreja|Weird:Extraño|Werewolf:Licántropo|Whale:Ballena|Wizard:Hechicero|Wolf:Lobo|Wolverine:Glotón|Worm:Gusano|Wraith:Aparición|Wurm:Sierpe
`.trim().split(/[|\n]/).map((x) => x.split(":")));
/** Los que en español se llaman igual, para saber que son un tipo y no el nombre propio de una ficha. */
const SAME = new Set("Alien Aura Avatar Astartes Atog Beeble Berserker Borg Dalek Detective Djinn Doctor Eldrazi Elemental Fractal Gnoll Gremlin Horror Kavu Kirin Kithkin Klingon Kor Kraken Lhurgoyf Moogle Myr Ninja Noble Pentavite Robot Romulan Rukh Saga Servo Synth Thrull Tribble Triskelavite Vedalken Vibranium Yeti Zombie".split(" "));

const TYPES: Record<string, [string, "a" | "o"]> = {
  Creature: ["criatura", "a"], Land: ["tierra", "a"], Artifact: ["artefacto", "o"], Enchantment: ["encantamiento", "o"], Instant: ["instantáneo", "o"], Sorcery: ["conjuro", "o"],
  Planeswalker: ["planeswalker", "o"], Battle: ["batalla", "a"], Plane: ["plano", "o"], Phenomenon: ["fenómeno", "o"], Conspiracy: ["conspiración", "a"], Dungeon: ["mazmorra", "a"], Emblem: ["emblema", "o"], Card: ["carta", "a"]
};
// El orden de las cartas españolas: «Criatura artefacto legendaria», «Tierra básica nevada», «Encantamiento tribal».
const NOUNS = Object.keys(TYPES);
const TRAITS: [string, (g: string) => string][] = [["Kindred", () => "tribal"], ["Tribal", () => "tribal"], ["World", () => "mundial"], ["Basic", (g) => `básic${g}`], ["Snow", (g) => `nevad${g}`], ["Legendary", (g) => `legendari${g}`]];
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1), lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** «Human Wizard» es «Hechicero humano»: van al revés, con «aliado» siempre al final. */
function subtypes(words: string[], keep: boolean): string {
  const list = keep ? words : words.filter((w) => w !== "Ally").reverse().concat(words.includes("Ally") ? ["Ally"] : []);
  return list.map((w) => SUBTYPES[w] ?? w).map((w, i) => (i ? lower(w) : w)).join(" ");
}
function line(text: string): string | null {
  const [left, right = ""] = text.split(" — "), words = left.split(" ").filter(Boolean), token = words.includes("Token");
  const nouns = NOUNS.filter((n) => words.includes(n)), traits = TRAITS.filter(([t]) => words.includes(t));
  // Con una palabra que no se conoce (las cartas de broma inventan tipos) se deja como está.
  if (nouns.length + traits.length + Number(token) !== words.length || (!nouns.length && !token)) return null;
  const said = [...nouns.map((n) => TYPES[n][0]), ...traits.map(([, say]) => say(TYPES[nouns[0]][1]))].join(" ");
  const names = right.split(" ").filter(Boolean);
  // Los planeswalkers, los planos y las batallas llevan nombres propios.
  const kinds = nouns.some((n) => n === "Planeswalker" || n === "Plane") ? right
    : names[0] === "Urza's" ? `${subtypes(names.slice(1), false)} de Urza`
    : subtypes(names, nouns[0] === "Land" || (nouns[0] === "Enchantment" && names[0] === "Aura"));
  return `${token ? (said ? `Ficha de ${said}` : "Ficha") : upper(said)}${kinds ? ` — ${kinds}` : ""}`;
}
/** La línea de tipo en español, cuando no se tiene la impresa. */
export const typeLine = (text: string | null, lang: string): string =>
  !text ? "" : lang !== "es" ? text : text.split(" // ").map((x) => line(x) ?? x).join(" // ");

/** Las fichas casi nunca se imprimen en español, pero la mayoría se llama como su tipo: «Goblin» es «Trasgo». Las que tienen nombre propio se quedan igual. */
export function tokenName(card: Pick<Card, "name" | "type_line">): string | null {
  if (!card.type_line?.includes("Token")) return null;
  const types = card.type_line.split(" // ");
  let changed = false;
  const said = card.name.split(" // ").map((name, i) => {
    const words = name.split(" "), own = (types[i] ?? types[0]).split(" — ")[1]?.split(" ") ?? [];
    if (name === "Copy") { changed = true; return "Copia"; }
    if (!words.every((w) => own.includes(w) && (w in SUBTYPES || SAME.has(w)))) return name;
    const es = subtypes(words, false);
    if (es !== name) changed = true;
    return es;
  }).join(" // ");
  return changed ? said : null;
}
