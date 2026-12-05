const byId = id => document.getElementById(id);
const LOGO = '/assets/sea-shop-logo.png';
const PREVIEW_ID = 'preview';
const format = new Intl.NumberFormat('th-TH');
const count = value => value == null ? '—' : format.format(value);
const compact = new Intl.NumberFormat('en', {notation: 'compact', maximumFractionDigits: 1});

const displayName = player => {
  const value = player.username || player.displayName || '';
  if (value.includes('***')) return value;
  const chars = Array.from(value);
  return chars.length > 4 ? chars.slice(0, 2).join('') + '***' + chars.slice(-2).join('') : (chars[0] || '') + '***';
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

const active = player => !player.preview && player.tracking !== false && Date.now() - Date.parse(player.updatedAt) < 60_000;
const onlineLabel = player => player.preview ? 'ตัวอย่าง' : active(player) ? 'ออนไลน์' : player.tracking === false ? 'พักการติดตาม' : 'ขาดการติดต่อ';
const timestamp = value => new Date(value).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' });
function relative(value) {
  const seconds = Math.max(0, Math.round((Date.now() - Date.parse(value)) / 1000));
  if (Number.isNaN(seconds)) return '—';
  if (seconds < 60) return 'เมื่อสักครู่';
  if (seconds < 3600) return Math.floor(seconds / 60) + ' นาทีที่แล้ว';
  if (seconds < 86400) return Math.floor(seconds / 3600) + ' ชั่วโมงที่แล้ว';
  return Math.floor(seconds / 86400) + ' วันที่แล้ว';
}

let players = [];
let openedId;
let pending;
let tab = 'rewards';

/* ---------- images ---------- */
const imageKey = value => String(value ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const inventoryPreviews = {
  units: {'id:killua': 'killua', killer: 'killua', 'id:luffy': 'luffy', joyo: 'luffy'},
  items: {
    'id:rukia_summer_skin': 'snow-reaper-summer-capture', snowreapersummer: 'snow-reaper-summer-capture',
    'id:sakura_summer_skin': 'blossom-summer-capture', blossomsummer: 'blossom-summer-capture'
  }
};
const ambiguousImageNames = {"items":["gems","gold","demonacademyportal","dockagencyportal","currentlyunavailable","wishcityportal","devilportal","summerportal","summercharm"],"units":["illusionist","illusionistchrysalis","magma","snake","martialdemon","curse","mountaindemon","aliensoldier","aliencaptain","dracula","assassin","watergoddess","alienking","enlightened","armorunit","frozenknight","darkmage","zombie","decayedzombie","zombieleader","firecurse","saka","shadebirth","armoredcrusader","daedz","demon","strongdemon","wingeddemon","stringy","skygod","usurperfoundingcolossus","icequeen","berserker","goldenking","spearer","hex","spider","griffindarkness","firemage","tyrantfinal","goldentyrant","mechatyrant","killstreak","gazu","","gene","sepsis","clonedemon","sorrowdemon","joydemon","angerdemon","pleasuredemon","crusader","deathninja","idol","idolstar","icemage","izo","calmkiller","undeadartcurse","sharkfin","zap","akane","panda","holywarlord","explosionmage","morbid","switchblade","demongirl","highendthug","somber","raukai","animalpath","ghostlady","seagod","legendaryassassin","sashora","goldennavy","goldennavybuddha","smoka","psychicprincess","jackal","spiritwolf","tangoscore","blazefrost","mageslayer","captaintimeskip","wallcolossus","clone"]};

const playableImageNameIds = {"illusionist":"aizen","illusionistchrysalis":"aizen_chrys","magma":"akainu","curse":"aki","dracula":"alucard","watergoddess":"aqua","alienking":"boros","enlightened":"buddha","darkmage":"judar","zombie":"giselle","saka":"daki","armoredcrusader":"darkness","stringy":"doflamingo","skygod":"enel","usurperfoundingcolossus":"eren_founding_titan","icequeen":"esdeath","berserker":"guts","goldenking":"gilgamesh","spearer":"lancer","hex":"medea","spider":"feitan","griffindarkness":"femto","tyrantfinal":"frieza","goldentyrant":"frieza_golden","mechatyrant":"frieza_mecha","killstreak":"gaku","gazu":"geto","":"gogeta_failed__placeholder","sepsis":"gyutaro","crusader":"heathcliff","deathninja":"hidan_unit","izo":"itachi","calmkiller":"kira","sharkfin":"kisame_unit","zap":"kizaru_unit","akane":"konan_unit","panda":"kuma_unit","holywarlord":"mahoraga","explosionmage":"megumin","morbid":"moria","switchblade":"nagumo","somber":"osaragi","raukai":"pain","ghostlady":"perona","seagod":"poseidon","legendaryassassin":"sakamoto","sashora":"sasori_clone","goldennavy":"sengoku_unit","goldennavybuddha":"sengoku_unit_evolved","smoka":"smoker_unit","jackal":"starrk","spiritwolf":"starrk_wolf_unit","tangoscore":"tengen_2","mageslayer":"toji","captaintimeskip":"usopp_ts","wallcolossus":"wall_titan_founding","clone":"zetsu_clone_new"};

function cardImagePaths(group, entry) {
  const exact = entry.id == null ? null : String(entry.id);
  const exactKey = 'id:' + exact;
  const mapped = globalThis.seashopGameImages?.[group]?.[exactKey];
  const preview = inventoryPreviews[group]?.[exactKey];
  const paths = [];
  if (typeof mapped === 'string') paths.push('/assets/' + mapped);
  if (preview) paths.push('/assets/inventory-previews/' + preview + '.webp');
  if (/^[1-9][0-9]{0,15}$/.test(entry.imageId || '')) {
    paths.push(...gameImages(group, [entry.imageId]));
    paths.push('/api/image?kind=asset&id=' + entry.imageId);
  }
  // An ambiguous display name is never evidence of a variant's appearance.
  const nameKey = imageKey(entry.name);
  if (!ambiguousImageNames[group]?.includes(nameKey)
      || (group === 'units' && playableImageNameIds[nameKey] === exact)) {
    paths.push(...gameImages(group, [entry.name]));
  }
  return [...new Set(paths)];
}

function gameImages(group, values) {
  const catalog = globalThis.seashopGameImages?.[group] || {};
  const wiki = globalThis.seashopWikiImages?.[group] || {};
  const aliases = globalThis.seashopUnitNames || {};
  const capturedCandidates = [], wikiCandidates = [], previews = [], legacyCandidates = [];
  for (const value of values) {
    if (value == null || value === '') continue;
    const keys = ['id:' + String(value), imageKey(value)];
    if (group === 'units' && aliases[String(value)]) keys.push(imageKey(aliases[String(value)]));
    for (const key of keys) {
      // New verified captures win; Wiki fills gaps without reusing bad old crops.
      const captured = catalog[key];
      const preview = inventoryPreviews[group]?.[key];
      if (typeof preview === 'string') previews.push('/assets/inventory-previews/' + preview + '.webp');
      if (typeof captured === 'string' && captured.startsWith('artwork/')) capturedCandidates.push('/assets/' + captured);
      if (typeof captured === 'string' && captured.startsWith('wiki/')) wikiCandidates.push('/assets/' + captured);
      if (typeof wiki[key] === 'string') wikiCandidates.push('/assets/' + wiki[key]);
      if (group !== 'units' && typeof captured === 'string') legacyCandidates.push('/assets/' + captured);
    }
  }
  return [...new Set([...capturedCandidates, ...wikiCandidates, ...previews, ...legacyCandidates])];
}
function gameImage(group, value) { return gameImages(group, [value])[0] || null; }

function localPicture(paths, className, alt = '') {
  const candidates = Array.isArray(paths) ? paths : [paths];
  const image = document.createElement('img');
  image.className = className;
  image.alt = alt;
  image.loading = 'lazy';
  image.decoding = 'async';
  let next = 0;
  image.addEventListener('error', () => {
    if (++next < candidates.length) { image.src = candidates[next]; return; }
    image.hidden = true;
    image.parentElement?.classList.add('image-unavailable');
  });
  image.src = candidates[0];
  return image;
}
const overviewResourceArt = {
  gems: '/assets/artwork/items/gems.webp',
  gold: '/assets/artwork/items/gold.webp',
  wave: '/assets/ui/wave.svg',
};
function statChip(key, value, label) {
  const chip = el('span', 'stat-chip stat-' + key);
  chip.append(
    localPicture(overviewResourceArt[key], 'stat-chip-icon'),
    el('span', 'stat-chip-label', label),
    el('b', '', value == null ? '—' : compact.format(value)),
  );
  if (value != null) chip.title = label + ' · ' + count(value);
  return chip;
}

// Roblox avatar thumbnails: full body first, then headshot, then the brand logo.
function avatar(userId, className, kinds = ['avatarfull', 'avatar']) {
  const img = document.createElement('img');
  img.className = className;
  img.alt = 'รูปโปรไฟล์ผู้เล่น';
  img.decoding = 'async';
  let step = 0;
  let load = () => {
    img.src = step < kinds.length ? '/api/image?kind=' + kinds[step] + '&id=' + encodeURIComponent(userId) : LOGO;
  };
  img.addEventListener('error', () => { if (step < kinds.length) { step += 1; load(); } });
  const load0 = load;
  load = () => { if (step >= kinds.length) img.classList.add('fallback'); load0(); };
  load();
  return img;
}

// Rarities and tier overrides from ReplicatedStorage.src.Data.Traits.
const traitDefinitions = {
  superior: { name: 'Superior', rarity: 'rare', tierRarity: { 3: 'epic' } },
  range: { name: 'Range', rarity: 'rare', tierRarity: { 3: 'epic' } },
  nimble: { name: 'Nimble', rarity: 'rare', tierRarity: { 3: 'epic' } },
  culling: { name: 'Culling', rarity: 'legendary' },
  neuroplasticity: { name: 'Adept', rarity: 'legendary' },
  sniper: { name: 'Sniper', rarity: 'legendary' },
  godspeed: { name: 'Godspeed', rarity: 'legendary' },
  reaper: { name: 'Reaper', rarity: 'mythic' },
  golden: { name: 'Golden', rarity: 'mythic' },
  divine: { name: 'Divine', rarity: 'mythic' },
  ethereal: { name: 'Celestial', rarity: 'mythic' },
  unique: { name: 'Unique', rarity: 'mythic' },
};
function traitInfo(value) {
  const source = value && typeof value === 'object' ? value : { trait: value };
  const raw = String(source.trait ?? source.id ?? source.name ?? '').trim();
  const match = raw.match(/^(superior|range|nimble)[\s_-]*(III|II|I|[1-3])$/i);
  const parsedTier = match ? ({ I: 1, II: 2, III: 3 }[match[2].toUpperCase()] || Number(match[2])) : null;
  const aliases = { adept: 'neuroplasticity', celestial: 'ethereal' };
  const key = imageKey(match ? match[1] : raw);
  const id = aliases[key] || key;
  const def = traitDefinitions[id];
  const tier = Number.isInteger(source.tier) && source.tier >= 1 && source.tier <= 3 ? source.tier : parsedTier;
  const receivedRarity = imageKey(source.rarity);
  const rarity = ['common', 'rare', 'epic', 'legendary', 'mythic', 'mythical', 'secret'].includes(receivedRarity)
    ? receivedRarity : def?.tierRarity?.[tier] || def?.rarity || 'unknown';
  const label = (def?.name || raw || 'Trait') + (tier ? ' ' + ['I', 'II', 'III'][tier-1] : '');
  return { id, tier, rarity, label };
}

function traitStack(traits) {
  const stack = el('span', 'trait-stack');
  if (traits.length > 2) stack.classList.add('many-traits');
  for (const value of (Array.isArray(traits) ? traits : []).slice(0, 4)) {
    const trait = traitInfo(value);
    const path = gameImage('traits', trait.id);
    const badge = el('span', 'trait-badge');
    badge.dataset.traitRarity = trait.rarity;
    badge.title = trait.label + ' · ' + trait.rarity;
    badge.setAttribute('aria-label', badge.title);
    if (path) {
      badge.append(localPicture(path, 'trait-icon', trait.label));
      const tint = el('span', 'trait-tint');
      tint.style.setProperty('--trait-mask', 'url("' + path + '")');
      tint.setAttribute('aria-hidden', 'true');
      badge.append(tint);
    } else badge.append(el('span', 'trait-letter', trait.label.slice(0, 1).toUpperCase()));
    if (trait.tier) badge.append(el('span', 'trait-tier', ['I', 'II', 'III'][trait.tier-1]));
    stack.append(badge);
  }
  return stack;
}

const rarityKeys = new Set(['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'mythical', 'secret', 'exclusive']);
const rarityOrder = ['secret','exclusive','mythic','legendary','epic','rare','uncommon','common','unknown'];
function cardMetadata(group, entry) {
  const catalog = globalThis.seashopGameMetadata?.[group] || {};
  const saved = catalog['id:' + String(entry.id ?? entry.key ?? '')] || catalog[imageKey(entry.name)] || {};
  const liveRarity = imageKey(entry.rarity);
  const savedRarity = imageKey(saved.rarity);
  const rarity = rarityKeys.has(liveRarity) ? liveRarity : rarityKeys.has(savedRarity) ? savedRarity : 'unknown';
  const limited = typeof entry.limited === 'boolean' ? entry.limited
    : (entry.shiny === true && typeof saved.limitedShiny === 'boolean' ? saved.limitedShiny : saved.limited) === true;
  return { rarity: rarity === 'mythical' ? 'mythic' : rarity, limited, shiny: entry.shiny === true };
}
function decorateCard(card, group, entry) {
  const info = cardMetadata(group, entry);
  card.dataset.rarity = info.rarity;
  const label = info.rarity === 'unknown' ? 'ไม่ทราบระดับความแรร์' : info.rarity[0].toUpperCase() + info.rarity.slice(1);
  card.title = [card.title || entry.name, label, info.limited ? 'Limited' : '', info.shiny ? 'Shiny' : ''].filter(Boolean).join(' · ');
  card.setAttribute('aria-label', card.title);
  if (info.limited || info.shiny) {
    const flags = el('span', 'card-flags');
    if (info.limited) flags.append(el('span', 'limited-badge', '✦ Limited'));
    if (info.shiny) flags.append(el('span', 'shiny-badge', '✧ Shiny'));
    card.append(flags);
  }
}

function portrait(unit, className, quantity = 1) {
  const frame = el('div', className);
  frame.title = unit.name;
  frame.setAttribute('aria-label', unit.name);
  const paths = cardImagePaths('units', unit);
  const path = paths[0];
  const placeholder = el('span', 'portrait-placeholder');
  placeholder.append(el('span', 'portrait-silhouette'), el('small', '', 'ยังไม่มีรูป'));
  frame.append(placeholder);
  if (!path) frame.title += ' · ยังไม่มีภาพเรนเดอร์ใหม่';
  if (path) {
    frame.classList.add('has-image');
    frame.append(localPicture(paths, 'portrait-image', unit.name));
  }
  decorateCard(frame, 'units', unit);
  if (className === 'unit-portrait') frame.append(el('span', 'unit-quantity', '×' + count(quantity)));
  frame.append(el('span', 'portrait-topshade'));
  if (className === 'team-portrait' && unit.traits?.length) frame.append(traitStack(unit.traits));
  if (className === "team-portrait" && unit.level != null) frame.append(el('span', 'unit-level', 'Lv.' + count(unit.level)));
  frame.append(el('span', 'portrait-name', unit.name));
  return frame;
}

/* ---------- preview data (clearly fake, never merged with real accounts) ---------- */
const sample = () => {
  const now = new Date().toISOString();
  return {
    preview: true, userId: null, username: 'SeashopSample', tracking: true, updatedAt: now,
    description: 'ตัวอย่างข้อความสถานะ', gems: 12345, gold: 392983, wave: 18, playerLevel: 109, battlePassLevel: 42,
    daily: {challenge: {name: 'ตัวอย่างด่านประจำวัน', completed: true}, quests: [
      {name: 'ผ่านด่าน 2 ครั้ง', progress: 1, goal: 2, rewards: [{name: 'เพชร', amount: 80}]},
      {name: 'กำจัดศัตรู 750 ตัว', progress: 750, goal: 750, claimed: true, rewards: [{name: 'เพชร', amount: 100}]},
    ]},
    team: [
      { slot: 1, name: 'Captain', level: 110, traits: ['golden'] },
      { slot: 2, name: 'Blossom', level: 110, traits: ['reaper', 'range'] },
      { slot: 3, name: 'C.E.O.', level: 100, traits: ['divine'] },
      { slot: 4, name: 'Jane', level: 100, traits: ['sniper'] },
      { slot: 5, name: 'Senkuro', level: 100, traits: [] },
      { slot: 6, name: 'Zenith', level: 100, traits: ['superior'] },
    ],
    inventory: [
      { name: 'Gems', amount: 12345, id: 'gems' }, { name: 'Gold', amount: 67890, id: 'gold' },
      { name: 'Summer Pearls', amount: 120, id: 'summerpearls' }, { name: 'Candies', amount: 45, id: 'candies' },
      { name: 'Star Remnant (Limited)', amount: 5, id: 'star_remnant_limited' },
      { name: 'Star Fruit', amount: 7, id: 'StarFruit' },
      { name: 'Star Fruit (Blue)', amount: 1, id: 'StarFruitBlue' },
      { name: 'Star Fruit (Green)', amount: 2, id: 'StarFruitGreen' },
      { name: 'Dungeon Run Key', amount: 5, id: 'dungeon_key' },
      { name: 'Stat Cube', amount: 1, id: 'reroll_stat_all' },
      { name: 'Spirit Bean', amount: 12, id: 'senzu_bean' },
    ],
    inventoryUpdatedAt: now,
    units: [
      { name: 'Captain', level: 110, traits: ['golden'] }, { name: 'Captain', level: 12, traits: [] },
      { name: 'Blossom', level: 110, traits: ['reaper', 'range'] }, { name: 'Jane', level: 100, traits: ['sniper'], rarity: 'Secret', limited: true, shiny: true },
      { name: 'Ghoul', level: 60, traits: [] }, { name: 'Hammergirl', level: 45, traits: ['nimble'] },
    ],
    unitsUpdatedAt: now,
    readStatus: { inventory: 'ok', units: 'ok', reason: null },
    round: { stage: 'ตัวอย่างรอบล่าสุด', gems: 150, gold: 3000, items: [{ name: 'Candies', amount: 5, id: 'candies' }] },
  };
};
let previewPlayer;
const findPlayer = () => openedId === PREVIEW_ID ? previewPlayer : players.find(entry => entry.userId === openedId);

/* ---------- overview ---------- */
function render() {
  const term = byId('search').value.trim().toLowerCase();
  const onlineOnly = byId('online').checked;
  const filtered = players.filter(player => {
    const names = [displayName(player), player.username, player.userId,
      ...(player.round?.items ?? []).map(item => item.name),
      ...(player.inventory ?? []).map(item => item.name),
      ...(player.units ?? []).map(unit => unit.name)];
    return (!onlineOnly || active(player)) && names.some(name => String(name).toLowerCase().includes(term));
  });
  const online = players.filter(active).length;
  const paused = players.filter(p => p.tracking === false).length;
  byId('account-count').textContent = count(players.length);
  byId('online-count').textContent = count(online);
  byId('lost-count').textContent = count(players.length - online - paused);
  byId('paused-count').textContent = count(paused);
  const focusedId = document.activeElement?.dataset?.userId;
  const cards = filtered.map(player => {
    const card = el('article', 'aa-account');
    card.dataset.userId = player.userId;
    const state = active(player) ? 'online' : player.tracking === false ? 'paused' : 'offline';
    card.dataset.state = state;
    const header = el('div', 'account-header');
    const avatarFrame = el('span', 'account-avatar');
    avatarFrame.append(avatar(player.userId, 'aa-initial', ['avatar']));
    const name = el('h2', 'account-name', displayName(player));
    const badge = el('span', 'card-badge', onlineLabel(player));
    header.append(avatarFrame, name, badge);

    const stats = el('div', 'aa-stats');
    stats.append(statChip('gems', player.gems, 'เพชร'), statChip('gold', player.gold, 'ทอง'), statChip('wave', player.wave, 'เวฟ'));
    const button = el('button', 'card-action', 'ดูรายละเอียด');
    button.type = 'button';
    button.dataset.userId = player.userId;
    button.setAttribute('aria-label', 'ดูไอเทมของ ' + displayName(player));
    button.addEventListener('click', () => openPlayer(player.userId));
    const lastReport = el('small', 'account-report', 'รายงานล่าสุด ' + relative(player.updatedAt));
    if (Number.isFinite(Date.parse(player.updatedAt))) lastReport.title = timestamp(player.updatedAt);
    const footer = el('div', 'account-footer');
    footer.append(lastReport, button);

    card.append(header, el('p', 'custom-description', player.description || 'ยังไม่ได้ตั้งสถานะ'), stats, footer);
    return card;
  });
  byId('cards').replaceChildren(...cards);
  if (focusedId) cards.find(card => card.dataset.userId === focusedId)?.querySelector('button')?.focus();
  byId('cards').hidden = filtered.length === 0;
  byId('empty-wrap').hidden = filtered.length > 0;
  byId('empty').textContent = players.length ? 'ไม่พบบัญชีที่ตรงกับตัวกรอง' : 'ยังไม่มีบัญชีส่งข้อมูลจาก Tracker';
  byId('open-preview').hidden = players.length > 0;
  renderDetail();
}

function openPlayer(id) {
  openedId = id;
  tab = 'rewards';
  renderDetail();
  loadHistory(id);
  byId('name').focus();
}

/* ---------- detail ---------- */
const detailTabs = ['bag', 'units', 'loot', 'rewards', 'daily'];
function selectTab(next) {
  tab = next;
  for (const key of detailTabs) {
    const selected = key === next;
    byId(key + '-panel').hidden = !selected;
    byId('tab-' + key).classList.toggle('on', selected);
    byId('tab-' + key).setAttribute('aria-pressed', String(selected));
  }
}

const renderSignatures = new Map();
function unchanged(section, value) {
  const signature = JSON.stringify(value);
  if (renderSignatures.get(section) === signature) return true;
  renderSignatures.set(section, signature);
  return false;
}
function renderTeam(team) {
  if (unchanged('team', [openedId, team])) return;
  const bySlot = new Map((Array.isArray(team) ? team : []).map(unit => [unit.slot, unit]));
  const slots = [];
  for (let slot = 1; slot <= 6; slot += 1) {
    const unit = bySlot.get(slot);
    const card = el('li', 'team-unit' + (unit ? '' : ' vacant-slot'));
    if (unit) card.append(portrait(unit, 'team-portrait'));
    else card.append(el('div', 'team-portrait vacant', String(slot)), el('span', 'team-name mut', 'ว่าง'));
    slots.push(card);
  }
  byId('team-units').replaceChildren(...slots);
  byId('team-note').textContent = !Array.isArray(team) ? 'รอ Tracker ส่งข้อมูลทีม'
    : team.length ? team.length + ' / 6 ช่อง ตามลำดับที่สวมใส่' : 'ยังไม่มี Unit ในทีม';
}

// Separate "not loaded yet", "could not read" and "really empty".
function readNote(label, list, status, updatedAt) {
  const gap = /[A-Za-z]/.test(label) ? ' ' : '';
  const stale = status === 'unavailable' && Array.isArray(list);
  if (Array.isArray(list) && list.length === 0) return status === 'empty' ? label + gap + 'ว่างจริง ตามข้อมูลล่าสุดจากเกม' : label + gap + 'ยังไม่มีข้อมูล';
  if (Array.isArray(list)) {
    return list.length + ' รายการ' + (updatedAt ? ' · ' + timestamp(updatedAt) : '') + (stale ? ' · รอบล่าสุดอ่านไม่ได้ แสดงข้อมูลเดิม' : '');
  }
  if (status === 'unavailable') return 'อ่าน' + gap + label + gap + 'จากเกมไม่ได้';
  return 'ยังไม่ได้โหลด' + gap + label + gap + 'จากเกม';
}

function renderBag(player) {
  if (unchanged('bag', [openedId, player.inventory, player.readStatus, player.inventoryUpdatedAt, byId('bag-filter').value])) return;
  const items = Array.isArray(player.inventory) ? player.inventory : null;
  const status = player.readStatus?.inventory;
  let note = readNote('กระเป๋า', items, status, player.inventoryUpdatedAt);
  byId('bag-note').textContent = note;
  byId('n-bag').textContent = items ? count(items.length) : '—';
  const term = byId('bag-filter').value.trim().toLowerCase();
  const shown = (items ?? []).filter(item => item.name.toLowerCase().includes(term))
    .sort((a,b) => rarityOrder.indexOf(cardMetadata('items', a).rarity) - rarityOrder.indexOf(cardMetadata('items', b).rarity) || a.name.localeCompare(b.name));
  byId('bag-filter').hidden = !items?.length;
  byId('bag-items').replaceChildren(...shown.map(item => rewardCard(item)));
}

function rewardCard(item, group = 'items') {
  const card = el('li', 'bag-item');
  card.title = item.name + ' · ×' + count(item.amount);
  decorateCard(card, group, item);
  const currencyImage = item.key && gameImage('items', item.key);
  const paths = currencyImage ? [currencyImage] : cardImagePaths(group, item);
  const art = el('span', 'bag-art');
  art.append(el('span', 'bag-placeholder', 'ยังไม่มีรูป'));
  if (paths.length) {
    art.classList.add('has-image');
    art.append(localPicture(paths, 'bag-icon', item.name));
  }
  card.append(art, el('span', 'bag-name', item.name), el('strong', 'bag-count', '×' + count(item.amount)));
  return card;
}

function renderUnits(player) {
  if (unchanged('units', [openedId, player.units, player.readStatus, player.unitsUpdatedAt, byId('unit-filter').value])) return;
  const units = Array.isArray(player.units) ? player.units : null;
  const status = player.readStatus?.units;
  let note = readNote('คลัง Unit', units, status, player.unitsUpdatedAt);
  byId('units-note').textContent = note;
  byId('n-units').textContent = units ? count(units.length) : '—';
  const term = byId('unit-filter').value.trim().toLowerCase();
  byId('unit-filter').hidden = !units?.length;
  const groups = new Map();
  for (const unit of units ?? []) {
    const { rarity, limited, shiny } = cardMetadata('units', unit);
    const key = JSON.stringify([unit.id || unit.name.trim().toLowerCase(), rarity, limited, shiny]);
    const existing = groups.get(key);
    if (existing) existing.quantity++;
    else groups.set(key, { unit, rarity, quantity: 1 });
  }
  const shown = [...groups.values()].filter(({unit}) => unit.name.toLowerCase().includes(term))
    .sort((a,b) => rarityOrder.indexOf(a.rarity) - rarityOrder.indexOf(b.rarity) || a.unit.name.localeCompare(b.unit.name));
  if (units?.length) byId('units-note').textContent = count(groups.size) + ' แบบ · ' + note.replace('รายการ','ตัว');
  byId('all-units').replaceChildren(...shown.map(({unit, quantity}) => {
    const card = el('li', 'unit-card');
    card.append(portrait(unit, 'unit-portrait', quantity));
    return card;
  }));
}

const histories = new Map();
let historyRequest = 0;
async function loadHistory(id) {
  const request = ++historyRequest;
  try {
    const response = await fetch('/api/player?id=' + encodeURIComponent(id), {cache: 'no-store'});
    if (!response.ok) throw new Error();
    const {player} = await response.json();
    if (request !== historyRequest || openedId !== id) return;
    histories.set(id, {rounds: player.rounds || []});
  } catch {
    if (request !== historyRequest || openedId !== id) return;
    histories.set(id, {...histories.get(id), error: true});
  }
  renderDetail();
}

const bundledStageIds = new Set(Object.values(globalThis.seashopStageImages || {}));
function stagePictures(round) {
  const catalog = globalThis.seashopStageImages || {};
  const key = round.mapId || round.stage;
  const mapped = Object.hasOwn(catalog,key) ? catalog[key] : null;
  const ids = [...new Set([round.stageImage, mapped])].filter(id => /^[1-9][0-9]{0,15}$/.test(id || '')).map(String);
  return [...ids.filter(id => bundledStageIds.has(id)).map(id => '/assets/stages/' + id + '.webp'),
    ...ids.map(id => '/api/image?kind=asset&id=' + id)];
}

const roundCurrency = [{key: 'gems', name: 'เพชร'}, {key: 'gold', name: 'ทอง'}];
const currencyIds = new Map([['gem', 'gems'], ['gems', 'gems'], ['gem_amount', 'gems'], ['gold', 'gold'], ['gold_amount', 'gold']]);

function roundRewards(round) {
  const values = roundCurrency.filter(({key}) => Number.isFinite(round[key]) && round[key] > 0)
    .map(({key, name}) => ({key, name, id: key, kind: 'currency', amount: round[key]}));
  const explicit = new Set(values.map(row => row.key));
  for (const row of round.items || []) {
    if (!Number.isFinite(row.amount) || row.amount <= 0) continue;
    const key = row.kind === 'currency' ? currencyIds.get((row.id || '').toLowerCase()) : null;
    if (explicit.has(key)) continue;
    const currency = roundCurrency.find(entry => entry.key === key);
    values.push(currency ? {...row, ...currency, id: key} : row);
  }
  return values;
}

function aggregateRewards(rounds) {
  const entries = new Map();
  const idsByLabel = new Map();
  const rows = rounds.flatMap(roundRewards);
  const category = row => row.kind === 'unit' ? 'units' : 'items';
  const labelKey = row => JSON.stringify([category(row), row.name.trim().normalize('NFC').toLowerCase()]);
  for (const row of rows) {
    if (!row.id) continue;
    const label = labelKey(row);
    if (!idsByLabel.has(label)) idsByLabel.set(label, new Set());
    idsByLabel.get(label).add(row.id);
  }
  for (const row of rows) {
    const label = labelKey(row);
    const ids = idsByLabel.get(label);
    const id = row.id ?? (ids?.size === 1 ? ids.values().next().value : null);
    const key = JSON.stringify([category(row), id, id ? null : label]);
    const entry = entries.get(key);
    if (entry) {
      entry.amount += row.amount;
      entry.imageId ??= row.imageId;
      entry.rarity ??= row.rarity;
      entry.limited ??= row.limited;
    } else {
      entries.set(key, {...row, id});
    }
  }
  return [...entries.values()].sort((a, b) => Number(Boolean(b.key)) - Number(Boolean(a.key)) || b.amount - a.amount || a.name.localeCompare(b.name));
}

function renderLoot(player, rounds, note) {
  const filter = byId('loot-filter');
  if (unchanged('loot', [player.userId, rounds, note, filter.value])) return;
  const loot = aggregateRewards(rounds);
  const term = filter.value.trim().toLowerCase();
  const results = loot.filter(row => (row.name + ' ' + (row.id || '')).toLowerCase().includes(term));
  byId('n-loot').textContent = count(loot.length);
  filter.hidden = !loot.length;
  byId('loot-note').textContent = note + (term && !results.length ? ' · ไม่พบไอเทมที่ค้นหา' : '');
  byId('loot-items').replaceChildren(...results.map(row => rewardCard(row, row.kind === 'unit' ? 'units' : 'items')));
}

function renderDaily(player) {
  const daily = player.daily;
  const now = Date.now();
  const fallback = Date.parse(player.dailyUpdatedAt);
  const current = observed => player.preview || (Number.isFinite(observed) && now - observed < 86400000);
  const questAt = daily?.questObservedAt ?? fallback;
  const challengeAt = daily?.challengeObservedAt ?? fallback;
  const native = player.preview || daily?.questSource === 'profile';
  const quests = native && current(questAt) && (!daily?.resetAt || daily.resetAt > now)
    ? daily?.quests?.filter(quest => !quest.expiresAt || quest.expiresAt > now) : null;
  const challenge = player.preview && current(challengeAt) ? daily?.challenge : null;
  if (unchanged('daily', [player.userId, quests, challenge, questAt, challengeAt, daily?.resetAt])) return;
  const content = byId('daily-content');
  const done = quest => quest.claimed || quest.completed || (quest.goal > 0 && quest.progress >= quest.goal);
  const complete = quests?.filter(done).length ?? 0;
  byId('n-daily').textContent = quests?.length ? count(complete) + '/' + count(quests.length) : Array.isArray(quests) ? '0' : challenge?.completed ? '✓' : '—';
  const summary = el('div', 'daily-summary');
  const questSummary = el('div', 'daily-overview');
  questSummary.append(el('span', 'daily-label', 'เควสรายวัน'));
  if (quests?.length) {
    questSummary.append(el('strong', 'daily-headline', 'สำเร็จ ' + count(complete) + ' จาก ' + count(quests.length)));
    const progress = el('progress');
    progress.max = quests.length;
    progress.value = complete;
    progress.setAttribute('aria-label', 'เควสรายวันที่สำเร็จ');
    questSummary.append(progress);
    if (daily.resetAt) questSummary.append(el('small', 'mut', 'รอบใหม่ ' + timestamp(daily.resetAt)));
    if (Number.isFinite(questAt)) questSummary.append(el('small', 'mut', 'อ่านล่าสุด ' + timestamp(questAt)));
  } else {
    questSummary.append(el('p', 'mut daily-empty', Array.isArray(quests) ? 'เกมยังไม่มีเควสรายวันที่ใช้งานอยู่' : 'รอ Tracker อ่านเควสจากข้อมูลในเกม'));
  }
  const challengeSummary = el('div', 'daily-overview daily-challenge');
  challengeSummary.append(el('span', 'daily-label', 'Daily Challenge'));
  if (challenge) {
    if (challenge.name !== 'Daily Challenge') challengeSummary.append(el('strong', 'daily-headline', challenge.name));
    challengeSummary.append(el('span', 'daily-headline', challenge.completed == null ? 'รอสถานะจากเกม' : challenge.completed ? '✓ ผ่านแล้ว' : 'ยังไม่ผ่าน'));
    if (Number.isFinite(challengeAt)) challengeSummary.append(el('small', 'mut', 'อ่านล่าสุด ' + timestamp(challengeAt)));
  } else {
    challengeSummary.append(el('p', 'mut daily-empty', 'ยังไม่มีข้อมูลสถานะ Daily Challenge จากเกม'));
  }
  summary.append(questSummary, challengeSummary);
  const list = el('ul', 'daily-list');
  for (const quest of quests || []) {
    const row = el('li', 'daily-quest');
    row.dataset.done = String(done(quest));
    const label = quest.claimed ? 'รับรางวัลแล้ว' : done(quest) ? 'สำเร็จ'
      : quest.goal > 0 ? count(quest.progress) + ' / ' + count(quest.goal) : 'ความคืบหน้า ' + count(quest.progress);
    row.append(el('strong', '', quest.name), el('span', 'mut', label));
    if (quest.description) row.append(el('small', 'mut', quest.description));
    if (quest.goal > 0) {
      const progress = el('progress');
      progress.max = quest.goal;
      progress.value = done(quest) ? quest.goal : Math.min(quest.progress, quest.goal);
      progress.setAttribute('aria-label', quest.name);
      row.append(progress);
    }
    if (quest.rewards?.length) row.append(el('small', 'mut', quest.rewards.map(r => r.name + ' ×' + count(r.amount)).join(' · ')));
    list.append(row);
  }
  content.replaceChildren(summary, list);
}

function renderRewards(player) {
  const state = histories.get(player.userId);
  const rounds = state?.rounds?.length ? state.rounds : player.round ? [player.round] : [];
  const note = state?.error ? 'โหลดประวัติไม่สำเร็จ' : !state && !player.preview ? 'กำลังโหลดประวัติ…' :
    rounds.length ? 'รวมของที่ได้รับจาก ' + count(rounds.length) + ' รอบที่บันทึก' : 'รอผลรอบแรก';
  renderLoot(player, rounds, note);
  if (unchanged('rewards', [openedId, rounds, !!state, state?.error])) return;
  byId('n-rewards').textContent = rounds.length || '—';
  byId('rewards-note').textContent = state?.error || !rounds.length ? note : 'ผลแต่ละด่าน · ล่าสุดก่อน';
  byId('rewards').replaceChildren(...rounds.map(round => {
    const row = el('li', 'match-row');
    const rewards = roundRewards(round);
    const art = el('div','match-art stage-art');
    const paths = stagePictures(round);
    art.append(el('span','stage-symbol','◇'));
    if (paths.length) art.append(localPicture(paths,'stage-shot',''));
    const body = el('div','match-body');
    const heading = el('div','match-heading');
    if (typeof round.won === 'boolean') heading.append(el('b',round.won ? 'match-win' : 'match-loss',round.won ? 'ชนะ' : 'แพ้'));
    heading.append(el('strong','',round.stage || round.mapId || 'จบรอบ'));
    body.append(heading, el('small','mut',[round.wave != null && 'เวฟ ' + count(round.wave), round.duration != null && Math.floor(round.duration / 60) + ':' + String(round.duration % 60).padStart(2,'0') + ' นาที', round.at && timestamp(round.at)].filter(Boolean).join(' · ')));
    const drops = el('div','drops');
    for (const r of rewards) {
      const chip = el('span','drop');
      const group = r.kind === 'unit' ? 'units' : 'items';
      decorateCard(chip, group, r);
      const path = r.key && gameImage('items', r.key);
      const paths = path ? [path] : cardImagePaths(group, r);
      if (paths.length) chip.append(localPicture(paths,''));
      chip.append(el('span','',r.name),el('b','','×' + count(r.amount)));
      drops.append(chip);
    }
    if (!rewards.length) drops.append(el('small','mut','ยังไม่มีข้อมูลรางวัล'));
    body.append(drops); row.append(art,body); return row;
  }));
}

function renderDetail() {
  const player = findPlayer();
  byId('overview').hidden = Boolean(player);
  byId('detail').hidden = !player;
  byId('dashboard').classList.toggle('detail-view', Boolean(player));
  if (!player) return;
  byId('preview-ribbon').hidden = !player.preview;
  byId('name').textContent = displayName(player);
  const aa = player.preview || String(player.gameId) === '3183403065';
  byId('detail').classList.toggle('aa-world', aa);
  byId('game-cover').hidden = !aa;
  byId('game-label').textContent = aa ? 'Anime Adventures' : player.gameId ? 'เกม Roblox อื่น' : 'ยังไม่ทราบเกม';
  byId('place-label').textContent = aa && String(player.placeId) === '8304191830' ? 'พื้นที่หลัก' : player.placeId ? 'Place ' + player.placeId : '';
  const figure = byId('bigav');
  if (player.preview) {
    if (figure.dataset.userId !== PREVIEW_ID) {
      figure.replaceChildren(localPicture(LOGO, 'figure-image sample', ''));
      figure.dataset.userId = PREVIEW_ID;
    }
  } else if (figure.dataset.userId !== String(player.userId)) {
    figure.replaceChildren(avatar(player.userId, 'figure-image'));
    figure.dataset.userId = String(player.userId);
  }
  byId('description').textContent = player.description || 'ยังไม่ได้ตั้งสถานะ';
  const online = byId('player-online');
  online.textContent = onlineLabel(player);
  online.dataset.state = active(player) || player.preview ? 'ready' : 'idle';
  byId('updated').textContent = player.preview ? 'ข้อมูลตัวอย่าง' : 'อัปเดต ' + relative(player.updatedAt);
  byId('updated').title = player.preview ? '' : timestamp(player.updatedAt);
  for (const field of ['gems', 'gold', 'wave']) {
    const value = player[field];
    byId(field).textContent = value == null ? '—' : compact.format(value);
    byId(field).title = value == null ? '' : count(value);
  }
  byId('player-level').textContent = count(player.playerLevel);
  byId('battlepass-level').textContent = count(player.battlePassLevel);
  byId('wave-big').textContent = count(player.wave);
  renderTeam(player.team);
  renderBag(player);
  renderUnits(player);
  renderRewards(player);
  renderDaily(player);
  selectTab(tab);
}

/* ---------- data ---------- */
async function sync() {
  if (pending || byId('dashboard').hidden) return;
  const controller = new AbortController();
  pending = controller;
  try {
    const res = await fetch('/api/player', { cache: 'no-store', signal: controller.signal });
    if (pending !== controller) return;
    if (!res.ok) throw new Error('API error');
    const data = await res.json();
    if (!Array.isArray(data.players)) throw new Error('Invalid response');
    if (pending !== controller) return;
    players = data.players;
    if (openedId && openedId !== PREVIEW_ID) loadHistory(openedId);
    byId('feed').hidden = false;
    byId('health').dataset.state = 'ready';
    byId('health').textContent = 'เชื่อมต่อแล้ว';
    byId('status').textContent = '';
    render();
  } catch {
    if (pending !== controller) return;
    render();
    byId('health').dataset.state = 'error';
    byId('health').textContent = 'API ERROR';
    byId('status').textContent = 'เชื่อมต่อ Tracker ไม่ได้ ระบบจะลองใหม่อัตโนมัติ';
  } finally {
    if (pending === controller) pending = undefined;
  }
}

function route() {
  const preview = location.hash === '#preview';
  const dashboard = location.hash === '#dashboard' || preview;
  byId('home').hidden = dashboard;
  byId('dashboard').hidden = !dashboard;
  byId('nav-home').classList.toggle('on', !dashboard);
  byId('nav-dash').classList.toggle('on', dashboard);
  if (preview) {
    previewPlayer = sample();
    openedId = PREVIEW_ID;
    tab = 'rewards';
    byId('feed').hidden = false;
    renderDetail();
  } else if (openedId === PREVIEW_ID) {
    openedId = undefined;
    renderDetail();
  }
  if (dashboard) sync();
  else {
    pending?.abort();
    pending = undefined;
  }
}

for (const key of detailTabs) byId('tab-' + key).addEventListener('click', () => selectTab(key));
byId('loot-filter').addEventListener('input', renderDetail);
byId('bag-filter').addEventListener('input', () => { const p = findPlayer(); if (p) renderBag(p); });
byId('unit-filter').addEventListener('input', () => { const p = findPlayer(); if (p) renderUnits(p); });
byId('nav-home').addEventListener('click', () => { location.hash = 'home'; });
for (const id of ['nav-dash', 'enter']) byId(id).addEventListener('click', () => { location.hash = 'dashboard'; });
byId('open-preview').addEventListener('click', () => { location.hash = 'preview'; });
byId('back').addEventListener('click', () => {
  const previous = openedId;
  openedId = undefined;
  renderDetail();
  if (previous === PREVIEW_ID && location.hash === '#preview') { location.hash = 'dashboard'; return; }
  [...byId('cards').children].find(card => card.dataset.userId === previous)?.querySelector('button')?.focus();
});
byId('search').addEventListener('input', render);
byId('online').addEventListener('change', render);
byId('refresh').addEventListener('click', sync);
byId('detail-refresh').addEventListener('click', sync);
window.addEventListener('hashchange', route);
setInterval(sync, 15_000);
route();
