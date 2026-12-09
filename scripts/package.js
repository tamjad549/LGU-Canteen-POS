const fs = require("fs");
const path = require("path");
(async () => {
  const { ZipArchive } = await import("archiver");
  const root = path.join(__dirname, ".."),
    out = path.join(root, "../LGU-Canteen-POS.zip");
  const zip = new ZipArchive({ zlib: { level: 9 } }),
    stream = fs.createWriteStream(out);
  zip.pipe(stream);
  const excluded = new Set([
    "node_modules",
    ".next",
    ".git",
    ".sites-runtime",
    "backups",
    "test-results",
    "state",
  ]);
  let count = 0;
  function add(dir) {
    for (const ent of fs
      .readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))) {
      if (
        excluded.has(ent.name) ||
        ent.name.endsWith(".zip") ||
        ent.name === ".env" ||
        (ent.name.startsWith(".env.") && ent.name !== ".env.example")
      )
        continue;
      const file = path.join(dir, ent.name),
        relative = path.relative(root, file).replaceAll("\\", "/");
      if (relative === "printer/config.json") continue;
      if (ent.isDirectory()) add(file);
      else if (ent.isFile()) {
        zip.file(file, { name: "LGU-Canteen-POS/" + relative });
        count++;
      }
    }
  }
  add(root);
  await new Promise((resolve, reject) => {
    stream.on("close", resolve);
    stream.on("error", reject);
    zip.on("error", reject);
    zip.finalize();
  });
  console.log(
    `Packaged ${count} files: ${out} (${fs.statSync(out).size} bytes)`,
  );
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
