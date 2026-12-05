"use server";

import { requireWorkspaceSession } from "@/services/auth/authorization";

import { DocumentIngestionService } from "@/services/ingestion/document-ingestion";
import { ingestionRequestSchema } from "@/services/ai/resource-limits";

export async function ingestDocumentAction(data: {
  text: string;
  metadata?: Record<string, unknown>;
  chunkingOptions?: { maxChunkSize?: number; overlap?: number };
}) {
  const parsed = ingestionRequestSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: "Validation failed", details: parsed.error.format() };
  }

  let session: Awaited<ReturnType<typeof requireWorkspaceSession>>;
  try {
    session = await requireWorkspaceSession();
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unauthorized: Missing or invalid secure session on server."
    };
  }

  const tenantId = session.user.workspaceId;
  const userId = session.user.id;

  try {
    const ingestionService = new DocumentIngestionService();
    const requestId = `req-act-ingest-${Date.now()}`;

    const result = await ingestionService.ingestDocument(
      parsed.data.text, parsed.data.metadata, parsed.data.chunkingOptions, { tenantId, userId, requestId },
    );

    return { success: result.success, result };
  } catch (err: unknown) {
    console.error("[ingestDocumentAction Error]:", err);
    return { success: false, error: err instanceof Error ? err.message : "Internal Server Error" };
  }
}
