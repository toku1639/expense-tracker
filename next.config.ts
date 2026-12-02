import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  reloadOnOnline: true,
  // タブ遷移のたびに SW 経由キャッシュすると体感が重くなることがある
  cacheOnFrontEndNav: false,
  workboxOptions: {
    disableDevLogs: true,
    // 巨大なフォント precache を避け、初回・更新時の待ちを短縮
    exclude: [/\.map$/, /\/media\/.*\.woff2$/],
  },
});

const nextConfig: NextConfig = {
  reactCompiler: true,
  output: "export",
  trailingSlash: true,
};

export default withPWA(nextConfig);
