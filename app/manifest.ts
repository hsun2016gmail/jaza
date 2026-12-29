import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "كاشير جازة",
    short_name: "جازة",
    description: "كاشير للحلاقة والكوفيهات ومحلات الخدمات بأكثر من فرع",
    lang: "ar",
    dir: "rtl",
    start_url: "/home",
    scope: "/",
    display: "standalone",
    background_color: "#f7f4f1",
    theme_color: "#ff6b00",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
