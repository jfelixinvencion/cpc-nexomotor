import { isSkuExcluido } from "@/lib/repuestos-clasificacion";
import {
  canonicalizeEstadoRepuesto,
  displayEstadoRepuesto,
  normalizeEstadoKey,
} from "@/lib/logistica-inversa-estado";

export { normalizeEstadoKey } from "@/lib/logistica-inversa-estado";

export const INVERSA_PAGE_SIZE = 1000;
export const LINEA_FECHA_YMD_RE = /^(\d{4})-(\d{2})-(\d{2})/;
export const SIN_CATEGORIA = "Sin categoría";

export const CUBOS = [
  "devuelto",
  "pendiente",
  "no_retornable",
  "otro",
] as const;
export type CuboInversa = (typeof CUBOS)[number];

export const ESTADOS_NORM = [
  "ENTREGADO",
  "NO RETORNABLE",
  "NO DEVUELTO",
  "PENDIENTE",
  "NO LOCALIZADO",
  "OTRO",
] as const;
export type EstadoNorm = (typeof ESTADOS_NORM)[number];

export const ANTIGUEDAD_BUCKETS = ["0-30", "31-60", "61-90", "90+"] as const;
export type AntiguedadBucket = (typeof ANTIGUEDAD_BUCKETS)[number];

export const CALIDAD_FILTROS = [
  "sin_valorizar",
  "sin_categoria",
  "otro_estado",
] as const;
export type CalidadFiltro = (typeof CALIDAD_FILTROS)[number];

export type InversaRawRow = {
  id: string;
  ot_id: number | string | null;
  ot_numero: string | number | null;
  placa: string | null;
  linea_codigo: string | null;
  linea_descripcion: string | null;
  linea_cantidad: number | string | null;
  linea_fecha_entrega: string | null;
  estado_repuesto: string | null;
  estado_ot?: string | null;
  observaciones: string | null;
  vendido_chatarrero_at: string | null;
  fecha_registro_retorno: string | null;
};

export type RepuestoCostoRow = {
  codigo: string | null;
  stock: number | string | null;
  costo_unitario_soles: number | string | null;
};

export type ClasificacionCategoriaRow = {
  codigo: string | null;
  categoria: string | null;
};

export type EnrichedInversaLine = {
  id: string;
  otKey: string | null;
  otNumero: string | null;
  placa: string | null;
  codigo: string;
  descripcion: string | null;
  cantidad: number | null;
  fechaEntrega: string | null;
  mes: string | null;
  estadoRaw: string | null;
  estadoNorm: EstadoNorm;
  estadoLabel: string;
  cubo: CuboInversa;
  vendido: boolean;
  estadoOt: string | null;
  observaciones: string | null;
  categoria: string | null;
  valor: number | null;
  antiguedadDias: number | null;
  antiguedadBucket: AntiguedadBucket | null;
};

export type InversaDetalleFiltros = {
  mes?: string;
  cubo?: CuboInversa;
  estado?: EstadoNorm;
  categoria?: string;
  antiguedad?: AntiguedadBucket;
  codigo?: string;
  calidad?: CalidadFiltro;
  grupo?: "avance";
};

export type InversaDetalleRow = {
  id: string;
  ot: string | null;
  placa: string | null;
  codigo: string;
  descripcion: string | null;
  cantidad: number | null;
  fechaEntrega: string | null;
  valorizado: number | null;
  categoria: string | null;
  estado: string;
  estadoNorm: EstadoNorm;
  cubo: CuboInversa;
  motivo: string | null;
};

/** Valor canónico / cubo de estado → etiqueta en pantalla. */
export const ESTADO_LABEL: Record<EstadoNorm, string> = {
  ENTREGADO: displayEstadoRepuesto("ENTREGADO") || "Entregado",
  PENDIENTE: "Pendiente",
  "NO RETORNABLE": displayEstadoRepuesto("NO RETORNABLE") || "No retornable",
  "NO DEVUELTO": displayEstadoRepuesto("NO DEVUELTO") || "No devuelto",
  "NO LOCALIZADO": displayEstadoRepuesto("NO LOCALIZADO") || "No localizado",
  OTRO: "Otro estado",
};

export function etiquetaEstado(estadoNorm: EstadoNorm): string {
  return ESTADO_LABEL[estadoNorm];
}

export function asNullableText(value: unknown): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  return text === "" ? null : text;
}

export function filledTimestamp(value: unknown): boolean {
  return asNullableText(value) != null;
}

export function isVendidoChatarrero(value: unknown): boolean {
  return filledTimestamp(value);
}

export function normalizeCodigo(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toUpperCase();
}

export function ymdFromLineaFechaEntrega(
  value: string | null | undefined
): string | null {
  if (value == null) return null;
  const m = value.trim().match(LINEA_FECHA_YMD_RE);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

export function ymFromLineaFechaEntrega(
  value: string | null | undefined
): string | null {
  const ymd = ymdFromLineaFechaEntrega(value);
  return ymd ? ymd.slice(0, 7) : null;
}

export function todayYmdLima(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function daysBetweenYmd(from: string, to: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return null;
  }
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.floor((b - a) / 86_400_000);
}

export function antiguedadBucketFromDays(
  days: number | null
): AntiguedadBucket | null {
  if (days == null || !Number.isFinite(days)) return null;
  if (days <= 30) return "0-30";
  if (days <= 60) return "31-60";
  if (days <= 90) return "61-90";
  return "90+";
}

export function parseCantidad(
  value: number | string | null | undefined
): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export function parseCostoUnitario(
  value: number | string | null | undefined
): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function classifyEstado(estadoRepuesto: unknown): {
  estadoNorm: EstadoNorm;
  cubo: CuboInversa;
  estadoLabel: string;
  estadoRaw: string | null;
} {
  const estadoRaw = asNullableText(estadoRepuesto);
  if (!estadoRaw) {
    return {
      estadoNorm: "PENDIENTE",
      cubo: "pendiente",
      estadoLabel: etiquetaEstado("PENDIENTE"),
      estadoRaw,
    };
  }
  const canon = canonicalizeEstadoRepuesto(estadoRaw);
  if (canon === "ENTREGADO") {
    return {
      estadoNorm: "ENTREGADO",
      cubo: "devuelto",
      estadoLabel: etiquetaEstado("ENTREGADO"),
      estadoRaw,
    };
  }
  if (canon === "NO RETORNABLE") {
    return {
      estadoNorm: "NO RETORNABLE",
      cubo: "no_retornable",
      estadoLabel: etiquetaEstado("NO RETORNABLE"),
      estadoRaw,
    };
  }
  if (canon === "NO DEVUELTO") {
    return {
      estadoNorm: "NO DEVUELTO",
      cubo: "no_retornable",
      estadoLabel: etiquetaEstado("NO DEVUELTO"),
      estadoRaw,
    };
  }
  if (canon === "NO LOCALIZADO") {
    return {
      estadoNorm: "NO LOCALIZADO",
      cubo: "no_retornable",
      estadoLabel: etiquetaEstado("NO LOCALIZADO"),
      estadoRaw,
    };
  }
  return {
    estadoNorm: "OTRO",
    cubo: "otro",
    estadoLabel: displayEstadoRepuesto(estadoRaw) || etiquetaEstado("OTRO"),
    estadoRaw,
  };
}

export function addCostoCandidate(
  map: Map<string, { stock: number; costo: number | null }>,
  row: RepuestoCostoRow
) {
  const codigo = normalizeCodigo(row.codigo);
  if (!codigo || isSkuExcluido(row.codigo)) return;
  const stock = parseCantidad(row.stock) ?? 0;
  const costo = parseCostoUnitario(row.costo_unitario_soles);
  const prev = map.get(codigo);
  if (!prev) {
    map.set(codigo, { stock, costo });
    return;
  }
  if (stock > prev.stock) {
    map.set(codigo, { stock, costo });
    return;
  }
  if (stock === prev.stock && prev.costo == null && costo != null) {
    map.set(codigo, { stock, costo });
  }
}

export function addCategoriaCandidate(
  map: Map<string, string>,
  row: ClasificacionCategoriaRow
) {
  const codigo = normalizeCodigo(row.codigo);
  const categoria = asNullableText(row.categoria);
  if (!codigo || !categoria || map.has(codigo)) return;
  map.set(codigo, categoria);
}

export function enrichInversaLines(
  rows: InversaRawRow[],
  costos: Map<string, { stock: number; costo: number | null }>,
  categorias: Map<string, string>,
  todayYmd = todayYmdLima()
): EnrichedInversaLine[] {
  const lines: EnrichedInversaLine[] = [];

  for (const row of rows) {
    // SKU genérico excluido por completo: no cuenta en ningún agregado.
    if (isSkuExcluido(row.linea_codigo)) continue;

    const classified = classifyEstado(row.estado_repuesto);
    const codigo = normalizeCodigo(row.linea_codigo) || "(sin código)";
    const cantidad = parseCantidad(row.linea_cantidad);
    const ymd = ymdFromLineaFechaEntrega(row.linea_fecha_entrega);
    const mes = ymFromLineaFechaEntrega(row.linea_fecha_entrega);
    const costo = costos.get(codigo)?.costo ?? null;
    const valor =
      cantidad != null && costo != null ? roundMoney(cantidad * costo) : null;
    const antiguedadDias = ymd ? daysBetweenYmd(ymd, todayYmd) : null;
    const otNumero = asNullableText(row.ot_numero);
    const otId = asNullableText(row.ot_id);

    lines.push({
      id: String(row.id),
      otKey: otId ?? otNumero,
      otNumero,
      placa: asNullableText(row.placa),
      codigo,
      descripcion: asNullableText(row.linea_descripcion),
      cantidad,
      fechaEntrega: ymd,
      mes,
      estadoRaw: classified.estadoRaw,
      estadoNorm: classified.estadoNorm,
      estadoLabel: classified.estadoLabel,
      cubo: classified.cubo,
      vendido: isVendidoChatarrero(row.vendido_chatarrero_at),
      estadoOt: asNullableText(row.estado_ot),
      observaciones: asNullableText(row.observaciones),
      categoria: categorias.get(codigo) ?? null,
      valor,
      antiguedadDias,
      antiguedadBucket: antiguedadBucketFromDays(antiguedadDias),
    });
  }

  return lines;
}

export function matchesDetalleFiltros(
  line: EnrichedInversaLine,
  filtros: InversaDetalleFiltros
): boolean {
  if (filtros.mes && line.mes !== filtros.mes) return false;
  if (filtros.cubo && line.cubo !== filtros.cubo) return false;
  if (filtros.estado && line.estadoNorm !== filtros.estado) return false;
  if (filtros.categoria) {
    const cat = line.categoria ?? SIN_CATEGORIA;
    if (cat !== filtros.categoria) return false;
  }
  if (filtros.antiguedad && line.antiguedadBucket !== filtros.antiguedad) {
    return false;
  }
  if (filtros.codigo && line.codigo !== normalizeCodigo(filtros.codigo)) {
    return false;
  }
  if (filtros.grupo === "avance" && line.cubo !== "devuelto" && line.cubo !== "pendiente") {
    return false;
  }
  if (filtros.calidad === "sin_valorizar" && line.valor != null) return false;
  if (filtros.calidad === "sin_categoria" && line.categoria != null) return false;
  if (filtros.calidad === "otro_estado" && line.estadoNorm !== "OTRO") return false;
  return true;
}

export function toDetalleRow(line: EnrichedInversaLine): InversaDetalleRow {
  return {
    id: line.id,
    ot: line.otNumero,
    placa: line.placa,
    codigo: line.codigo,
    descripcion: line.descripcion,
    cantidad: line.cantidad,
    fechaEntrega: line.fechaEntrega,
    valorizado: line.valor,
    categoria: line.categoria,
    estado: line.estadoLabel,
    estadoNorm: line.estadoNorm,
    cubo: line.cubo,
    motivo: line.observaciones,
  };
}

export function isCuboInversa(value: string): value is CuboInversa {
  return (CUBOS as readonly string[]).includes(value);
}

export function parseEstadoNormFiltro(value: string): EstadoNorm | null {
  const key = normalizeEstadoKey(value);
  if (key === "ENTREGADO" || key === "AVERIADO") return "ENTREGADO";
  if (key === "PENDIENTE") return "PENDIENTE";
  if (key === "CONSUMIBLE" || key === "NO RETORNABLE") return "NO RETORNABLE";
  if (key === "SIN DEVOLUCION" || key === "NO DEVUELTO") return "NO DEVUELTO";
  if (key === "NO LOCALIZADO") return "NO LOCALIZADO";
  if (key === "OTRO") return "OTRO";
  return null;
}

export function isAntiguedadBucket(value: string): value is AntiguedadBucket {
  return (ANTIGUEDAD_BUCKETS as readonly string[]).includes(value);
}

export function isCalidadFiltro(value: string): value is CalidadFiltro {
  return (CALIDAD_FILTROS as readonly string[]).includes(value);
}

export function parseDetalleSearchParams(
  params: URLSearchParams
): InversaDetalleFiltros | { error: string } {
  const filtros: InversaDetalleFiltros = {};
  const mes = params.get("mes")?.trim() ?? "";
  if (mes) {
    if (mes !== "Sin fecha" && !/^\d{4}-\d{2}$/.test(mes)) {
      return { error: "mes debe ser YYYY-MM." };
    }
    filtros.mes = mes;
  }
  const cubo = params.get("cubo")?.trim() ?? "";
  if (cubo) {
    if (!isCuboInversa(cubo)) return { error: "cubo no válido." };
    filtros.cubo = cubo;
  }
  const estado = params.get("estado")?.trim() ?? "";
  if (estado) {
    const parsedEstado = parseEstadoNormFiltro(estado);
    if (!parsedEstado) return { error: "estado no válido." };
    filtros.estado = parsedEstado;
  }
  const categoria = params.get("categoria")?.trim() ?? "";
  if (categoria) filtros.categoria = categoria;
  const antiguedad = params.get("antiguedad")?.trim() ?? "";
  if (antiguedad) {
    if (!isAntiguedadBucket(antiguedad)) {
      return { error: "antiguedad no válida." };
    }
    filtros.antiguedad = antiguedad;
  }
  const codigo = params.get("codigo")?.trim() ?? "";
  if (codigo) filtros.codigo = codigo;
  const calidad = params.get("calidad")?.trim() ?? "";
  if (calidad) {
    if (!isCalidadFiltro(calidad)) return { error: "calidad no válida." };
    filtros.calidad = calidad;
  }
  const grupo = params.get("grupo")?.trim() ?? "";
  if (grupo) {
    if (grupo !== "avance") return { error: "grupo no válido." };
    filtros.grupo = "avance";
  }
  return filtros;
}

// ===== Rediseño dashboard logística inversa =====

export const INDICADORES_ESTADO = [
  "ENTREGADO",
  "NO RETORNABLE",
  "NO DEVUELTO",
  "PENDIENTE",
  "NO LOCALIZADO",
] as const;
export type IndicadorEstado = (typeof INDICADORES_ESTADO)[number];

export const ESTADO_OT_BUCKETS = ["ABIERTO", "FACTURADO", "SIN_ESTADO"] as const;
export type EstadoOtBucket = (typeof ESTADO_OT_BUCKETS)[number];

export const CHATARRA_FILTROS = ["todos", "vendido", "no_vendido"] as const;
export type ChatarraFiltro = (typeof CHATARRA_FILTROS)[number];

export const ESTADO_OT_FILTROS = ["todos", "ABIERTO", "FACTURADO"] as const;
export type EstadoOtFiltro = (typeof ESTADO_OT_FILTROS)[number];

export type DashboardInversaFiltros = {
  mes: string; // "YYYY-MM" | "todos"
  estadoOt: EstadoOtFiltro;
  chatarra: ChatarraFiltro;
};

export type IndicadorResumen = {
  lineas: number;
  pct: number | null;
  valor: number | null;
};

export type DashboardInversaResponse = {
  generadoAt: string;
  filtros: DashboardInversaFiltros;
  mesAplicado: string;
  mesesDisponibles: string[];
  parte1: {
    avance: { pct: number | null; lineas: number; valor: number | null };
    indicadores: Record<IndicadorEstado, IndicadorResumen>;
    otroEstado: { lineas: number; pct: number | null } | null;
    pendientesPorEstadoOt: Record<EstadoOtBucket, { lineas: number; valor: number | null }>;
  };
  parte2: {
    meses: Array<{
      mes: string;
      esActual: boolean;
      avancePct: number | null;
      lineas: number;
      valor: number | null;
      pendientesYNoLocalizado: {
        ABIERTO: { valor: number | null };
        FACTURADO: { valor: number | null };
        SIN_ESTADO: { valor: number | null };
        total: { valor: number | null };
      };
    }>;
  };
  parte3: {
    resumen: {
      lineas: number;
      valor: number | null;
      porEstadoOt: Record<EstadoOtBucket, { lineas: number; valor: number | null }>;
    };
    pendientesPorCategoria: Array<{
      categoria: string;
      lineas: number;
      valor: number | null;
    }>;
    top10PorValor: Array<{
      ot: string | null;
      estado_ot: EstadoOtBucket;
      placa: string | null;
      codigo: string;
      descripcion: string | null;
      cantidad: number | null;
      valor: number;
    }>;
  };
  calidad: {
    sinCosto: number;
    sinCategoria: number;
    otroEstado: number;
  };
};

export function estadoOtBucket(
  estadoOt: string | null | undefined
): EstadoOtBucket {
  const v = (estadoOt ?? "").trim().toUpperCase();
  if (v === "ABIERTO") return "ABIERTO";
  if (v === "FACTURADO") return "FACTURADO";
  return "SIN_ESTADO";
}

export function applyFiltrosDashboard(
  lines: EnrichedInversaLine[],
  filtros: DashboardInversaFiltros
): EnrichedInversaLine[] {
  return lines.filter((line) => {
    if (filtros.mes !== "todos" && line.mes !== filtros.mes) return false;
    if (
      filtros.estadoOt !== "todos" &&
      estadoOtBucket(line.estadoOt) !== filtros.estadoOt
    ) {
      return false;
    }
    if (filtros.chatarra === "vendido" && !line.vendido) return false;
    if (filtros.chatarra === "no_vendido" && line.vendido) return false;
    return true;
  });
}

export function parseDashboardFiltros(
  params: URLSearchParams
): { error: string } | { filtros: DashboardInversaFiltros; mesSolicitado: boolean } {
  const mes = params.get("mes")?.trim() ?? "";
  const mesSolicitado = mes !== "";
  if (mes && mes !== "todos") {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) {
      return { error: "mes debe ser YYYY-MM o 'todos'." };
    }
  }
  const estadoOt = (params.get("estado_ot")?.trim() || "todos").toUpperCase();
  if (
    estadoOt !== "TODOS" &&
    estadoOt !== "ABIERTO" &&
    estadoOt !== "FACTURADO"
  ) {
    return { error: "estado_ot no válido." };
  }
  const chatarra = params.get("chatarra")?.trim() || "todos";
  if (!(CHATARRA_FILTROS as readonly string[]).includes(chatarra)) {
    return { error: "chatarra no válido." };
  }
  return {
    mesSolicitado,
    filtros: {
      mes: mes === "" ? "todos" : mes,
      estadoOt: estadoOt === "TODOS" ? "todos" : (estadoOt as EstadoOtFiltro),
      chatarra: chatarra as ChatarraFiltro,
    },
  };
}

function pctOf(parte: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.round((parte / total) * 10000) / 100;
}

function sumValor(lines: EnrichedInversaLine[]): number | null {
  let acc = 0;
  let found = false;
  for (const line of lines) {
    if (line.valor == null) continue;
    acc += line.valor;
    found = true;
  }
  return found ? roundMoney(acc) : null;
}

function ultimos6Meses(): string[] {
  const today = todayYmdLima();
  const [y, m] = today.slice(0, 7).split("-").map(Number);
  const out: string[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`
    );
  }
  return out;
}

const NUMERADOR_AVANCE = new Set<EstadoNorm>([
  "ENTREGADO",
  "NO RETORNABLE",
  "NO DEVUELTO",
]);

export function buildDashboardInversa(
  lines: EnrichedInversaLine[],
  filtros: DashboardInversaFiltros,
  mesAutomatico = false
): DashboardInversaResponse {
  const mesesDisponibles = [
    ...new Set(lines.map((line) => line.mes).filter((m): m is string => m != null)),
  ].sort((a, b) => b.localeCompare(a));

  let filtrosEfectivos = filtros;
  let mesAplicado = filtros.mes;
  if (mesAutomatico && filtros.mes === "todos") {
    const hoy = todayYmdLima().slice(0, 7);
    mesAplicado = mesesDisponibles.includes(hoy)
      ? hoy
      : (mesesDisponibles[0] ?? hoy);
    filtrosEfectivos = { ...filtros, mes: mesAplicado };
  }

  const filtradas = applyFiltrosDashboard(lines, filtrosEfectivos);
  const total = filtradas.length;

  const porIndicador = new Map<IndicadorEstado, EnrichedInversaLine[]>();
  for (const estado of INDICADORES_ESTADO) porIndicador.set(estado, []);
  let otroLineas = 0;
  let sinCosto = 0;
  let sinCategoria = 0;
  for (const line of filtradas) {
    if (line.estadoNorm === "OTRO") otroLineas += 1;
    else {
      const bucket = porIndicador.get(line.estadoNorm as IndicadorEstado);
      if (bucket) bucket.push(line);
    }
    if (line.valor == null) sinCosto += 1;
    if (line.categoria == null) sinCategoria += 1;
  }

  const indicadores = {} as Record<IndicadorEstado, IndicadorResumen>;
  let numerador = 0;
  for (const estado of INDICADORES_ESTADO) {
    const subset = porIndicador.get(estado)!;
    numerador += NUMERADOR_AVANCE.has(estado) ? subset.length : 0;
    indicadores[estado] = {
      lineas: subset.length,
      pct: pctOf(subset.length, total),
      valor: sumValor(subset),
    };
  }

  const pendientesPorEstadoOt = Object.fromEntries(
    ESTADO_OT_BUCKETS.map((bucket) => [bucket, { lineas: 0, valor: null as number | null }])
  ) as Record<EstadoOtBucket, { lineas: number; valor: number | null }>;
  const pendienteLineas = porIndicador.get("PENDIENTE")!;
  const pendientePorBucket = new Map<EstadoOtBucket, EnrichedInversaLine[]>();
  for (const bucket of ESTADO_OT_BUCKETS) pendientePorBucket.set(bucket, []);
  for (const line of pendienteLineas) {
    pendientePorBucket.get(estadoOtBucket(line.estadoOt))!.push(line);
  }
  for (const bucket of ESTADO_OT_BUCKETS) {
    const subset = pendientePorBucket.get(bucket)!;
    pendientesPorEstadoOt[bucket] = {
      lineas: subset.length,
      valor: sumValor(subset),
    };
  }

  // Parte 2: últimos 6 meses, sin filtro de mes.
  const sinMes = applyFiltrosDashboard(lines, { ...filtros, mes: "todos" });
  const meses = ultimos6Meses();
  const mesActual = meses[meses.length - 1];
  const parte2Meses = meses.map((mesKey) => {
    const delMes = sinMes.filter((line) => line.mes === mesKey);
    const n = delMes.length;
    let num = 0;
    for (const line of delMes) {
      if (NUMERADOR_AVANCE.has(line.estadoNorm)) num += 1;
    }
    const pendienteYNoLoc = delMes.filter(
      (line) => line.estadoNorm === "PENDIENTE" || line.estadoNorm === "NO LOCALIZADO"
    );
    const porBucketValor: Record<EstadoOtBucket, number | null> = {
      ABIERTO: null,
      FACTURADO: null,
      SIN_ESTADO: null,
    };
    const acumulado: Record<EstadoOtBucket, number> = {
      ABIERTO: 0,
      FACTURADO: 0,
      SIN_ESTADO: 0,
    };
    let totalValor = 0;
    let hayValor = false;
    for (const line of pendienteYNoLoc) {
      if (line.valor == null) continue;
      const bucket = estadoOtBucket(line.estadoOt);
      acumulado[bucket] += line.valor;
      totalValor += line.valor;
      hayValor = true;
    }
    if (hayValor) {
      for (const bucket of ESTADO_OT_BUCKETS) {
        porBucketValor[bucket] = roundMoney(acumulado[bucket]);
      }
    }
    return {
      mes: mesKey,
      esActual: mesKey === mesActual,
      avancePct: pctOf(num, n),
      lineas: n,
      valor: sumValor(delMes),
      pendientesYNoLocalizado: {
        ABIERTO: { valor: porBucketValor.ABIERTO },
        FACTURADO: { valor: porBucketValor.FACTURADO },
        SIN_ESTADO: { valor: porBucketValor.SIN_ESTADO },
        total: { valor: hayValor ? roundMoney(totalValor) : null },
      },
    };
  });

  // Parte 3: ignora los 3 filtros; solo líneas PENDIENTE.
  const pendientesGlobal = lines.filter((line) => line.estadoNorm === "PENDIENTE");
  const catMap = new Map<string, { categoria: string; lineas: number; valor: number | null }>();
  for (const line of pendientesGlobal) {
    const categoria = line.categoria ?? SIN_CATEGORIA;
    const row = catMap.get(categoria) ?? { categoria, lineas: 0, valor: null };
    row.lineas += 1;
    if (line.valor != null) {
      row.valor = roundMoney((row.valor ?? 0) + line.valor);
    }
    catMap.set(categoria, row);
  }
  const pendientesPorCategoria = [...catMap.values()].sort((a, b) => {
    const va = a.valor ?? -1;
    const vb = b.valor ?? -1;
    if (vb !== va) return vb - va;
    return b.lineas - a.lineas;
  });

  const top10PorValor = pendientesGlobal
    .filter((line) => line.valor != null)
    .sort((a, b) => (b.valor ?? 0) - (a.valor ?? 0))
    .slice(0, 10)
    .map((line) => ({
      ot: line.otNumero,
      estado_ot: estadoOtBucket(line.estadoOt),
      placa: line.placa,
      codigo: line.codigo,
      descripcion: line.descripcion,
      cantidad: line.cantidad,
      valor: line.valor!,
    }));

  const resumenPorEstadoOt = Object.fromEntries(
    ESTADO_OT_BUCKETS.map((bucket) => [
      bucket,
      { lineas: 0, valor: null as number | null },
    ])
  ) as Record<EstadoOtBucket, { lineas: number; valor: number | null }>;
  const pendientesPorBucketResumen = new Map<
    EstadoOtBucket,
    EnrichedInversaLine[]
  >();
  for (const bucket of ESTADO_OT_BUCKETS) {
    pendientesPorBucketResumen.set(bucket, []);
  }
  for (const line of pendientesGlobal) {
    pendientesPorBucketResumen
      .get(estadoOtBucket(line.estadoOt))!
      .push(line);
  }
  for (const bucket of ESTADO_OT_BUCKETS) {
    const subset = pendientesPorBucketResumen.get(bucket)!;
    resumenPorEstadoOt[bucket] = {
      lineas: subset.length,
      valor: sumValor(subset),
    };
  }

  return {
    generadoAt: new Date().toISOString(),
    filtros,
    mesAplicado,
    mesesDisponibles,
    parte1: {
      avance: { pct: pctOf(numerador, total), lineas: total, valor: sumValor(filtradas) },
      indicadores,
      otroEstado: otroLineas > 0 ? { lineas: otroLineas, pct: pctOf(otroLineas, total) } : null,
      pendientesPorEstadoOt,
    },
    parte2: { meses: parte2Meses },
    parte3: {
      resumen: {
        lineas: pendientesGlobal.length,
        valor: sumValor(pendientesGlobal),
        porEstadoOt: resumenPorEstadoOt,
      },
      pendientesPorCategoria,
      top10PorValor,
    },
    calidad: {
      sinCosto,
      sinCategoria,
      otroEstado: otroLineas,
    },
  };
}
