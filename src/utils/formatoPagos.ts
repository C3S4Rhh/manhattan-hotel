export function formatearMetodoPago(ef: number, qr: number): string {
  if (ef > 0 && qr > 0) {
    return `Efectivo (${ef.toFixed(0)}) + QR (${qr.toFixed(0)})`;
  }
  if (qr > 0) return "QR";
  if (ef > 0) return "Efectivo";
  return "-";
}

export function normalizarTexto(txt?: string | null): string {
  return String(txt || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function construirFirmaMovimiento(params: {
  fechaClave?: string;
  montoCobrado: number;
  idReserva?: string | null;
  idUsuario?: string | null;
}): string {
  const fechaStr = params.fechaClave || "sin-fecha";
  const montoStr = Number(params.montoCobrado || 0).toFixed(2);
  return `${fechaStr}|${montoStr}|${params.idReserva || ""}|${params.idUsuario || ""}`;
}
