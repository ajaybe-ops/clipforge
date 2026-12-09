const WORKER_URL = process.env.WORKER_URL ?? "http://localhost:8001";
const WORKER_TOKEN = process.env.WORKER_API_TOKEN ?? "change-me-in-production";

export class WorkerError extends Error {
  constructor(
    message: string,
    public status = 503,
  ) {
    super(message);
    this.name = "WorkerError";
  }
}

async function workerFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(`${WORKER_URL.replace(/\/$/, "")}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${WORKER_TOKEN}`,
        ...(init.headers ?? {}),
      },
      signal: controller.signal,
      cache: "no-store",
    });
    return response;
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unknown error";
    throw new WorkerError(
      `Worker service is unreachable (${reason}). Start it with \`docker compose --env-file .env -f infra/docker-compose.yml up -d worker\` or \`pnpm worker:api\`.`,
    );
  } finally {
    clearTimeout(timeout);
  }
}

async function expectOk(response: Response): Promise<Record<string, unknown>> {
  if (!response.ok) {
    let detail = `Worker returned ${response.status}`;
    try {
      const payload = (await response.json()) as { detail?: string };
      if (payload.detail) detail = payload.detail;
    } catch {
      // keep default
    }
    throw new WorkerError(detail, response.status);
  }
  return (await response.json().catch(() => ({}))) as Record<string, unknown>;
}

export async function triggerProcess(projectId: string): Promise<void> {
  const response = await workerFetch("/jobs/process", {
    method: "POST",
    body: JSON.stringify({ project_id: projectId }),
  });
  await expectOk(response);
}

export async function triggerClipRender(
  clipId: string,
  captionStyle?: string,
  exportPreset?: string,
): Promise<void> {
  const response = await workerFetch(`/jobs/clip/${clipId}/render`, {
    method: "POST",
    body: JSON.stringify({ caption_style: captionStyle, export_preset: exportPreset }),
  });
  await expectOk(response);
}

export async function getCapabilities(): Promise<Record<string, unknown> | null> {
  try {
    const response = await workerFetch("/capabilities", { method: "GET" });
    if (!response.ok) return null;
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}
