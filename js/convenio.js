// Convenio y saldos: qué le corresponde a cada uno según cómo está contratado.
// Valores base de la Ley de Contrato de Trabajo (20.744), que el CCT 736/16 de UTEDYC respeta como piso.
// Se pueden cambiar en Ajustes (config/general.convenio) cuando el contador confirme los del convenio vigente.
import { deIso, iso, necesidades, min } from './logica.js?v=20261217204258';

export const CONTRATACION = { utedyc: 'En blanco · UTEDYC', monotributo: 'Monotributista' };

// Tipos de pedido. dias: tope por evento (null = sin tope); porAnio: tope en el año; descuenta: se descuenta del sueldo
export const CATEGORIAS = {
  vacaciones: { nombre: 'Vacaciones', corto: 'Vacaciones', descuenta: false },
  enfermedad: { nombre: 'Enfermedad (con certificado)', corto: 'Enfermedad', descuenta: false },
  examen: { nombre: 'Examen', corto: 'Examen', dias: 2, porAnio: 10, descuenta: false },
  matrimonio: { nombre: 'Matrimonio', corto: 'Matrimonio', dias: 10, descuenta: false },
  nacimiento: { nombre: 'Nacimiento de hijo/a', corto: 'Nacimiento', dias: 2, descuenta: false },
  fallecimiento: { nombre: 'Fallecimiento de cónyuge, hijo/a o padres', corto: 'Fallecimiento', dias: 3, descuenta: false },
  fallecimientoHermano: { nombre: 'Fallecimiento de hermano/a', corto: 'Fallec. hermano', dias: 1, descuenta: false },
  permiso: { nombre: 'Permiso con aviso (trámite, personal)', corto: 'Permiso', descuenta: true },
  injustificada: { nombre: 'Falta sin justificar', corto: 'Sin justificar', descuenta: true },
};
export const ESCALA_VACACIONES = [{ hasta: 5, dias: 14 }, { hasta: 10, dias: 21 }, { hasta: 20, dias: 28 }, { hasta: 999, dias: 35 }];

export function reglas(config = {}) {
  const c = config.convenio || {};
  const cats = {};
  for (const [k, v] of Object.entries(CATEGORIAS)) cats[k] = { ...v, ...((c.categorias || {})[k] || {}) };
  return { escala: c.escala?.length ? c.escala : ESCALA_VACACIONES, categorias: cats, confirmado: !!c.confirmado };
}

// Categoría de un pedido: la que eligió gerencia o el profe; si no, se adivina por el tipo y el motivo
export function categoriaDe(a) {
  if (a.categoria && CATEGORIAS[a.categoria]) return a.categoria;
  if (a.tipo === 'vacaciones') return 'vacaciones';
  const m = (a.motivo || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (/enferm|medic|certif|gripe|fiebre|covid|operac|cirug/.test(m)) return 'enfermedad';
  if (/examen|parcial|final/.test(m)) return 'examen';
  if (/casamiento|matrimonio|me caso/.test(m)) return 'matrimonio';
  if (/nacimiento|nacio|paternidad/.test(m)) return 'nacimiento';
  if (/fallec|murio|velorio|duelo/.test(m)) return /herman/.test(m) ? 'fallecimientoHermano' : 'fallecimiento';
  if (/sin aviso|injustific/.test(m)) return 'injustificada';
  return 'permiso';
}

export const diasCorridos = (d, h) => Math.round((deIso(h) - deIso(d)) / 864e5) + 1;

// Lo que pide: días corridos, días que trabaja y horas/clases que deja (se guarda en el pedido)
export function cantidades(a, p, clases) {
  const necs = p ? necesidades(a, p, clases) : [];
  const fechas = new Set(necs.map(n => n.fecha));
  const mins = necs.reduce((t, n) => t + Math.max(0, min(n.hasta) - min(n.desde)), 0);
  return { diasPedidos: diasCorridos(a.desde, a.hasta), diasTrabajo: fechas.size, horasPedidas: Math.round(mins / 6) / 10, clasesPedidas: necs.filter(n => n.rol === 'clases').length, turnosPedidos: necs.length };
}

// Período de vacaciones del año X: se toman entre el 1/10 de X y el 30/9 de X+1 (antigüedad al 31/12 de X)
export const periodoDe = fecha => { const d = deIso(fecha); return d.getMonth() >= 9 ? d.getFullYear() : d.getFullYear() - 1; };
export const textoPeriodo = x => `Período ${x} (oct ${x} – sep ${x + 1})`;

export function antiguedad(p, alDia) {
  if (!p.ingreso) return null;
  const i = deIso(p.ingreso), d = deIso(alDia);
  let a = d.getFullYear() - i.getFullYear();
  if (d.getMonth() < i.getMonth() || (d.getMonth() === i.getMonth() && d.getDate() < i.getDate())) a--;
  return Math.max(0, a);
}

// Días de vacaciones que le corresponden en el período X
export function vacacionesQueCorresponden(p, x, R) {
  if (p.contratacion === 'monotributo') return { dias: 0, nota: 'Monotributista: no tiene vacaciones pagas' };
  if (!p.ingreso) return { dias: R.escala[0].dias, nota: 'Falta la fecha de ingreso: se toma el mínimo', falta: true };
  const fin = `${x}-12-31`;
  if (p.ingreso > fin) return { dias: 0, nota: 'Ingresó después de este período' };
  const ant = antiguedad(p, fin);
  const base = (R.escala.find(e => ant < e.hasta) || R.escala[R.escala.length - 1]).dias;
  // Si ingresó en el año y no llegó a trabajar la mitad de los días hábiles: 1 día cada 20 trabajados
  if (p.ingreso > `${x}-01-01`) {
    let hab = 0, trab = 0;
    for (let d = deIso(`${x}-01-01`); d <= deIso(fin); d.setDate(d.getDate() + 1)) { if (d.getDay() === 0) continue; hab++; if (iso(d) >= p.ingreso) trab++; }
    if (trab < hab / 2) return { dias: Math.floor(trab / 20), nota: `Ingresó en ${x}: 1 día cada 20 trabajados (${trab} días hábiles)`, ant };
  }
  return { dias: base, nota: `${ant} año(s) de antigüedad al 31/12/${x}`, ant };
}

// Saldo de una persona: vacaciones del período, licencias del año y descuentos
export function saldo(p, ausencias, clases, x, R) {
  const propias = ausencias.filter(a => a.email === p.email && a.estado !== 'rechazada');
  const enPeriodo = propias.filter(a => periodoDe(a.desde) === x);
  const items = enPeriodo.map(a => ({ a, cat: categoriaDe(a), cant: a.diasPedidos != null ? a : { ...a, ...cantidades(a, p, clases) } }));
  const suma = (f, campo) => items.filter(f).reduce((t, i) => t + (i.cant[campo] || 0), 0);
  const corr = vacacionesQueCorresponden(p, x, R);
  const vacTomadas = suma(i => i.cat === 'vacaciones' && i.a.estado === 'aprobada', 'diasPedidos');
  const vacPendientes = suma(i => i.cat === 'vacaciones' && i.a.estado === 'pendiente', 'diasPedidos');
  const licencias = {};
  for (const i of items) if (i.cat !== 'vacaciones') {
    const l = licencias[i.cat] = licencias[i.cat] || { veces: 0, dias: 0, horas: 0 };
    l.veces++; l.dias += i.cant.diasPedidos || 0; l.horas += i.cant.horasPedidas || 0;
  }
  const mono = p.contratacion === 'monotributo';
  const descuenta = i => mono ? true : R.categorias[i.cat]?.descuenta;
  return {
    corr, vacTomadas, vacPendientes, vacRestan: corr.dias - vacTomadas, licencias,
    descDias: suma(i => descuenta(i) && i.a.estado === 'aprobada', 'diasTrabajo'),
    descHoras: Math.round(suma(i => descuenta(i) && i.a.estado === 'aprobada', 'horasPedidas') * 10) / 10,
    descClases: suma(i => descuenta(i) && i.a.estado === 'aprobada', 'clasesPedidas'),
    pedidos: items.sort((u, v) => v.a.desde.localeCompare(u.a.desde)),
  };
}

// Avisos al cargar un pedido: si pasa el tope del convenio o el saldo de vacaciones
export function avisosTope(p, a, ausencias, clases, R) {
  if (!p || p.contratacion === 'monotributo') return [];
  const cat = categoriaDe(a), reg = R.categorias[cat], out = [];
  const d = diasCorridos(a.desde, a.hasta);
  if (cat === 'vacaciones') {
    const x = periodoDe(a.desde), s = saldo(p, ausencias.filter(y => y.id !== a.id), clases, x, R);
    if (d > s.vacRestan) out.push(`Pide ${d} días y le quedan ${Math.max(0, s.vacRestan)} de vacaciones en el período ${x}.`);
  } else if (reg?.dias && d > reg.dias) out.push(`${reg.corto}: el convenio da ${reg.dias} día(s) y pide ${d}.`);
  if (reg?.porAnio) {
    const x = periodoDe(a.desde), s = saldo(p, ausencias.filter(y => y.id !== a.id), clases, x, R);
    const usados = s.licencias[cat]?.dias || 0;
    if (usados + d > reg.porAnio) out.push(`${reg.corto}: ya usó ${usados} de ${reg.porAnio} días del período.`);
  }
  return out;
}
