import { escape } from '../utils.js';
import { modal } from '../ui.js';

const labels = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];

export function initScheduleEditor(form, settings) {
  form.scheduleDraft = {
    settings: structuredClone(settings), selected: [0], dirty: new Set(), sequence: 0,
    days: Array.from({length: 7}, (_, id) => {
      const schedule = settings.day_schedules?.[id] || settings;
      const breaks = !settings.days.includes(id) && !settings.day_schedules?.[id] ? [] :
        schedule.breaks || (schedule.break_start && schedule.break_end ? [{start: schedule.break_start, end: schedule.break_end}] : []);
      return {start: schedule.start || settings.start, end: schedule.end || settings.end,
        breaks: breaks.map((pause, index) => ({...pause, key: `${pause.start}-${pause.end}-${index}`}))};
    })
  };
  renderScheduleEditor(form);
}

function renderScheduleEditor(form) {
  const draft = form.scheduleDraft, selected = draft.selected;
  form.querySelectorAll('[data-edit-day]').forEach(input => {
    input.checked = selected.includes(Number(input.value));
    input.closest('.day-toggle-card').classList.toggle('selected', input.checked);
    input.closest('.day-toggle-card').querySelector('.day-status-pill').textContent = input.checked ? 'Selecionado' : 'Selecionar';
  });
  const common = name => {
    const values = selected.map(id => draft.days[id][name]);
    return values.every(value => value === values[0]) ? values[0] : '';
  };
  form.querySelector('#selected-schedule-label').textContent = selected.map(id => labels[id]).join(', ');
  for (const name of ['start', 'end']) {
    const input = form.querySelector(`[data-schedule-time="${name}"]`);
    input.value = common(name);
  }
  form.querySelector('#schedule-mixed-help').hidden = Boolean(common('start') && common('end'));
  const groups = new Map();
  draft.days.forEach((day, id) => day.breaks.forEach(pause => {
    const group = `${pause.key}|${pause.start}|${pause.end}`;
    if (!groups.has(group)) groups.set(group, {...pause, days: []});
    groups.get(group).days.push(id);
  }));
  form.querySelector('#schedule-breaks').innerHTML = [...groups.values()].map(pause => `
    <div class="day-break-row" data-pause-key="${escape(pause.key)}" data-pause-days="${pause.days.join(',')}">
      <div class="schedule-break-days">${pause.days.map(id => `<button type="button" class="schedule-day-chip" data-action="edit-schedule-pause-day" data-day="${id}" aria-label="Opções da pausa de ${labels[id]}">${labels[id]}</button>`).join('')}<button type="button" class="schedule-pause-add-day" data-action="add-schedule-pause-day" aria-label="Adicionar dia à pausa" title="Adicionar dia à pausa" ${pause.days.length === 7 ? 'disabled' : ''}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>
      <label>Início da pausa<input type="time" data-pause-time="start" value="${escape(pause.start)}" required></label>
      <label>Fim da pausa<input type="time" data-pause-time="end" value="${escape(pause.end)}" required></label>
      <button type="button" class="btn btn-secondary small" data-action="remove-schedule-break">Remover pausa</button>
    </div>`).join('') || '<p class="muted">Nenhuma pausa cadastrada.</p>';
  renderSummary(form);
}

function renderSummary(form) {
  const draft = form.scheduleDraft;
  form.querySelector('#schedule-summary').innerHTML = labels.map((label, id) => {
    const day = draft.days[id];
    const active = draft.settings.days.includes(id) || draft.dirty.has(id);
    return `<p><strong>${label}:</strong> ${active ? `${escape(day.start)}–${escape(day.end)} · ${day.breaks.length} pausa(s)` : 'Sem atendimento configurado'}${draft.dirty.has(id) ? ' · Alteração pendente' : ''}</p>`;
  }).join('');
}

export function changeScheduleEditor(input) {
  const form = input.closest('#settings-form');
  if (!form?.scheduleDraft) return;
  const draft = form.scheduleDraft;
  if (input.matches('[data-edit-day]')) {
    draft.selected = [...form.querySelectorAll('[data-edit-day]:checked')].map(element => Number(element.value));
    if (!draft.selected.length) draft.selected = [0];
    renderScheduleEditor(form);
  }
  if (input.matches('[data-schedule-time]')) {
    draft.selected.forEach(id => {
      draft.days[id][input.dataset.scheduleTime] = input.value;
      draft.dirty.add(id);
    });
    renderSummary(form);
  }
  if (input.matches('[data-pause-time]')) {
    const row = input.closest('[data-pause-key]');
    row.dataset.pauseDays.split(',').map(Number).forEach(id => {
      const pause = draft.days[id].breaks.find(item => item.key === row.dataset.pauseKey);
      pause[input.dataset.pauseTime] = input.value;
      draft.dirty.add(id);
    });
    renderSummary(form);
  }
}

export async function addScheduleBreak(form) {
  const draft = form.scheduleDraft;
  choosePauseDay(form);
}

export function addSchedulePauseDay(button) {
  const form = button.closest('form'), row = button.closest('[data-pause-key]');
  const ids = row.dataset.pauseDays.split(',').map(Number);
  const pause = form.scheduleDraft.days[ids[0]].breaks.find(item => item.key === row.dataset.pauseKey);
  if (pause) choosePauseDay(form, pause, form.scheduleDraft.days.flatMap((day, id) => day.breaks.some(item => item.key === pause.key) ? [id] : []));
}

function choosePauseDay(form, pause = null, linked = []) {
  const draft = form.scheduleDraft;
  const options = labels.map((label, id) => linked.includes(id) ? '' : `<option value="${id}">${label}</option>`).join('');
  if (!options) return;
  modal(pause ? 'Adicionar dia à pausa' : 'Adicionar pausa', 'pause-day-add', `
    <div class="fields"><div><label for="pause-add-day">Dia da pausa</label><select id="pause-add-day" name="day" required><option value="">Selecione um dia</option>${options}</select></div></div>
    <p class="help">Escolha o dia explicitamente. A seleção do expediente não vincula dias às pausas. A alteração fica pendente de Salvar Horários.</p>`);
  const dialog = document.querySelector('#editor'), editor = dialog.querySelector('form');
  editor.querySelector('.btn-primary').textContent = 'Adicionar';
  editor.addEventListener('submit', event => {
    event.preventDefault();
    event.stopPropagation();
    const id = Number(editor.elements.day.value), day = draft.days[id];
    const error = editor.querySelector('.error');
    if (editor.elements.day.value === '' || !day || linked.includes(id)) return;
    if (day.breaks.length >= 20 || (pause?.start && pause?.end &&
      (!(day.start <= pause.start && pause.start < pause.end && pause.end <= day.end) ||
       day.breaks.some(item => pause.start < item.end && pause.end > item.start)))) {
      error.hidden = false;
      error.textContent = 'O dia deve ter menos de 20 pausas e permitir este intervalo dentro do expediente, sem sobreposição.';
      return;
    }
    day.breaks.push(pause ? {...pause} : {key: `new-${++draft.sequence}`, start: '', end: ''});
    draft.dirty.add(id);
    dialog.close();
    renderScheduleEditor(form);
  });
}

export function removeScheduleBreak(button) {
  const form = button.closest('form'), row = button.closest('[data-pause-key]'), draft = form.scheduleDraft;
  row.dataset.pauseDays.split(',').map(Number).forEach(id => {
    draft.days[id].breaks = draft.days[id].breaks.filter(pause => pause.key !== row.dataset.pauseKey);
    draft.dirty.add(id);
  });
  renderScheduleEditor(form);
}

export function editSchedulePauseDay(button) {
  const form = button.closest('form'), row = button.closest('[data-pause-key]');
  const draft = form.scheduleDraft, id = Number(button.dataset.day), key = row.dataset.pauseKey;
  const day = draft.days[id], pause = day.breaks.find(item => item.key === key);
  if (!pause) return;
  modal(`Remover dia da pausa`, 'pause-day-options', `
    <p>Deseja remover ${labels[id]} desta pausa (${escape(pause.start || '--:--')}–${escape(pause.end || '--:--')})?</p>
    <p class="help">A remoção fica pendente de Salvar Horários da Clínica.</p>`);
  const dialog = document.querySelector('#editor');
  dialog.querySelector('.actions .btn-secondary').remove();
  const remove = dialog.querySelector('.btn-primary');
  remove.type = 'button';
  remove.className = 'btn btn-danger';
  remove.textContent = 'Remover dia';
  remove.addEventListener('click', () => {
    day.breaks = day.breaks.filter(item => item.key !== key);
    draft.dirty.add(id);
    dialog.close();
    renderScheduleEditor(form);
  });
}

export function schedulePayload(form) {
  const draft = form.scheduleDraft, settings = draft.settings;
  const day_schedules = structuredClone(settings.day_schedules || {});
  draft.dirty.forEach(id => {
    const day = draft.days[id], pauses = day.breaks.map(({start, end}) => ({start, end})).sort((a, b) => a.start.localeCompare(b.start));
    if (!day.start || !day.end || day.start >= day.end) throw new Error(`${labels[id]}: informe início e fim válidos.`);
    if (pauses.some(pause => !(day.start <= pause.start && pause.start < pause.end && pause.end <= day.end))) throw new Error(`${labels[id]}: preencha pausas válidas dentro do expediente.`);
    if (pauses.some((pause, index) => index && pauses[index - 1].end > pause.start)) throw new Error(`${labels[id]}: as pausas não podem se sobrepor.`);
    day_schedules[id] = {custom: true, start: day.start, end: day.end, break_start: '', break_end: '', breaks: pauses};
  });
  return {days: [...new Set([...settings.days, ...draft.dirty])].sort(), start: settings.start, end: settings.end,
    break_start: settings.break_start || '', break_end: settings.break_end || '', day_schedules};
}
