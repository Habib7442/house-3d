// Buttons, room list and floor labels over the 3D view.
import { floors, places } from './house.js';
import { v3 } from './build/builder.js';

const $ = (id) => document.getElementById(id);
const LABEL_AT = { ground: [5.2, -0.3, 9.6], first: [5.2, -0.3, 20.4], terrace: [5.2, -0.3, 27] };

export function makeUI({ enter, leave, visit, toggleNight, playTour, pauseTour, endTour }) {
  const labels = {}, rooms = $('rooms'), toggle = $('rooms-button'), hint = $('hint'), say = $('say');
  const touch = matchMedia('(pointer: coarse)').matches;
  let mode = 'street', place = '', done = new Set(), timer = 0, touring = null;

  for (const f of [...floors].reverse()) {
    const b = document.createElement('button');
    b.className = 'floor'; b.textContent = f.name; b.setAttribute('aria-label', `Enter ${f.name.toLowerCase()}`);
    b.addEventListener('click', () => enter(f.id));
    $('floors').append(b);
    labels[f.id] = b;

    const h = document.createElement('h2'), list = document.createElement('ul');
    h.textContent = f.name;
    for (const p of places.filter((q) => q.floor === f.id)) {
      const li = document.createElement('li'), r = document.createElement('button');
      r.textContent = p.name; r.dataset.place = p.id;
      r.addEventListener('click', () => { closeRooms(); visit(p.id); });
      li.append(r); list.append(li);
    }
    $('rooms-list').append(h, list);
  }

  const roomsOpen = () => !rooms.hidden;
  function closeRooms(focus) {
    if (rooms.hidden) return;
    rooms.hidden = true; toggle.setAttribute('aria-expanded', 'false');
    if (focus) toggle.focus();
  }
  toggle.addEventListener('click', () => {
    if (roomsOpen()) return closeRooms();
    rooms.hidden = false; toggle.setAttribute('aria-expanded', 'true');
    rooms.querySelector('button').focus({ preventScroll: true });
  });
  $('street-button').addEventListener('click', () => leave());
  $('tour-button').addEventListener('click', () => { playTour(); $('tour-pause').focus({ preventScroll: true }); });
  $('tour-pause').addEventListener('click', () => (touring === 'play' ? pauseTour() : playTour()));
  $('tour-end').addEventListener('click', () => { endTour(); $('tour-button').focus({ preventScroll: true }); });
  const night = $('night-button'); let dark = false, busy = false;
  const paint = () => { night.setAttribute('aria-busy', busy); night.title = dark ? 'Switch to day' : 'Switch to night'; night.setAttribute('aria-label', busy ? 'Loading night' : night.title); night.querySelector('span').textContent = busy ? 'Loading…' : dark ? 'Day' : 'Night'; };
  night.addEventListener('click', () => toggleNight());

  function setHint() {
    const t = touring ? (touring === 'pause' && mode === 'walk' ? 'Tour paused. Drag to look around.' : '')
      : mode === 'street' ? (innerWidth <= 900 || innerHeight <= 500 ? `${touch ? 'Tap' : 'Click'} a floor to enter. Drag to look.` : 'Click a floor to go inside. Drag to look around the house.')
      : mode === 'walk' && done.size < 2 ? (touch || innerWidth <= 900 || innerHeight <= 500 ? `${touch ? 'Tap' : 'Click'} the floor to walk. Drag to look.` : 'Click the floor to walk. Drag to look. Or use W A S D and the arrow keys.') : '';
    hint.textContent = t; hint.hidden = !t;
  }

  return {
    closeRooms, roomsOpen,
    setMode(m) {
      mode = m;
      document.body.dataset.mode = m;
      toggle.disabled = $('tour-button').disabled = m === 'flying';
      $('street-button').hidden = m !== 'walk';
      $('place').hidden = m !== 'walk';
      if (m === 'flying') closeRooms();
      setHint();
    },
    setPlace(name) { if (name !== place) { place = name; $('place').textContent = name; } },
    // state: null, 'play' or 'pause'. at: stop number, of: number of stops
    setTour(state, at, of) {
      touring = state;
      document.body.dataset.tour = state || 'off';
      $('tour-pause').querySelector('span').textContent = state === 'pause' ? 'Play' : 'Pause';
      $('tour-count').textContent = `${at} of ${of}`; $('tour-count').setAttribute('aria-label', `Stop ${at} of ${of}`);
      setHint();
    },
    setNight(on) { dark = on; document.body.dataset.light = on ? 'night' : 'day'; paint(); },
    loading(on) { busy = on; paint(); },
    // Loading screen: part from 0 to 1, or true when the house can be shown
    progress(part) { const l = $('loading'); if (part === true) { l.querySelector('i').style.width = '100%'; setTimeout(() => l.classList.add('done'), 250); } else l.querySelector('i').style.width = `${Math.round(part * 100)}%`; },
    used(what) { if (!done.has(what)) { done.add(what); setHint(); } },
    say(text) { say.textContent = text; say.hidden = false; clearTimeout(timer); timer = setTimeout(() => { say.hidden = true; }, 2200); },
    highlight(id) { for (const [k, b] of Object.entries(labels)) b.classList.toggle('on', k === id); },
    placeLabels(camera) {
      for (const [id, b] of Object.entries(labels)) {
        const p = v3(...LABEL_AT[id]), seen = camera.position.z > 3; // the front can be seen
        p.project(camera);
        b.style.visibility = seen ? '' : 'hidden';
        b.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - p.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -50%)`;
      }
    },
  };
}
