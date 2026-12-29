// Qué hace cada carta, leído de su texto oficial en inglés. Es una lectura aproximada: reconoce las formas habituales de decir las cosas, no juega la carta.
// Todo lo que propone, puntúa y simula mazos parte de aquí.

/** Lo que manda la base de datos de cada carta (card_brief). */
export interface Brief {
  /** Carta, en cualquier edición. */ o: string;
  /** Edición que se enseña. */ c: string;
  n: string; es?: string; m?: string; v: number; t?: string; x?: string;
  /** Identidad de color: blanco 1, azul 2, negro 4, rojo 8, verde 16. */ i: number;
  p?: string; d?: string;
  /** Puesto entre las más jugadas en Commander. */ r: number;
  /** Precio de la edición más barata, en céntimos. */ l?: number;
  img?: boolean; back?: boolean; q?: string;
}

export const ROLES = ["ramp", "draw", "kill", "wipe", "counter", "protect", "tutor", "recur", "burn", "token", "pump", "life", "landhate", "steal", "turns", "outlet"] as const;
export type Role = (typeof ROLES)[number];
export const THEMES = ["tokens", "counters", "graveyard", "spells", "artifacts", "enchantments", "lands", "life", "sacrifice", "voltron", "blink", "discard", "mill"] as const;
export type Theme = (typeof THEMES)[number];

export interface Fact {
  o: string; n: string;
  /** Lo que cuesta de verdad jugarla, contando una X normal. */ cost: number;
  /** Símbolos de cada color: blanco, azul, negro, rojo y verde. */ pips: [number, number, number, number, number];
  id: number; rank: number; low: number | null;
  land: boolean; basic: boolean;
  /** Entra girada. */ slow: boolean;
  /** Colores del maná que da, y cuánto por turno. */ makes: number; mana: number;
  /** Tierras que pone en la mesa, y maná de una sola vez. */ fetch: number; ritual: number;
  creature: boolean; permanent: boolean; instant: boolean;
  power: number; tough: number;
  /** De 0 a 1: cuánto le cuesta al rival bloquearla. */ evasion: number;
  haste: boolean; vigil: boolean; wall: boolean; deadly: boolean; link: boolean; strike: boolean; tough2: boolean; reach: boolean;
  /** Cartas que da al jugarla y cada turno. */ draw: number; engine: number;
  /** Criaturas que quita. dmg: solo hasta esa resistencia (99: cualquiera). */ kill: number; dmg: number;
  /** Barrido: resistencia hasta la que llega (0: no barre) y si respeta las propias. */ wipe: number; onesided: boolean;
  /** Quita también lo que no es criatura. */ wide: boolean;
  /** Daño o pérdida de vida al jugarla y por turno; a cada rival o solo a uno. */ burn: number; burnEngine: number; burnAll: boolean; gain: number; gainEngine: number;
  tokens: number; tokenEngine: number; tokenP: number; tokenT: number; tokenFly: boolean;
  /** Mejora a todas las propias (o a las de una tribu), a una sola, y solo un turno. */ all: number; lord: string | null; one: number; burst: number;
  roles: number; themes: number; tribes: string[];
  /** Todas las tribus. */ changeling: boolean;
  /** Lo que habla de otras tribus: «Goblins you control». */ cares: string[];
  /** Cuánto hay que leer y decidir. */ fuss: number;
}
export const bit = (r: Role) => 1 << ROLES.indexOf(r);
export const themeBit = (t: Theme) => 1 << THEMES.indexOf(t);
export const does = (f: Fact, r: Role) => (f.roles & bit(r)) !== 0;
export const COLORS = ["W", "U", "B", "R", "G"] as const;
export const bitsOf = (list: readonly string[]) => list.reduce((n, c) => n | (COLORS.includes(c as "W") ? 1 << COLORS.indexOf(c as "W") : 0), 0);
export const colorsOf = (bits: number) => COLORS.filter((_, k) => bits & (1 << k));

const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, x: 3, "that many": 2, "twice that many": 3, "any number of": 3, "up to one": 1, "up to two": 2, "up to three": 3, "up to x": 3 };
const N = "(\\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|x|that many|twice that many|any number of|up to one|up to two|up to three|up to x)";
const num = (s: string | undefined) => (s === undefined ? 1 : WORDS[s] ?? (Number(s) || 1));
const re = (s: string, f = "") => new RegExp(s.replaceAll("#", N), f);

const DRAW = re("\\bdraws? # (?:additional )?cards?"), DRAW_EQUAL = /\bdraws? cards equal to/, DIG = re("(?:put|reveal) # (?:of them|of those cards|cards?|card from among them|creature card|instant or sorcery card|.{0,40}card from among them).{0,40}into your hand"), IMPULSE = re("exile the top (?:# )?cards? of (?:your|each player's|target opponent's|each opponent's) library.*(?:may (?:play|cast)|until)");
const TOKEN = re("create # (?:tapped |legendary |attacking |goaded )*(?:and attacking )?(\\d+|x)\\/(\\d+|x) ([^.]*?)creature tokens?"), COPY = re("create # (?:tapped )?(?:and attacking )?tokens? (?:that's a cop|that are cop)");
const LORD = /(?:^|\. |, |and )(?:each )?(?:other )?([a-z' -]{0,40}?)\b(?:creatures?|permanents?)? ?you control (?:of the chosen type )?(?:(?:gain|have) [a-z, ]{3,30} and )?(?:get|gets|have|has) \+(\d+|x)\/\+(\d+|x)/, EACH_OTHER = /(?:other )?([a-z'-]+?)s? creatures? (?:you control )?gets? \+(\d+)\/\+(\d+)/;
const ANY_KILL = /(?:destroy|exile) (?:up to (?:one|two|three|x) |any number of |another |two |x |one or two |each of up to \w+ )*(?:other )?target (?!(?:[a-z ]*?)(?:you control|card|player|spell|\bland\b|artifact\b(?! or creature| creature|, creature)|enchantment\b(?! or creature|, creature)))[a-z, ]*?(?:creature|permanent|planeswalker)/;
const OWNER_KILL = /owner of target (?:creature|permanent|nonland permanent) (?:shuffles|puts)/;
const STEAL = /gain control of (?:up to \w+ )?target/;

const TRIBES = "Advisor Ally Angel Ape Archer Artificer Assassin Avatar Barbarian Bard Bat Bear Beast Berserker Bird Boar Cat Centaur Cleric Construct Crab Cyberman Dalek Demon Detective Devil Dinosaur Djinn Doctor Dog Dragon Drake Druid Dwarf Eldrazi Elemental Elephant Elf Faerie Fish Fox Frog Fungus Gargoyle Giant Gnome Goat Goblin God Golem Gorgon Griffin Halfling Hamster Horror Horse Human Hydra Illusion Imp Insect Jellyfish Kithkin Knight Kobold Kor Kraken Leviathan Lizard Mercenary Merfolk Minotaur Mole Monk Monkey Moonfolk Mouse Mutant Myr Necron Ninja Noble Nymph Octopus Ogre Ooze Orc Otter Ox Peasant Pest Phoenix Phyrexian Pilot Pirate Plant Praetor Rabbit Raccoon Rat Rebel Robot Rogue Salamander Samurai Saproling Satyr Scarecrow Scientist Scout Serpent Shade Shaman Shapeshifter Shark Skeleton Sliver Snake Soldier Specter Sphinx Spider Spirit Squid Squirrel Thopter Thrull Treefolk Troll Turtle Tyranid Unicorn Vampire Vedalken Villain Wall Warlock Warrior Weird Werewolf Whale Wizard Wolf Wolverine Wraith Wurm Zombie Hero Time Lord Astartes".split(" ");
const PLURAL: Record<string, string> = { Elf: "Elves", Dwarf: "Dwarves", Wolf: "Wolves", Werewolf: "Werewolves", Ally: "Allies", Fairy: "Faeries", Mouse: "Mice", Fish: "Fish", Cyberman: "Cybermen", Fox: "Foxes", Witch: "Witches", Thief: "Thieves", Harpy: "Harpies", Merfolk: "Merfolk", Treefolk: "Treefolk", Moonfolk: "Moonfolk", Halfling: "Halflings", Kithkin: "Kithkin", Eldrazi: "Eldrazi", Myr: "Myr", Mercenary: "Mercenaries" };
const TRIBE_RE = new RegExp(`\\b(${TRIBES.flatMap((t) => [t, PLURAL[t] ?? `${t}s`]).sort((a, b) => b.length - a.length).join("|")})\\b`, "g");
const SINGULAR = new Map(TRIBES.flatMap((t) => [[t, t], [PLURAL[t] ?? `${t}s`, t]] as [string, string][]));
export const isTribe = (t: string) => SINGULAR.get(t) ?? null;

const THEME_RE: Record<Theme, RegExp> = {
  tokens: /creature tokens?|populate|whenever .{0,30}tokens?|tokens you control|for each token|amass|fabricate|convoke/,
  counters: /\+1\/\+1 counter|proliferate|counters? on (?:it|them|target|each|another)|bolster|adapt|evolve|modified creature|additional counter/,
  graveyard: /(?:from|in|into) (?:your|a|their|its owner's) graveyard|graveyard|\bmill\b|dredge|flashback|escape|unearth|delve|embalm|eternalize|disturb|threshold|delirium/,
  spells: /instant (?:or|and|and\/or) sorcery|noncreature spell|magecraft|prowess|storm|whenever you cast (?:a|your|an instant)|copy (?:target|that|it).{0,20}spell/,
  artifacts: /\bartifacts?\b|treasure|equipment|vehicle|clue|food token|affinity|metalcraft|improvise|\bthopter|\bservo|\bmap token|powerstone/,
  enchantments: /\benchantments?\b|\baura|constellation|\bsaga|\brole token|eerie/,
  lands: /landfall|whenever a land|land(?:s)? you control|additional land|play (?:a |an additional )?lands?|land cards? from your graveyard|basic land types/,
  life: /gain(?:s|ed)? .{0,12}life|lifelink|life total|whenever you gain life|you lose life|pay .{0,8}life/,
  sacrifice: /sacrifice (?:a|an|another|two|three|x|any number)|whenever (?:a|another|one or more) .{0,40}dies|creature died|whenever you sacrifice|blood artist/,
  voltron: /equipped creature|enchanted creature gets|equip\b|\battach|double strike|commander damage|aura(?:s)? (?:you control|spell)|equipment (?:you control|spell)/,
  blink: /exile (?:target|another target|up to one|any number).{0,60}(?:then )?return (?:it|that card|them|those cards)|enters? (?:the battlefield )?(?:under your control|causes)|whenever .{0,30}creatures? (?:you control )?enters?|flicker/,
  discard: /discards? (?:a|an|one|two|three|x|their|your|that|all|cards)|madness|each player discards|whenever .{0,20}discards?|hellbent|cycling/,
  mill: /\bmills?\b|puts? the top .{0,30}into (?:their|his or her) graveyard|library into (?:their|that player's) graveyard/
};

/** Frases sueltas, sin aclaraciones entre paréntesis y con el nombre de la carta cambiado por «this». */
function lines(b: Brief): string[] {
  const own = b.n.split(" // ").flatMap((n) => [n, n.split(",")[0]]).filter((n) => n.length > 2);
  let x = (b.x ?? "").replace(/\([^)]*\)/g, "");
  for (const n of own) x = x.replaceAll(n, "this");
  return x.toLowerCase().replaceAll("’", "'").split(/\n|(?<=\.)\s+|(?<=\.")\s+/).map((s) => s.trim()).filter((s) => s && s !== "//");
}

const cache = new Map<string, Fact>();
/** Lee una carta. La misma carta con otro precio se vuelve a leer. */
export function factOf(b: Brief): Fact {
  const old = cache.get(b.o);
  if (old && old.low === (b.l ?? null)) return old;
  const f = read(b);
  cache.set(b.o, f);
  return f;
}

function read(b: Brief): Fact {
  const type = b.t ?? "", front = type.split(" // ")[0], text = lines(b), all = text.join("\n");
  const land = /\bLand\b/.test(front), creature = /Creature/.test(front), instant = /Instant/.test(front) || /\bflash\b/.test(all.slice(0, 40)), spell = /Instant|Sorcery/.test(front);
  const mana = (b.m ?? "").split(" // ")[0], hasX = /\{X\}/.test(mana);
  const pips = COLORS.map((c) => (mana.match(new RegExp(`\\{${c}(?:\\/P)?\\}`, "g")) ?? []).length) as Fact["pips"];
  const less = /this spell costs \{(?:x|\d)\} less to cast,? (?:for each|where)|affinity for|\bconvoke\b|\bimprovise\b|\bdelve\b/.test(all) ? Math.min(3, Math.floor(b.v / 3)) : 0;
  const stat = (s: string | undefined) => { if (s === undefined) return 0; const n = parseFloat(s); return Number.isNaN(n) || (/[*x]/i.test(s) && n < 2) ? 3 : n; };
  const f: Fact = {
    o: b.o, n: b.n, cost: Math.max(b.v > 0 ? 1 : 0, b.v - less + (hasX ? 3 : 0)), pips, id: b.i, rank: b.r, low: b.l ?? null, land, basic: /^Basic/.test(front), slow: land && /enters(?: the battlefield)? tapped(?!\s*unless)/.test(all) && !/unless|you may pay|if you don't/.test(all),
    makes: 0, mana: 0, fetch: 0, ritual: 0, creature, permanent: !spell, instant, power: creature || b.p !== undefined ? stat(b.p) : 0, tough: creature || b.d !== undefined ? stat(b.d) : 0, evasion: 0,
    haste: false, vigil: false, wall: false, deadly: false, link: false, strike: false, tough2: false, reach: false, draw: 0, engine: 0, kill: 0, dmg: 0, wipe: 0, onesided: false, wide: false, burn: 0, burnEngine: 0, burnAll: false, gain: 0, gainEngine: 0,
    tokens: 0, tokenEngine: 0, tokenP: 0, tokenT: 0, tokenFly: false, all: 0, lord: null, one: 0, burst: 0, roles: 0, themes: 0, tribes: [], changeling: /changeling/.test(all) || /is every creature type/.test(all), cares: [], fuss: 0
  };
  const add = (r: Role) => { f.roles |= bit(r); };

  // Palabras clave: van solas en su línea, separadas por comas.
  const words = new Set(text.filter((s) => !/[.:]/.test(s) || s.length < 14).flatMap((s) => s.replace(/\.$/, "").split(/, | and /)).map((s) => s.replace(/ (?:\{|—|\d).*$/, "").trim()));
  const has = (k: string) => words.has(k);
  f.haste = has("haste"); f.vigil = has("vigilance"); f.wall = has("defender"); f.deadly = has("deathtouch"); f.link = has("lifelink"); f.strike = has("double strike"); f.reach = has("reach"); f.tough2 = has("indestructible") || has("hexproof") || has("shroud") || has("ward") || /this can't be (?:countered|the target)/.test(all) || has("undying") || has("persist");
  if (/this can't be blocked(?! (?:by|except))/.test(all) || has("shadow") || has("horsemanship")) f.evasion = 1;
  else if (has("flying")) f.evasion = 0.8;
  else if (has("menace") || has("fear") || has("intimidate") || has("skulk") || /can't be blocked (?:by|except)/.test(all)) f.evasion = 0.5;
  else if (has("trample")) f.evasion = 0.35;

  // ---------- Maná ----------
  const five = 31;
  if (land) {
    for (const [k, t] of (["Plains", "Island", "Swamp", "Mountain", "Forest"] as const).entries()) if (front.includes(t)) f.makes |= 1 << k;
    if (/any (?:one )?color|chosen color|color identity|any combination of colors|mana of any type/.test(all)) f.makes = five;
    if (/search your library for .{0,80}(?:land|plains|island|swamp|mountain|forest).{0,80}onto the battlefield/.test(all)) f.makes = five;
  }
  for (const s of text) {
    const at = s.indexOf(": add ");
    if (at < 0 && !/^\s*add \{/.test(s) && !/\badds? (?:an additional |one mana|\{|x mana|that much|two mana|three mana)/.test(s)) continue;
    const body = s.slice(at < 0 ? 0 : at), groups = (body.match(/(?:\{[wubrgc]\})+/g) ?? []).map((g) => g.replace(/[{}]/g, ""));
    for (const g of groups) for (const c of g) { const k = "wubrg".indexOf(c); if (k >= 0) f.makes |= 1 << k; }
    if (/any (?:one )?color|chosen color|color identity|combination of|any type/.test(body)) f.makes = five;
    let much = Math.max(1, ...groups.map((g) => g.length), /two mana/.test(body) ? 2 : 0, /three mana/.test(body) ? 3 : 0, /for each|equal to|x mana|that much/.test(body) ? 3 : 0);
    const cost = at < 0 ? "" : s.slice(0, at);
    // Lo que cuesta activarla se descuenta. Si hay que sacrificarla, es maná de una vez.
    const paid = [...cost.matchAll(/\{(\d+|[wubrgc])\}/g)].reduce((n, m) => n + (Number(m[1]) || 1), 0);
    much = Math.max(land ? 1 : 0, much - paid);
    if (spell || /sacrifice this/.test(cost)) f.ritual = Math.max(f.ritual, much); else if (at >= 0 || /whenever .{0,60}tapped for mana|enchanted land/.test(s)) f.mana = Math.max(f.mana, much);
  }
  if (land) f.mana = Math.max(1, f.mana);
  // Lo que hacen las tierras además de dar maná cuenta poco: se deja en su mana.
  const put = all.match(re("search your library for # (?:basic |snow |tapped )*(?:[a-z, ]*?)(?:lands?|plains|island|swamp|mountain|forest)[a-z, ]*cards?[^.]*?(?:put|onto)[^.]*?(battlefield|hand)"));
  if (!land && put) { const n = Math.min(3, num(put[1])); if (/battlefield/.test(put[0])) f.fetch = Math.max(1, /one onto the battlefield/.test(put[0]) || /other into your hand/.test(all) ? 1 : n); else f.draw += 0.5 * n; add("ramp"); }
  if (/create (?:an?|two|three|x|that many|a tapped) (?:tapped )?treasure/.test(all) && !land) { const n = num(all.match(/create (an?|two|three|x|that many)/)?.[1]); f.ritual = Math.max(f.ritual, Math.min(3, n)); if (n > 1 || /whenever|at the beginning/.test(all)) add("ramp"); }
  if (!land && (f.mana > 0 || (f.ritual > 1 && f.ritual >= f.cost))) add("ramp");
  if (!land && /(?:spells? you cast|creature spells|artifact spells|you cast) .{0,40}costs? \{\d\} less|spells you cast cost \{/.test(all)) { add("ramp"); f.mana = Math.max(f.mana, 1); }
  if (!land && /play (?:an|two|up to \w+) additional lands?/.test(all)) { add("ramp"); f.fetch = Math.max(f.fetch, 0.5); }

  // ---------- Frase a frase ----------
  let lead = "";
  for (const line of text) {
    // «Al principio de tu turno, elige uno —»: las opciones que siguen pasan cada turno.
    if (/—$/.test(line) && /whenever|at the beginning/.test(line)) lead = line.replace(/,[^,]*$/, ", "); else if (!line.startsWith("•")) lead = "";
    const s = line.startsWith("•") ? lead + line.slice(1).trim().replace(/^[^—.]{2,40} — /, "") : line;
    const loop = /^(?:whenever|at the beginning)|, whenever|\bwhenever\b/.test(s), foe = /^(?:target |each |that |an )?(?:opponent|player)s?\b.*draws?/.test(s) && !/each player/.test(s), use = /^[^.]*?(?:\{t\}|\{\d+\}|\{[wubrg]\}|sacrifice|discard|pay)[^.:]*: /.test(s) && !/^equip/.test(s);
    /** Con qué frecuencia pasa: al empezar cada turno propio, cuando ocurre algo, al activarla. */
    const rate = /at the beginning of (?:your|each of your)/.test(s) ? 1 : /at the beginning of (?:each|every)/.test(s) ? 1.5 : /deals combat damage|attacks?\b/.test(s) && loop ? 0.6 : loop ? 0.8 : use ? (/sacrifice this|exile this/.test(s) ? 0 : /\{t\}/.test(s) ? 0.8 : 0.6) : 0;
    const oneOff = rate === 0;

    // «Cuando un rival robe una carta…» no es robar.
    const mine = s.replace(/whenever [^,]*?\bdraws?\b[^,]*,/, "whenever,"), each = /for each|equal to the number/.test(s);
    const d = mine.match(DRAW), eq = DRAW_EQUAL.test(mine), dig = d ? null : mine.match(DIG), imp = d ? null : mine.match(IMPULSE);
    if ((d || eq || dig || imp) && !foe && !land) {
      let n = d ? num(d[1]) * (each && num(d[1]) === 1 ? 3 : 1) : eq ? 3 : dig ? num(dig[1]) : Math.min(3, num(imp?.[1])) * 0.8;
      if (d && /then discard|discard (?:a|two|that many) cards?, then draw|if you do, draw|discard .*: draw/.test(s)) n *= /if you do/.test(s) && !/discard/.test(s) ? 0.9 : 0.5;
      if (/each player draws|each opponent draws|target opponent draws/.test(s)) n *= 0.6;
      if (oneOff) f.draw += n; else f.engine += Math.min(2, n * rate);
      // Un «roba una carta» de propina en un hechizo que hace otra cosa no lo convierte en carta de robo.
      if (n * (oneOff ? 1 : 2) >= 1.5 || (!oneOff && n >= 0.5) || (n >= 1 && (f.creature || f.permanent)) || (spell && text.length === 1)) add("draw");
    }
    const own = /you control\b(?! or)/.test(s) && /target (?:creature|permanent|nonland permanent|[a-z]+) you control/.test(s) && !/(?:opponent|you don't) control/.test(s);
    const dmg = s.match(re("deals? # damage (?:divided [a-z ]+ among )?(?:to )?(.*)")) ?? s.match(/deals damage equal to .{0,60}? to (.*)/);
    const minus = s.match(/target creature (?:an opponent controls )?gets -(\d+|x)\/-(\d+|x)/);
    if (/(?:destroy|exile) all (?!cards|graveyards|tokens|artifacts\b(?!, creatures| and creatures)|enchantments|lands|auras|equipment|spells)/.test(s) || /each player sacrifices (?:all|x) (?:creatures|permanents)|(?:destroy|exile) each (?:creature|nonland)|return all (?:nonland permanents|creatures|nontoken creatures)/.test(s)) {
      if (!/all lands/.test(s)) { f.wipe = 99; f.onesided = /(?:you don't control|your opponents control|other than|except for|don't share)/.test(s); add("wipe"); }
    } else if (/all (?:other )?creatures get -(\d+|x)|each (?:other )?creature gets -/.test(s)) { f.wipe = num(s.match(/-(\d+|x)\/-/)?.[1]); add("wipe"); }
    else if (/creatures your opponents control get -(\d+)/.test(s)) { const n = num(s.match(/-(\d+)\/-/)?.[1]); if (n >= 2 || !f.permanent) { f.wipe = n; f.onesided = true; add("wipe"); } }
    else if (dmg && /^(?:each (?:other )?(?:nondragon |nonelemental |nonartifact |attacking )?creature|each creature)/.test(dmg[dmg.length - 1])) { f.wipe = Math.max(f.wipe, dmg.length > 2 ? num(dmg[1]) : 4); f.onesided = /you don't control|opponents control/.test(s); add("wipe"); }
    else if (!own && (ANY_KILL.test(s) || OWNER_KILL.test(s) || /(?:enchanted|target) creature (?:can't attack or block|loses all abilities|doesn't untap)|target (?:player|opponent) sacrifices (?:a|two) (?:creature|nontoken creature|attacking)|each opponent sacrifices (?:a|two)|target creature's owner|put target (?:creature|nonland permanent|permanent).{0,30}(?:library|bottom)/.test(s))) {
      const n = Math.min(3, /two|up to two/.test(s) ? 2 : /three|any number|x target|up to x/.test(s) ? 3 : 1);
      f.kill += oneOff ? n : n * Math.min(0.5, rate); f.dmg = 99; add("kill");
    } else if (minus) { f.kill += oneOff ? 1 : 0.4; f.dmg = Math.max(f.dmg, num(minus[1])); if (num(minus[1]) >= 2 || !oneOff) add("kill"); }
    else if (/fights? (?:up to one )?(?:another )?target|deals damage equal to its power to (?:up to one |another )?(?:other )?target (?:creature|permanent)/.test(s)) { f.kill += oneOff ? 1 : 0.4; f.dmg = Math.max(f.dmg, 4); add("kill"); }
    else if (dmg && /^(?:up to \w+ |another |any |one or two |any number of |each of )?(?:other )?targets?|^target (?:creature|attacking|blocking|tapped)|^any target|^divided/.test(dmg[dmg.length - 1]) && !/^target (?:player|opponent)/.test(dmg[dmg.length - 1])) {
      const n = dmg.length > 2 ? num(dmg[1]) : 4; f.kill += oneOff ? 1 : Math.min(0.5, rate); f.dmg = Math.max(f.dmg, n); if (n >= 2) add("kill");
      if (/any target|target player|any (?:number of )?targets/.test(s)) { if (oneOff) f.burn = Math.max(f.burn, n); else f.burnEngine = Math.max(f.burnEngine, n * rate); add("burn"); }
    } else if (/return (?:up to \w+ )?(?:another )?target (?:attacking |nonland |nontoken |tapped )*(?:creature|permanent|nonland permanent)s?[^.]*to its owner's hand/.test(s) && !own) { f.kill += oneOff ? 0.5 : 0.2; f.dmg = 99; add("kill"); }
    else if (/(?:destroy|exile) (?:up to \w+ )?target (?:artifact|enchantment|noncreature permanent|artifact or enchantment|nonbasic land)/.test(s)) add("kill");
    if (/target [a-z, ]*(?:permanent|artifact|enchantment)/.test(s) && /destroy|exile|shuffles/.test(s)) f.wide = true;
    if (STEAL.test(s) && !/until end of turn/.test(s)) { f.kill += 1; f.dmg = 99; add("steal"); add("kill"); }
    if (/counter target (?!.{0,30}you control)[a-z, ]*(?:spell|ability)/.test(s)) add("counter");
    if (/destroy all (?:nonbasic )?lands|destroy target (?:nonbasic )?land\b|lands don't untap|each player sacrifices (?:\w+ )?lands|can't play lands|opponents control enter(?:s)? tapped/.test(s)) add("landhate");
    if (/take an extra turn/.test(s)) add("turns");
    if (/(?:hexproof|indestructible|shroud|protection from|phases? out|can't be countered)/.test(s) && /(?:creatures?|permanents?|commander|spells?|it|you) (?:[a-z' ]{0,40})?(?:gains?|have|has|get|phase|can't)|equipped creature|enchanted creature|target (?:creature|permanent)/.test(s) && !/^this (?:has|gains)/.test(s) && !/loses? (?:hexproof|indestructible)/.test(s)) add("protect");
    if (/choose new targets for (?:target|that)/.test(s)) add("protect");
    if (/search your library for (?:an?|up to \w+|any|two|three|x) (?!.{0,60}(?:\bland|plains|island|swamp|mountain|forest))[a-z', /-]*cards?/.test(s) || /search your library for a card/.test(s)) { add("tutor"); if (oneOff) f.draw += 1; else f.engine += 0.5; }
    if (/return[a-z0-9' ]*(?:cards?|permanent|creature)[a-z0-9', ]*from (?:your|a) graveyard|(?:cast|play) [a-z0-9', ]*from your graveyard|put (?:target|all) creature cards? from (?:a|all) graveyards? onto the battlefield/.test(s) && !/return this/.test(s)) { add("recur"); if (oneOff) f.draw += 0.8; else f.engine += 0.4 * Math.max(0.5, rate); }

    const face = dmg && /^(?:each opponent|each player|target (?:player|opponent)|that player|them|any target)/.test(dmg[dmg.length - 1]) ? (dmg.length > 2 ? num(dmg[1]) : 3) : 0, drain = s.match(re("(?:each opponent|target (?:opponent|player)|that player|defending player|they) loses? # life"));
    if (/each opponent|each player/.test(s) && (face || drain)) f.burnAll = true;
    if ((face || drain) && !/any target/.test(s)) { const n = (drain ? num(drain[1]) : face); if (oneOff) f.burn = Math.max(f.burn, n); else f.burnEngine = Math.max(f.burnEngine, n * Math.max(0.5, rate)); add("burn"); }
    const up = s.match(re("you gain # life"));
    if (up) { if (oneOff) f.gain += num(up[1]); else f.gainEngine += num(up[1]) * rate; if (num(up[1]) >= 3 || !oneOff) add("life"); }

    const tk = s.match(TOKEN), cp = tk ? null : s.match(COPY);
    if ((tk || cp) && !/(?:opponent|player|controller) creates/.test(s)) {
      const n = Math.min(6, num(tk?.[1] ?? cp?.[1]) * (each ? 4 : 1)), p = tk ? num(tk[2] === "x" ? "3" : tk[2]) : 3, t = tk ? num(tk[3] === "x" ? "3" : tk[3]) : 3;
      if (oneOff) f.tokens += n; else f.tokenEngine += Math.min(2, n * rate);
      f.tokenP = Math.max(f.tokenP, tk?.[2] === "0" ? 0 : p); f.tokenT = Math.max(f.tokenT, t); f.tokenFly ||= /flying/.test(s); add("token");
    }
    const gets = s.match(LORD) ?? (/you control|^other|^creatures/.test(s) ? s.match(EACH_OTHER) : null);
    if (gets) {
      const n = Math.min(4, num(gets[2]));
      if (/until end of turn/.test(s)) f.burst = Math.max(f.burst, n + (/trample/.test(s) ? 1 : 0)); else { f.all = Math.max(f.all, n); const w = gets[1].trim().split(" ").pop() ?? "", k = [...SINGULAR.keys()].find((x) => x.toLowerCase() === w); f.lord = k ? SINGULAR.get(k)! : null; }
      add("pump");
    } else if (/(?:equipped|enchanted) creature (?:gets|has)/.test(s)) { const k = s.match(/gets \+(\d+|x)\/\+(\d+|x)/), before = f.one; f.one += (k ? num(k[1]) : 0) + (/double strike/.test(s) ? 3 : 0) + (/flying|trample|can't be blocked|menace/.test(s) ? 1 : 0); if (f.one > before) add("pump"); }
    else if (/each creature gets \+1\/\+1 for each|attacking creatures? .{0,40}gets? \+|it gets \+1\/\+0 until end of turn for each/.test(s)) { f.all = Math.max(f.all, 2); add("pump"); }
    const cnt = s.match(re("puts? # (?:additional )?\\+1\\/\\+1 counters? on (each|all|target|it|this|another|up to|one|a creature|that)"));
    if (cnt) { const n = Math.min(4, num(cnt[1])); if (/each|all/.test(cnt[2])) f.all = Math.max(f.all, oneOff ? n : n * 0.8); else f.one += oneOff ? n : n * 1.5 * rate; add("pump"); }
    if (/^(?:\{[^:]*|)sacrifice (?:a|another|an) (?:creature|permanent|artifact)[^:]*:/.test(s)) add("outlet");
  }
  f.burn = Math.min(12, f.burn); f.burnEngine = Math.min(4, f.burnEngine); f.gainEngine = Math.min(4, f.gainEngine); f.gain = Math.min(12, f.gain); f.dmg = Math.min(99, f.dmg);
  if (hasX && /this (?:enters|deals)/.test(all) && creature && f.power < 3) { f.power = 4; f.tough = 4; }
  for (const k of ["draw", "engine", "kill", "tokens", "one"] as const) f[k] = Math.min(k === "engine" ? 2 : 6, f[k]);
  // Una tierra con un texto útil sigue siendo una tierra.
  if (land) f.roles &= bit("landhate") | bit("protect");

  // ---------- Tribus y temas ----------
  f.tribes = [...new Set([...(type.match(TRIBE_RE) ?? [])].map((t) => SINGULAR.get(t)!))];
  const raw = (b.x ?? "").replaceAll(b.n.split(" // ")[0], "").replaceAll(b.n.split(",")[0], "");
  f.cares = [...new Set([...(raw.match(TRIBE_RE) ?? [])].map((t) => SINGULAR.get(t)!))].filter((t) => new RegExp(`(?:${t}|${PLURAL[t] ?? `${t}s`})(?: creatures?| cards?| spells?| tokens?| permanents?)?(?: you control| you cast|s? (?:enters?|attacks?|dies)|,| card| spell|\\b)`).test(raw));
  if (/creatures? of the chosen type|choose a creature type|creature type of your choice|shares? a creature type/i.test(raw)) f.cares.push("*");
  for (const [k, t] of THEMES.entries()) if (THEME_RE[t].test(all) || (t === "artifacts" && /Artifact/.test(front) && !land) || (t === "enchantments" && /Enchantment/.test(front)) || (t === "voltron" && /Equipment|Aura/.test(front)) || (t === "spells" && spell)) f.themes |= 1 << k;
  f.fuss = Math.min(1, all.length / 420) * 0.6 + Math.min(1, (all.match(/: |choose|may |whenever|x /g)?.length ?? 0) / 6) * 0.4;
  return f;
}
