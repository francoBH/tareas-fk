/* ════════════════════════════════════════════════════════════════════════════════
   ACUERDO DE TRABAJO — los 7 KPIs del «MR Playbook | Asistencia Ejecutiva» (5-dic-2026),
   calculados con lo que ya guarda la app. Cada uno tiene META y PISO: verde si llega a la
   meta, amarillo entre la meta y el piso, rojo debajo del piso.

   Qué cuenta cada uno (la persona es la asistente; el líder es quien le pide):
   1 · A tiempo sin recordatorio — de sus tareas completadas en el período que tenían fecha,
       cuántas se cerraron el día de su PRIMERA fecha o antes y sin que nadie tuviera que
       volver a preguntar.
   2 · Tasa de recordatorio — de sus completadas en el período, en cuántas alguien que no es
       responsable volvió a preguntar antes del cierre («¿y eso?», «¿pudiste?», «¿cómo va?»,
       o el botón «Recordar» de la tarea).
   3 · Vencidas sin fecha nueva — abiertas con la fecha pasada y SIN un comentario ni un
       cambio de fecha desde que vencieron. Es la foto de ahora.
   4 · Errores de datos — los anotados en el registro dentro del período.
   5 · Pagos en fecha — tareas marcadas «Es un pago» que vencían en el período: cuántas se
       completaron el día de su fecha o antes.
   6 · Primera respuesta — mensajes del líder en tareas de la asistente, contestados por ella
       en menos de 60 minutos DE SU HORARIO (lunes a viernes 8 a 18 h, sábados 8 a 13 h, hora
       de la compu). Los que todavía no llevan 60 minutos sin respuesta no cuentan aún.
   7 · Dinero ahorrado o recuperado — la suma del registro en el período. La meta del playbook
       es mensual (500 dólares, piso 250); en un período más corto se prorratea por días.
   ════════════════════════════════════════════════════════════════════════════════ */
import { iso, sinTildes } from "@/lib/fechas";

export const HORARIO = { semana: [8, 18], sabado: [8, 13] };
const dia = (ts) => (ts ? iso(new Date(ts)) : null);

/* Un mensaje que vuelve a preguntar por algo que ya se había pedido. */
const RX_RECORDATORIO = /(^|[^a-z])(recordatorio:|y eso\b|pudiste\b|como va\b|como vas\b|como vamos\b|como venimos\b|alguna novedad|novedades\b|que paso con|en que quedo|en que quedamos|ya esta\?|ya quedo\?)/;
export const TEXTO_RECORDAR = "Recordatorio: ¿cómo va esto?";
export const esRecordatorio = (c, t) => !!c.autor && !t.resp.includes(c.autor) && RX_RECORDATORIO.test(sinTildes(c.txt || ""));
export const esListo = (c, t) => t.resp.includes(c.autor) && /^\s*(\*\*)?listo\b/i.test(c.txt || "");

/* Minutos de horario entre dos instantes (para la primera respuesta). */
export function minutosHabiles(desde, hasta) {
  let a = new Date(desde), total = 0;
  const b = new Date(hasta);
  if (!(b > a)) return 0;
  for (let guard = 0; a < b && guard < 400; guard++) {
    const d = a.getDay(); // 0 dom … 6 sáb
    const rango = d === 0 ? null : d === 6 ? HORARIO.sabado : HORARIO.semana;
    const finDia = new Date(a); finDia.setHours(24, 0, 0, 0);
    if (rango) {
      const ini = new Date(a); ini.setHours(rango[0], 0, 0, 0);
      const fin = new Date(a); fin.setHours(rango[1], 0, 0, 0);
      const x = new Date(Math.max(a, ini)), y = new Date(Math.min(b, fin));
      if (y > x) total += (y - x) / 60000;
    }
    a = finDia;
  }
  return total;
}

/* Las metas del playbook. `menor` = mejor si baja. */
export const KPIS = [
  { id: "k1", n: 1, nombre: "A tiempo sin recordatorio", meta: 90, piso: 80, unidad: "%", menor: false, cada: "semanal", principal: true },
  { id: "k2", n: 2, nombre: "Tasa de recordatorio", meta: 10, piso: 20, unidad: "%", menor: true, cada: "semanal" },
  { id: "k3", n: 3, nombre: "Vencidas sin fecha nueva", meta: 0, piso: 2, unidad: "", menor: true, cada: "semanal" },
  { id: "k4", n: 4, nombre: "Errores de datos", meta: 0, piso: 1, unidad: "", menor: true, cada: "mensual" },
  { id: "k5", n: 5, nombre: "Pagos en fecha", meta: 100, piso: 95, unidad: "%", menor: false, cada: "mensual" },
  { id: "k6", n: 6, nombre: "Primera respuesta en < 60 min", meta: 80, piso: 70, unidad: "%", menor: false, cada: "mensual" },
  { id: "k7", n: 7, nombre: "Dinero ahorrado o recuperado", meta: 500, piso: 250, unidad: "$", menor: false, cada: "mensual" },
];

export function semaforo(k, valor, hayBase) {
  if (!hayBase || valor === null) return "neutro";
  if (k.menor) return valor <= k.meta ? "verde" : valor <= k.piso ? "ambar" : "rojo";
  return valor >= k.meta ? "verde" : valor >= k.piso ? "ambar" : "rojo";
}

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);

/* tareas: las del tablero (con resp, coms en hilo) · coms: planos · historial · registro. */
export function medirAcuerdo({ tareas, coms, historial, registro, persona, lider, d, h, hoy, ahora = new Date() }) {
  const enRango = (s) => s && s >= d && s <= h;
  const mias = tareas.filter((t) => t.resp.includes(persona) && !t.recurrencia);
  const comsDe = new Map();
  coms.forEach((c) => { if (!comsDe.has(c.tarea_id)) comsDe.set(c.tarea_id, []); comsDe.get(c.tarea_id).push(c); });
  const recordatoriosDe = (t, hastaTs) => (comsDe.get(t.id) || []).filter((c) => esRecordatorio(c, t) && (!hastaTs || c.creado <= hastaTs));

  const completadas = mias.filter((t) => t.estado === "comp" && enRango(dia(t.completada)));
  const conRecordatorio = completadas.filter((t) => recordatoriosDe(t, t.completada).length > 0);
  const conFecha = completadas.filter((t) => t.fecha_original || t.fecha);
  const aTiempoSinRec = conFecha.filter((t) => dia(t.completada) <= (t.fecha_original || t.fecha) && !recordatoriosDe(t, t.completada).length);
  const conListo = completadas.filter((t) => (comsDe.get(t.id) || []).some((c) => esListo(c, t)));

  /* 3 · vencidas sin fecha nueva ni comentario desde que vencieron (foto de ahora). */
  const vencidasQuietas = mias.filter((t) => {
    if (t.estado === "comp" || !t.fecha || t.fecha >= hoy) return false;
    const desde = t.fecha;
    const coment = (comsDe.get(t.id) || []).some((c) => dia(c.creado) > desde);
    const movida = historial.some((x) => x.tarea_id === t.id && x.campo === "fecha" && dia(x.creado) > desde);
    return !coment && !movida;
  });

  const errores = registro.filter((r) => r.tipo === "error" && (!r.persona || r.persona === persona) && enRango(r.fecha));
  const ahorros = registro.filter((r) => r.tipo === "ahorro" && (!r.persona || r.persona === persona) && enRango(r.fecha));
  const ahorrado = ahorros.reduce((s, r) => s + Number(r.monto || 0), 0);

  const pagos = mias.filter((t) => t.es_pago && enRango(t.fecha) && t.fecha <= hoy);
  const pagosOk = pagos.filter((t) => t.estado === "comp" && dia(t.completada) <= t.fecha);

  /* 6 · primera respuesta: cada mensaje del líder (en raíz o en hilo) en una tarea de la persona. */
  const mensajes = [];
  mias.forEach((t) => {
    const cs = (comsDe.get(t.id) || []).slice().sort((a, b) => String(a.creado).localeCompare(String(b.creado)));
    cs.forEach((c, i) => {
      if (c.autor !== lider || !enRango(dia(c.creado))) return;
      const resp = cs.slice(i + 1).find((x) => x.autor === persona);
      const min = minutosHabiles(c.creado, resp ? resp.creado : ahora);
      if (!resp && min < 60) return; // todavía está a tiempo: no cuenta aún
      mensajes.push({ t, c, resp, min, ok: !!resp && min <= 60 });
    });
  });
  const aTiempo60 = mensajes.filter((m) => m.ok);

  const dias = Math.max(1, Math.round((new Date(h) - new Date(d)) / 86400000) + 1);
  const meta7 = Math.round((500 * Math.min(dias, 31)) / 30), piso7 = Math.round((250 * Math.min(dias, 31)) / 30);

  const v = {
    k1: { valor: pct(aTiempoSinRec.length, conFecha.length), base: conFecha.length, det: aTiempoSinRec.length + " de " + conFecha.length, lista: conFecha, extra: conListo.length + " cerradas con «Listo»" },
    k2: { valor: pct(conRecordatorio.length, completadas.length), base: completadas.length, det: conRecordatorio.length + " de " + completadas.length, lista: conRecordatorio },
    k3: { valor: vencidasQuietas.length, base: 1, det: vencidasQuietas.length === 1 ? "1 tarea" : vencidasQuietas.length + " tareas", lista: vencidasQuietas },
    k4: { valor: errores.length, base: 1, det: errores.length === 1 ? "1 anotado" : errores.length + " anotados", registro: errores },
    k5: { valor: pct(pagosOk.length, pagos.length), base: pagos.length, det: pagos.length ? pagosOk.length + " de " + pagos.length : "Ninguna tarea marcada como pago", lista: pagos },
    k6: { valor: pct(aTiempo60.length, mensajes.length), base: mensajes.length, det: aTiempo60.length + " de " + mensajes.length + " mensajes", lista: [...new Map(mensajes.map((m) => [m.t.id, m.t])).values()], mensajes },
    k7: { valor: ahorrado, base: 1, det: ahorros.length === 1 ? "1 comprobante" : ahorros.length + " comprobantes", registro: ahorros, meta: meta7, piso: piso7 },
  };
  const abiertas = mias.filter((t) => t.estado !== "comp");
  return { v, abiertas, dias };
}
