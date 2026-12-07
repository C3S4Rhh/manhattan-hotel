"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { formatearFechaHoraBolivia } from "@/utils/formatoBolivia";
import {MovimientoUnificado,obtenerDatosPlanilla,} from "@/utils/calculosPlanilla";
import { generarPdfPlanilla } from "@/utils/pdfPlanilla";
import { ModalCerrarPlanilla, ModalDetallePlanilla } from "./ModalesPlanilla";

interface PanelCajaProps {
  usuario: any;
  onVolverOpciones?: () => void;
  onCajaChange?: () => void;
}

export function PanelCaja({
  usuario,
  onVolverOpciones,
  onCajaChange,
}: PanelCajaProps) {
  const [sesionActiva, setSesionActiva] = useState<any>(null);
  const [sesionesCerradas, setSesionesCerradas] = useState<any[]>([]);

  const [movimientosRaw, setMovimientosRaw] = useState<any[]>([]);
  const [ingresosExtras, setIngresosExtras] = useState<any[]>([]);
  const [movimientosPlanilla, setMovimientosPlanilla] = useState<
    MovimientoUnificado[]
  >([]);
  const [totales, setTotales] = useState({
    totalEfectivoIngresos: 0,
    totalQrIngresos: 0,
    totalExtrasEfectivo: 0,
    totalExtrasQr: 0,
    totalExtras: 0,
    gastosEf: 0,
    gastosQr: 0,
  });

  const [mostrarModalCierre, setMostrarModalCierre] = useState(false);
  const [obsAdmin, setObsAdmin] = useState("");
  const [planillaSeleccionada, setPlanillaSeleccionada] = useState<any>(null);

  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);

  const cargarPlanillas = useCallback(async () => {
    setCargando(true);
    try {
      const [{ data: abierta }, { data: cerradas }] = await Promise.all([
        supabase
          .from("caja_sesiones")
          .select(
            "*, usuario_apertura:usuarios!caja_sesiones_id_usuario_apertura_fkey(nombre), usuario_cierre:usuarios!caja_sesiones_id_usuario_cierre_fkey(nombre)",
          )
          .eq("estado", "abierta")
          .order("fecha_apertura", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("caja_sesiones")
          .select(
            "*, usuario_apertura:usuarios!caja_sesiones_id_usuario_apertura_fkey(nombre), usuario_cierre:usuarios!caja_sesiones_id_usuario_cierre_fkey(nombre)",
          )
          .eq("estado", "cerrada")
          .order("fecha_cierre", { ascending: false })
          .limit(25),
      ]);

      setSesionActiva(abierta || null);
      setSesionesCerradas(cerradas || []);

      if (!abierta) {
        setMovimientosRaw([]);
        setIngresosExtras([]);
        setMovimientosPlanilla([]);
        return;
      }

      const datos = await obtenerDatosPlanilla(abierta.fecha_apertura);
      setMovimientosRaw(datos.movimientosRaw);
      setIngresosExtras(datos.ingresosExtras);
      setMovimientosPlanilla(datos.movimientosUnificados);
      setTotales(datos.totales);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarPlanillas();
  }, [cargarPlanillas]);

  const abrirPlanillaEnCero = async () => {
    if (procesando) return;
    setProcesando(true);
    try {
      const ahoraIso = new Date().toISOString();
      const { error } = await supabase.from("caja_sesiones").insert([
        {
          id_usuario_apertura: usuario?.id || null,
          fecha_apertura: ahoraIso,
          monto_inicial: 0,
          estado: "abierta",
          detalle_snapshot: {
            etiqueta_apertura: formatearFechaHoraBolivia(ahoraIso),
            abierto_por: usuario?.nombre || "Administración",
          },
        },
      ]);

      if (error) {
        console.error(error);
        alert("No se pudo abrir la planilla.");
      } else {
        await cargarPlanillas();
        if (onCajaChange) onCajaChange();
      }
    } finally {
      setProcesando(false);
    }
  };

  const efectivoTotalPlanilla =
    Number(sesionActiva?.monto_inicial || 0) +
    totales.totalEfectivoIngresos +
    totales.totalExtrasEfectivo -
    totales.gastosEf;

  const qrTotalPlanilla =
    totales.totalQrIngresos + totales.totalExtrasQr - totales.gastosQr;

const dispararPdf = async (modo: "descargar" | "visualizar", sesion: any) => {
  const esCerrada = sesion?.estado === "cerrada";
  const snap = sesion?.detalle_snapshot || {};

  let movsPdf = esCerrada ? [...(snap.movimientos_raw || [])] : movimientosRaw;
  let extrasPdf = esCerrada ? snap.ingresos_extras : ingresosExtras;
  let totsPdf = esCerrada ? snap.totales : totales;

  const faltanDatosEnMovs =
    esCerrada &&
    Array.isArray(movsPdf) &&
    movsPdf.some(
      (m: any) =>
        Number(
          m?.precio_habitacion ??
            m?.precio_hospedaje ??
            m?.hospedajes?.precio_acordado ??
            m?.habitaciones?.precio_base ??
            0,
        ) <= 0 ||
        (!m?.cantidad_dias &&
          !m?.dias &&
          !m?.hospedajes?.cantidad_dias &&
          !m?.medios_dias_extra &&
          !m?.hospedajes?.medios_dias_extra),
    );

  if (
    esCerrada &&
    (!Array.isArray(movsPdf) ||
      movsPdf.length === 0 ||
      !Array.isArray(extrasPdf) ||
      !totsPdf ||
      faltanDatosEnMovs)
  ) {
    const datosHistoricos = await obtenerDatosPlanilla(
      sesion.fecha_apertura,
      sesion.fecha_cierre,
    );

    if (!Array.isArray(movsPdf) || movsPdf.length === 0) {
      movsPdf = datosHistoricos.movimientosRaw;
    } else if (Array.isArray(datosHistoricos.movimientosRaw)) {
      movsPdf = movsPdf.map((m: any) => {
        const match = datosHistoricos.movimientosRaw.find(
          (h: any) =>
            (m?.id && h?.id && String(m.id) === String(h.id)) ||
            (m?.id_hospedaje &&
              h?.id_hospedaje &&
              String(m.id_hospedaje) === String(h.id_hospedaje) &&
              m?.fecha === h?.fecha),
        );
        if (!match) return m;

        return {
          ...match,
          ...m,
          habitaciones: m.habitaciones || match.habitaciones,
          hospedajes: m.hospedajes || match.hospedajes,
          precio_habitacion:
            Number(m.precio_habitacion ?? m.precio_hospedaje ?? 0) > 0
              ? m.precio_habitacion ?? m.precio_hospedaje
              : (match as any).precio_habitacion ??
                match.hospedajes?.precio_acordado ??
                match.habitaciones?.precio_base ??
                0,
          cantidad_dias:
            m.cantidad_dias ??
            m.dias ??
            m.hospedajes?.cantidad_dias ??
            (match as any).cantidad_dias ??
            match.hospedajes?.cantidad_dias ??
            null,
        };
      });
    }

    if (!Array.isArray(extrasPdf) || extrasPdf.length === 0) {
      extrasPdf = datosHistoricos.ingresosExtras;
    }
    if (!totsPdf) {
      totsPdf = {
        ingresosEfectivo: datosHistoricos.totales.totalEfectivoIngresos,
        ingresosQr: datosHistoricos.totales.totalQrIngresos,
        ingresosExtraEfectivo: datosHistoricos.totales.totalExtrasEfectivo,
        ingresosExtraQr: datosHistoricos.totales.totalExtrasQr,
        ingresosExtra: datosHistoricos.totales.totalExtras,
      };
    }
  }

  generarPdfPlanilla({
    modo,
    sesion,
    usuarioNombre:
      sesion?.usuario_cierre?.nombre || snap.cerro || usuario?.nombre,
    movimientosRawActual: movsPdf || [],
    ingresosExtrasActual: extrasPdf || [],
    totalesActual: totsPdf,
  });
};

  const confirmarCerrarPlanilla = async () => {
    if (!sesionActiva || procesando) return;
    setProcesando(true);
    try {
      const { data: turnoAbierto } = await supabase
        .from("cajas")
        .select("id")
        .eq("estado", "abierta")
        .gte("fecha_apertura", sesionActiva.fecha_apertura)
        .limit(1)
        .maybeSingle();

      if (turnoAbierto) {
        alert(
          "Primero debes cerrar el turno activo en Caja antes de cerrar la planilla.",
        );
        setProcesando(false);
        return;
      }

      const cierreIso = new Date().toISOString();
      const snapshotAnterior = sesionActiva.detalle_snapshot || {};
      const planillaCerrada = {
        ...sesionActiva,
        estado: "cerrada",
        fecha_cierre: cierreIso,
        monto_final_efectivo: efectivoTotalPlanilla,
        observaciones_cierre: obsAdmin.trim() || null,
        usuario_cierre: usuario?.nombre ? { nombre: usuario.nombre } : null,
        detalle_snapshot: {
          ...snapshotAnterior,
          efectivo_retirado: efectivoTotalPlanilla,
          qr_retirado: qrTotalPlanilla,
          cerro: usuario?.nombre || "Administración",
          movimientos: movimientosPlanilla,
          movimientos_raw: movimientosRaw,
          ingresos_extras: ingresosExtras,
          totales: {
            inicial: Number(sesionActiva.monto_inicial || 0),
            ingresosEfectivo: totales.totalEfectivoIngresos,
            ingresosQr: totales.totalQrIngresos,
            ingresosExtraEfectivo: totales.totalExtrasEfectivo,
            ingresosExtraQr: totales.totalExtrasQr,
            ingresosExtra: totales.totalExtras,
            gastosEf: totales.gastosEf,
            gastosQr: totales.gastosQr,
          },
        },
      };

      const { error } = await supabase
        .from("caja_sesiones")
        .update({
          estado: "cerrada",
          id_usuario_cierre: usuario?.id || null,
          fecha_cierre: cierreIso,
          monto_final_efectivo: efectivoTotalPlanilla,
          observaciones_cierre: obsAdmin.trim() || null,
          detalle_snapshot: planillaCerrada.detalle_snapshot,
        })
        .eq("id", sesionActiva.id);

      if (error) {
        console.error(error);
        alert("No se pudo cerrar la planilla.");
      } else {
        await dispararPdf("descargar", planillaCerrada);
        setMostrarModalCierre(false);
        setObsAdmin("");
        await cargarPlanillas();
        if (onCajaChange) onCajaChange();
      }
    } finally {
      setProcesando(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
            ADMINISTRACIÓN • CONTROL (HORA BOLIVIA)
          </p>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight uppercase mt-0.5">
            PLANILLAS
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Una planilla puede contener varios turnos. Su cierre registra el
            retiro de todo el efectivo y QR.
          </p>
        </div>

        {onVolverOpciones && (
          <button
            type="button"
            onClick={onVolverOpciones}
            className="bg-white hover:bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
          >
            ← Más opciones
          </button>
        )}
      </div>

      {cargando ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center text-xs font-bold text-slate-400 uppercase tracking-wider">
          Cargando planillas...
        </div>
      ) : !sesionActiva ? (
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-8">
            <span className="font-black text-slate-900 text-sm">
              Planilla sin abrir
            </span>
            <span className="text-xs text-slate-500">
              Abre una planilla antes del primer turno. Administración revisará
              sus movimientos y retirará los saldos al cerrarla.
            </span>
          </div>
          <button
            type="button"
            onClick={abrirPlanillaEnCero}
            disabled={procesando}
            className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white px-5 py-3 rounded-xl font-bold text-xs shrink-0 transition-colors cursor-pointer"
          >
            {procesando ? "Abriendo..." : "Abrir planilla en cero"}
          </button>
        </div>
      ) : (
        <>
          <div className="bg-blue-50/40 border border-blue-200/70 rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[10px] font-black uppercase tracking-widest text-blue-600">
                PLANILLA ABIERTA ·{" "}
                {formatearFechaHoraBolivia(sesionActiva.fecha_apertura)} BO
              </p>
              <h2 className="text-lg font-extrabold text-slate-900">
                Planilla{" "}
                {formatearFechaHoraBolivia(sesionActiva.fecha_apertura)}
              </h2>
              <p className="text-xs text-slate-500">
                Abierta {formatearFechaHoraBolivia(sesionActiva.fecha_apertura)}{" "}
                · {movimientosPlanilla.length} movimientos
              </p>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <div className="bg-white border border-slate-200/80 rounded-2xl px-4 py-2.5 min-w-[92px]">
                <p className="text-[10px] font-semibold text-slate-500">
                  Efectivo
                </p>
                <p className="text-sm font-black text-slate-900 mt-0.5">
                  Bs {efectivoTotalPlanilla}
                </p>
              </div>
              <div className="bg-white border border-slate-200/80 rounded-2xl px-4 py-2.5 min-w-[92px]">
                <p className="text-[10px] font-semibold text-slate-500">QR</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">
                  Bs {qrTotalPlanilla}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void dispararPdf("visualizar", sesionActiva)}
                className="bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Ver / Imprimir PDF
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Movimientos de la planilla actual
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {movimientosPlanilla.length} movimientos de todos sus turnos
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => void dispararPdf("descargar", sesionActiva)}
                  className="border border-slate-200 hover:bg-slate-50 text-slate-800 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Descargar PDF
                </button>
                <button
                  type="button"
                  onClick={() => setMostrarModalCierre(true)}
                  className="border border-rose-200 bg-rose-50/50 hover:bg-rose-100/70 text-rose-600 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Revisar y cerrar planilla
                </button>
              </div>
            </div>

            {movimientosPlanilla.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 font-medium">
                No hay movimientos en esta vista.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-[10px] font-black uppercase tracking-wider text-slate-400">
                      <th className="py-3 pr-4">FECHA / HORA (BO)</th>
                      <th className="py-3 px-4">MOVIMIENTO</th>
                      <th className="py-3 px-4">MEDIO</th>
                      <th className="py-3 px-4">IMPORTE</th>
                      <th className="py-3 px-4">TURNO</th>
                      <th className="py-3 pl-4">RECEPCIONISTA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {movimientosPlanilla.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 pr-4 text-slate-700 whitespace-nowrap">
                          {formatearFechaHoraBolivia(m.fecha)}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-slate-900">{m.titulo}</p>
                          {m.subtitulo && (
                            <p className="text-[11px] text-slate-400">
                              {m.subtitulo}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">
                          {m.medio}
                        </td>
                        <td
                          className={`py-3.5 px-4 font-black whitespace-nowrap ${
                            m.esIngreso ? "text-emerald-600" : "text-rose-600"
                          }`}
                        >
                          {m.esIngreso
                            ? `+ Bs ${m.importe}`
                            : `− Bs ${m.importe}`}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                          {m.turnoLabel}
                        </td>
                        <td className="py-3.5 pl-4 text-xs font-bold text-slate-600 capitalize whitespace-nowrap">
                          {m.recepcionistaLabel}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {sesionesCerradas.length > 0 && (
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-xs space-y-4">
          <h3 className="text-base font-extrabold text-slate-900">
            Planillas cerradas
          </h3>

          <div className="space-y-2.5">
            {sesionesCerradas.map((s) => {
              const fIni = formatearFechaHoraBolivia(s.fecha_apertura);
              const fFin = formatearFechaHoraBolivia(s.fecha_cierre);
              const efRet = Number(
                s.detalle_snapshot?.efectivo_retirado ??
                  s.monto_final_efectivo ??
                  0,
              );
              const qrSnap =
                Number(s.detalle_snapshot?.totales?.ingresosQr ?? 0) +
                Number(s.detalle_snapshot?.totales?.ingresosExtraQr ?? 0) -
                Number(s.detalle_snapshot?.totales?.gastosQr ?? 0);
              const qrRet = Math.max(
                Number(s.detalle_snapshot?.qr_retirado ?? 0),
                qrSnap > 0 ? qrSnap : 0,
              );

              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setPlanillaSeleccionada(s)}
                  className="w-full text-left border border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/70 rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 transition-colors cursor-pointer"
                >
                  <span className="font-black text-xs text-slate-900">
                    Planilla {fIni}
                  </span>
                  <span className="text-xs text-slate-400">
                    {fIni} → {fFin}
                  </span>
                  <span className="text-xs font-bold text-slate-800">
                    Retirado: EF Bs {efRet} · QR Bs {qrRet}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {mostrarModalCierre && (
        <ModalCerrarPlanilla
          fechaApertura={sesionActiva?.fecha_apertura}
          movimientos={movimientosPlanilla}
          efectivoRetirar={efectivoTotalPlanilla}
          qrRetirar={qrTotalPlanilla}
          observacion={obsAdmin}
          onChangeObservacion={setObsAdmin}
          procesando={procesando}
          onClose={() => setMostrarModalCierre(false)}
          onConfirmar={confirmarCerrarPlanilla}
        />
      )}

      <ModalDetallePlanilla
        planilla={planillaSeleccionada}
        onClose={() => setPlanillaSeleccionada(null)}
        onVerPdf={(p) => void dispararPdf("visualizar", p)}
        onDescargarPdf={(p) => void dispararPdf("descargar", p)}
      />
    </div>
  );
}
