import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["@node-rs/argon2"],
  poweredByHeader: false,
  // Keep a visited page in the browser for 60 seconds, so going back to it is instant. The data changes once a day,
  // and every save calls revalidatePath, which clears these copies; auto-refresh uses router.refresh, which skips them.
  experimental: { staleTimes: { dynamic: 60 } },
  // Private app: keep every page off search engines.
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Referrer-Policy", value: "same-origin" }, { key: "X-Frame-Options", value: "DENY" }] }];
  },
};

export default nextConfig;
