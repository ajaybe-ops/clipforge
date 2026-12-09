import { Check, Minus, Sparkles, X } from "lucide-react";

const ROWS: Array<{ label: string; clipforge: boolean | string; opus: boolean | string }> = [
  { label: "Price for unlimited clips", clipforge: "$0 forever", opus: "Paid tiers / credits" },
  { label: "Open source (AGPL)", clipforge: true, opus: false },
  { label: "Self-hosted & offline", clipforge: true, opus: false },
  { label: "Watermark-free exports", clipforge: true, opus: "Plan-dependent" },
  { label: "Bring your own GPU", clipforge: true, opus: false },
  { label: "Five-axis virality breakdown", clipforge: true, opus: false },
  { label: "Three thumbnail variants per clip", clipforge: true, opus: "Limited" },
  { label: "YouTube URL import", clipforge: true, opus: true },
  { label: "REST API + webhooks", clipforge: true, opus: "Higher tiers" },
  { label: "Your footage leaves your machine", clipforge: "Never", opus: "Cloud upload" },
];

function Cell({ value }: { value: boolean | string }) {
  if (value === true) {
    return (
      <span className="inline-flex items-center gap-1.5 text-emerald-300">
        <Check className="h-4 w-4" /> Yes
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <X className="h-4 w-4" /> No
      </span>
    );
  }
  return <span className="text-muted-foreground">{value}</span>;
}

export function Comparison() {
  return (
    <section className="relative border-t border-white/[0.06] py-20 sm:py-28">
      <div className="mx-auto w-full max-w-5xl px-5 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="section-label">Honest comparison</span>
          <h2 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">
            Match the quality. Delete the invoice.
          </h2>
          <p className="mt-3 text-sm text-muted-foreground">
            Opus Clip is a polished product. ClipForge is the open-source escape hatch
            for people who want the same workflow on their own hardware.
          </p>
        </div>

        <div className="mt-10 overflow-hidden rounded-2xl border border-white/[0.08]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/[0.08] bg-white/[0.03]">
                <th className="px-5 py-4 text-left font-medium text-muted-foreground">Capability</th>
                <th className="px-5 py-4 text-left">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <span className="grid h-5 w-5 place-items-center rounded bg-gradient-to-br from-violet-500 to-fuchsia-500">
                      <Sparkles className="h-3 w-3 text-white" />
                    </span>
                    ClipForge
                  </span>
                </th>
                <th className="px-5 py-4 text-left font-medium text-muted-foreground">
                  Typical cloud clipper
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row, index) => (
                <tr
                  key={row.label}
                  className={index % 2 === 0 ? "bg-transparent" : "bg-white/[0.015]"}
                >
                  <td className="border-t border-white/[0.06] px-5 py-3.5 text-muted-foreground">
                    {row.label}
                  </td>
                  <td className="border-t border-white/[0.06] px-5 py-3.5">
                    <Cell value={row.clipforge} />
                  </td>
                  <td className="border-t border-white/[0.06] px-5 py-3.5">
                    <Cell value={row.opus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-5 text-muted-foreground">
          <Minus className="mt-0.5 h-3 w-3 shrink-0" />
          Competitor details reflect publicly advertised plans and change often. Verify before
          buying. The point is not the logo — it is that you can own this pipeline.
        </p>
      </div>
    </section>
  );
}
