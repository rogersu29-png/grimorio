import type { Deck } from "./decks";
import type { Game } from "./simulator";

/** La prueba de cada mazo sigue ahí al ir a otra pantalla. Se pierde al cerrar la app o si cambia el mazo. */
export const games = new Map<string, { list: string; game: Game }>();
export const listOf = (deck: Deck) => deck.cards.filter((r) => r.board !== "side").map((r) => `${r.board}:${r.card.id}:${r.quantity}`).sort().join();
/** En qué turno se dejó la prueba de un mazo. 0: no hay ninguna a medias. */
export const turnOf = (deck: Deck) => { const g = games.get(deck.id); return g && g.list === listOf(deck) ? g.game.turn : 0; };
