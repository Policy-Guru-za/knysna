import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Knysna Weather",
    short_name: "Knysna",
    start_url: "/",
    scope: "/",
    display: "standalone",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
