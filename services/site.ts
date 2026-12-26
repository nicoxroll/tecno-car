// Lo que muestra la página llega en un solo pedido a api/site.js. El navegador no le habla a la
// base: sólo lo hacen el panel y el registro de un pedido, y sólo si la base está en línea.
import { useEffect, useState } from "react";
import { Product, Service } from "../types";

export interface Site {
  /** Si la base contestó. Sin base no se registran pedidos ni abre el panel. */
  online: boolean;
  /** Lo que se cargó en el panel; lo que falta usa el texto que trae cada sección. */
  config: Record<string, string | undefined>;
  services: Service[];
  products: Product[];
  gallery: {
    id: string;
    image_url: string;
    title: string;
    description?: string;
    instagram_url?: string;
    platform?: string;
  }[];
}

const get = (url: string) =>
  fetch(url).then((r) =>
    r.ok ? r.json() : Promise.reject(new Error(`${url}: ${r.status}`))
  );

/** Si ni el servidor contesta, quedan los archivos del sitio. */
const local = async (): Promise<Site> => ({
  online: false,
  config: {},
  services: await get("/data/services.json").catch(() => []),
  products: await get("/data/products.json").catch(() => []),
  gallery: [],
});

let site: Site | null = null;
let loading: Promise<Site> | undefined;

/** Las listas que el panel guarda como texto. */
export const parse = <T>(value: string | undefined, fallback: T): T => {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
};

/** Los datos del sitio, o null mientras llegan. Se piden una sola vez por visita. */
export const useSite = () => {
  const [value, setValue] = useState(site);
  useEffect(() => {
    loading ??= get("/api/site").catch(local);
    loading.then((loaded) => setValue((site = loaded)));
  }, []);
  return value;
};

// El teléfono del negocio mientras el panel no tenga otro cargado. Se cambia sólo acá:
// como se lee en la página y como lo pide WhatsApp, con todos los números juntos.
const PHONE = "+54 221 333 4444";
const WHATSAPP = "5492213334444";

/** El teléfono y el enlace para escribirle, con el mensaje ya puesto. */
export const usePhone = () => {
  const phone = useSite()?.config.company_phone;
  const number = phone?.replace(/\D/g, "") || WHATSAPP;
  return {
    phone: phone || PHONE,
    whatsapp: (message?: string) =>
      `https://wa.me/${number}${
        message ? `?text=${encodeURIComponent(message)}` : ""
      }`,
  };
};
