// El chat con los modelos gratis de NVIDIA, que se piden igual que los de OpenAI. La
// clave vive sólo en el servidor, como la de Gemini.
const key = process.env.NVIDIA_API_KEY?.trim();

// En orden. NVIDIA da de baja modelos sin avisar o los deja mudos: si uno no arranca,
// contesta el siguiente.
const MODELS = [
  "nvidia/nemotron-3.5-super-vl-120b-a12b",
  "nvidia/nemotron-3.5-lightning-30b-a3b",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
];

/** Cuánto se espera a que un modelo arranque, y a que termine. */
const PATIENCE = { start: 8_000, whole: 60_000 };

/** Lo que va escribiendo un modelo. */
async function* write(model, system, turns) {
  const late = new AbortController();
  const timer = setTimeout(() => late.abort(new Error("no arrancó a tiempo")), PATIENCE.start);
  try {
    const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      signal: AbortSignal.any([late.signal, AbortSignal.timeout(PATIENCE.whole)]),
      body: JSON.stringify({
        model,
        stream: true,
        max_tokens: 2048,
        temperature: 0.5,
        // Sin el razonamiento previo: hay alguien esperando.
        chat_template_kwargs: { enable_thinking: false },
        messages: [
          { role: "system", content: system },
          ...turns.map((t) => ({ role: t.role === "model" ? "assistant" : "user", content: t.text })),
        ],
      }),
    });
    if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);

    // Eventos `data: {…}`, uno por renglón; un renglón puede llegar partido en dos.
    const decoder = new TextDecoder();
    let rest = "";
    for await (const chunk of res.body) {
      const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
      rest = lines.pop();
      for (const line of lines) {
        const data = /^data:\s*(\{.*)/.exec(line)?.[1];
        if (!data) continue;
        const { choices, error } = JSON.parse(data);
        if (error) throw new Error(error.message);
        const text = choices?.[0]?.delta?.content;
        if (!text) continue;
        clearTimeout(timer);
        yield text;
      }
    }
  } finally {
    clearTimeout(timer);
  }
}

async function* ask(system, turns) {
  for (const model of MODELS) {
    let said = false;
    try {
      for await (const text of write(model, system, turns)) {
        said = true;
        yield text;
      }
      if (said) return;
      throw new Error("contestó vacío");
    } catch (e) {
      // Con algo ya dicho no se puede empezar de nuevo con otro.
      if (said) throw e;
      console.error(`NVIDIA, ${model}:`, String(e?.message).slice(0, 300));
    }
  }
  throw new Error("ningún modelo de NVIDIA contestó");
}

/** Contesta de a partes. Es null si no está la clave. */
export const nvidia = key ? ask : null;
