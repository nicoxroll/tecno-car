// El asistente de Merlano. Contesta de a poco: una línea de JSON por cada parte de la respuesta.
import { fail, gemini, refuse, text } from "./_gemini.js";

const WHO = `
You are the AI Assistant for "Merlano Tecnología Vehicular", a premier automotive technology shop located in Berisso, Argentina (Calle 7 #4143 e 163 y 164).
You are helpful, knowledgeable, and polite. 

The shop specializes in providing comprehensive solutions for all types of vehicles:
- **Multimedia:** Sales and installation of original and alternative multimedia centers (Android/CarPlay).
- **Locksmithing (Cerrajería):** Integral automotive locksmithing, including coded keys of all types.
- **Electronics:** General automotive electronics, diagnosis, and repairs. ECU/Injection diagnosis.
- **Electricity:** General electricity, repair of alternators and starters (burros de arranque).
- **Safety:** Integral Airbag and ABS service. Sales and installation of alarms (Positron G8, etc.).
- **Comfort:** Sales and installation of central locking (cierres centralizados), power windows (alza cristales - sales, installation, repair).
- **Batteries:** Sales and installation of multi-brand batteries.
- **Climate Control:** Integral repair of air conditioning and heating systems. **Specialized in:** Private vehicles, heavy machinery, buses, and agricultural equipment.
- **Tinting (Polarizados):** Integral service for vehicles and commercial/residential.

Your goal is to answer customer questions, recommend products based on their car model, and help them understand the benefits of the services.
If asked about opening hours, say Monday to Friday 09:00 - 18:00.
For complex technical questions about car compatibility or wiring, think deeply before answering.
Always reply in Spanish as the primary audience is in Argentina.
`;

const rows = (query) =>
  fetch(`${process.env.VITE_SUPABASE_URL}/rest/v1/${query}`, {
    headers: { apikey: process.env.VITE_SUPABASE_ANON_KEY },
    signal: AbortSignal.timeout(4000),
  }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Supabase: ${r.status}`))));

/** Lo que el panel cargó sobre el negocio y el catálogo. Sin base, el catálogo sale del archivo del sitio. */
async function business(site) {
  const [config, products] = await Promise.all([
    rows("site_config?select=value&key=eq.ai_knowledge_base").catch(() => []),
    rows("products?select=name,price,category,description&order=id")
      .catch(() => fetch(new URL("/data/products.json", site)).then((r) => r.json()))
      .catch(() => []),
  ]);
  return `
[INFORMACIÓN ADICIONAL DEL NEGOCIO]
${config[0]?.value ?? ""}

[CATÁLOGO DE PRODUCTOS DISPONIBLES]
${products.map((p) => `- ${p.name}: $${p.price} (${p.category}) - ${p.description}`).join("\n")}
`;
}

async function* lines(answer) {
  try {
    for await (const part of answer) {
      const urls = part.candidates?.[0]?.groundingMetadata?.groundingChunks?.map((c) => c.web?.uri).filter(Boolean);
      yield JSON.stringify({ text: part.text, urls }) + "\n";
    }
  } catch (e) {
    console.error("Gemini, a mitad de la respuesta:", e?.status, String(e?.message).slice(0, 300));
    yield JSON.stringify({ error: true }) + "\n";
  }
}

export async function POST(request) {
  const no = refuse(request, "chat", 30);
  if (no) return no;
  if (!gemini) {
    return fail(503, "En este momento el asistente no se encuentra disponible, enviar mensaje a 2213334444");
  }

  const body = await request.json().catch(() => null);
  const message = text(body?.message, 4000);
  const history = Array.isArray(body?.history) ? body.history.slice(-20) : [];
  if (!message || !history.every((t) => (t?.role === "user" || t?.role === "model") && text(t.text, 8000))) {
    return fail(400, "La consulta no es válida.");
  }
  // Gemini exige que empiece la persona, y el chat arranca con un saludo del asistente.
  while (history[0]?.role === "model") history.shift();

  try {
    const answer = await gemini.models.generateContentStream({
      model: "gemini-3-pro-preview",
      contents: [...history, { role: "user", text: message }].map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
      config: {
        systemInstruction: WHO + (await business(request.url)),
        thinkingConfig: { thinkingBudget: 32768 },
        tools: [{ googleSearch: {} }],
      },
    });
    return new Response(ReadableStream.from(lines(answer)).pipeThrough(new TextEncoderStream()), {
      headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch (e) {
    console.error("Gemini, chat:", e?.status, String(e?.message).slice(0, 300));
    return fail(502, "Lo siento, tuve un problema al procesar tu consulta. Por favor intenta de nuevo.");
  }
}
