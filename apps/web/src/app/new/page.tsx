import type { Metadata } from "next";
import { IngestView } from "@/components/ingest/ingest-view";

export const metadata: Metadata = {
  title: "New reel",
  description:
    "Drop a long video or paste a YouTube link. ClipForge transcribes, scores, reframes and captions it on your machine.",
};

export default function NewReelPage() {
  return <IngestView />;
}
