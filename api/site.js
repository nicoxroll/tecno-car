// Todo lo que muestra la página, en un solo pedido. Así el navegador nunca le habla a la base:
// si está caída, contesta igual, con los datos que vienen con el sitio.
import { local, rows } from "./_data.js";

/** Lo que guarda el panel y se ve en la página. El resto de la configuración no sale del servidor. */
const SHOWN = [
  "maintenance_mode",
  "ai_chat_enabled",
  "main_hero_image",
  "main_hero_title",
  "main_hero_subtitle",
  "main_hero_description",
  "about_image",
  "about_description_1",
  "about_description_2",
  "about_amenities",
  "about_gallery",
  "catalog_sections",
  "catalog_hero_image",
  "catalog_hero_title",
  "catalog_hero_subtitle",
  "catalog_year",
  "catalog_filters",
  "company_phone",
  "company_hours_days",
  "company_hours_time",
  "footer_developed_by",
  "social_instagram",
  "social_facebook",
];

export async function GET() {
  const [config, services, products, gallery] = await Promise.all([
    rows(`site_config?select=key,value&key=in.(${SHOWN})`),
    rows("services?select=*&order=order.asc"),
    rows("products?select=*&order=id.asc"),
    rows("gallery_posts?select=*&order=created_at.desc&limit=6"),
  ]);
  return Response.json(
    {
      online: config !== null,
      config: Object.fromEntries((config ?? []).map((row) => [row.key, row.value])),
      services: services ?? local.services,
      products: products ?? local.products,
      gallery: gallery ?? [],
    },
    // Lo guarda la red de Vercel, no el navegador: casi nadie espera a la base y un cambio del panel
    // se ve en un minuto, o a la segunda visita.
    { headers: { "Cache-Control": "no-cache", "Vercel-CDN-Cache-Control": "max-age=60, stale-while-revalidate=600" } }
  );
}
