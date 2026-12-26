// El asistente contesta desde el servidor (api/chat.js): la clave de Gemini no
// llega al navegador.
import { ChatMessage } from "../types";

const SORRY =
  "Lo siento, tuve un problema al procesar tu consulta. Por favor intenta de nuevo.";

export const streamChat = async (
  history: ChatMessage[],
  currentMessage: string,
  onChunk: (text: string) => void,
  onComplete: (fullText: string, groundingUrls?: string[]) => void,
  onOffline: () => void
) => {
  const say = (text: string) => {
    onChunk(text);
    onComplete(text);
  };
  let fullText = "";

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: currentMessage.slice(0, 4000),
        history: history
          .filter((msg) => msg.text.trim())
          .slice(-20)
          .map((msg) => ({ role: msg.role, text: msg.text.slice(0, 8000) })),
      }),
    });
    if (!res.ok || !res.body) {
      const { error } = await res.json();
      return say(error || SORRY);
    }

    // Cada línea trae una parte del texto y, a veces, las páginas consultadas.
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    const urls = new Set<string>();
    let rest = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (rest + value).split("\n");
      rest = lines.pop() || "";
      for (const line of lines) {
        const part = JSON.parse(line);
        if (part.offline) return onOffline();
        if (part.error) return say(SORRY);
        part.urls?.forEach((url: string) => urls.add(url));
        if (part.text) {
          fullText += part.text;
          onChunk(fullText);
        }
      }
    }
    if (!fullText) return say(SORRY);
    onComplete(fullText, urls.size > 0 ? Array.from(urls) : undefined);
  } catch (error) {
    console.error("Assistant error:", error);
    // Sin conexión o con el servidor caído. Si ya había empezado a contestar, se avisa que se cortó.
    if (fullText) say(SORRY);
    else onOffline();
  }
};
