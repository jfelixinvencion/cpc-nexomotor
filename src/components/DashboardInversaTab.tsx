"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from "chart.js";
import ChartDataLabels from "chartjs-plugin-datalabels";
import { Bar, Doughnut } from "react-chartjs-2";
import { Loader2, RefreshCw } from "lucide-react";
import DashboardInversaDetalleModal from "@/components/DashboardInversaDetalleModal";
import {
  ESTADO_OT_BUCKETS,
  INDICADORES_ESTADO,
  SIN_CATEGORIA,
  type DashboardInversaFiltros,
  type DashboardInversaResponse,
  type EstadoOtBucket,
  type IndicadorEstado,
  type InversaDetalleFiltros,
  type InversaDetalleRow,
} from "@/lib/dashboard-inversa";

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  ChartDataLabels
);

const ESTADO_COLORES: Record<IndicadorEstado | "OTRO", string> = {
  ENTREGADO: "#1D9E75",
  "NO RETORNABLE": "#378ADD",
  "NO DEVUELTO": "#64748B",
  PENDIENTE: "#D85A30",
  "NO LOCALIZADO": "#BA7517",
  OTRO: "#94A3B8",
};

const ESTADO_OT_COLORES: Record<EstadoOtBucket, string> = {
  ABIERTO: "#8B5CF6",
  FACTURADO: "#0891B2",
  SIN_ESTADO: "#CBD5E1",
};

const ESTADO_OT_LABELS: Record<EstadoOtBucket, string> = {
  ABIERTO: "Abierto",
  FACTURADO: "Facturado",
  SIN_ESTADO: "Sin estado",
};

type ModalState = {
  title: string;
  filtros: InversaDetalleFiltros;
};

function formatSoles(value: number | null) {
  if (value == null) return "—";
  return `S/ ${value.toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatSolesShort(value: number) {
  const abs = Math.abs(value);
  if (abs >= 1000) {
    return `S/ ${(value / 1000).toLocaleString("es-PE", {
      maximumFractionDigits: 1,
    })}k`;
  }
  return `S/ ${value.toLocaleString("es-PE", { maximumFractionDigits: 0 })}`;
}

function isLightHex(color: unknown): boolean {
  if (typeof color !== "string" || !color.startsWith("#")) return false;
  const hex = color.slice(1);
  if (hex.length !== 6) return false;
  const n = parseInt(hex, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
}

function formatPct(value: number | null) {
  if (value == null) return "—";
  return `${value.toLocaleString("es-PE", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

function formatMes(mes: string) {
  const [y, m] = mes.split("-");
  const months = [
    "Ene",
    "Feb",
    "Mar",
    "Abr",
    "May",
    "Jun",
    "Jul",
    "Ago",
    "Sep",
    "Oct",
    "Nov",
    "Dic",
  ];
  const idx = Number(m) - 1;
  if (!y || !Number.isFinite(idx) || idx < 0 || idx > 11) return mes;
  return `${months[idx]} ${y}`;
}

function buildQueryString(
  filtros: DashboardInversaFiltros,
  detalleFiltros?: InversaDetalleFiltros
) {
  const params = new URLSearchParams();
  if (filtros.mes && filtros.mes !== "todos") params.set("mes", filtros.mes);
  if (filtros.estadoOt !== "todos") params.set("estado_ot", filtros.estadoOt);
  if (filtros.chatarra !== "todos") params.set("chatarra", filtros.chatarra);
  if (detalleFiltros) {
    params.set("detalle", "1");
    if (detalleFiltros.mes) params.set("mes", detalleFiltros.mes);
    if (detalleFiltros.cubo) params.set("cubo", detalleFiltros.cubo);
    if (detalleFiltros.estado) params.set("estado", detalleFiltros.estado);
    if (detalleFiltros.categoria)
      params.set("categoria", detalleFiltros.categoria);
    if (detalleFiltros.antiguedad)
      params.set("antiguedad", detalleFiltros.antiguedad);
    if (detalleFiltros.codigo) params.set("codigo", detalleFiltros.codigo);
    if (detalleFiltros.calidad) params.set("calidad", detalleFiltros.calidad);
    if (detalleFiltros.grupo) params.set("grupo", detalleFiltros.grupo);
  }
  return params.toString();
}

const FILTROS_DEFAULT: DashboardInversaFiltros = {
  mes: "",
  estadoOt: "todos",
  chatarra: "todos",
};

const SELECT_CLASS =
  "rounded-lg border border-border bg-white px-2 py-1.5 text-xs text-foreground shadow-sm focus:outline-none focus:ring-1 focus:ring-teal-500";

export default function DashboardInversaTab() {
  const [filtros, setFiltros] = useState<DashboardInversaFiltros>(FILTROS_DEFAULT);
  const [data, setData] = useState<DashboardInversaResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actualizadoAt, setActualizadoAt] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [detalle, setDetalle] = useState<InversaDetalleRow[] | null>(null);
  const [detalleLoading, setDetalleLoading] = useState(false);
  const [detalleError, setDetalleError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const qs = buildQueryString(filtros);
      const res = await fetch(`/api/dashboard/inversa${qs ? `?${qs}` : ""}`, {
        credentials: "include",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      } & Partial<DashboardInversaResponse>;
      if (!res.ok || json.success === false) {
        throw new Error(json.error || `Error HTTP ${res.status}`);
      }
      setData(json as DashboardInversaResponse);
      setActualizadoAt(
        new Date().toLocaleTimeString("es-PE", {
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(
        err instanceof Error ? err.message : "No se pudo cargar Log. Inversa"
      );
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [filtros]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const openDetalle = useCallback(
    async (title: string, detalleFiltros: InversaDetalleFiltros) => {
      setModal({ title, filtros: detalleFiltros });
      setDetalle(null);
      setDetalleError(null);
      setDetalleLoading(true);
      try {
        const qs = buildQueryString(
          {
            ...filtros,
            mes:
              filtros.mes === ""
                ? (data?.mesAplicado ?? "todos")
                : filtros.mes,
          },
          detalleFiltros
        );
        const res = await fetch(`/api/dashboard/inversa?${qs}`, {
          credentials: "include",
          headers: { Accept: "application/json" },
        });
        const json = (await res.json().catch(() => ({}))) as {
          success?: boolean;
          error?: string;
          items?: InversaDetalleRow[];
        };
        if (!res.ok || json.success === false) {
          throw new Error(json.error || `Error HTTP ${res.status}`);
        }
        setDetalle(Array.isArray(json.items) ? json.items : []);
      } catch (err) {
        setDetalle([]);
        setDetalleError(
          err instanceof Error ? err.message : "No se pudo cargar el detalle"
        );
      } finally {
        setDetalleLoading(false);
      }
    },
    [filtros, data?.mesAplicado]
  );

  const mesesOptions = useMemo(() => {
    const disponibles = data?.mesesDisponibles ?? [];
    const options = [
      { value: "todos", label: "Todos los meses" },
      ...disponibles.map((m) => ({ value: m, label: formatMes(m) })),
    ];
    const aplicado = data?.mesAplicado;
    if (
      aplicado &&
      aplicado !== "todos" &&
      !options.some((o) => o.value === aplicado)
    ) {
      options.push({ value: aplicado, label: formatMes(aplicado) });
    }
    return options;
  }, [data?.mesesDisponibles, data?.mesAplicado]);

  const mesEfectivo =
    filtros.mes === "" ? (data?.mesAplicado ?? null) : filtros.mes;
  const hayFiltros =
    (mesEfectivo ?? "") !== (data?.mesAplicado ?? "") ||
    filtros.estadoOt !== "todos" ||
    filtros.chatarra !== "todos";

  const parte1 = data?.parte1 ?? null;
  const parte2 = data?.parte2 ?? null;
  const parte3 = data?.parte3 ?? null;
  const calidad = data?.calidad ?? null;

  const doughnutEstadoData = useMemo(() => {
    const entries: Array<{
      label: string;
      value: number;
      color: string;
    }> = [
      ...INDICADORES_ESTADO.map((e) => ({
        label: e,
        value: parte1?.indicadores[e].lineas ?? 0,
        color: ESTADO_COLORES[e],
      })),
    ];
    if (parte1?.otroEstado && parte1.otroEstado.lineas > 0) {
      entries.push({
        label: "OTRO",
        value: parte1.otroEstado.lineas,
        color: ESTADO_COLORES.OTRO,
      });
    }
    const visible = entries.filter((e) => e.value > 0);
    return {
      labels: visible.map((e) => e.label),
      values: visible.map((e) => e.value),
      colors: visible.map((e) => e.color),
    };
  }, [parte1]);

  const pendientesOtData = useMemo(() => {
    const buckets = Object.keys(
      parte1?.pendientesPorEstadoOt ?? {}
    ) as EstadoOtBucket[];
    const rows = buckets
      .map((b) => ({
        label: ESTADO_OT_LABELS[b],
        value: parte1?.pendientesPorEstadoOt[b].lineas ?? 0,
        color: ESTADO_OT_COLORES[b],
      }))
      .filter((r) => r.value > 0);
    return {
      labels: rows.map((r) => r.label),
      values: rows.map((r) => r.value),
      colors: rows.map((r) => r.color),
      total: buckets.reduce(
        (sum, b) => sum + (parte1?.pendientesPorEstadoOt[b].lineas ?? 0),
        0
      ),
    };
  }, [parte1]);

  const avanceMensualData = useMemo(() => {
    const meses = parte2?.meses ?? [];
    return {
      labels: meses.map((m) => formatMes(m.mes)),
      values: meses.map((m) => m.avancePct ?? 0),
      raw: meses,
    };
  }, [parte2]);

  const pendienteMensualData = useMemo(() => {
    const meses = parte2?.meses ?? [];
    const buckets = Object.keys(
      meses[0]?.pendientesYNoLocalizado ?? {}
    ).filter((k) => k !== "total") as EstadoOtBucket[];
    const totales = meses.map((m) =>
      ESTADO_OT_BUCKETS.reduce(
        (sum, b) => sum + (m.pendientesYNoLocalizado[b]?.valor ?? 0),
        0
      )
    );
    return {
      labels: meses.map((m) => formatMes(m.mes)),
      totales,
      datasets: [
        ...buckets.map((b) => ({
          label: ESTADO_OT_LABELS[b],
          data: meses.map((m) => m.pendientesYNoLocalizado[b]?.valor ?? 0),
          backgroundColor: ESTADO_OT_COLORES[b],
          stack: "pendiente",
          borderRadius: 2,
          datalabels: {
            anchor: "center" as const,
            align: "center" as const,
            color: "#FFFFFF",
            font: { size: 9, weight: "bold" as const },
            formatter: (value: number, ctx: { dataIndex: number }) => {
              const total = totales[ctx.dataIndex] ?? 0;
              if (total <= 0) return "";
              return value / total >= 0.1
                ? formatSolesShort(value)
                : "";
            },
          },
        })),
        {
          label: "_total",
          data: meses.map(() => 0),
          backgroundColor: "transparent",
          borderWidth: 0,
          stack: "pendiente",
          datalabels: {
            anchor: "end" as const,
            align: "top" as const,
            color: "#334155",
            font: { size: 10, weight: "bold" as const },
            formatter: (_value: number, ctx: { dataIndex: number }) => {
              const total = totales[ctx.dataIndex] ?? 0;
              return total > 0 ? formatSolesShort(total) : "";
            },
          },
        },
      ],
    };
  }, [parte2]);

  const categoriaPendienteData = useMemo(() => {
    const rows = parte3?.pendientesPorCategoria ?? [];
    return {
      labels: rows.map((r) => r.categoria),
      values: rows.map((r) => r.valor ?? 0),
      rows,
    };
  }, [parte3]);

  const top10MaxValor = useMemo(
    () => parte3?.top10PorValor[0]?.valor ?? 0,
    [parte3]
  );

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-16 text-sm text-muted">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-teal-600" />
        Cargando logística inversa…
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!data || !parte1 || !parte2 || !parte3 || !calidad) return null;

  const totalLineas = parte1.avance.lineas;

  return (
    <div className="space-y-3">
      {/* Barra de filtros */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-white px-3 py-2 shadow-sm">
        <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Mes
          <select
            className={SELECT_CLASS}
            value={
              filtros.mes === ""
                ? (data?.mesAplicado ?? "todos")
                : filtros.mes
            }
            onChange={(e) =>
              setFiltros((prev) => ({ ...prev, mes: e.target.value }))
            }
          >
            {mesesOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Estado OT
          <select
            className={SELECT_CLASS}
            value={filtros.estadoOt}
            onChange={(e) =>
              setFiltros((prev) => ({
                ...prev,
                estadoOt: e.target.value as DashboardInversaFiltros["estadoOt"],
              }))
            }
          >
            <option value="todos">Todos</option>
            <option value="ABIERTO">Abierto</option>
            <option value="FACTURADO">Facturado</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Chatarra
          <select
            className={SELECT_CLASS}
            value={filtros.chatarra}
            onChange={(e) =>
              setFiltros((prev) => ({
                ...prev,
                chatarra: e.target.value as DashboardInversaFiltros["chatarra"],
              }))
            }
          >
            <option value="todos">Todos</option>
            <option value="vendido">Vendido a chatarra</option>
            <option value="no_vendido">Aún no</option>
          </select>
        </label>
        <div className="ml-auto flex items-center gap-2">
          {hayFiltros ? (
            <button
              type="button"
              onClick={() => setFiltros(FILTROS_DEFAULT)}
              className="rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 shadow-sm hover:bg-slate-50"
            >
              Limpiar
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 shadow-sm hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Actualizar
          </button>
          {actualizadoAt ? (
            <span className="text-[11px] text-slate-400">
              Actualizado {actualizadoAt}
            </span>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {/* Avisos discretos */}
      {calidad.sinCosto > 0 || calidad.sinCategoria > 0 || calidad.otroEstado > 0 ? (
        <div className="flex flex-wrap gap-x-3 gap-y-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600">
          {calidad.sinCosto > 0 ? (
            <button
              type="button"
              className="underline decoration-slate-300 underline-offset-2 hover:text-slate-800"
              onClick={() =>
                void openDetalle(`Sin costo: ${calidad.sinCosto}`, {
                  calidad: "sin_valorizar",
                })
              }
            >
              {calidad.sinCosto} {calidad.sinCosto === 1 ? "línea" : "líneas"}{" "}
              sin costo
            </button>
          ) : null}
          {calidad.sinCategoria > 0 ? (
            <button
              type="button"
              className="underline decoration-slate-300 underline-offset-2 hover:text-slate-800"
              onClick={() =>
                void openDetalle(`Sin categoría: ${calidad.sinCategoria}`, {
                  calidad: "sin_categoria",
                })
              }
            >
              {calidad.sinCategoria} sin categoría
            </button>
          ) : null}
          {calidad.otroEstado > 0 ? (
            <button
              type="button"
              className="underline decoration-slate-300 underline-offset-2 hover:text-slate-800"
              onClick={() =>
                void openDetalle(`Otro estado: ${calidad.otroEstado}`, {
                  calidad: "otro_estado",
                })
              }
            >
              {calidad.otroEstado} otro estado
            </button>
          ) : null}
        </div>
      ) : null}

      {totalLineas === 0 ? (
        <p className="rounded-xl border border-border bg-white px-4 py-10 text-center text-sm text-muted">
          No hay líneas de logística inversa para los filtros seleccionados.
        </p>
      ) : (
        <>
          {/* ===== PARTE 1 ===== */}
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <KpiCard
              featured
              label="% Avance"
              value={formatPct(parte1.avance.pct)}
              hint={`${parte1.avance.lineas.toLocaleString("es-PE")} líneas · ${formatSoles(parte1.avance.valor)}`}
            />
            {INDICADORES_ESTADO.map((estado) => {
              const ind = parte1.indicadores[estado];
              return (
                <KpiCard
                  key={estado}
                  label={`% ${estado}`}
                  value={formatPct(ind.pct)}
                  hint={`${ind.lineas.toLocaleString("es-PE")} líneas · ${formatSoles(ind.valor)}`}
                  accent={ESTADO_COLORES[estado]}
                  onClick={() =>
                    void openDetalle(estado, { estado })
                  }
                />
              );
            })}
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            <ChartCard title="Estado de Repuestos">
              <div className="h-64">
                <Doughnut
                  data={{
                    labels: doughnutEstadoData.labels,
                    datasets: [
                      {
                        data: doughnutEstadoData.values,
                        backgroundColor: doughnutEstadoData.colors,
                        borderWidth: 1,
                        borderColor: "#ffffff",
                      },
                    ],
                  }}
                  options={{
                    maintainAspectRatio: false,
                    cutout: "58%",
                    plugins: {
                      datalabels: {
                        anchor: "center",
                        align: "center",
                        color: (ctx) => {
                          const bg = ctx.dataset.backgroundColor;
                          const c = Array.isArray(bg)
                            ? bg[ctx.dataIndex]
                            : bg;
                          return isLightHex(c) ? "#0F172A" : "#FFFFFF";
                        },
                        font: { size: 10, weight: "bold" },
                        formatter: (value, ctx) => {
                          const data = ctx.dataset.data as number[];
                          const total = data.reduce((a, b) => a + b, 0);
                          if (!total) return "";
                          const pct = (value / total) * 100;
                          return pct >= 4 ? `${pct.toFixed(1)}%` : "";
                        },
                      },
                      legend: {
                        position: "bottom",
                        labels: { boxWidth: 10, font: { size: 10 } },
                      },
                      tooltip: {
                        callbacks: {
                          label: (ctx) =>
                            `${ctx.label}: ${ctx.parsed.toLocaleString("es-PE")} líneas`,
                        },
                      },
                    },
                  }}
                />
              </div>
            </ChartCard>

            <ChartCard title="Repuestos Pendientes por Estado OT">
              <div className="relative h-64">
                <Doughnut
                  data={{
                    labels: pendientesOtData.labels,
                    datasets: [
                      {
                        data: pendientesOtData.values,
                        backgroundColor: pendientesOtData.colors,
                        borderWidth: 1,
                        borderColor: "#ffffff",
                      },
                    ],
                  }}
                  options={{
                    maintainAspectRatio: false,
                    cutout: "68%",
                    plugins: {
                      datalabels: {
                        anchor: "center",
                        align: "center",
                        color: (ctx) => {
                          const bg = ctx.dataset.backgroundColor;
                          const c = Array.isArray(bg)
                            ? bg[ctx.dataIndex]
                            : bg;
                          return isLightHex(c) ? "#0F172A" : "#FFFFFF";
                        },
                        font: { size: 10, weight: "bold" },
                        formatter: (value, ctx) => {
                          const data = ctx.dataset.data as number[];
                          const total = data.reduce((a, b) => a + b, 0);
                          if (!total) return "";
                          const pct = (value / total) * 100;
                          return pct >= 4 ? `${pct.toFixed(1)}%` : "";
                        },
                      },
                      legend: {
                        position: "bottom",
                        labels: { boxWidth: 10, font: { size: 10 } },
                      },
                      tooltip: {
                        callbacks: {
                          label: (ctx) =>
                            `${ctx.label}: ${ctx.parsed.toLocaleString("es-PE")} líneas`,
                        },
                      },
                    },
                  }}
                />
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <p className="text-2xl font-bold text-foreground">
                    {pendientesOtData.total.toLocaleString("es-PE")}
                  </p>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    líneas
                  </p>
                </div>
              </div>
            </ChartCard>
          </div>

          {/* ===== PARTE 2 ===== */}
          <div className="rounded-xl border border-border bg-white p-3 shadow-sm">
            <p className="mb-2 text-xs font-bold tracking-wide text-slate-700">
              Últimos 6 meses
            </p>
            <div className="grid gap-3 lg:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-bold tracking-wide text-slate-700">
                  % Avance mensual
                </p>
                <div className="h-56">
                  <Bar
                    data={{
                      labels: avanceMensualData.labels,
                      datasets: [
                        {
                          label: "% Avance",
                          data: avanceMensualData.values,
                          backgroundColor: ESTADO_COLORES.ENTREGADO,
                          borderRadius: 4,
                        },
                      ],
                    }}
                    options={{
                      maintainAspectRatio: false,
                      plugins: {
                        datalabels: {
                          anchor: "end",
                          align: "top",
                          color: "#334155",
                          font: { size: 10, weight: "bold" },
                          formatter: (_value, ctx) => {
                            const row =
                              avanceMensualData.raw[ctx.dataIndex];
                            if (
                              !row ||
                              row.lineas === 0 ||
                              row.avancePct == null
                            ) {
                              return "";
                            }
                            return `${row.avancePct.toLocaleString("es-PE", {
                              minimumFractionDigits: 1,
                              maximumFractionDigits: 1,
                            })}%`;
                          },
                        },
                        legend: { display: false },
                        tooltip: {
                          callbacks: {
                            label: (ctx) => {
                              const row =
                                avanceMensualData.raw[ctx.dataIndex];
                              if (!row) return "";
                              return [
                                `Avance: ${formatPct(row.avancePct)}`,
                                `Líneas: ${row.lineas.toLocaleString("es-PE")}`,
                                `Valorizado: ${formatSoles(row.valor)}`,
                              ];
                            },
                          },
                        },
                      },
                      scales: {
                        x: {
                          grid: { display: false },
                          ticks: { font: { size: 10 } },
                        },
                        y: {
                          beginAtZero: true,
                          max: 100,
                          ticks: {
                            callback: (v) => `${v}%`,
                            font: { size: 10 },
                          },
                        },
                      },
                    }}
                  />
                </div>
              </div>
              <div>
                <p className="mb-1 text-xs font-bold tracking-wide text-slate-700">
                  Valorizado Pendiente / No Localizado por Estado OT
                </p>
                <div className="h-56">
                  <Bar
                    data={pendienteMensualData}
                    options={{
                      maintainAspectRatio: false,
                      layout: { padding: { top: 18 } },
                      plugins: {
                        legend: {
                          position: "bottom",
                          labels: {
                            boxWidth: 10,
                            font: { size: 10 },
                            filter: (item) => item.text !== "_total",
                          },
                        },
                        tooltip: {
                          filter: (item) => item.dataset.label !== "_total",
                          callbacks: {
                            label: (ctx) =>
                              `${ctx.dataset.label}: ${formatSoles(ctx.parsed.y)}`,
                          },
                        },
                      },
                      scales: {
                        x: {
                          stacked: true,
                          grid: { display: false },
                          ticks: { font: { size: 10 } },
                        },
                        y: {
                          stacked: true,
                          beginAtZero: true,
                          grace: "10%",
                          ticks: { font: { size: 10 } },
                        },
                      },
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ===== PARTE 3 ===== */}
      <div className="rounded-xl border border-border bg-white p-3 shadow-sm">
        <div className="grid gap-3 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <p className="mb-1 text-xs font-bold tracking-wide text-slate-700">
              Valorizado de pendientes por categoría
            </p>
            {categoriaPendienteData.rows.length === 0 ? (
              <p className="flex h-56 items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-muted">
                Sin pendientes por categoría.
              </p>
            ) : (
              <div
                className="overflow-y-auto"
                style={{
                  height: Math.max(
                    160,
                    Math.min(420, categoriaPendienteData.rows.length * 34)
                  ),
                }}
              >
                <Bar
                  data={{
                    labels: categoriaPendienteData.labels,
                    datasets: [
                      {
                        label: "Valorizado",
                        data: categoriaPendienteData.values,
                        backgroundColor: ESTADO_COLORES.PENDIENTE,
                        borderRadius: 3,
                      },
                    ],
                  }}
                  options={{
                    maintainAspectRatio: false,
                    indexAxis: "y",
                    plugins: {
                      legend: { display: false },
                      datalabels: {
                        anchor: "end",
                        align: "end",
                        color: "#334155",
                        font: { size: 10, weight: "bold" },
                        formatter: (value) => formatSolesShort(value),
                      },
                      tooltip: {
                        callbacks: {
                          label: (ctx) => {
                            const row =
                              categoriaPendienteData.rows[
                                ctx.dataIndex
                              ];
                            if (!row) return "";
                            return [
                              `Valorizado: ${formatSoles(row.valor)}`,
                              `Líneas: ${row.lineas.toLocaleString("es-PE")}`,
                            ];
                          },
                        },
                      },
                    },
                    scales: {
                      x: {
                        beginAtZero: true,
                        ticks: { font: { size: 10 } },
                      },
                      y: {
                        grid: { display: false },
                        ticks: { font: { size: 10 } },
                      },
                    },
                  }}
                />
              </div>
            )}
          </div>
          <Parte3ResumenPanel parte3={parte3} />
        </div>
        <div className="mt-3">
          <p className="mb-1 text-xs font-bold tracking-wide text-slate-700">
            Top 10 pendientes por Valorizado
          </p>
          {parte3.top10PorValor.length === 0 ? (
            <p className="flex h-20 items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-muted">
              Sin pendientes valorizados.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full text-left text-[11px]">
                <thead className="border-b-2 border-teal-600 bg-teal-50 text-[10px] font-semibold uppercase tracking-wide text-teal-800">
                  <tr>
                    <th className="px-2 py-1.5">OT</th>
                    <th className="px-2 py-1.5">Estado OT</th>
                    <th className="px-2 py-1.5">Placa</th>
                    <th className="whitespace-nowrap px-2 py-1.5">Código</th>
                    <th className="px-2 py-1.5">Descripción</th>
                    <th className="px-2 py-1.5 text-right">Cantidad</th>
                    <th className="px-2 py-1.5 text-right">Valorizado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {parte3.top10PorValor.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="px-2 py-1.5 font-semibold text-slate-800">
                        {row.ot || "—"}
                      </td>
                      <td className="px-2 py-1.5">
                        <span
                          className="inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                          style={{
                            backgroundColor:
                              ESTADO_OT_COLORES[row.estado_ot],
                          }}
                        >
                          {ESTADO_OT_LABELS[row.estado_ot]}
                        </span>
                      </td>
                      <td className="px-2 py-1.5">{row.placa || "—"}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 font-semibold text-accent">
                        {row.codigo}
                      </td>
                      <td
                        className="max-w-[320px] truncate px-2 py-1.5"
                        title={row.descripcion ?? undefined}
                      >
                        {row.descripcion || "—"}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {row.cantidad ?? "—"}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <span className="font-medium">
                          {formatSoles(row.valor)}
                        </span>
                        <div className="ml-auto mt-0.5 h-1 w-20 overflow-hidden rounded bg-slate-200">
                          <div
                            className="h-full rounded"
                            style={{
                              width: `${
                                top10MaxValor > 0
                                  ? (row.valor / top10MaxValor) * 100
                                  : 0
                              }%`,
                              backgroundColor: ESTADO_COLORES.PENDIENTE,
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {modal ? (
        <DashboardInversaDetalleModal
          title={modal.title}
          rows={detalle ?? []}
          loading={detalleLoading}
          error={detalleError}
          onClose={() => {
            setModal(null);
            setDetalle(null);
            setDetalleError(null);
          }}
        />
      ) : null}
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  onClick,
  featured = false,
  accent,
}: {
  label: string;
  value: string;
  hint?: string;
  onClick?: () => void;
  featured?: boolean;
  accent?: string;
}) {
  const className =
    (featured
      ? "rounded-xl border border-teal-700/20 bg-gradient-to-br from-teal-600 to-teal-800 px-3 py-2.5 text-left text-white shadow-sm shadow-teal-700/20"
      : "rounded-xl border border-border bg-white px-3 py-2.5 text-left shadow-sm" +
        (onClick ? " hover:bg-slate-50" : ""));
  const style =
    accent && !featured ? { borderTop: `3px solid ${accent}` } : undefined;
  const inner = (
    <>
      <p
        className={
          featured
            ? "text-[10px] font-semibold uppercase tracking-wide text-teal-100"
            : "text-[10px] font-semibold uppercase tracking-wide text-slate-500"
        }
      >
        {label}
      </p>
      <p
        className={
          featured
            ? "mt-0.5 text-lg font-bold leading-tight text-white sm:text-xl"
            : "mt-0.5 text-base font-bold leading-tight text-foreground sm:text-lg"
        }
      >
        {value}
      </p>
      {hint ? (
        <p
          className={
            featured
              ? "mt-0.5 text-[10px] text-teal-100/90"
              : "mt-0.5 text-[10px] text-slate-500"
          }
        >
          {hint}
        </p>
      ) : null}
    </>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className} style={style}>
        {inner}
      </button>
    );
  }
  return (
    <div className={className} style={style}>
      {inner}
    </div>
  );
}

function Parte3ResumenPanel({
  parte3,
}: {
  parte3: DashboardInversaResponse["parte3"];
}) {
  const resumen = parte3.resumen;
  const totalValor = resumen.valor ?? 0;
  const segmentos = ESTADO_OT_BUCKETS.map((b) => ({
    bucket: b,
    label: ESTADO_OT_LABELS[b],
    color: ESTADO_OT_COLORES[b],
    valor: resumen.porEstadoOt[b].valor ?? 0,
  }));
  const segmentoTotal = segmentos.reduce((s, x) => s + x.valor, 0);
  const segmentosVisibles = segmentos.filter((s) => s.valor > 0);
  const top10Valor = parte3.top10PorValor.reduce((s, r) => s + r.valor, 0);
  const top10Lineas = parte3.top10PorValor.length;
  const top10Pct =
    totalValor > 0 ? (top10Valor / totalValor) * 100 : null;
  const top10Detalle =
    top10Lineas > 0
      ? `${formatSoles(top10Valor)} · ${top10Lineas} ${top10Lineas === 1 ? "línea" : "líneas"}`
      : "—";
  const sinCat = parte3.pendientesPorCategoria.find(
    (c) => c.categoria === SIN_CATEGORIA
  );
  const sinCatPct =
    totalValor > 0 && sinCat != null && sinCat.valor != null
      ? (sinCat.valor / totalValor) * 100
      : null;
  const sinCatDetalle =
    sinCat != null && sinCat.valor != null
      ? `${formatSoles(sinCat.valor)} · ${sinCat.lineas} ${sinCat.lineas === 1 ? "línea" : "líneas"}`
      : "—";

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
      <p className="text-xs font-bold tracking-wide text-slate-700">
        Resumen de pendientes
      </p>
      <div className="mt-2">
        <p className="text-[10px] text-slate-500">Total pendiente</p>
        <p className="text-lg font-bold leading-tight text-foreground">
          {resumen.lineas.toLocaleString("es-PE")}{" "}
          {resumen.lineas === 1 ? "línea" : "líneas"}
        </p>
        <p className="text-sm font-semibold text-slate-700">
          {formatSoles(resumen.valor)}
        </p>
      </div>
      <div className="mt-3">
        <p className="mb-1 text-[10px] text-slate-500">
          Valorizado por estado OT
        </p>
        {segmentoTotal > 0 ? (
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200">
            {segmentos.map(
              (s) =>
                s.valor > 0 && (
                  <div
                    key={s.bucket}
                    style={{
                      width: `${(s.valor / segmentoTotal) * 100}%`,
                      backgroundColor: s.color,
                    }}
                  />
                )
            )}
          </div>
        ) : (
          <div className="h-3 w-full rounded-full bg-slate-200" />
        )}
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
          {segmentosVisibles.map((s) => (
            <span
              key={s.bucket}
              className="inline-flex items-center gap-1 text-[10px] text-slate-600"
            >
              <span
                className="h-2 w-2 rounded-sm"
                style={{ backgroundColor: s.color }}
              />
              {s.label}: {formatSoles(s.valor)}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-md border border-slate-200 bg-white px-2 py-1.5">
          <p className="text-[10px] text-slate-500">% Valorizado Top 10</p>
          <p className="text-sm font-bold text-foreground">
            {top10Pct == null ? "—" : `${top10Pct.toFixed(1)}%`}
          </p>
          <p className="text-[10px] text-slate-500">{top10Detalle}</p>
        </div>
        <div className="rounded-md border border-slate-200 bg-white px-2 py-1.5">
          <p className="text-[10px] text-slate-500">% Sin categoría</p>
          <p className="text-sm font-bold text-foreground">
            {sinCatPct == null ? "—" : `${sinCatPct.toFixed(1)}%`}
          </p>
          <p className="text-[10px] text-slate-500">{sinCatDetalle}</p>
        </div>
      </div>
    </div>
  );
}

function ChartCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-white p-3 shadow-sm">
      <p className="mb-2 text-xs font-bold tracking-wide text-slate-700">
        {title}
      </p>
      {children}
    </div>
  );
}
