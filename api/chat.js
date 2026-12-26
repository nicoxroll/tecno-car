// El asistente de Merlano. Contesta de a poco: una línea de JSON por cada parte de la respuesta.
import { local, rows } from "./_data.js";
import { fail, gemini, refuse, text } from "./_gemini.js";
import { nvidia } from "./_nvidia.js";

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

/** Gemini busca en Google; los modelos de NVIDIA, no. */
const OFFLINE = `
You can't look anything up on the web. If you are not sure about a compatibility, a price or a wiring detail, say so and suggest checking it with the shop.
`;

/** Lo que el panel cargó sobre el negocio y el catálogo. Sin base, el catálogo sale del archivo del sitio. */
async function business() {
  const [config, products] = await Promise.all([
    rows("site_config?select=value&key=eq.ai_knowledge_base"),
    rows("products?select=name,price,category,description&order=id"),
  ]);
  return `
[INFORMACIÓN ADICIONAL DEL NEGOCIO]
${config?.[0]?.value ?? ""}

[CATÁLOGO DE PRODUCTOS DISPONIBLES]
${(products ?? local.products).map((p) => `- ${p.name}: $${p.price} (${p.category}) - ${p.description}`).join("\n")}
`;
}

/** Las partes de la respuesta: de NVIDIA, si está su clave; si no está o no arranca, de Gemini. */
async function* answer(system, turns) {
  if (nvidia) {
    let said = false;
    try {
      for await (const part of nvidia(system + OFFLINE, turns)) {
        said = true;
        yield { text: part };
      }
      return;
    } catch (e) {
      if (said || !gemini) throw e;
      console.error("Chat, sigue Gemini:", String(e?.message).slice(0, 300));
    }
  }
  const parts = await gemini.models.generateContentStream({
    model: "gemini-3.1-pro-preview",
    contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    config: {
      systemInstruction: system,
      tools: [{ googleSearch: {} }],
    },
  });
  for await (const part of parts) {
    const urls = part.candidates?.[0]?.groundingMetadata?.groundingChunks?.map((c) => c.web?.uri).filter(Boolean);
    yield { text: part.text, urls };
  }
}

const HEADERS = { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" };

async function* lines(first, parts) {
  try {
    for (let part = first; !part.done; part = await parts.next()) yield JSON.stringify(part.value) + "\n";
  } catch (e) {
    console.error("Chat, a mitad de la respuesta:", e?.status, String(e?.message).slice(0, 300));
    yield JSON.stringify({ error: true }) + "\n";
  }
}

/** Nadie puede contestar. No es un error de la página: ella muestra los servicios y el WhatsApp. */
const offline = () => new Response('{"offline":true}\n', { headers: HEADERS });

export async function POST(request) {
  const no = refuse(request, "chat", 30);
  if (no) return no;
  if (!nvidia && !gemini) return offline();

  const body = await request.json().catch(() => null);
  const message = text(body?.message, 4000);
  const history = Array.isArray(body?.history) ? body.history.slice(-20) : [];
  if (!message || !history.every((t) => (t?.role === "user" || t?.role === "model") && text(t.text, 8000))) {
    return fail(400, "La consulta no es válida.");
  }
  // Gemini exige que empiece la persona, y el chat arranca con un saludo del asistente.
  while (history[0]?.role === "model") history.shift();

  try {
    const parts = answer(WHO + (await business()), [...history, { role: "user", text: message }]);
    // Con la primera parte ya se sabe que alguien contesta.
    const first = await parts.next();
    return new Response(ReadableStream.from(lines(first, parts)).pipeThrough(new TextEncoderStream()), {
      headers: HEADERS,
    });
  } catch (e) {
    console.error("Chat:", e?.status, String(e?.message).slice(0, 300));
    return offline();
  }
}
