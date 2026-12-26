"use client";

interface DistribucionAdelantoBoxProps {
  idsHabitaciones: string[];
  habitaciones: any[];
  diasEstimados: number;
  montoAdelanto: number;
  modoDistribucion: "igual" | "manual";
  setModoDistribucion: (modo: "igual" | "manual") => void;
  adelantosManuales: Record<string, number>;
  setAdelantosManuales: React.Dispatch<
    React.SetStateAction<Record<string, number>>
  >;
  totalAdelantoManual: number;
}

export function DistribucionAdelantoBox({
  idsHabitaciones,
  habitaciones,
  diasEstimados,
  montoAdelanto,
  modoDistribucion,
  setModoDistribucion,
  adelantosManuales,
  setAdelantosManuales,
  totalAdelantoManual,
}: DistribucionAdelantoBoxProps) {
  const cuadrado = totalAdelantoManual === montoAdelanto;

  return (
    <div className="sm:col-span-2 p-4 rounded-2xl border border-slate-200 bg-slate-50/80 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-black uppercase tracking-wider text-slate-700">
          ¿Cómo distribuir el adelanto?
        </span>
        <div className="flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => setModoDistribucion("igual")}
            className={`px-3 py-1 rounded-lg transition cursor-pointer ${
              modoDistribucion === "igual"
                ? "bg-violet-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Partes iguales
          </button>
          <button
            type="button"
            onClick={() => setModoDistribucion("manual")}
            className={`px-3 py-1 rounded-lg transition cursor-pointer ${
              modoDistribucion === "manual"
                ? "bg-violet-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Elegir por habitación
          </button>
        </div>
      </div>

      {modoDistribucion === "manual" && (
        <div className="space-y-2">
          {idsHabitaciones.map((idHab) => {
            const hab = habitaciones.find(
              (h) => String(h.id) === String(idHab)
            );
            if (!hab) return null;
            const precioDia = Number(hab.precio_base || 0);
            const totalHab = precioDia * diasEstimados;
            const valorActual = Math.max(
              0,
              Number(adelantosManuales[idHab]) || 0
            );

            return (
              <div
                key={idHab}
                className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2"
              >
                <div className="text-xs">
                  <strong className="font-black text-slate-800">
                    Hab. #{hab.numero}
                  </strong>
                  <span className="text-slate-500 ml-2">
                    Bs {precioDia}/día · Total {diasEstimados}d: Bs {totalHab}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setAdelantosManuales((prev) => ({
                        ...prev,
                        [idHab]: precioDia,
                      }))
                    }
                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-violet-100 text-[10px] font-bold text-slate-600 hover:text-violet-700 cursor-pointer"
                  >
                    1 día
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAdelantosManuales((prev) => ({
                        ...prev,
                        [idHab]: totalHab,
                      }))
                    }
                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-violet-100 text-[10px] font-bold text-slate-600 hover:text-violet-700 cursor-pointer"
                  >
                    Total
                  </button>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={valorActual}
                    onChange={(e) => {
                      const val = Math.max(0, parseInt(e.target.value) || 0);
                      setAdelantosManuales((prev) => ({
                        ...prev,
                        [idHab]: val,
                      }));
                    }}
                    className="w-24 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-right text-slate-800 outline-none focus:border-violet-500"
                  />
                </div>
              </div>
            );
          })}

          <div
            className={`text-xs font-bold flex items-center justify-between px-1 ${
              cuadrado ? "text-emerald-600" : "text-amber-600"
            }`}
          >
            <span>
              Asignado: Bs {totalAdelantoManual} / Bs {montoAdelanto}
            </span>
            <span>
              {cuadrado
                ? "Cuadrado"
                : totalAdelantoManual < montoAdelanto
                  ? `Faltan Bs ${montoAdelanto - totalAdelantoManual}`
                  : `Excede por Bs ${totalAdelantoManual - montoAdelanto}`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}