const $ = id => document.getElementById(id);
const {people, formats, usage, install} = JSON.parse($('data').textContent);
const layouts = {
  editor: [[10.3,-19.9],[-7.6,39.7],[-19.7,93.6],[-16.6,131.5],[45.1,179.4],[0,0]],
  floor: [[-3.65,-15],[-12.53,23.76],[-24.78,80.4],[-24.48,115.51],[41.22,166.71,.95],[0,0,.95]]
};
const expressions = {
  normal: ['Eyebrow_Default','Eye_Default','Mouth_Default'],
  battle: ['Eyebrow_Battle','Eye_Default','Mouth_Battle'],
  panic: ['Eyebrow_Panic','Eye_Panic','Mouth_Battle'],
  closed: ['Eyebrow_Default','Eye_Dead','Mouth_Default']
};
const mobile = matchMedia('(max-width: 800px)');
let layout = 'editor', emotion = 'normal', active = people[0];
const selected = new Set(people);
let shown = people;

function append(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}
function paragraphs(parent, body) {
  for (const line of body.split('\n\n')) append(parent, 'p', line);
}
function regulation(parent, person) {
  const link = append(parent, 'a', person.name);
  link.href = person.rules;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  append(parent, 'p', person.note);
}
function render(target, person) {
  const svg = $('picture').content.firstElementChild.cloneNode(true);
  const [rear,,head,brow,eyes,mouth,front] = svg.children;
  svg.setAttribute('viewBox', layout === 'editor' ? '-32 -9 312 312' : '-122 -9 482 482');
  [rear,head,brow,eyes,mouth,front].forEach((layer, i) => {
    const [x,y,s=1] = layouts[layout][i];
    layer.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + s + ')');
  });
  const [b,e,m] = expressions[emotion];
  for (const [image, slot] of [[rear,'Hair/Rear'],[brow,'Face/'+b],[eyes,'Face/'+e],
                              [mouth,'Face/'+m],[front,'Hair/Front']]) {
    image.setAttribute('href', 'data:image/png;base64,' + person.parts[slot]);
  }
  target.replaceChildren(svg);
}
function show(person) {
  active = person;
  for (const [p,card] of cards) card.querySelector('.preview').setAttribute('aria-pressed', p === active);
  $('name').textContent = person.name;
  $('code').textContent = 'VV' + person.id;
  $('rule').href = person.rules;
  $('prev').disabled = $('forward').disabled = shown.length < 2;
  render($('portrait'), person);
}
function changePerson(offset) {
  if (shown.length > 1) show(shown[(shown.indexOf(active) + shown.length + offset) % shown.length]);
}
$('prev').onclick = () => changePerson(-1);
$('forward').onclick = () => changePerson(1);
function totals(n) {
  return n + '名 ・ ' + n * 10 + '枚';
}
function update() {
  $('selection').textContent = '選択中　' + totals(selected.size);
  $('save').disabled = !selected.size;
  for (const [p,card] of cards) card.querySelector('input').checked = selected.has(p);
}
function createCard(p) {
  const card = $('item').content.firstElementChild.cloneNode(true);
  card.querySelector('.name').textContent = p.name;
  card.querySelector('.number').textContent = p.id;
  const input = card.querySelector('input');
  input.setAttribute('aria-label', p.name + 'をZIPに含める');
  input.onchange = () => {
    if (input.checked) selected.add(p);
    else selected.delete(p);
    update();
  };
  const button = card.querySelector('.preview');
  button.setAttribute('aria-label', p.name + 'をプレビュー');
  button.onclick = () => {
    show(p);
    if (mobile.matches) {
      $('mobile').append($('inspector'));
      $('mobile').showModal();
    }
  };
  render(card.querySelector('.art'), p);
  $('grid').append(card);
  return [p,card];
}
const cards = new Map(people.map(createCard));
$('dismiss').onclick = () => $('mobile').close();
$('mobile').onclose = () => $('dock').append($('inspector'));
mobile.addEventListener('change', () => { if (!mobile.matches) $('mobile').close(); });
$('all').onclick = () => { people.forEach(p => selected.add(p)); update(); };
$('none').onclick = () => { selected.clear(); update(); };
function normalize(str) {
  return str.normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0)-96)).replace(/[\s_・.\-]/g, '');
}
function filter() {
  const query = normalize($('query').value);
  shown = people.filter(p => {
    const words = p.slug.split('_');
    const keys = [p.name, p.kana, 'VV' + p.id, ...words];
    return keys.some(s => normalize(s).includes(query)) ||
      [p.file.slice(0,-4), p.slug, words.reverse().join('')].some(s => normalize(s).startsWith(query));
  });
  for (const [p,card] of cards) card.hidden = !shown.includes(p);
  $('empty').hidden = Boolean(shown.length);
  $('count').textContent = shown.length + '名';
  $('dock').hidden = !shown.length;
  if (shown.length) show(shown.includes(active) ? active : shown[0]);
}
$('query').oninput = filter;
$('reset').onclick = () => { $('query').value = ''; filter(); $('query').focus(); };
for (const group of [$('layout'), $('emotion')]) {
  for (const button of group.children) button.onclick = () => {
    for (const item of group.children) item.setAttribute('aria-pressed', item === button);
    if (group.id === 'layout') layout = button.dataset.key;
    else emotion = button.dataset.key;
    render($('portrait'), active);
    for (const [p,card] of cards) render(card.querySelector('.art'), p);
  };
}
for (const button of document.querySelectorAll('[data-open]')) {
  button.onclick = () => { const d = $(button.dataset.open); d.showModal(); d.scrollTop = 0; };
}
for (const button of document.querySelectorAll('[data-close]')) button.onclick = () => button.closest('dialog').close();
for (const d of document.querySelectorAll('dialog')) d.onclick = e => { if (e.target === d) d.close(); };
paragraphs($('steps'), install);
for (const [k,f] of Object.entries(formats)) append($('paths'), 'code', k + '　→　LobotomyCorp_Data/' + f.root + '/');
paragraphs($('rights'), usage);
append($('rights'), 'h3', '各キャラクターの公式規約');
append($('rights'), 'p', '2026年12月20日確認。各キャラクター名から公式規約を開けます。');
for (const p of people) {
  const row = append($('rights'), 'section', '');
  regulation(row, p);
  if (p.name !== p.credit) append(row, 'small', p.credit);
}

function packageFiles(members, format) {
  const enc = new TextEncoder();
  const credits = usage + '\n\n' + members.map(p => p.text).join('\n\n') + '\n';
  const files = [{path:'README.txt', data:enc.encode(format.instructions)},
                 {path:'CREDITS.txt', data:enc.encode(credits)}];
  for (const p of members) {
    for (const [slot, encoded] of Object.entries(p.parts)) {
      files.push({path:[format.root, slot, p.file].join('/'),
                  data:Uint8Array.from(atob(encoded), c => c.charCodeAt(0))});
    }
  }
  return makeZip(files);
}
function prepare(members) {
  if (!members.length) return;
  const key = $('format').value;
  $('file-info').textContent = key + ' 版　' + totals(members.length);
  $('members').textContent = members.map(p => p.name).join('、');
  $('notice').replaceChildren();
  for (const p of members) {
    if (['17','29'].includes(p.id)) regulation($('notice'), p);
  }
  $('download-now').onclick = () => {
    const url = URL.createObjectURL(packageFiles(members, formats[key]));
    const a = document.createElement('a');
    a.href = url;
    const tag = members.length === people.length ? '' : '-' + members.map(p => p.id).join('-');
    a.download = 'VoicevoxSkins-' + key + tag + '.zip';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    $('confirm').close();
  };
  $('confirm').showModal();
  $('confirm').scrollTop = 0;
}
$('only').onclick = () => prepare([active]);
$('save').onclick = () => prepare(people.filter(p => selected.has(p)));
filter();
update();
