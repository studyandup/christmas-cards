import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  // No Next.js badge in the corner of local screen recordings.
  devIndicators: false,
  // OpenNext 需要 .next/standalone 目录来打包 Worker
  output: "standalone",
};

export default nextConfig;
