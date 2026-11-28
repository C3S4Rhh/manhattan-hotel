export const TZ_BOLIVIA = "America/La_Paz";

export function formatearFechaHoraBolivia(fechaStr?: string | null) {
  if (!fechaStr) return "—";
  const d = new Date(fechaStr);
  if (Number.isNaN(d.getTime())) return "—";

  const fecha = d.toLocaleDateString("es-BO", {
    timeZone: TZ_BOLIVIA,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  
  const hora = d.toLocaleTimeString("es-BO", {
    timeZone: TZ_BOLIVIA,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  return `${fecha} · ${hora}`;
}

export function formatearFechaCortaBolivia(fechaStr?: string | null) {
  if (!fechaStr) return "—";
  const d = new Date(fechaStr);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("es-BO", {
    timeZone: TZ_BOLIVIA,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatearFechaTituloBolivia(fechaStr?: string | null) {
  const d = fechaStr ? new Date(fechaStr) : new Date();
  const partes = new Intl.DateTimeFormat("es-BO", {
    timeZone: TZ_BOLIVIA,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).formatToParts(Number.isNaN(d.getTime()) ? new Date() : d);

  const dia = partes.find((p) => p.type === "day")?.value || "01";
  const mesRaw = (partes.find((p) => p.type === "month")?.value || "ENE")
    .replace(".", "")
    .toUpperCase();
  const anio = partes.find((p) => p.type === "year")?.value || "2026";

  return `${dia}/${mesRaw}/${anio}`;
}
