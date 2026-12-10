const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "..");

const assets = [
  ["node_modules/jquery/dist/jquery.min.js", "public/js/jquery.min.js"],
  [
    "node_modules/bootstrap/dist/js/bootstrap.min.js",
    "public/js/bootstrap.min.js",
  ],
  ["node_modules/popper.js/dist/umd/popper.min.js", "public/js/popper.min.js"],
  [
    "node_modules/lightbox2/dist/js/lightbox.min.js",
    "public/js/lightbox.min.js",
  ],
  [
    "node_modules/lightbox2/dist/css/lightbox.min.css",
    "public/css/lightbox.min.css",
  ],
];

function hash(file) {
  return crypto
    .createHash("sha256")
    .update(fs.readFileSync(path.join(root, file)))
    .digest("hex");
}

let failed = false;

console.log("\nChecking vendor asset synchronization...\n");

for (const [source, destination] of assets) {
  try {
    if (hash(source) === hash(destination)) {
      console.log(`[PASS] ${destination}`);
    } else {
      console.error(`[FAIL] ${destination} is out of sync`);
      failed = true;
    }
  } catch (error) {
    console.error(`[FAIL] ${destination}: ${error.message}`);
    failed = true;
  }
}

if (failed) {
  console.error("\nAsset verification failed.");
  console.error("Run npm run build:vendor and try again.\n");
  process.exitCode = 1;
} else {
  console.log("\nAll vendor assets are synchronized.\n");
}
