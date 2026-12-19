// Verify the same directory CDK stages for Lambda, before uploading it to S3.
import { lstatSync, readdirSync, readlinkSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("./.build/app/", import.meta.url));
const mib = 1024 * 1024;
const issues = [];
let bytes = 0;
function inspect(dir) {
  for (const file of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, file.name);
    if (/^\.env($|\.)|^\.deploy\.env$/.test(file.name)) issues.push("private settings in bundle");
    if (file.isDirectory()) inspect(path);
    else bytes += lstatSync(path).size;
  }
}
inspect(root);
for (const name of ["server.js", "run.sh", ".next/BUILD_ID", "public/geo/streets/new-delhi.bin"]) {
  if (!lstatSync(join(root, name), {throwIfNoEntry: false})?.isFile()) issues.push("missing " + name);
}
for (const name of ["public/public", ".next/static/static", "showcase", ".cache", "cloud", "watch", "docs"]) {
  if (lstatSync(join(root, name), {throwIfNoEntry: false})) issues.push("unexpected " + name);
}
if (readlinkSync(join(root, ".next/cache")) !== "/tmp/cache") issues.push("missing writable Next.js cache");
console.log("Lambda app size", (bytes / mib).toFixed(1), "MiB uncompressed");
// Reserve 10 MiB of Lambda's 250 MiB uncompressed limit for the adapter layer.
if (bytes > 240 * mib) issues.push("app exceeds the 240 MiB package budget");
if (issues.length) throw new Error(issues.join(", "));
