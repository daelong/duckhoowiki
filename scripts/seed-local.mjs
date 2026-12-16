import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const context = execFileSync("docker", ["context", "show"], { encoding: "utf8" }).trim();
const [details] = JSON.parse(execFileSync("docker", ["context", "inspect", context], { encoding: "utf8" }));
const host = details?.Endpoints?.docker?.Host ?? "";
if (!host.startsWith("unix:///") && !host.startsWith("npipe:////./pipe/")) {
  throw new Error("The W1-04 fixture can only be seeded into a local Docker context.");
}

const seed = process.argv.includes("--recap") ? "tower_of_god_recap" : "tower_of_god_demo";
const fixture = readFileSync(new URL(`../supabase/fixtures/${seed}.sql`, import.meta.url));
execFileSync("docker", [
  "--context", context, "exec", "-i", "supabase_db_duckhoowiki",
  "psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "--single-transaction", "-U", "postgres", "-d", "postgres",
], { input: fixture, stdio: ["pipe", "inherit", "inherit"] });
console.log(`Loaded local fixture: ${seed}.`);
