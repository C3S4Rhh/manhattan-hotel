export function obtenerFechaClave(valorFecha: any): string {
  if (!valorFecha) return "";
  if (
    typeof valorFecha === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(valorFecha)
  ) {
    return valorFecha;
  }
  const d = new Date(valorFecha);
  if (Number.isNaN(d.getTime())) return String(valorFecha).slice(0, 10);
  return d.toISOString().split("T")[0];
}

export function calcularTotalFilasEstancia(hospedaje: {
  cantidad_dias?: number | null;
  medios_dias_extra?: number | null;
}): number {
  const diasBase = Math.max(1, Number(hospedaje?.cantidad_dias || 1));
  const diasExtra = Number(hospedaje?.medios_dias_extra || 0);
  return Math.max(1, Math.ceil(diasBase + diasExtra));
}
