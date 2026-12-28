export const ESTADOS_RESERVA_CERRADOS = [
  "cancelada",
  "anulada",
  "alojada",
  "ocupada",
  "checkin_realizado",
  "finalizada",
];

export const ESTADOS_SIN_CHECKIN = new Set(["sucio", "alquiler", "admin"]);

export const CONFIG_ESTADOS: Record<
  string,
  { border: string; bg: string; text: string; label: string; shadow: string }
> = {
  reserva: {
    border: "border-violet-400",
    bg: "bg-violet-50",
    text: "text-violet-600",
    label: "Reserva",
    shadow: "shadow-violet-100/60",
  },
  ingreso: {
    border: "border-sky-500",
    bg: "bg-sky-50",
    text: "text-sky-600",
    label: "Ingreso",
    shadow: "shadow-sky-100/50",
  },
  permanente: {
    border: "border-emerald-500",
    bg: "bg-emerald-50",
    text: "text-emerald-600",
    label: "Permanente",
    shadow: "shadow-emerald-100/50",
  },
  sucio: {
    border: "border-rose-500",
    bg: "bg-rose-50",
    text: "text-rose-500",
    label: "Sucio",
    shadow: "shadow-rose-100/50",
  },
  alquiler: {
    border: "border-orange-500",
    bg: "bg-orange-50",
    text: "text-orange-600",
    label: "Alquiler",
    shadow: "shadow-orange-100/50",
  },
  admin: {
    border: "border-orange-500",
    bg: "bg-orange-50",
    text: "text-orange-600",
    label: "Admin",
    shadow: "shadow-orange-100/50",
  },
  o: {
    border: "border-emerald-500",
    bg: "bg-emerald-100/70",
    text: "text-rose-600",
    label: "Ocupada",
    shadow: "shadow-green-100/50",
  },
  L: {
    border: "border-emerald-500",
    bg: "bg-white",
    text: "text-emerald-600",
    label: "Libre",
    shadow: "shadow-emerald-100/50",
  },
};

export const CONFIG_LIMPIEZA: Record<
  string,
  { bg: string; text: string; label: string }
> = {
  lo: { bg: "bg-blue-100", text: "text-blue-700", label: "L.O." },
  sucio: { bg: "bg-rose-100", text: "text-rose-700", label: "Sucio" },
  "s-12": { bg: "bg-amber-100", text: "text-amber-700", label: "S-12" },
  limpio: { bg: "bg-emerald-100", text: "text-emerald-700", label: "Limpia" },
  sl: { bg: "bg-emerald-100", text: "text-emerald-700", label: "S.L." },
};

export function isoToDisplay(iso?: string): string {
  if (!iso) return "—";
  const limpia = iso.slice(0, 10);
  const parts = limpia.split("-");
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

export function diferenciaDiasIso(desdeIso: string, hastaIso: string): number {
  const [y1, m1, d1] = desdeIso.slice(0, 10).split("-").map(Number);
  const [y2, m2, d2] = hastaIso.slice(0, 10).split("-").map(Number);
  if (!y1 || !y2) return 999;
  const t1 = new Date(y1, m1 - 1, d1).getTime();
  const t2 = new Date(y2, m2 - 1, d2).getTime();
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

export function normalizarRef(v: unknown): string {
  return String(v ?? "").trim();
}

export function calcularSaldoCheckOut(hosp: any, precioBaseHab: number): number {
  if (!hosp) return 0;
  if (String(hosp.estado || "").toLowerCase() === "finalizado") return 0;

  const precioTotalAcumulado = Number(hosp.precio_acordado || 0);
  const precioHabitacionActual = Number(precioBaseHab || 150);
  const diasExtraHosp = Number(hosp.medios_dias_extra || 0);
  const descuentoHosp = Number(hosp.descuento_monto || 0);
  const aCuentaHosp = Number(hosp.a_cuenta || 0);

  const resultado =
    precioTotalAcumulado +
    diasExtraHosp * precioHabitacionActual -
    descuentoHosp -
    aCuentaHosp;

  return Math.max(0, Number(resultado.toFixed(2)));
}