import type { Metadata } from "next";
import type { ProjectDTO } from "@clipforge/shared";
import { listProjects } from "@/lib/queries";
import { StudioClient } from "@/components/studio/studio-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Studio",
  description:
    "Upload a long video or paste a YouTube link. ClipForge transcribes, scores and renders vertical clips locally.",
};

export default async function StudioPage() {
  let recent: ProjectDTO[] = [];
  let dbError: string | null = null;
  try {
    recent = await listProjects(12);
  } catch (error) {
    dbError = error instanceof Error ? error.message : String(error);
  }

  return <StudioClient recent={recent} dbError={dbError} />;
}
