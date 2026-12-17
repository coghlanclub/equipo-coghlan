globalThis.__app = 'profe';
import { DEMO, AHORA, alCambiarUsuario, salir, obtener, escuchar, escucharDoc, guardar, actualizar, agregar, borrar } from './datos.js?v=20261217204258';
import {
  esc, FICHAJE_ACTIVO, hoy, mesDe, MESES, ESTADOS, rangoTexto, diasEntre, textoDias, fechaLarga, nombreCompleto, mailto, mailSolicitud, jornadas, agenda,
  horaDe, fmtMin, ms, queCubre, TOLERANCIA_TARDE, hhmm, deIso, sumarDias, iso, modeloDispositivo, fechaCorta, bloquesAgenda,
} from './logica.js?v=20261217204258';
import { $, $$, toast, modal, cabModal, confirmar, copiar, pantallaLogin, prepararDemo, registrarApp, htmlFicha, htmlAgenda, idDispositivo } from './ui.js?v=20261217204258';
import { CATEGORIAS } from './convenio.js?v=20261217204258';
import { ayudaInstalar, iosEnNavegador } from './instalar.js?v=20261217204258';
import { censoProfe } from './censo-form.js?v=20261217204258';
import { htmlConsentimiento } from './consentimiento.js?v=20261217204258';
import { flujoFichar, fichajesDeHoy } from './fichaje.js?v=20261217204258';
import { enviarCorreo, envioAutomatico, destinos } from './correo.js?v=20261217204258';
import { waLink } from './logica.js?v=20261217204258';
import { botonGuia, registrarGuia } from './guia.js?v=20261217204258';

const app = $('#app');
let censo = null; // censo abierto (completando o corrigiendo la ficha)
const S = { user: null, persona: undefined, clases: [], ausencias: [], cubro: [], meCubren: [], fichajes: [], config: {} };
let subs = [];
const limpiar = () => { subs.forEach(u => u()); subs = []; };

await prepararDemo();
registrarApp();

alCambiarUsuario(u => {
  limpiar(); S.user = u; S.persona = undefined; censo = null;
  if (!u) return pantallaLogin(app, { titulo: 'Mi ficha', texto: 'Entrá con tu cuenta de Google para ver tus horarios y pedir vacaciones o ausencias.', extra: ayudaInstalar({ antesDeEntrar: true }) });
  app.innerHTML = '<main><p class="sub">Cargando…</p></main>';
  const e = u.email;
  subs.push(
    escucharDoc('personal', e, p => { S.persona = p; pintar(); }),
    escucharDoc('config', 'general', c => { S.config = c || {}; }),
    escuchar('clases', [], c => { S.clases = c; pintar(); }, errorPermisos),
    escuchar('ausencias', [['email', '==', e]], a => { S.ausencias = a; pintar(); }),
    escuchar('reemplazos', [['reemplazo', '==', e]], r => { S.cubro = r; pintar(); }),
    escuchar('reemplazos', [['titular', '==', e]], r => { S.meCubren = r; pintar(); }),
    escuchar('fichajes', [['email', '==', e], ['mes', '==', mesDe(new Date())]], f => { S.fichajes = f; pintar(); }),
  );
});
function errorPermisos(e) { if (e?.code === 'permission-denied') return; toast('Sin conexión con la base de datos', true); }

function barra() {
  return `<header class="barra"><div class="barra-in">
    <a class="marca" href="profesor.html">coghlan<b>club</b><small>Mi ficha</small></a>
    <div class="der">${botonGuia()}<span class="sub" style="font-size:.8rem">${esc(S.user.email)}</span><button class="btn sm ghost" id="salir">Salir</button></div>
  </div></header>`;
}
function enlazarBarra() { $('#salir').onclick = () => salir(); }

let tPintar = 0;
function pintar() { cancelAnimationFrame(tPintar); tPintar = requestAnimationFrame(render); }

function render() {
  if (!S.user || S.persona === undefined) return;
  const p = S.persona;
  // Mientras completa o corrige el censo, solo se actualiza la grilla (no se pierde lo que está cargando)
  if (censo && (!p || p.estado === 'pendiente')) return censo.actualizarClases(S.clases);
  if (!p) return renderCenso();
  if (p.estado === 'pendiente') return renderPendiente(p);
  if (p.estado === 'inactivo') {
    app.innerHTML = barra() + '<main><div class="aviso"><div><b>Tu ficha está dada de baja.</b><span>Si es un error, hablá con gerencia.</span></div></div></main>';
    return enlazarBarra();
  }
  // Un solo celular por persona: el primero queda vinculado; para cambiarlo, habilita gerencia.
  // En iPhone, Safari y la app guardada no comparten datos: solo se vincula desde el ícono.
  const miId = idDispositivo();
  if (p.dispositivo && p.dispositivo !== miId) return iosEnNavegador() ? renderAbrirDesdeIcono(p) : renderBloqueado(p, miId);
  if (!p.dispositivo && !vinculando && !iosEnNavegador()) {
    vinculando = true;
    actualizar('personal', p.email, { dispositivo: miId, dispositivoModelo: modeloDispositivo(navigator.userAgent), dispositivoDesde: Date.now() })
      .catch(e => console.error(e)).finally(() => { vinculando = false; });
  }
  if (p.estado === 'pendiente') return renderPendiente(p);
  renderPrincipal(p);
}
let vinculando = false;

// iPhone en Safari con la cuenta ya vinculada (casi siempre desde la app guardada en este mismo iPhone)
function renderAbrirDesdeIcono(p) {
  app.innerHTML = barra() + `<main><div class="panel" style="max-width:560px">
    <span class="eyebrow">Abrí la app desde el ícono</span><h1>Usá la app guardada</h1>
    <p class="sub">Estás en Safari. En iPhone, la app funciona desde el <b>ícono del logo de los 40 años</b> en tu pantalla de inicio. Cerrá Safari y abrila desde ahí.</p>
    <button class="btn grande" data-guia-instalar>No la tengo guardada: ver cómo</button>
    <p class="sub">Si cambiaste de celular, entrá desde el ícono en el celular nuevo y pedí a gerencia que lo habilite.</p>
  </div></main>`;
  enlazarBarra();
}

let pidiendo = false;
function renderBloqueado(p, miId) {
  const pedido = p.pedidoDispositivo?.id === miId;
  // El pedido a gerencia se manda solo: no hace falta tocar nada
  if (!pedido && !pidiendo) {
    pidiendo = true;
    actualizar('personal', p.email, { pedidoDispositivo: { id: miId, modelo: modeloDispositivo(navigator.userAgent), fecha: Date.now() } })
      .catch(e => console.error(e)).finally(() => { pidiendo = false; });
  }
  app.innerHTML = barra() + `<main><div class="panel" style="max-width:560px">
    <span class="eyebrow">Celular no habilitado</span><h1>Tu cuenta ya está en otro celular</h1>
    <p class="sub">Por seguridad cada persona usa la app en un solo celular (${esc(p.dispositivoModelo || 'otro dispositivo')}${p.dispositivoDesde ? ', desde el ' + fechaCorta(new Date(p.dispositivoDesde).toISOString().slice(0, 10)) : ''}). Si cambiaste de celular, pedile a gerencia que habilite este.</p>
    <div class="aviso info"><div><b>Ya le avisamos a gerencia</b><span>Cuando habiliten este celular, esta pantalla se actualiza sola. Si es urgente, avisales por WhatsApp.</span></div></div>
  </div></main>`;
  enlazarBarra();
  $('#pedir-disp')?.addEventListener('click', async () => {
    try { await actualizar('personal', p.email, { pedidoDispositivo: { id: miId, modelo: modeloDispositivo(navigator.userAgent), fecha: Date.now() } }); toast('Pedido enviado a gerencia'); }
    catch { toast('No se pudo enviar el pedido', true); }
  });
}

// ---------- Censo (primera vez) ----------
function renderCenso(previa = {}) {
  const dn = (S.user.displayName || '').includes('@') ? '' : (S.user.displayName || '');
  const persona = { nombre: dn.split(' ')[0], apellido: dn.split(' ').slice(1).join(' '), ...previa };
  censo = censoProfe(app, {
    persona, clases: S.clases, email: S.user.email, barra: barra(), alSalir: enlazarBarra,
    // Las clases que agrega el profe entran a la grilla al instante, a su nombre
    alAgregarClase: datos => agregar('clases', { ...datos, creado: AHORA }),
    alQuitarClase: id => borrar('clases', id),
    alEnviar: async ({ clases, ...resto }) => {
      try {
        await guardar('personal', S.user.email, {
          ...resto, email: S.user.email, clasesDeclaradas: clases, estado: 'pendiente', creado: previa.creado || AHORA, actualizado: AHORA,
          // el celular se vincula acá salvo en iPhone desde Safari (ahí se vincula al abrir desde el ícono)
          ...(previa.dispositivo ? { dispositivo: previa.dispositivo, dispositivoModelo: previa.dispositivoModelo, dispositivoDesde: previa.dispositivoDesde }
            : iosEnNavegador() ? {} : { dispositivo: idDispositivo(), dispositivoModelo: modeloDispositivo(navigator.userAgent), dispositivoDesde: Date.now() }),
        });
        censo = null; pintar();
        toast('Ficha enviada a gerencia');
      } catch (e) { console.error(e); toast('No se pudo guardar. Revisá la conexión y probá de nuevo.', true); throw e; }
    },
  });
}

function verConsentimiento(p) {
  const c = p.consentimiento;
  modal(`${cabModal('Mi consentimiento')}<div class="caja-texto" style="max-height:none">${htmlConsentimiento(esc)}</div>
    ${c ? `<div class="aviso ok"><div><b>Firmado por ${esc(c.nombre)} · DNI ${esc(c.dni)}</b><span>${fechaCorta(new Date(c.fecha).toISOString().slice(0, 10))} · versión ${esc(c.version)}</span></div></div>`
      : '<div class="aviso"><div><b>Sin firma digital</b><span>Si lo firmaste en papel, lo tiene gerencia.</span></div></div>'}
    <div class="modal-pie"><button class="btn" data-cerrar>Cerrar</button></div>`, { ancho: true });
}

function renderPendiente(p) {
  const decl = S.clases.filter(c => (p.clasesDeclaradas || []).includes(c.id));
  app.innerHTML = barra() + `<main>
    <div class="aviso info"><div><b>Tu ficha está en revisión</b><span>Gerencia la tiene que aprobar. Mientras tanto podés corregirla.</span></div></div>
    ${ayudaInstalar()}
    ${FICHAJE_ACTIVO ? `<div class="panel" style="gap:14px"><h3>Fichar</h3>
      <button class="btn grande bloque" disabled>Fichar entrada · escanear QR</button>
      <p class="sub">Se habilita apenas gerencia apruebe tu ficha. Después tocás acá y escaneás el QR de la PC de recepción al llegar y al irte.</p></div>` : ''}
    <div class="panel">${htmlFicha(p, [], { extra: `<div style="display:grid;gap:6px"><h4>Clases que declaraste</h4>${htmlAgenda(decl.map(c => ({ ...c, rol: 'clases' })))}</div>` })}
      <button class="btn ghost" id="editar">Corregir mi ficha</button></div>
  </main>`;
  enlazarBarra();
  $('#editar').onclick = () => renderCenso(p);
}

// ---------- Pantalla principal ----------
function renderPrincipal(p) {
  const h = hoy();
  const misSol = [...S.ausencias].sort((a, b) => b.desde.localeCompare(a.desde));
  const cubro = S.cubro.filter(r => r.fecha >= h).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.desde.localeCompare(b.desde));
  const meCubren = S.meCubren.filter(r => r.fecha >= h).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const ag = agenda(p, S.clases);
  const js = jornadas(S.fichajes, { [p.email]: ag });
  const total = js.reduce((t, j) => t + (j.minutos || 0), 0);
  const deHoy = S.fichajes.filter(f => f.fecha === h).sort((a, b) => ms(a.ts) - ms(b.ts));
  const ult = deHoy.at(-1);
  const hoyAg = ag.filter(s => s.dia === new Date().getDay());
  const dentro = ult?.tipo === 'entrada';

  // Aviso arriba de todo: el próximo reemplazo que le toca (los de hoy que ya terminaron no cuentan)
  const ahoraHM = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
  const porVenir = cubro.filter(r => r.fecha > h || r.hasta > ahoraHM);
  const prox = porVenir[0], manana = iso(sumarDias(new Date(), 1));
  const cuando = r => r.fecha === h ? 'HOY' : r.fecha === manana ? 'MAÑANA' : fechaLarga(r.fecha);
  const alerta = prox ? `<div class="alerta-rem ${prox.fecha === h ? 'hoy' : prox.fecha === manana ? 'manana' : ''}">
      <span class="ar-ico">🔔</span>
      <div><span class="eyebrow">Tu próximo reemplazo</span>
        <b>${cuando(prox)} · <span class="mono">${prox.desde} a ${prox.hasta} hs</span></b>
        <span>${esc(queCubre(prox))} · en lugar de ${esc((prox.titularNombre || prox.titular).split(' ')[0])}</span>
        ${porVenir.length > 1 ? `<span class="sub">Tenés ${porVenir.length} reemplazos por delante. Los ves todos en "Reemplazos".</span>` : ''}</div></div>` : '';
  app.innerHTML = barra() + `<main>
    <div class="cab"><div><span class="eyebrow">${fechaLarga(h)}</span><h1>Hola, ${esc(p.nombre)}</h1></div></div>
    ${alerta}
    ${ayudaInstalar()}

    ${FICHAJE_ACTIVO ? `<div class="panel" style="gap:14px" id="p-fichar">
      <div class="cab"><div><h3>Fichar</h3>
        <p class="sub">${ult ? `Última marca hoy: <b>${ult.tipo}</b> a las <span class="mono">${horaDe(ult.ts)}</span>` : 'Todavía no marcaste hoy.'}
        ${hoyAg.length ? ` · Hoy entrás <span class="mono">${hoyAg[0].desde}</span>` : ''}</p></div>
        <span class="pill ${dentro ? 'activo' : 'neutro'}">${dentro ? 'En el club' : 'Fuera del club'}</span></div>
      ${iosEnNavegador()
        ? '<button class="btn grande bloque" data-guia-instalar>Para fichar, abrí la app desde el ícono</button><p class="sub">En iPhone se ficha desde la app guardada en la pantalla de inicio. Tocá el botón para ver cómo guardarla.</p>'
        : `<button class="btn grande bloque" id="fichar">${dentro ? 'Fichar salida' : 'Fichar entrada'} · escanear QR</button>
      <p class="sub">El QR está en la PC de recepción y cambia cada 30 segundos.</p>`}
    </div>` : ''}

    <div class="grid-2">
      <div style="display:grid;gap:18px">
        <div class="panel" id="p-pedidos"><h3>Pedidos a gerencia</h3>
          <div class="acciones"><button class="btn" id="pedir-vac">Solicitar vacaciones</button><button class="btn ghost" id="pedir-aus">Avisar ausencia</button></div>
          <div class="lista">${misSol.length ? misSol.map(a => `<div class="item"><div>
              <b>${a.tipo === 'vacaciones' ? 'Vacaciones' : 'Ausencia'} · <span class="mono">${rangoTexto(a.desde, a.hasta)}</span></b>
              <span class="sub">${textoDias(a.desde, a.hasta, p, S.clases)}${a.motivo ? ' · ' + esc(a.motivo) : ''}${a.nota ? ' · Gerencia: ' + esc(a.nota) : ''}</span></div>
              <div class="acciones"><span class="pill ${a.estado}">${ESTADOS[a.estado]}</span>
              ${a.estado === 'pendiente' ? `<button class="btn sm ghost" data-cancelar="${a.id}">Cancelar</button>` : ''}</div></div>`).join('')
            : '<p class="vacio">No tenés pedidos.</p>'}</div>
        </div>

        ${cubro.length || meCubren.length ? `<div class="panel" id="p-reemplazos"><h3>Reemplazos</h3><div class="lista">
          ${cubro.map(r => `<div class="item"><div><b>Cubrís ${esc(queCubre(r))}</b><span class="sub">${fechaLarga(r.fecha)} · <span class="mono">${r.desde}–${r.hasta}</span> · en lugar de ${esc(r.titularNombre || r.titular)}</span></div><span class="pill info">Te toca</span></div>`).join('')}
          ${meCubren.map(r => `<div class="item"><div><b>Te cubre ${esc(r.reemplazoNombre || r.reemplazo)}</b><span class="sub">${fechaLarga(r.fecha)} · <span class="mono">${r.desde}–${r.hasta}</span> · ${esc(queCubre(r))}</span></div><span class="pill aprobada">Cubierto</span></div>`).join('')}
        </div></div>` : ''}

        ${FICHAJE_ACTIVO ? `<div class="panel" id="p-fichajes"><div class="cab"><h3>Mis fichajes de ${MESES[new Date().getMonth()]}</h3><span class="mono sub">${fmtMin(total)} trabajadas</span></div>
          ${js.length ? `<div class="tabla-wrap"><table><thead><tr><th>Día</th><th>Entrada</th><th>Salida</th><th class="num">Horas</th></tr></thead><tbody>
            ${js.map(j => `<tr><td>${fechaCorto(j.fecha)}</td>
              <td class="mono ${j.tardanza > TOLERANCIA_TARDE ? 'tarde' : ''}">${j.entrada ? horaDe(j.entrada.ts) : '—'}${j.tardanza > TOLERANCIA_TARDE ? ` <span class="sub">(+${j.tardanza}′)</span>` : ''}</td>
              <td class="mono">${j.salida ? horaDe(j.salida.ts) : '<span class="sub">sin salida</span>'}</td>
              <td class="num mono">${j.minutos != null ? fmtMin(j.minutos) : '—'}</td></tr>`).join('')}
          </tbody></table></div>` : '<p class="vacio">Todavía no hay fichajes este mes.</p>'}
        </div>` : ''}
      </div>

      <div style="display:grid;gap:18px">
        <div class="panel" id="p-ficha">${htmlFicha(p, S.clases)}
          <div class="acciones"><button class="btn sm ghost" id="editar-tel">Cambiar teléfono</button><button class="btn sm ghost" id="actualizar-ficha">Avisar cambios de horario</button><button class="btn sm ghost" id="ver-consent">Mi consentimiento</button></div>
        </div>
      </div>
    </div>
  </main>`;
  enlazarBarra();
  $('#fichar')?.addEventListener('click', () => flujoFichar(p));
  $('#pedir-vac').onclick = () => abrirSolicitud('vacaciones');
  $('#pedir-aus').onclick = () => abrirSolicitud('ausencia');
  $('#editar-tel').onclick = editarTelefono;
  $('#actualizar-ficha').onclick = () => avisoCambio(p);
  $('#ver-consent').onclick = () => verConsentimiento(p);
  app.querySelectorAll('[data-cancelar]').forEach(b => b.onclick = async () => {
    if (!(await confirmar('¿Cancelar este pedido?', { si: 'Sí, cancelar', peligro: true }))) return;
    try { await borrar('ausencias', b.dataset.cancelar); toast('Pedido cancelado'); } catch { toast('No se pudo cancelar', true); }
  });
}
const fechaCorto = f => { const d = deIso(f); return `${['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][d.getDay()]} ${d.getDate()}`; };

function editarTelefono() {
  const m = modal(`${cabModal('Cambiar teléfono')}<label>Teléfono (WhatsApp)<input id="nuevo-tel" inputmode="tel" value="${esc(S.persona.telefono)}"></label>
    <div class="modal-pie"><button class="btn ghost" data-cerrar>Cancelar</button><button class="btn" id="ok-tel">Guardar</button></div>`);
  $('#ok-tel', m.el).onclick = async () => {
    const t = $('#nuevo-tel', m.el).value.trim(); if (!t) return toast('Escribí un teléfono', true);
    try { await actualizar('personal', S.persona.email, { telefono: t }); m.cerrar(); toast('Teléfono actualizado'); } catch { toast('No se pudo guardar', true); }
  };
}

function avisoCambio(p) {
  const para = destinos(S.config).correo;
  const asunto = `Cambio de horario – ${nombreCompleto(p)}`;
  const cuerpo = `Hola, gerencia de Coghlan Club:\n\nLes aviso que cambió mi horario. Desde el __/__/____:\n\n- \n\nSaludos,\n${nombreCompleto(p)}`;
  modal(`${cabModal('Avisar cambio de horario')}<p class="sub">Los horarios los actualiza gerencia. Mandales el detalle por correo.</p>
    <div class="modal-pie"><button class="btn ghost" data-cerrar>Cerrar</button><a class="btn" href="${mailto(para, '', asunto, cuerpo)}">Abrir correo</a></div>`);
}

// ---------- Solicitud formal (vacaciones / ausencia) ----------
function abrirSolicitud(tipo) {
  const p = S.persona;
  const manana = iso(sumarDias(new Date(), 1));
  const ini = tipo === 'vacaciones' ? iso(sumarDias(new Date(), 15)) : hoy();
  let editado = false;
  const dest = destinos(S.config);
  const m = modal(`${cabModal(tipo === 'vacaciones' ? 'Solicitar vacaciones' : 'Avisar ausencia')}
    <p class="sub">Elegí las fechas: el correo formal se arma solo. Al enviar queda registrado en el sistema ${envioAutomatico(S.config) ? 'y el correo le llega a gerencia automáticamente' : 'y se abre tu app de correo con el mensaje listo'}.</p>
    <div class="form">
      <div class="fila">
        <label>Desde<input id="s-desde" type="date" value="${ini}" min="${tipo === 'vacaciones' ? manana : hoy()}"></label>
        <label>Hasta (inclusive)<input id="s-hasta" type="date" value="${ini}" min="${tipo === 'vacaciones' ? manana : hoy()}"></label>
      </div>
      ${tipo === 'ausencia' ? `<label>¿Por qué faltás?<select id="s-cat">${['enfermedad', 'examen', 'matrimonio', 'nacimiento', 'fallecimiento', 'fallecimientoHermano', 'permiso'].map(k => `<option value="${k}" ${k === 'permiso' ? 'selected' : ''}>${esc(CATEGORIAS[k].nombre)}</option>`).join('')}</select></label>
      <label>Motivo (contalo en pocas palabras)<input id="s-motivo" placeholder="Ej.: turno médico, trámite, viaje"></label>` : ''}
      <div id="s-turnos"></div>
      <div id="s-impacto"></div>
      <div class="aviso info"><div><b>Se envía solo a</b>
        <span>Gerencia: <b>${esc(dest.correo)}</b>${dest.waRecepcion ? ' · Recepción por WhatsApp' : ''}</span></div></div>
      <details><summary style="cursor:pointer;font-weight:600">Ver o editar el mensaje</summary>
        <div class="correo" style="margin-top:8px">
          <div class="campo"><span>Asunto</span><input id="s-asunto"></div>
          <textarea id="s-cuerpo" aria-label="Texto del correo"></textarea>
        </div></details>
    </div>
    <div class="modal-pie"><button class="btn ghost" data-cerrar>Cancelar</button><button class="btn ghost" id="s-copiar">Copiar texto</button><button class="btn" id="s-enviar">Enviar pedido</button></div>`, { ancho: true });
  const v = id => $(id, m.el)?.value.trim() || '';
  // Si falta un solo día y ese día tiene varios turnos: elige a cuál falta (por defecto, a todos)
  let elegidos = null, diaElegido = '';
  const turnosDelDia = d => d ? bloquesAgenda(agenda(p, S.clases).filter(s => s.dia === deIso(d).getDay())) : [];
  const horasElegidas = () => { const d = v('#s-desde'), bs = turnosDelDia(d); return elegidos && elegidos.size && elegidos.size < bs.length ? bs.filter(b => elegidos.has(b.desde)).map(b => [b.desde, b.hasta]) : null; };
  const pintarTurnos = () => {
    const box = $('#s-turnos', m.el); if (!box) return;
    const d = v('#s-desde'), h = v('#s-hasta'), bs = tipo === 'ausencia' && d && d === h ? turnosDelDia(d) : [];
    if (bs.length < 2) { box.innerHTML = ''; elegidos = null; return; }
    if (!elegidos || diaElegido !== d) { elegidos = new Set(); diaElegido = d; }
    box.innerHTML = `<div style="display:grid;gap:8px"><b>Ese día tenés ${bs.length} turnos. Marcá el que no vas a poder dar.</b>
      <div style="display:grid;gap:6px">${bs.map(b => `<button type="button" class="turno-falta" data-tf="${b.desde}" aria-pressed="${elegidos.has(b.desde)}"><span class="tf-x">${elegidos.has(b.desde) ? '✕' : ''}</span><span><b class="mono">${b.desde} – ${b.hasta}</b> · ${esc(b.que)}${b.sede ? ' (' + esc(b.sede) + ')' : ''}</span></button>`).join('')}</div>
      <span class="sub" style="color:${elegidos.size ? 'var(--accent)' : 'var(--muted)'}">${!elegidos.size ? 'Si no marcás ninguno, faltás todo el día.' : elegidos.size === bs.length ? 'Faltás todo el día: todos tus turnos quedan para cubrir.' : 'Solo lo marcado queda para cubrir; el resto lo das como siempre.'}</span></div>`;
    $$('[data-tf]', box).forEach(b => b.onclick = () => { const x = b.dataset.tf; elegidos.has(x) ? elegidos.delete(x) : elegidos.add(x); regenerar(); });
  };
  const regenerar = () => {
    pintarTurnos();
    let d = v('#s-desde'), h = v('#s-hasta');
    if (d && (!h || h < d)) { $('#s-hasta', m.el).value = d; h = d; }
    $('#s-hasta', m.el).min = d || '';
    if (!editado) {
      const t = mailSolicitud({ tipo, desde: d, hasta: h, motivo: v('#s-motivo'), persona: p, clases: S.clases });
      const hs = horasElegidas();
      $('#s-asunto', m.el).value = t.asunto; $('#s-cuerpo', m.el).value = hs ? t.cuerpo.replace(/\n\n(Motivo:|Quedo)/, `\n\nFalto solo a: ${hs.map(x => x.join(' a ')).join(' y ')} hs. El resto de mis turnos de ese día los doy normalmente.\n\n$1`) : t.cuerpo;
    }
    const n = d && h ? diasEntre(d, h) : 0;
    const ag = agenda(p, S.clases);
    let turnos = 0;
    if (n && n < 120) for (let x = deIso(d); x <= deIso(h); x.setDate(x.getDate() + 1)) turnos += ag.filter(s => s.dia === x.getDay()).length;
    const hsSel = horasElegidas();
    if (hsSel) turnos = ag.filter(s => s.dia === deIso(d).getDay() && hsSel.some(([a, b]) => s.desde >= a && s.desde < b)).length;
    $('#s-impacto', m.el).innerHTML = n ? `<p class="sub"><b>${textoDias(d, h, p, S.clases)}</b> · ${turnos ? `quedan <b>${turnos}</b> turnos/clases para cubrir; gerencia se encarga del reemplazo.` : 'no tenés turnos esos días.'}</p>` : '';
  };
  ['#s-desde', '#s-hasta', '#s-motivo'].forEach(id => $(id, m.el)?.addEventListener('input', regenerar));
  $('#s-cuerpo', m.el).addEventListener('input', () => { editado = true; });
  $('#s-asunto', m.el).addEventListener('input', () => { editado = true; });
  regenerar();
  $('#s-copiar', m.el).onclick = () => copiar(`Para: ${dest.correo}\nAsunto: ${v('#s-asunto')}\n\n${$('#s-cuerpo', m.el).value}`, $('#s-cuerpo', m.el));
  $('#s-enviar', m.el).onclick = async () => {
    const desde = v('#s-desde'), hasta = v('#s-hasta'), para = dest.correo;
    if (!desde || !hasta) return toast('Elegí las fechas', true);
    if (hasta < desde) return toast('La fecha "hasta" tiene que ser igual o posterior a "desde"', true);
    if (tipo === 'ausencia' && !v('#s-motivo')) return toast('Escribí el motivo', true);
    const pisa = S.ausencias.find(a => a.estado !== 'rechazada' && a.desde <= hasta && a.hasta >= desde);
    if (pisa) return toast(`Ya tenés un pedido para esas fechas (${rangoTexto(pisa.desde, pisa.hasta)})`, true);
    try {
      const horas = desde === hasta ? horasElegidas() : null;
      await agregar('ausencias', { email: p.email, nombre: nombreCompleto(p), tipo, desde, hasta, ...(horas ? { horas } : {}), motivo: v('#s-motivo'), categoria: tipo === 'vacaciones' ? 'vacaciones' : v('#s-cat') || 'permiso', estado: 'pendiente', creado: AHORA });
    } catch (e) { console.error(e); return toast('No se pudo registrar el pedido', true); }
    const asunto = v('#s-asunto'), cuerpo = $('#s-cuerpo', m.el).value;
    m.cerrar();
    const urgente = tipo === 'ausencia' && desde <= iso(sumarDias(new Date(), 1));
    const como = await enviarCorreo(S.config, { para, cc: dest.cc, asunto, cuerpo, responderA: p.email, nombre: nombreCompleto(p) });
    const msjWa = `${asunto}\n\n${cuerpo}`;
    const waRec = dest.waRecepcion ? waLink(dest.waRecepcion, msjWa) : '';
    const wa = dest.waGerencia ? waLink(dest.waGerencia, msjWa) : '';
    modal(`${cabModal('Pedido registrado')}
      <div class="lista">
        <div class="item"><span>Quedó registrado en el sistema de gerencia</span><span class="pill aprobada">Listo</span></div>
        <div class="item"><span>${como === 'auto' ? `Correo enviado a ${esc(para)}` : 'Se abrió tu app de correo con el mensaje listo: tocá Enviar'}</span><span class="pill ${como === 'auto' ? 'aprobada' : 'pendiente'}">${como === 'auto' ? 'Enviado' : 'Falta Enviar'}</span></div>
      </div>
      ${waRec || wa ? `<div class="aviso ${urgente ? 'mal' : 'info'}"><div><b>${urgente ? 'Es para hoy o mañana: avisá también por WhatsApp' : 'Avisá también por WhatsApp (el mensaje ya está escrito)'}</b>
        <div class="acciones">${waRec ? `<a class="btn" target="_blank" rel="noopener" href="${waRec}">Avisar a recepción</a>` : ''}${wa ? `<a class="btn ${waRec ? 'ghost' : ''}" target="_blank" rel="noopener" href="${wa}">Avisar a gerencia</a>` : ''}</div></div></div>` : ''}
      <p class="sub">Cuando gerencia responda, lo vas a ver en "Pedidos a gerencia"${como === 'auto' ? ' y te llega un correo' : ''}.</p>
      <div class="modal-pie"><button class="btn" data-cerrar>Listo</button></div>`);
  };
}

if (DEMO) window.__S = S;
export { hhmm };

// ---------- Guía de uso ----------
registrarGuia({
  clave: 'profe', listo: '#fichar',
  pasos: () => !document.querySelector('#fichar') ? [
    { titulo: 'Completá tu ficha', texto: `<p>Antes de usar la app, gerencia necesita tus datos. Son <b>5 pasos</b>:</p>
      <ul><li><b>Datos</b>: nombre, celular, contacto de emergencia y dirección.</li><li><b>Rol</b>: qué hacés en el club.</li>
      <li><b>Horarios</b>: tocá tus clases en la grilla o cargá tu turno fijo.</li><li><b>Consentimiento</b>: el permiso para usar tus datos (solo laboral).</li><li><b>Revisar y enviar</b>.</li></ul>
      <p>Cuando gerencia la aprueba, se habilita fichar, pedir vacaciones y ver tu horario.</p>`,
      tip: 'Si te equivocás en algo, podés volver al paso anterior antes de enviar.' },
  ] : [
    { titulo: 'Bienvenido a Mi ficha', texto: `<p>Esta es tu app del club. Desde acá:</p>
      <ul><li>marcás tu entrada y salida,</li><li>pedís vacaciones o avisás si faltás,</li><li>ves tu horario, tus reemplazos y tus horas del mes.</li></ul>
      <p>Te mostramos para qué sirve cada parte. Son menos de un minuto.</p>`,
      tip: 'Podés avanzar con las flechas del teclado o salir con Esc.' },
    { sel: '.inst-tarjeta', opcional: true, titulo: 'Guardá la app en tu celular', texto: `<p>Primero, guardala en la pantalla de inicio: queda con el ícono de Coghlan Club y la abrís con un toque.</p>
      <p>Tocá <b>"Ver cómo guardarla"</b> y seguí los pasos de tu celular (iPhone o Android).</p>`,
      tip: 'En iPhone, fichá siempre desde el ícono: desde Safari no se puede.' },
    { sel: '#fichar', titulo: 'Fichar entrada y salida', texto: `<p>Tocalo <b>al llegar</b> y <b>al irte</b>. Se abre la cámara: apuntá al QR que está en la <b>PC de recepción</b>.</p>
      <p>Cuando estás adentro, el botón cambia a <b>"Fichar salida"</b> y arriba dice <b>"En el club"</b>.</p>`,
      tip: 'El QR cambia cada 30 segundos, así que no sirve una foto. Si te dice "venció", escaneá de nuevo.' },
    { sel: '#pedir-vac', titulo: 'Solicitar vacaciones', texto: `<p>Elegís las fechas y el correo para gerencia <b>se arma solo</b>. Solo revisás y enviás.</p>
      <p>El pedido aparece abajo con su estado: <b>Pendiente</b>, <b>Aprobada</b> o <b>Rechazada</b>.</p>`,
      tip: 'Mientras esté pendiente lo podés cancelar con el botón "Cancelar".' },
    { sel: '#pedir-aus', titulo: 'Avisar una ausencia', texto: `<p>Para cuando no vas a poder venir: enfermedad, trámite, imprevisto.</p>
      <p>Si es <b>para hoy o mañana</b>, te ofrece avisar también por <b>WhatsApp</b> a gerencia para que llegue rápido.</p>`,
      tip: 'Avisá lo antes posible: así gerencia consigue quién te cubra.' },
    { sel: '#p-reemplazos', opcional: true, titulo: 'Tus reemplazos', texto: `<ul><li><b>"Te cubre…"</b>: quién da tu clase o turno mientras no estás.</li>
      <li><b>"Cubrís…"</b>: una clase o turno de otro que te toca a vos.</li></ul>` },
    { sel: '#p-fichajes', titulo: 'Tus horas del mes', texto: `<p>Cada día que fichaste, con la hora de entrada, la de salida y las horas trabajadas. Arriba, el total del mes.</p>
      <p>Si llegaste <b>más de 10 minutos tarde</b>, la hora se marca en rojo con los minutos de demora.</p>` },
    { sel: '#p-ficha', titulo: 'Tu ficha y tu horario', texto: `<p>Tus datos, tu contacto de emergencia y tu <b>horario semanal</b>.</p>
      <ul><li><b>Cambiar teléfono</b>: si cambiaste de número.</li><li><b>Avisar cambios de horario</b>: si tus clases o tu turno cambiaron.</li><li><b>Mi consentimiento</b>: el permiso de datos que firmaste.</li></ul>` },
    { sel: '[data-guia]', titulo: '¿Te olvidaste algo?', texto: '<p>Tocá <b>"? Guía"</b> cuando quieras para ver esta explicación de nuevo.</p>',
      tip: 'Si todavía no guardaste la app en la pantalla de inicio, buscá arriba "Ver cómo guardarla".' },
  ],
});
