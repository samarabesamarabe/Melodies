/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    // Le jeu est une page autonome (public/day.html) servie à l'adresse principale.
    return { beforeFiles: [{ source: "/", destination: "/day.html" }] };
  },
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] }];
  },
};
export default nextConfig;
