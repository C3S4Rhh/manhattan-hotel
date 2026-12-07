import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  formatearFechaCortaBolivia,
  formatearFechaHoraBolivia,
  formatearFechaTituloBolivia,
} from "./formatoBolivia";

interface OpcionesPdf {
  modo: "descargar" | "visualizar";
  sesion: any;
  usuarioNombre?: string;
  movimientosRawActual?: any[];
  ingresosExtrasActual?: any[];
  totalesActual?: {
    totalEfectivoIngresos?: number;
    totalQrIngresos?: number;
    totalExtrasEfectivo?: number;
    totalExtrasQr?: number;
    totalExtras?: number;
    ingresosEfectivo?: number;
    ingresosQr?: number;
    ingresosExtraEfectivo?: number;
    ingresosExtraQr?: number;
    ingresosExtra?: number;
  };
}

function obtenerPrecioHabitacion(movimiento: any, diasEstadia: number): number {
  const hosp = Array.isArray(movimiento?.hospedajes)
    ? movimiento.hospedajes[0]
    : movimiento?.hospedajes;
  const hab = Array.isArray(movimiento?.habitaciones)
    ? movimiento.habitaciones[0]
    : movimiento?.habitaciones;

  const candidatosDirectos = [
    movimiento?.precio_habitacion,
    movimiento?.precio_hospedaje,
    movimiento?.precio_unitario,
    movimiento?.precio_dia,
    hosp?.precio_acordado,
    hosp?.precio_habitacion,
    hab?.precio_base,
  ];

  for (const val of candidatosDirectos) {
    const num = Number(val ?? 0);
    if (num > 0) return num;
  }

  const montoTotal = Number(movimiento?.monto_total ?? 0);
  if (montoTotal > 0 && diasEstadia > 0) {
    return montoTotal / diasEstadia;
  }

  return 0;
}

function extraerDiasExtraDeObs(obs?: string): number {
  if (!obs) return 0;
  const match = String(obs).match(/Extra:\s*(\d+(?:[.,]\d+)?)\s*d[ií]a/i);
  if (!match) return 0;
  return Number(match[1].replace(",", ".")) || 0;
}

function extraerDiasDeObs(obs?: string): number {
  if (!obs) return 0;
  const match = String(obs).match(/por\s+(\d+(?:[.,]\d+)?)\s*d[ií]a/i);
  if (!match) return 0;
  return Number(match[1].replace(",", ".")) || 0;
}

function calcularDiasEstadia(m: any, textoObs: string): number {
  const hosp = Array.isArray(m?.hospedajes) ? m.hospedajes[0] : m?.hospedajes;

  const diasMov = Number(m?.cantidad_dias || m?.dias || 0);
  const diasHosp = Number(hosp?.cantidad_dias || m?.dias_hospedaje || 0);
  const diasObs = extraerDiasDeObs(textoObs);

  const extraMov = Number(m?.medios_dias_extra || 0);
  const extraHosp = Number(hosp?.medios_dias_extra || 0);
  const extraObs = extraerDiasExtraDeObs(textoObs);
  const extra = Math.max(extraHosp, extraMov, extraObs);

  const diasRegistrados = Math.max(diasHosp, diasMov, diasObs);

  // Si ya hay días registrados mayores a 1 y ya incluyen el extra (ej. 21 con 20 extra), no duplicar
  if (diasRegistrados > 0) {
    if (extra > 0 && diasRegistrados <= 1 + extra && diasMov <= 1 && diasHosp <= 1) {
      return 1 + extra;
    }
    return diasRegistrados;
  }

  if (extra > 0) {
    return 1 + extra;
  }

  if (/check-?in/i.test(textoObs)) {
    return 1;
  }

  return 0;
}

export function generarPdfPlanilla({
  modo,
  sesion,
  usuarioNombre,
  movimientosRawActual = [],
  ingresosExtrasActual = [],
  totalesActual,
}: OpcionesPdf) {
  if (!sesion) return;

  const esHistorica = sesion.estado === "cerrada";
  const snap = sesion.detalle_snapshot || {};

  const movsPdf =
    Array.isArray(movimientosRawActual) && movimientosRawActual.length > 0
      ? movimientosRawActual
      : esHistorica && Array.isArray(snap.movimientos_raw)
        ? snap.movimientos_raw
        : [];

  const extrasPdf =
    Array.isArray(ingresosExtrasActual) && ingresosExtrasActual.length > 0
      ? ingresosExtrasActual
      : esHistorica && Array.isArray(snap.ingresos_extras)
        ? snap.ingresos_extras
        : [];

  const efIngHab = esHistorica
    ? Number(
        snap.totales?.ingresosEfectivo ??
          totalesActual?.totalEfectivoIngresos ??
          0,
      )
    : Number(
        totalesActual?.totalEfectivoIngresos ??
          snap.totales?.ingresosEfectivo ??
          0,
      );

  const qrIngHab = esHistorica
    ? Number(
        snap.totales?.ingresosQr ?? totalesActual?.totalQrIngresos ?? 0,
      )
    : Number(
        totalesActual?.totalQrIngresos ?? snap.totales?.ingresosQr ?? 0,
      );

  const extEf = esHistorica
    ? Number(
        snap.totales?.ingresosExtraEfectivo ??
          totalesActual?.totalExtrasEfectivo ??
          0,
      )
    : Number(
        totalesActual?.totalExtrasEfectivo ??
          snap.totales?.ingresosExtraEfectivo ??
          0,
      );

  const extQr = esHistorica
    ? Number(
        snap.totales?.ingresosExtraQr ?? totalesActual?.totalExtrasQr ?? 0,
      )
    : Number(
        totalesActual?.totalExtrasQr ?? snap.totales?.ingresosExtraQr ?? 0,
      );

  const extTot = extEf + extQr;

  const fechaFormatted = formatearFechaTituloBolivia(sesion.fecha_apertura);
  const doc = new jsPDF("l", "mm", "letter");

  doc.setFontSize(14);
  doc.text(`PLANILLA DE RECEPCION ${fechaFormatted}`, 139.5, 15, {
    align: "center",
  });

  doc.setFontSize(9);
  doc.text(
    `Fecha de Apertura (BO): ${formatearFechaHoraBolivia(sesion.fecha_apertura)}`,
    14,
    22,
  );
  doc.text(
    `Fecha de Cierre / Reporte (BO): ${formatearFechaHoraBolivia(
      sesion.fecha_cierre || new Date().toISOString(),
    )}`,
    14,
    27,
  );
  doc.text(
    `Operador ADM: ${snap.cerro || usuarioNombre || "ADM"}`,
    14,
    32,
  );
  doc.text(
    `Monto Inicial en Efectivo: ${Number(sesion.monto_inicial || 0).toFixed(2)} Bs.`,
    14,
    37,
  );

  autoTable(doc, {
    startY: 42,
    head: [
      [
        "Fecha",
        "Recepcionista",
        "Factura",
        "Huésped",
        "Hab.",
        "Estadía",
        "Precio hos.",
        "Total Pagar",
        "Efectivo",
        "QR",
        "A cuenta",
        "Total",
        "Obs.",
      ],
    ],
    body: movsPdf.map((m: any) => {
      const partesObs: string[] = [];
      if (m.observaciones) partesObs.push(String(m.observaciones));
      if (m.observaciones_hospedaje)
        partesObs.push(`Hosp: ${m.observaciones_hospedaje}`);
      const textoObs = partesObs.length > 0 ? partesObs.join(" | ") : "-";

      const totalEstadia = calcularDiasEstadia(m, textoObs);
      const precioHos = obtenerPrecioHabitacion(m, totalEstadia);
      const montoTotalMov = Number(m.monto_total || 0);
      const totalAPagar =
        montoTotalMov > 0
          ? montoTotalMov
          : totalEstadia > 0 && precioHos > 0
            ? totalEstadia * precioHos
            : 0;

      const habObj = Array.isArray(m.habitaciones)
        ? m.habitaciones[0]
        : m.habitaciones;
      const usrObj = Array.isArray(m.usuarios) ? m.usuarios[0] : m.usuarios;

      return [
        formatearFechaCortaBolivia(m.fecha),
        usrObj?.nombre || m.recepcionista || usuarioNombre || "-",
        m.factura_numero || " ",
        m.huesped_referencia || "-",
        habObj?.numero || m.nro_habitacion || "-",
        totalEstadia > 0 ? totalEstadia.toString() : "-",
        `${precioHos.toFixed(2)} Bs.`,
        `${totalAPagar.toFixed(2)} Bs.`,
        `${Number(m.monto_efectivo || 0).toFixed(2)} Bs.`,
        `${Number(m.monto_qr || 0).toFixed(2)} Bs.`,
        `${Number(m.monto_reserva || 0).toFixed(2)} Bs.`,
        `${Number(m.monto_a_cuenta || 0).toFixed(2)} Bs.`,
        textoObs,
      ];
    }),
    theme: "striped",
    headStyles: { fillColor: [30, 41, 59] },
    styles: { fontSize: 8 },
  });

  let currentY = (doc as any).lastAutoTable.finalY + 8;

  if (extrasPdf.length > 0) {
    if (currentY > 175) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFontSize(10);
    doc.text("Ingresos Extras Registrados:", 14, currentY);
    currentY += 4;

    autoTable(doc, {
      startY: currentY,
      head: [
        [
          "Fecha",
          "Descripción",
          "Categoría",
          "Responsable",
          "Método",
          "Monto",
        ],
      ],
      body: extrasPdf.map((ie: any) => [
        formatearFechaCortaBolivia(ie.fecha),
        ie.descripcion || "-",
        ie.categoria || "-",
        ie.responsable || "-",
        ie.tipo_pago ? String(ie.tipo_pago).toUpperCase() : "EFECTIVO",
        `${Number(ie.monto || 0).toFixed(2)} Bs.`,
      ]),
      theme: "grid",
      headStyles: { fillColor: [217, 119, 6] },
      styles: { fontSize: 8 },
    });

    currentY = (doc as any).lastAutoTable.finalY + 8;
  }

  const espacioNecesarioTotales = extTot > 0 ? 65 : 55;
  if (currentY + espacioNecesarioTotales > 190) {
    doc.addPage();
    currentY = 20;
  }

  const totalGeneralIngresos = efIngHab + qrIngHab + extTot;
  const totalGIngresosHab = efIngHab + qrIngHab;

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.text(`TOTAL HAB: ${totalGIngresosHab.toFixed(2)} Bs.`, 14, currentY);
  doc.setFont("helvetica", "normal");
  doc.text(`Total Ef. hab: ${efIngHab.toFixed(2)} Bs.`, 14, currentY + 4);
  doc.text(`Total QR hab: ${qrIngHab.toFixed(2)} Bs.`, 14, currentY + 8);

  let offsetExtra = 0;
  if (extTot > 0) {
    doc.setFont("helvetica", "bold");
    doc.text(`TOTAL EXTRAS: ${extTot.toFixed(2)} Bs.`, 14, currentY + 12);
    doc.setFont("helvetica", "normal");
    doc.text(`Total Extras Ef: ${extEf.toFixed(2)} Bs.`, 14, currentY + 16);
    doc.text(`Total Extras QR: ${extQr.toFixed(2)} Bs.`, 14, currentY + 20);
    offsetExtra = 6;
  }

  doc.setFont("helvetica", "bold");
  doc.text(
    `TOTAL INGRESOS: ${totalGeneralIngresos.toFixed(2)} Bs.`,
    14,
    currentY + 18 + offsetExtra,
  );
  doc.setFont("helvetica", "normal");
  doc.text(`Total QR: ${(extQr + qrIngHab).toFixed(2)} Bs.`, 14, currentY + 28);
  doc.text(
    `Total EF: ${(extEf + efIngHab).toFixed(2)} Bs.`,
    14,
    currentY + 32,
  );

  const signatureY = currentY + 35 + offsetExtra;
  doc.setLineWidth(0.5);
  doc.line(100, signatureY, 178, signatureY);

  doc.setFontSize(9);
  doc.text("Firma de Recepcionista", 139.5, signatureY + 6, {
    align: "center",
  });
  doc.text(
    `Nombre: ${usuarioNombre || "ADMIN"}`,
    139.5,
    signatureY + 11,
    { align: "center" },
  );

  if (modo === "descargar") {
    doc.save(`PLANILLA ${fechaFormatted}.pdf`);
  } else {
    const pdfBlob = doc.output("blob");
    const pdfUrl = URL.createObjectURL(pdfBlob);
    window.open(pdfUrl, "_blank");
  }
}
