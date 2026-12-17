/**
 * Read-only GitHub calls for website changes. The token lives on the worker only.
 * Errors carry GitHub's message and status, never the token.
 */
export type RawCommit = { sha: string; at: Date; title: string; url: string };
export type CommitFile = { path: string; status: string; additions: number; deletions: number; patch: string | null };

export interface GitHub {
  listRepos(): Promise<{ fullName: string; homepage: string | null; defaultBranch: string | null; private: boolean }[]>;
  listCommits(repo: string, since: Date, until: Date): Promise<RawCommit[]>;
  commitFiles(repo: string, sha: string): Promise<CommitFile[]>;
}

export class GitHubError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

/**
 * GITHUB_OWNER (an org or user, for example "ali-web-agency") limits the repo list to that owner. Without it the
 * list also holds every public repo the account can see, because any token can read public repos.
 */
export function githubFromEnv(env = process.env): GitHub | null {
  return env.GITHUB_TOKEN ? new GitHubApi(env.GITHUB_TOKEN, env.GITHUB_OWNER?.trim() || null) : null;
}

const REPO = /^[\w.-]+\/[\w.-]+$/;

class GitHubApi implements GitHub {
  constructor(private token: string, private owner: string | null) {}

  private async call<T>(path: string): Promise<{ status: number; body: T }> {
    const res = await fetch(`https://api.github.com${path}`, {
      headers: { authorization: `Bearer ${this.token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "seo-team" },
      signal: AbortSignal.timeout(30_000),
    });
    const text = await res.text();
    if (res.status === 409) return { status: 409, body: [] as T }; // empty repo
    if (!res.ok) {
      let message = text.slice(0, 200);
      try { message = (JSON.parse(text) as { message?: string }).message ?? message; } catch {}
      throw new GitHubError(`GitHub ${res.status}: ${message}`, res.status);
    }
    return { status: res.status, body: JSON.parse(text) as T };
  }

  async listRepos() {
    const out: Awaited<ReturnType<GitHub["listRepos"]>> = [];
    if (this.owner && !/^[\w.-]+$/.test(this.owner)) throw new GitHubError("GITHUB_OWNER is not an org or user name", 0);
    // An org first; a 404 means the owner is a user.
    let base = this.owner ? `/orgs/${this.owner}/repos?type=all&` : "/user/repos?";
    for (let page = 1; page <= 10; page++) {
      let res;
      try {
        res = await this.call<{ full_name: string; homepage: string | null; default_branch: string; private: boolean }[]>(`${base}per_page=100&sort=pushed&page=${page}`);
      } catch (e) {
        if (this.owner && page === 1 && e instanceof GitHubError && e.status === 404 && base.startsWith("/orgs/")) { base = `/users/${this.owner}/repos?type=all&`; page = 0; continue; }
        throw e;
      }
      const { body } = res;
      for (const r of body) out.push({ fullName: r.full_name, homepage: r.homepage || null, defaultBranch: r.default_branch ?? null, private: r.private });
      if (body.length < 100) break;
    }
    return out;
  }

  /** The default branch, 2,000 at most, merge commits left out (they repeat the work of the commits they join). */
  async listCommits(repo: string, since: Date, until: Date) {
    if (!REPO.test(repo)) throw new GitHubError(`Not a repo name: ${repo}`, 0);
    const out: RawCommit[] = [];
    const params = new URLSearchParams({ since: since.toISOString(), until: until.toISOString(), per_page: "100" });
    for (let page = 1; page <= 20; page++) {
      params.set("page", String(page));
      const { status, body } = await this.call<{ sha?: string; html_url?: string; parents?: unknown[]; commit?: { message?: string; committer?: { date?: string }; author?: { date?: string } } }[]>(`/repos/${repo}/commits?${params}`);
      if (status === 409) break;
      for (const row of body) {
        if (!row.sha || (row.parents?.length ?? 0) > 1) continue;
        const at = new Date(row.commit?.committer?.date ?? row.commit?.author?.date ?? "");
        if (Number.isNaN(at.getTime())) continue;
        out.push({ sha: row.sha, at, title: (row.commit?.message ?? "").split("\n")[0].trim().slice(0, 200) || "Website update", url: row.html_url ?? "" });
      }
      if (body.length < 100) break;
    }
    return out;
  }

  async commitFiles(repo: string, sha: string) {
    if (!REPO.test(repo) || !/^[0-9a-f]{7,40}$/.test(sha)) throw new GitHubError("Bad repo or commit", 0);
    const { body } = await this.call<{ files?: { filename: string; status: string; additions: number; deletions: number; patch?: string }[] }>(`/repos/${repo}/commits/${sha}`);
    return (body.files ?? []).map((f) => ({ path: f.filename, status: f.status, additions: f.additions, deletions: f.deletions, patch: f.patch ?? null }));
  }
}
