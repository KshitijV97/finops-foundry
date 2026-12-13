/**
 * One app, deployed once per client (ADR-0011). Per-client differences come only from the
 * Vercel project's environment variables, set by the provisioner.
 * @type {import('next').NextConfig}
 */
const config = {
  // Workspace packages ship TypeScript source; Next compiles them with the app.
  transpilePackages: ["@atc/core", "@atc/qbo-connector", "@atc/sync-runner"],
  poweredByHeader: false,
  // Biome lints the whole repo (ADR-0007); type errors still fail the build.
  eslint: { ignoreDuringBuilds: true },
  webpack(webpackConfig) {
    // Packages use NodeNext-style `./x.js` imports that point at `./x.ts`.
    webpackConfig.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    return webpackConfig;
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default config;
