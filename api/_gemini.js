// Lo común a las funciones del asistente. La clave de Gemini vive sólo en el
// servidor: al navegador le llega la respuesta, nunca la clave.
import { GoogleGenAI } from "@google/genai";

// VITE_API_KEY es el nombre viejo. Con ese prefijo Vite la puede copiar al código
// público: conviene cargarla como GEMINI_API_KEY y borrar la otra.
const key = process.env.GEMINI_API_KEY || process.env.VITE_API_KEY;
export const gemini = key ? new GoogleGenAI({ apiKey: key }) : null;

export const fail = (status, error) => Response.json({ error }, { status });

/** Un texto con algo escrito y de un largo razonable, o null. */
export const text = (v, max) => (typeof v === "string" && v.trim() && v.length <= max ? v : null);

/** Cuándo pidió cada persona. Cada instancia lleva su cuenta: frena el abuso, no es exacta. */
const asked = new Map();

/**
 * Atiende sólo a las páginas de este sitio y hasta `max` pedidos por persona cada
 * diez minutos, porque cada respuesta se paga. Devuelve el rechazo, o null si puede seguir.
 */
export function refuse(request, what, max) {
  const host = request.headers.get("host");
  if (!host || !request.headers.get("origin")?.endsWith(`//${host}`)) return fail(403, "Este servicio es sólo para el sitio.");
  const who = `${what} ${request.headers.get("x-real-ip")}`;
  const now = Date.now();
  if (asked.size > 2000) asked.clear();
  const recent = (asked.get(who) ?? []).filter((t) => now - t < 600_000);
  if (recent.length >= max) return fail(429, "Estamos recibiendo muchas consultas. Por favor intente nuevamente en unos minutos.");
  asked.set(who, [...recent, now]);
  return null;
}
