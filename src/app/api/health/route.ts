import { connection } from "next/server";

import { checkDatabase } from "@/server/services/health";

export async function GET() {
  await connection(); // answer per request rather than serving a build-time snapshot
  const database = await checkDatabase();
  const healthy = database.status !== "error";
  return Response.json(
    { status: healthy ? "ok" : "error", database },
    { status: healthy ? 200 : 503 },
  );
}
