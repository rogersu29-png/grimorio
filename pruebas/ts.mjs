// Permite ejecutar los módulos de src/ con Node tal cual: añade la extensión que falta en los «import».
import { registerHooks } from "node:module";
registerHooks({ resolve(name, ctx, next) { try { return next(name, ctx); } catch (e) { if (name.startsWith(".") && !/\.\w+$/.test(name)) return next(`${name}.ts`, ctx); throw e; } } });
