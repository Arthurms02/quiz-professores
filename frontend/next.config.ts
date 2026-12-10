import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    const backendUrl = (process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
    return [
      {source: "/backend/:path*", destination: `${backendUrl}/:path*`},
      {source: "/ws/:path*", destination: `${backendUrl}/ws/:path*`},
    ];
  },
};

export default nextConfig;
