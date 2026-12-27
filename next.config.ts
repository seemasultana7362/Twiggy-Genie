import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/mcp",
        destination: "/mcp",
      },
    ];
  },
};

export default nextConfig;
