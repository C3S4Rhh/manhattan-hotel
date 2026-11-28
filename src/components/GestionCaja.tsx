"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { FormularioGasto } from "./FormularioGasto";
import { generarReporteCaja } from "@/utils/reportePdf";
import { formatearFechaHoraBolivia } from "@/utils/formatoBolivia";
import {
  calcularTotalesTurno,
  cargarEstadoTurnoYPlanilla,
} from "@/utils/calculosTurno";
import { ModalMasDetallesTurno } from "./ModalMasDetallesTurno";
import { ModalCerrarTurno } from "./ModalCerrarTurno";

interface GestionCajaProps {
  usuario: any;
  onClose?: () => void;
  onCajaChange?: () => void;
  onVerPlanilla?: () => void;
}

export function GestionCaja({
  usuario,
  onCajaChange,
  onVerPlanilla,
}: GestionCajaProps) {
  const [sesionActiva, setSesionActiva] = useState<any>(null);
  const [cajaActiva, setCajaActiva] = useState<any>(null);
  const [ultimoCierre, setUltimoCierre] = useState({ efectivo: 0, qr: 0 });

  const [movimientosSesion, setMovimientosSesion] = useState<any[]>([]);
  const [gastosSesion, setGastosSesion] = useState<any[]>([]);
  const [extrasSesion, setExtrasSesion] = useState<any[]>([]);

  const [movimientos, setMovimientos] = useState<any[]>([]);
  const [gastos, setGastos] = useState<any[]>([]);
  const [ingresosExtra, setIngresosExtra] = useState<any[]>([]);

  const [turno, setTurno] = useState("Mañana");
  const [mostrarGasto, setMostrarGasto] = useState(false);
  const [mostrarModalCierre, setMostrarModalCierre] = useState(false);
  const [mostrarMasDetalles, setMostrarMasDetalles] = useState(false);

  const [efectivoContado, setEfectivoContado] = useState("");
  const [qrVerificado, setQrVerificado] = useState("");
  const [observacionCierre, setObservacionCierre] = useState("");

  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);

  const cargarTodo = useCallback(async () => {
    setCargando(true);
    try {
      const estado = await cargarEstadoTurnoYPlanilla();
      setSesionActiva(estado.sesionActiva);
      setCajaActiva(estado.cajaActiva);
      setUltimoCierre(estado.ultimoCierre);
      setMovimientosSesion(estado.movimientosSesion);
      setGastosSesion(estado.gastosSesion);
      setExtrasSesion(estado.extrasSesion);
      setMovimientos(estado.movimientos);
      setGastos(estado.gastos);
      setIngresosExtra(estado.ingresosExtra);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]);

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
        await cargarTodo();
        if (onCajaChange) onCajaChange();
      }
    } finally {
      setProcesando(false);
    }
  };

  const abrirTurno = async () => {
    if (!sesionActiva || procesando) return;
    setProcesando(true);
    try {
      const efIni = ultimoCierre.efectivo;
      const qrIni = ultimoCierre.qr;

      const { error } = await supabase.from("cajas").insert([
        {
          usuario_id: usuario?.id,
          monto_apertura: efIni + qrIni,
          monto_efectivo: efIni,
          monto_qr: qrIni,
          monto_gastos: 0,
          estado: "abierta",
          fecha_apertura: new Date().toISOString(),
          detalle_snapshot: {
            id_sesion: sesionActiva.id,
            turno,
            responsable: usuario?.nombre || "Administración",
            efectivo_inicial: efIni,
            qr_inicial: qrIni,
          },
        },
      ]);

      if (error) {
        console.error(error);
        alert("No se pudo abrir el turno.");
      } else {
        await cargarTodo();
        if (onCajaChange) onCajaChange();
      }
    } finally {
      setProcesando(false);
    }
  };

  const totales = calcularTotalesTurno({
    cajaActiva,
    movimientosSesion,
    gastosSesion,
    extrasSesion,
    movimientos,
    gastos,
    ingresosExtra,
  });

  const contadoEfNum = parseFloat(efectivoContado || "0");
  const verificadoQrNum = parseFloat(qrVerificado || "0");
  const diferenciaEf =
    (isNaN(contadoEfNum) ? 0 : contadoEfNum) - totales.efectivoActual;
  const diferenciaQr =
    (isNaN(verificadoQrNum) ? 0 : verificadoQrNum) - totales.qrActual;
  const hayDiferencia =
    Math.abs(diferenciaEf) > 0.009 || Math.abs(diferenciaQr) > 0.009;

  const abrirModalCierre = () => {
    setEfectivoContado(totales.efectivoActual.toString());
    setQrVerificado(totales.qrActual.toString());
    setObservacionCierre("");
    setMostrarModalCierre(true);
  };

  const confirmarCierreTurno = async () => {
    if (!cajaActiva) return;
    if (isNaN(contadoEfNum) || isNaN(verificadoQrNum)) {
      return alert("Ingrese montos válidos en efectivo y QR.");
    }
    if (hayDiferencia && !observacionCierre.trim()) {
      return alert("La observación es obligatoria si hay una diferencia.");
    }

    setProcesando(true);
    try {
      const snapshotAnterior = cajaActiva.detalle_snapshot || {};
      const snapshotDetalle = {
        ...snapshotAnterior,
        efectivo_cierre: contadoEfNum,
        qr_cierre: verificadoQrNum,
        diferencia_efectivo: diferenciaEf,
        diferencia_qr: diferenciaQr,
        observacion_cierre: observacionCierre.trim() || null,
        movimientos,
        gastos,
        ingresosExtra,
        totales: {
          inicial: Number(cajaActiva.monto_apertura),
          ingresos: totales.totalIngresos,
          extras: totales.totalIngresosExtra,
          gastos: totales.totalGastos,
          efectivo: totales.totalEfectivo,
          qr: totales.totalQR,
          enCaja: totales.totalEnCaja,
        },
      };

      const { error } = await supabase
        .from("cajas")
        .update({
          estado: "cerrada",
          monto_cierre: contadoEfNum + verificadoQrNum,
          monto_efectivo: contadoEfNum,
          monto_qr: verificadoQrNum,
          monto_gastos: totales.totalGastos,
          fecha_cierre: new Date().toISOString(),
          detalle_snapshot: snapshotDetalle,
        })
        .eq("id", cajaActiva.id);

      if (error) {
        console.error(error);
        alert("No se pudo cerrar el turno.");
      } else {
        setMostrarModalCierre(false);
        await cargarTodo();
        if (onCajaChange) onCajaChange();
      }
    } finally {
      setProcesando(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10">
      <div>
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
          RECEPCIÓN • CAJA (HORA BOLIVIA)
        </p>
        <h1 className="text-3xl font-black text-slate-900 tracking-tight uppercase mt-0.5">
          CAJA
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          {!sesionActiva
            ? "Primero abre una planilla; después podrás abrir el turno."
            : !cajaActiva
              ? "Recibe los saldos del turno anterior por separado."
              : "Saldos y movimientos del turno actual."}
        </p>
      </div>

      {cargando ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center text-xs font-bold text-slate-400 uppercase tracking-wider">
          Cargando estado de caja y planilla...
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
          {/* Banner Planilla Abierta */}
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
                · {totales.totalMovimientosPlanilla} movimientos
              </p>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <div className="bg-white border border-slate-200/80 rounded-2xl px-4 py-2.5 min-w-[92px]">
                <p className="text-[10px] font-semibold text-slate-500">
                  Efectivo
                </p>
                <p className="text-sm font-black text-slate-900 mt-0.5">
                  Bs {totales.efPlanilla}
                </p>
              </div>
              <div className="bg-white border border-slate-200/80 rounded-2xl px-4 py-2.5 min-w-[92px]">
                <p className="text-[10px] font-semibold text-slate-500">QR</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">
                  Bs {totales.qrPlanilla}
                </p>
              </div>
              {onVerPlanilla && (
                <button
                  type="button"
                  onClick={onVerPlanilla}
                  className="bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white px-5 py-3 rounded-2xl text-xs font-black tracking-wide shadow-sm shadow-blue-600/25 transition-all cursor-pointer inline-flex items-center gap-2"
                >
                  <span>Planilla</span>
                </button>
              )}
            </div>
          </div>

          {!cajaActiva ? (
            /* Abrir turno */
            <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
              <h3 className="text-lg font-extrabold text-slate-900">
                Abrir turno
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    Turno
                  </label>
                  <select
                    value={turno}
                    onChange={(e) => setTurno(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 outline-none focus:border-blue-500"
                  >
                    <option value="Mañana">Mañana</option>
                    <option value="Tarde">Tarde</option>
                    <option value="Noche">Noche</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    Responsable
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={usuario?.nombre || "Administración"}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-800 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    Efectivo inicial · Bs
                  </label>
                  <div className="w-full px-4 py-3.5 rounded-xl bg-slate-100/90 text-sm font-black text-slate-900">
                    Bs {ultimoCierre.efectivo}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    QR inicial · Bs
                  </label>
                  <div className="w-full px-4 py-3.5 rounded-xl bg-slate-100/90 text-sm font-black text-slate-900">
                    Bs {ultimoCierre.qr}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-2">
                <p className="text-xs text-slate-500">
                  Estos importes se trasladan automáticamente del cierre
                  anterior y no se pueden modificar al abrir el turno.
                </p>
                <button
                  type="button"
                  onClick={abrirTurno}
                  disabled={procesando}
                  className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white px-6 py-3 rounded-xl font-bold text-xs shrink-0 transition-colors cursor-pointer"
                >
                  {procesando ? "Abriendo..." : "Abrir turno"}
                </button>
              </div>
            </div>
          ) : (
            /* Control de caja activa */
            <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div>
                  <h3 className="text-2xl font-black text-slate-900 tracking-tight">
                    Control de caja activa
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {cajaActiva.detalle_snapshot?.turno || turno} ·{" "}
                    {cajaActiva.detalle_snapshot?.responsable ||
                      usuario?.nombre ||
                      "Administración"}{" "}
                    · {formatearFechaHoraBolivia(cajaActiva.fecha_apertura)}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setMostrarMasDetalles(true)}
                    className="bg-slate-100 hover:bg-slate-200/80 text-slate-800 px-4 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    Más detalles
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      generarReporteCaja(
                        usuario,
                        movimientos,
                        gastos,
                        ingresosExtra,
                        Number(cajaActiva.monto_apertura || 0),
                        totales.totalIngresos,
                        totales.totalGastos,
                        totales.totalEnCaja,
                      )
                    }
                    className="border border-slate-200 hover:bg-slate-50 text-slate-800 px-4 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    IMPRIMIR / PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setMostrarGasto(!mostrarGasto)}
                    className="bg-rose-100/80 hover:bg-rose-100 text-rose-600 px-4 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    INGRESAR GASTOS
                  </button>
                  <button
                    type="button"
                    onClick={abrirModalCierre}
                    className="bg-rose-600 hover:bg-rose-700 text-white px-5 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    CERRAR TURNO
                  </button>
                </div>
              </div>

              {mostrarGasto && (
                <div className="pt-2">
                  <FormularioGasto
                    usuario={usuario}
                    onGuardar={() => {
                      setMostrarGasto(false);
                      cargarTodo();
                    }}
                    onCancel={() => setMostrarGasto(false)}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-slate-100/90 rounded-2xl p-5">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    RECIBIDO DEL TURNO ANTERIOR · EF
                  </p>
                  <p className="text-2xl font-black text-slate-900 mt-2">
                    Bs {totales.recibidoEfAnterior}
                  </p>
                </div>

                <div className="bg-slate-100/90 rounded-2xl p-5">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    RECIBIDO DEL TURNO ANTERIOR · QR
                  </p>
                  <p className="text-2xl font-black text-slate-900 mt-2">
                    Bs {totales.recibidoQrAnterior}
                  </p>
                </div>

                <div className="bg-blue-600 rounded-2xl p-5 text-white">
                  <p className="text-[10px] font-black uppercase tracking-wider text-blue-100">
                    EFECTIVO ACTUAL
                  </p>
                  <p className="text-2xl font-black mt-2">
                    Bs {totales.efectivoActual}
                  </p>
                </div>

                <div className="bg-emerald-600 rounded-2xl p-5 text-white">
                  <p className="text-[10px] font-black uppercase tracking-wider text-emerald-100">
                    QR ACTUAL
                  </p>
                  <p className="text-2xl font-black mt-2">
                    Bs {totales.qrActual}
                  </p>
                </div>
              </div>

              <div className="border border-slate-200/80 rounded-2xl px-4 py-3 text-xs text-slate-500">
                Este turno registró ingresos EF Bs {totales.ingresosEfTurno} ·
                ingresos QR Bs {totales.ingresosQrTurno} · gastos Bs{" "}
                {totales.gastosEfTurno + totales.gastosQrTurno}. La planilla
                continúa abierta entre turnos.
              </div>
            </div>
          )}
        </>
      )}

      {mostrarMasDetalles && (
        <ModalMasDetallesTurno
          cajaActiva={cajaActiva}
          totales={totales}
          movimientos={movimientos}
          gastos={gastos}
          ingresosExtra={ingresosExtra}
          onClose={() => setMostrarMasDetalles(false)}
        />
      )}

      {mostrarModalCierre && (
        <ModalCerrarTurno
          turnoLabel={cajaActiva?.detalle_snapshot?.turno || turno}
          responsableLabel={
            cajaActiva?.detalle_snapshot?.responsable ||
            usuario?.nombre ||
            "Administración"
          }
          efectivoActual={totales.efectivoActual}
          qrActual={totales.qrActual}
          efectivoContado={efectivoContado}
          qrVerificado={qrVerificado}
          observacionCierre={observacionCierre}
          diferenciaEf={diferenciaEf}
          diferenciaQr={diferenciaQr}
          procesando={procesando}
          onChangeEfectivo={setEfectivoContado}
          onChangeQr={setQrVerificado}
          onChangeObservacion={setObservacionCierre}
          onClose={() => setMostrarModalCierre(false)}
          onConfirmar={confirmarCierreTurno}
        />
      )}
    </div>
  );
}
