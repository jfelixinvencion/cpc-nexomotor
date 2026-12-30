import { NextRequest, NextResponse } from "next/server";
import { isUuid } from "@/lib/auth/admin-rules";
import {
  handleAuthRoute,
  HttpError,
  requirePermission,
} from "@/lib/auth/require";
import { supabaseAdmin } from "@/lib/supabase/admin";

const MAX_IDS = 200;

type AccionEstado = "certificar" | "vender";

function parseBody(raw: unknown): { ids: string[]; accion: AccionEstado } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new HttpError("Cuerpo inválido. Envíe un objeto JSON.", 400);
  }

  const { ids, accion } = raw as { ids?: unknown; accion?: unknown };

  if (accion !== "certificar" && accion !== "vender") {
    throw new HttpError(
      'accion debe ser "certificar" o "vender".',
      400
    );
  }

  if (!Array.isArray(ids)) {
    throw new HttpError("Debe enviar una lista de ids.", 400);
  }
  if (ids.length === 0) {
    throw new HttpError("La lista de ids no puede estar vacía.", 400);
  }
  if (ids.length > MAX_IDS) {
    throw new HttpError(
      `Máximo ${MAX_IDS} registros por solicitud.`,
      400
    );
  }

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const value of ids) {
    if (typeof value !== "string" || !isUuid(value.trim())) {
      throw new HttpError("Todos los ids deben ser UUID válidos.", 400);
    }
    const id = value.trim();
    const key = id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(id);
  }

  if (unique.length === 0) {
    throw new HttpError("La lista de ids no puede estar vacía.", 400);
  }

  return { ids: unique, accion };
}

export async function POST(request: NextRequest) {
  return handleAuthRoute(request, async (session) => {
    const body = await request.json().catch(() => null);
    const { ids, accion } = parseBody(body);

    const now = new Date().toISOString();

    if (accion === "certificar") {
      await requirePermission(session, "logistica", "inversa", "certificar");

      const { data, error } = await supabaseAdmin
        .from("logistica_inversa")
        .update({ certificado_at: now })
        .in("id", ids)
        .is("certificado_at", null)
        .is("vendido_chatarrero_at", null)
        .not("fecha_registro_retorno", "is", null)
        .select("id");

      if (error) {
        console.error("[inversa-historial-estado] certificar:", error.message);
        throw new HttpError("No se pudo certificar los registros.", 500);
      }

      return respond(ids, data);
    }

    await requirePermission(session, "logistica", "inversa", "editar");

    const { data, error } = await supabaseAdmin
      .from("logistica_inversa")
      .update({ vendido_chatarrero_at: now })
      .in("id", ids)
      .not("certificado_at", "is", null)
      .is("vendido_chatarrero_at", null)
      .select("id");

    if (error) {
      console.error("[inversa-historial-estado] vender:", error.message);
      throw new HttpError(
        "No se pudo registrar la venta al chatarrero.",
        500
      );
    }

    return respond(ids, data);
  });
}

function respond(
  ids: string[],
  data: { id?: unknown }[] | null
): NextResponse {
  const updatedIds = (data ?? [])
    .map((row) => (typeof row.id === "string" ? row.id : String(row.id ?? "")))
    .filter((id) => id.length > 0);

  const updatedKeys = new Set(updatedIds.map((id) => id.toLowerCase()));
  const skippedIds = ids.filter((id) => !updatedKeys.has(id.toLowerCase()));

  return NextResponse.json(
    {
      success: skippedIds.length === 0,
      updatedIds,
      skippedIds,
      updatedCount: updatedIds.length,
      skippedCount: skippedIds.length,
      requestedCount: ids.length,
    },
    { status: skippedIds.length === 0 ? 200 : 207 }
  );
}
