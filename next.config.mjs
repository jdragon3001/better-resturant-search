/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // `impit` (the scraper's HTTP client) is a native Rust addon that
    // webpack can't bundle. Keep it a plain node_modules require.
    serverComponentsExternalPackages: ["google-maps-review-scraper", "impit"],
  },
};

export default nextConfig;
