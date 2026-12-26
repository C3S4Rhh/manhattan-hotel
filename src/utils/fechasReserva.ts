export function isoToDisplay(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function displayToIso(display: string): string | null {
  const match = display.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [, d, m, y] = match;
  const day = Number(d);
  const month = Number(m);
  const year = Number(y);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const fecha = new Date(year, month - 1, day);
  if (
    fecha.getFullYear() !== year ||
    fecha.getMonth() !== month - 1 ||
    fecha.getDate() !== day
  ) {
    return null;
  }
  return `${y}-${m}-${d}`;
}

export function formatMaskedDate(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function sumarDiasIso(iso: string, dias: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const fecha = new Date(y, m - 1, d + dias);
  const yyyy = fecha.getFullYear();
  const mm = String(fecha.getMonth() + 1).padStart(2, "0");
  const dd = String(fecha.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function haySolapamientoRango(
  inicioA: string,
  finA: string,
  inicioB: string,
  finB: string
): boolean {
  if (!inicioA || !finA || !inicioB || !finB) return false;
  return inicioA < finB && finA > inicioB;
}

export function calcularDiasReserva(
  isoInicio: string,
  isoFin: string,
  modoHora: "unknown" | "known",
  horaLlegada: string
): number {
  const [ai, mi, di] = isoInicio.split("-").map(Number);
  const [af, mf, df] = isoFin.split("-").map(Number);
  const inicio = new Date(ai, mi - 1, di);
  const fin = new Date(af, mf - 1, df);
  if (inicio >= fin) return 1;

  const diffTime = fin.getTime() - inicio.getTime();
  const diasNoches = Math.round(diffTime / (1000 * 60 * 60 * 24));

  const horaEfectiva = modoHora === "known" ? horaLlegada : "14:00";
  const [horaStr, minutoStr] = horaEfectiva.split(":");
  const horaInt = parseInt(horaStr) || 14;
  const minutoInt = parseInt(minutoStr) || 0;

  const minutosTotalesLlegada = horaInt * 60 + minutoInt;
  const minutosPermitidosInicio = 5 * 60;
  const minutosPermitidosFin = 13 * 60;

  let dias = diasNoches;
  const esHoraCortesia =
    minutosTotalesLlegada >= minutosPermitidosInicio &&
    minutosTotalesLlegada < minutosPermitidosFin;

  if (!esHoraCortesia && horaInt < 13) {
    dias = diasNoches + 1;
  }

  return Math.max(1, dias);
}
