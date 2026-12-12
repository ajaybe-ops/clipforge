import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ProjectSnapshot } from "@clipforge/shared";
import { getProjectSnapshot } from "@/lib/queries";
import { isUuid } from "@/lib/validate";
import { JobView } from "@/components/jobs/job-view";

export const dynamic = "force-dynamic";

interface JobPageProps {
  params: { id: string };
}

export async function generateMetadata({ params }: JobPageProps): Promise<Metadata> {
  if (!isUuid(params.id)) return { title: "Reel not found" };
  try {
    const snapshot = await getProjectSnapshot(params.id);
    return {
      title: snapshot?.project.title ?? "Reel",
      description: "Live pipeline status for this reel.",
    };
  } catch {
    return { title: "Reel" };
  }
}

function DatabaseError({ detail }: { detail: string }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-20">
      <div className="rounded-lg border border-danger/30 bg-danger/[0.04] p-6">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-danger">
          Database offline
        </p>
        <h1 className="mt-2 font-serif text-2xl leading-tight tracking-[-0.02em] text-ink">
          The bay can&rsquo;t reach Postgres.
        </h1>
        <p className="mt-2 break-words font-mono text-[11px] leading-5 text-ink-secondary">
          {detail}
        </p>
        <Link
          href="/new"
          className="mt-5 inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-accent hover:underline"
        >
          ← Back to ingest
        </Link>
      </div>
    </div>
  );
}

export default async function JobPage({ params }: JobPageProps) {
  if (!isUuid(params.id)) notFound();

  let snapshot: ProjectSnapshot | null;
  try {
    snapshot = await getProjectSnapshot(params.id);
  } catch (error) {
    return <DatabaseError detail={error instanceof Error ? error.message : String(error)} />;
  }
  if (!snapshot) notFound();

  return <JobView initial={snapshot} />;
}
