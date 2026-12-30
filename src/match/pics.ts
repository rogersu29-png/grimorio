import { createContext, useContext } from "react";

/** Lo que la mesa necesita de una carta de verdad: su imagen y su texto. Las de la casa no están aquí y usan su dibujo. */
export interface Pic { url: string | null; text: string; type: string }
export const Pics = createContext<Record<string, Pic>>({});
export const usePic = (key: string): Pic | undefined => useContext(Pics)[key];
