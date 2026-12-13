import { execFile } from "node:child_process";

export type LocalCliProvider = "claude-cli" | "codex-cli";

const CLAUDE_PATHS = [
  process.env.CLAUDE_CLI_PATH,
  "/opt/homebrew/bin/claude",
  "/usr/local/bin/claude",
  "claude",
].filter((p): p is string => Boolean(p));

const CODEX_PATHS = [
  process.env.CODEX_CLI_PATH,
  `${process.env.HOME ?? ""}/.local/bin/codex`,
  "/opt/homebrew/bin/codex",
  "/usr/local/bin/codex",
  "codex",
].filter((p): p is string => Boolean(p));

/**
 * Strictly restricts local subscription CLI bridges to localhost development.
 * Never active on Vercel or public internet hosts.
 */
export function isLocalhostRequest(request: Request): boolean {
  if (process.env.VERCEL === "1" || process.env.DETENT_DISABLE_LOCAL_CLI === "1") {
    return false;
  }
  const host = (request.headers.get("host") ?? "").toLowerCase();
  return (
    host.startsWith("localhost:") ||
    host === "localhost" ||
    host.startsWith("127.0.0.1:") ||
    host === "127.0.0.1" ||
    host.startsWith("[::1]")
  );
}

function runBinary(
  candidates: string[],
  args: string[],
  stdinText: string,
  timeoutMs: number,
): Promise<string> {
  return new Promise((resolve, reject) => {
    let idx = 0;

    const tryNext = () => {
      if (idx >= candidates.length) {
        reject(new Error("Local CLI binary not found on host"));
        return;
      }
      const bin = candidates[idx++];
      const child = execFile(
        bin,
        args,
        {
          timeout: timeoutMs,
          maxBuffer: 4 * 1024 * 1024,
          env: {
            ...process.env,
            NO_COLOR: "1",
          },
        },
        (err, stdout, stderr) => {
          if (err) {
            const code = (err as NodeJS.ErrnoException).code;
            if (code === "ENOENT" && idx < candidates.length) {
              tryNext();
              return;
            }
            reject(
              new Error(
                `Local CLI failed (${bin}): ${stderr?.trim().slice(0, 180) || err.message}`,
              ),
            );
            return;
          }
          resolve(stdout);
        },
      );

      if (child.stdin) {
        child.stdin.write(stdinText);
        child.stdin.end();
      }
    };

    tryNext();
  });
}

/**
 * Calls the developer's locally logged-in Claude Code or Codex CLI in non-interactive
 * prompt mode (`execFile`, zero shell interpolation). Localhost-only.
 */
export async function callLocalSubCli(
  provider: LocalCliProvider,
  systemPrompt: string,
  userPrompt: string,
): Promise<string> {
  const combinedPrompt = `${systemPrompt}\n\nUSER REQUEST:\n${userPrompt}\n\nReturn ONLY a single valid JSON object with no markdown prose before or after.`;

  if (provider === "claude-cli") {
    const model = process.env.DETENT_CLAUDE_CLI_MODEL?.trim() || "haiku";
    return runBinary(
      CLAUDE_PATHS,
      ["-p", "--model", model, combinedPrompt],
      "",
      45000,
    );
  }

  // codex-cli (non-interactive `codex exec` reading prompt via stdin `-`)
  const model = process.env.DETENT_CODEX_CLI_MODEL?.trim();
  const args = ["exec", "--skip-git-repo-check"];
  if (model) {
    args.push("-m", model);
  }
  args.push("-");
  return runBinary(CODEX_PATHS, args, combinedPrompt, 60000);
}
