const path = require("node:path");

module.exports = {
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: { cpus: 2 },
  outputFileTracingRoot: path.resolve(__dirname),
};
