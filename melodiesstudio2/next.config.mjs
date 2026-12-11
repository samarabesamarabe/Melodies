/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    // Le studio est une page autonome (public/studio.html) servie à l'adresse principale.
    return { beforeFiles: [{ source: "/", destination: "/studio.html" }] };
  },
  async headers() {
    return [
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
      { source: "/samples/:f*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
    ];
  },
};
export default nextConfig;
