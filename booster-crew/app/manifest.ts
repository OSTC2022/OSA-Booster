import type { MetadataRoute } from "next";

import { SITE_DESCRIPTION, SITE_LANG, SITE_NAME, SITE_NAME_EN } from "@/lib/site-brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} ${SITE_NAME_EN}`,
    short_name: SITE_NAME_EN,
    description: SITE_DESCRIPTION,
    lang: SITE_LANG,
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon-192.png?v=9", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png?v=9", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512-maskable.png?v=9", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
