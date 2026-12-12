// Lantern of the Sunken Vault — hand-in program (Node 22, standard library
// only). Copies game/ and screenshots/ beside this file into /output and
// writes /output/dossier.json with the kit's vendored buildDossier, exactly
// as the grader re-builds it. Locally: MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(here, "game"), join(outDir, "game"), { recursive: true });
mkdirSync(join(outDir, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(outDir, "screenshots"), { recursive: true });
}

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, "dossier.json"), dossier);
  console.log("Lantern of the Sunken Vault: dossier.json written (" + dossier.length + " bytes) to " + outDir);
} catch (err) {
  console.error("main.ts: no dossier.json written: " + (err instanceof Error ? err.message : String(err)));
  process.exitCode = 1;
}
