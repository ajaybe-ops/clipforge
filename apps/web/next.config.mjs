// Windows users without Developer Mode (or building from a OneDrive folder)
// can't create the symlinks that Next's standalone tracer needs. Docker builds
// keep standalone output, while `NEXT_DISABLE_STANDALONE=1` allows a local
// verification build on those machines.
const standalone = process.env.NEXT_DISABLE_STANDALONE !== "1";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  ...(standalone ? { output: "standalone" } : {}),
  transpilePackages: ["@clipforge/ui", "@clipforge/shared"],
  experimental: {
    serverComponentsExternalPackages: ["pg"],
  },
  images: {
    remotePatterns: [
      { protocol: "http", hostname: "localhost", port: "9000" },
      { protocol: "http", hostname: "127.0.0.1", port: "9000" },
      { protocol: "https", hostname: "**" },
    ],
  },
};

export default nextConfig;
