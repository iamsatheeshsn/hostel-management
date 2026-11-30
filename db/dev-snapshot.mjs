// Runs the app locally on the bundled snapshot (no MySQL needed): http://localhost:3002
//   npm run dev:snapshot
import { spawn } from "node:child_process";

const env = { ...process.env, DATA_SNAPSHOT: "1", NEXT_DIST_DIR: ".next-snapshot", HMS_DISABLE_JOBS: process.env.HMS_DISABLE_JOBS ?? "" };
const child = spawn("npx", ["next", "dev", "--turbopack", "-p", process.env.PORT || "3002"], { env, stdio: "inherit", shell: process.platform === "win32" });
child.on("exit", (code) => process.exit(code ?? 0));
