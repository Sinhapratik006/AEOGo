import Link from "next/link";
import { Card } from "@/components/ui";
import type { Website } from "@/db/schema";
import { githubAppConfig } from "@/lib/server/github-app";

/** Points to the GitHub section, where fixes are sent as pull requests and commits are checked. */
export function GithubLink({ site, isAdmin, about }: { site: Website; isAdmin: boolean; about: "fixes" | "commits" }) {
  if (about === "fixes" && !githubAppConfig() && !isAdmin) return null;
  const text =
    about === "fixes"
      ? site.githubRepo
        ? `Send these fixes to ${site.githubRepo} as a pull request your developer can merge.`
        : "Send these fixes to your developer as a GitHub pull request instead of copying them by hand."
      : site.repoName
        ? `Checking every push to ${site.repoName}. Manage commit checks and see recent commits in the GitHub section.`
        : "Connect your repo in the GitHub section to check your live site after every push.";
  return (
    <Card className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-ink-700">{text}</p>
      <Link href={`/dashboard/github?site=${site.id}`} className="shrink-0 text-sm font-semibold text-aurora-600 hover:underline">
        Open GitHub →
      </Link>
    </Card>
  );
}
