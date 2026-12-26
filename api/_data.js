// De dónde salen los datos del sitio: la base de Supabase y, si no contesta, los archivos de public/data.
import products from "../public/data/products.json" with { type: "json" };
import services from "../public/data/services.json" with { type: "json" };

export const local = { products, services };

/** Las filas de una consulta, o null si la base no contesta en 4 segundos. */
export const rows = (query) =>
  fetch(`${process.env.VITE_SUPABASE_URL}/rest/v1/${query}`, {
    headers: { apikey: process.env.VITE_SUPABASE_ANON_KEY },
    signal: AbortSignal.timeout(4000),
  })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .catch((e) => {
      console.error("Supabase:", query.split("?")[0], e?.cause?.code ?? e?.message);
      return null;
    });
