// node --experimental-strip-types pruebas/catalogo.test.ts
// Los nombres del catálogo de mazos: tipos, torneos y mazos que no traen nombre.
import "./ts.mjs";
import assert from "node:assert/strict";
import { eventName, groupOfType, signature, typeLabel } from "../src/lib/shelfText.ts";

let n = 0;
const ok = (what: string, a: unknown, b: unknown) => { n++; assert.deepEqual(a, b, what); };
for (const [from, to] of [
  ["Regional Championship - SCG CON Los Angeles - Season 5 - Round 1 - Saturday - 9:00 am", "Regional Championship - SCG CON Los Angeles"],
  ["Regional Championship - SCG CON Portland, OR - Saturday - 9:00 am", "Regional Championship - SCG CON Portland, OR"],
  ["DEN24 Sat 9:00 - U.S. Regional Championship - presented by Laughing Dragon", "DEN24 U.S. Regional Championship"],
  ["Sat. 9:30 AM U.S. Regional Championship - Dreamhack Atlanta 2023", "U.S. Regional Championship - Dreamhack Atlanta 2023"],
  ["DH DAL Sa 9:30 US Regional Championship #6", "DH DAL US Regional Championship #6"],
  ["cEDH $5K Commander Celebration Package Presented by Heavy Play - SCG CON Los Angeles - October 9-11, 2026", "cEDH $5K Commander Celebration Package - SCG CON Los Angeles"],
  ["South America Magic Series - Regional Championship (Final Regional DIC 2022)", "South America Magic Series - Regional Championship"],
  ["Red Bull Untapped 2021 International Stop V [Japan Time -- RESCHEDULED]", "Red Bull Untapped 2021 International Stop V"],
  ["F2F Tour Championship -Calgary Cycle 1 (Regional Championship)", "F2F Tour Championship - Calgary Cycle 1 (Regional Championship)"],
  ["龙盾杯 MTG China Open S13 Regional Championship", "MTG China Open S13 Regional Championship"], ["标准杯3 / Standard Cup 3", "Standard Cup 3"], ["聚光灯系列赛：现实裂界 Magic Spotlight: Fracture", "Magic Spotlight: Fracture"],
  ["おそとでレガシーおかわり", "おそとでレガシーおかわり"], ["2026 ASIA VINTAGE CHAMPIONSHIP", "Asia Vintage Championship"], ["NEXT LEVEL PAUPER TOUR 2026 SÃO PAULO - POLAR JOGOS", "Next Level Pauper Tour 2026 São Paulo - Polar Jogos"], ["MTG OPEN USA", "MTG Open USA"], ["World Championship 32 in Atlanta, USA", "World Championship 32 in Atlanta, USA"], ["Modern Challenge 32", "Modern Challenge 32"], ["Pro Tour The Lord of the Rings", "Pro Tour The Lord of the Rings"],
  ["Ultimate Guard European Magic Series – Regional Championship 1 – Lille 2024", "Ultimate Guard European Magic Series – Regional Championship 1 – Lille 2024"], ["Кубок TOPdeck.Ru по Legacy - 2026", "Кубок TOPdeck.Ru по Legacy - 2026"]
]) ok(from, eventName(from), to);

const c = (name: string, es: string | null = null) => ({ name, es });
ok("dos cartas", signature({ lead: c("Hogaak, Arisen Necropolis", "Hogaak, necrópolis renacida"), mate: c("Stitcher's Supplier") }, "es"), "Hogaak, necrópolis renacida y Stitcher's Supplier");
ok("«e» delante de i", signature({ lead: c("A"), mate: c("Izoni, Thousand-Eyed", "Izoni, la de los mil ojos") }, "es"), "A e Izoni, la de los mil ojos");
ok("«y» delante de hie", signature({ lead: c("A"), mate: c("Iron", "Hierro") }, "es"), "A y Hierro");
ok("de una carta doble, la primera mitad", signature({ lead: c("Norman Osborn // Green Goblin"), mate: null }, "en"), "Norman Osborn");
ok("sin portada", signature({ lead: null, mate: null }, "es"), "Mazo sin nombre");
ok("tipos conocidos", [typeLabel("Theme Deck"), groupOfType("Theme Deck"), groupOfType("Commander Deck"), groupOfType("World Championship Deck"), groupOfType("Jumpstart")], ["Mazo temático", "start", "commander", "compete", "half"]);
ok("tipos que aún no existen", [typeLabel("Mystery Deck"), groupOfType("Mystery Deck"), groupOfType("New Commander Deck"), groupOfType("Arena Something")], ["Mystery Deck", "other", "commander", "digital"]);
console.log(`catálogo: ${n} comprobaciones correctas`);
