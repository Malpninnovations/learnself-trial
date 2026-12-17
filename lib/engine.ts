"use server";
import "server-only";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";

/** Starts one evidence-engine run on GitHub Actions (same job as the 30-minute schedule).
 *  Needs GITHUB_ENGINE_TOKEN in Vercel: a fine-grained token for this repo with "Actions: Read and write" only. */
export async function refreshMirrors(fd: FormData) {
  const me = await requireRole("teacher", "team");
  const back = String(fd.get("back") ?? (me.role === "teacher" ? "/guide" : "/admin"));
  const token = process.env.GITHUB_ENGINE_TOKEN;
  const repo = process.env.GITHUB_ENGINE_REPO ?? "Malpninnovations/learnself-campus";
  if (!token) redirect(`${back}?refresh=off`);
  const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/engine.yml/dispatches`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    body: JSON.stringify({ ref: "main" }),
    cache: "no-store",
  });
  redirect(`${back}?refresh=${res.status === 204 ? "ok" : "err"}`);
}
