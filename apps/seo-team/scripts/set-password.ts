/**
 * Sets the one owner password (Argon2id). Run where DATABASE_URL points at the app's database:
 *   pnpm set-password            asks for it
 *   docker exec -it <worker> pnpm set-password
 */
import { hash } from "@node-rs/argon2";
import { createInterface } from "node:readline/promises";
import { db, sql } from "../src/db";
import { settings } from "../src/db/schema";

async function ask(question: string) {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  // Hide what is typed.
  const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
  out._writeToOutput = (s: string) => out.output.write(s.includes(question) ? s : "");
  const answer = await rl.question(question);
  rl.close();
  process.stdout.write("\n");
  return answer;
}

const password = process.env.NEW_PASSWORD ?? (await ask("New password: "));
if (password.length < 12) {
  console.error("Use at least 12 characters.");
  process.exit(1);
}
if (!process.env.NEW_PASSWORD && (await ask("Again: ")) !== password) {
  console.error("The two passwords are different.");
  process.exit(1);
}
const passwordHash = await hash(password, { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 }); // Argon2id
await db.insert(settings).values({ passwordHash }).onConflictDoUpdate({ target: settings.onlyRow, set: { passwordHash } });
console.log("Password saved.");
await sql.end();
