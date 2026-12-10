import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Database, TriangleAlert } from "lucide-react";
import type { ProjectSnapshot } from "@clipforge/shared";
import { getProjectSnapshot } from "@/lib/queries";
import { isUuid } from "@/lib/validate";
import { ProjectView } from "@/components/project/project-view";

export const dynamic = "force-dynamic";

interface ProjectPageProps {
  params: { id: string };
}

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  if (!isUuid(params.id)) return { title: "Project not found" };
  try {
    const snapshot = await getProjectSnapshot(params.id);
    return {
      title: snapshot?.project.title ?? "Project",
      description: "Live pipeline status, scored clips and downloads.",
    };
  } catch {
    return { title: "Project" };
  }
}

function DatabaseError({ detail }: { detail: string }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-20">
      <div className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.06] p-6">
        <div className="flex items-center gap-3">
          <Database className="h-5 w-5 text-amber-300" />
          <h1 className="text-lg font-semibold text-amber-100">Postgres is not reachable</h1>
        </div>
        <p className="mt-3 text-sm leading-6 text-amber-100/75">
          Start the database and apply the migrations, then reload this page:
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-black/30 p-3 font-mono text-[11px] text-amber-100/70">
          {"pnpm dev:local   # local Postgres, migrations, seed\n" +
            "docker compose --env-file .env -f infra/docker-compose.yml up -d postgres   # full stack"}
        </pre>
        <p className="mt-3 flex items-start gap-1.5 font-mono text-[10px] text-amber-100/40">
          <TriangleAlert className="mt-0.5 h-3 w-3 shrink-0" />
          {detail}
        </p>
        <Link
          href="/studio"
          className="mt-5 inline-flex items-center gap-1.5 text-xs text-amber-200 hover:text-amber-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to studio
        </Link>
      </div>
    </div>
  );
}

export default async function ProjectPage({ params }: ProjectPageProps) {
  if (!isUuid(params.id)) notFound();

  let snapshot: ProjectSnapshot | null;
  try {
    snapshot = await getProjectSnapshot(params.id);
  } catch (error) {
    return <DatabaseError detail={error instanceof Error ? error.message : String(error)} />;
  }
  if (!snapshot) notFound();

  return <ProjectView initialSnapshot={snapshot} />;
}
