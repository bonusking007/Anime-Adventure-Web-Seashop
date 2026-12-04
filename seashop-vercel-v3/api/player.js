import { timingSafeEqual } from 'node:crypto';
import { redisCommand } from '../lib/redis.js';

const response = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});
const validId = value => /^[1-9]\d{0,15}$/.test(value);
const name = value => typeof value === 'string' ? value.slice(0, 80) : '';
const amount = value => Number.isSafeInteger(value) && value >= 0 ? value : null;

const mask = value => { const chars = Array.from(name(value)); return chars.length > 4 ? chars.slice(0,2).join('') + '***' + chars.slice(-2).join('') : (chars[0] || '') + '***'; };
const publicPlayer = ({ userId, gameId, placeId, username, gems, gold, wave, playerLevel, battlePassLevel, daily, dailyUpdatedAt, description, tracking, team, round, inventory, inventoryUpdatedAt, units, unitsUpdatedAt, readStatus, updatedAt }) => ({
  userId, gameId, placeId, username: mask(username), displayName: mask(username), gems, gold, wave, description, tracking,
  playerLevel: playerLevel ?? null, battlePassLevel: battlePassLevel ?? null, daily: daily ?? null, dailyUpdatedAt: dailyUpdatedAt ?? null,
  team, round, inventory, inventoryUpdatedAt, units: units ?? null, unitsUpdatedAt: unitsUpdatedAt ?? null,
  readStatus: readStatus ?? null, updatedAt,
});
const imageId = value => typeof value === 'string' && /^[1-9]\d{0,15}$/.test(value) ? value : null;
const playerPrefix = 'seashop-aa:player:';
const decode = value => typeof value === 'string' ? JSON.parse(value) : value;

function cleanTraits(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 4).flatMap(entry => {
    if (typeof entry === 'string') return name(entry).trim() ? [name(entry).trim()] : [];
    if (!entry || typeof entry !== 'object') return [];
    const trait = name(entry.trait || entry.id).trim();
    if (!trait) return [];
    const tier = Number.isInteger(entry.tier) && entry.tier >= 1 && entry.tier <= 3 ? entry.tier : null;
    const rarity = name(entry.rarity).toLowerCase();
    return [{ trait, tier, rarity: ['common', 'rare', 'epic', 'legendary', 'mythic', 'mythical', 'secret'].includes(rarity) ? rarity : null }];
  });
}

const cleanRarity = value => {
  const key = name(value).trim().toLowerCase();
  return ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'mythical', 'secret', 'exclusive'].includes(key) ? key : null;
};
const cleanLimited = value => typeof value === 'boolean' ? value : null;

function cleanRewards(value, limit = 50) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, limit).flatMap(item => {
    const label = name(item?.name).trim();
    const count = amount(item?.amount);
    return label && count !== null ? [{ name: label, amount: count, kind: ['unit','currency'].includes(item.kind) ? item.kind : 'item', id: name(item.id) || null, imageId: imageId(item.imageId), rarity: cleanRarity(item.rarity), limited: cleanLimited(item.limited) }] : [];
  });
}

function cleanDaily(value) {
  if (!value || typeof value !== 'object') return null;
  const questSource = value.questSource === 'profile' ? 'profile' : null;
  const challengeName = name(value.challenge?.name).trim();
  const completed = value.challenge?.completed;
  const challenge = challengeName ? { name: challengeName, completed: typeof completed === 'boolean' ? completed : null } : null;
  const quests = Array.isArray(value.quests) ? value.quests.slice(0, 50).flatMap(quest => {
    const label = name(quest?.name).trim();
    const progress = amount(quest?.progress);
    const goal = amount(quest?.goal);
    const hasProgress = progress !== null && goal > 0;
    const claimed = quest?.claimed === true;
    const completed = quest?.completed === true;
    const description = typeof quest?.description === 'string' ? quest.description.trim().slice(0, 140) : '';
    return label && (progress !== null || claimed || completed)
      ? [{ name: label, description, progress, goal: hasProgress ? goal : null, claimed, completed,
        expiresAt: amount(quest.expiresAt), rewards: cleanRewards(quest.rewards, 8) }]
      : [];
  }) : null;
  const resetAt = amount(value.resetAt);
  const empty = questSource && value.questState === 'empty' && !quests?.length;
  if (!quests?.length && !challenge && !empty) return null;
  const observedAt = input => {
    const timestamp = amount(input);
    const now = Date.now();
    return timestamp && timestamp >= now - 7 * 86400000 && timestamp <= now + 60000 ? Math.min(timestamp, now) : null;
  };
  return {
    challenge, quests: empty ? [] : quests?.length ? quests : null, questSource,
    resetAt: resetAt >= 1e12 && resetAt <= Date.now() + 7 * 86400000 ? resetAt : null,
    questObservedAt: observedAt(value.questObservedAt),
    challengeObservedAt: observedAt(value.challengeObservedAt),
  };
}

function mergeDaily(incoming, prior, previousUpdate, now) {
  if (!incoming) return prior ?? null;
  const oldQuests = prior?.questObservedAt ?? Date.parse(previousUpdate);
  const oldChallenge = prior?.challengeObservedAt ?? Date.parse(previousUpdate);
  const questTime = incoming.questObservedAt ?? now;
  const challengeTime = incoming.challengeObservedAt ?? now;
  const nativeUpgrade = incoming.questSource === 'profile' && prior?.questSource !== 'profile';
  const legacyUpdate = incoming.questSource !== 'profile' && prior?.questSource === 'profile';
  const takeQuests = incoming.quests && !legacyUpdate && (nativeUpgrade || !oldQuests || questTime >= oldQuests);
  const takeChallenge = incoming.challenge && (!oldChallenge || challengeTime >= oldChallenge);
  return {
    quests: takeQuests ? incoming.quests : prior?.quests ?? null,
    questSource: takeQuests ? incoming.questSource : prior?.questSource ?? null,
    questObservedAt: takeQuests ? questTime : oldQuests || null,
    resetAt: takeQuests ? incoming.resetAt : prior?.resetAt ?? null,
    challenge: takeChallenge ? incoming.challenge : prior?.challenge ?? null,
    challengeObservedAt: takeChallenge ? challengeTime : oldChallenge || null,
  };
}

function cleanTeam(value) {
  if (!Array.isArray(value)) return null;
  const bySlot = new Map();
  for (const unit of value.slice(0, 12)) {
    const label = name(unit?.name).trim();
    const slot = unit?.slot;
    if (!label || !Number.isInteger(slot) || slot < 1 || slot > 6 || bySlot.has(slot)) continue;
    const traits = cleanTraits(unit.traits);
    bySlot.set(slot, { slot, id: name(unit.id) || null, imageId: imageId(unit.imageId), name: label, level: amount(unit.level), traits, rarity: cleanRarity(unit.rarity), limited: cleanLimited(unit.limited), shiny: unit.shiny === true });
  }
  return [...bySlot.values()].sort((a, b) => a.slot - b.slot);
}

// Every owned Unit instance is its own row (duplicates stay separate). Unknown fields are not invented.
function cleanUnits(value, limit = 300) {
  if (!Array.isArray(value)) return null;
  return value.slice(0, limit).flatMap(unit => {
    const label = name(unit?.name).trim();
    if (!label) return [];
    const traits = cleanTraits(unit.traits);
    return [{ name: label, level: amount(unit.level), id: name(unit.id) || null, imageId: imageId(unit.imageId), traits, rarity: cleanRarity(unit.rarity), limited: cleanLimited(unit.limited), xp: amount(unit.xp), shiny: unit.shiny === true }];
  });
}

// What the tracker could actually read, so the page can tell "unreadable" from "not loaded" from "really empty".
const readStates = new Set(['ok', 'empty', 'unavailable', 'pending']);
function cleanStatus(value) {
  if (!value || typeof value !== 'object') return null;
  const pick = key => readStates.has(value[key]) ? value[key] : null;
  const reason = name(value.reason).slice(0, 160);
  return { inventory: pick('inventory'), units: pick('units'), reason: reason || null };
}

// A result can arrive again when the game fills in rewards or a client retries.
const recordRound = `
local old = redis.call('HGET', KEYS[2], ARGV[1])
if not old or cjson.decode(old).revision < tonumber(ARGV[3]) then
  redis.call('HSET', KEYS[2], ARGV[1], ARGV[4])
  redis.call('ZADD', KEYS[1], ARGV[2], ARGV[1])
  local expired = redis.call('ZRANGE', KEYS[1], 0, -51)
  for _, id in ipairs(expired) do
    redis.call('HDEL', KEYS[2], id)
    redis.call('ZREM', KEYS[1], id)
  end
end
redis.call('EXPIRE', KEYS[1], 604800)
redis.call('EXPIRE', KEYS[2], 604800)
return 1`;
const historyKeys = id => ['seashop-aa:history:{' + id + '}', 'seashop-aa:results:{' + id + '}'];
async function history(id) {
  const rows = await redisCommand(['HVALS', historyKeys(id)[1]]);
  return rows.map(decode).sort((a, b) => b.at - a.at || b.id.localeCompare(a.id));
}

async function listPlayers() {
  const keys = new Set();
  let cursor = '0';
  do {
    const [next, found] = await redisCommand(['SCAN', cursor, 'MATCH', playerPrefix + '*', 'COUNT', 200]);
    cursor = String(next);
    for (const key of found) {
      if (validId(key.slice(playerPrefix.length))) keys.add(key);
    }
  } while (cursor !== '0');

  const players = [];
  const orderedKeys = [...keys];
  for (let i = 0; i < orderedKeys.length; i += 100) {
    const batch = await redisCommand(['MGET', ...orderedKeys.slice(i, i + 100)]);
    for (const entry of batch) {
      if (entry != null) players.push(decode(entry));
    }
  }
  return players.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export default {
  async fetch(request) {
    const { method } = request;
    if (method !== 'GET' && method !== 'POST') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } });
    }
    if (method === 'POST') {
      const secret = process.env.TRACKER_API_KEY;
      if (!secret) return response({ error: 'Tracker configuration missing' }, 503);
      const expected = Buffer.from(secret);
      const supplied = Buffer.from(request.headers.get('x-api-key') ?? '');
      if (supplied.length !== expected.length || !timingSafeEqual(expected, supplied)) {
        return response({ error: 'Invalid key' }, 401);
      }
    }
    const id = new URL(request.url).searchParams.get('id');
    try {
      if (method === 'GET' && id === null) return response({ players: (await listPlayers()).map(publicPlayer) });
      if (!validId(id ?? '')) return response({ error: 'Invalid User ID' }, 400);
      const key = playerPrefix + id;
      if (method === 'GET') {
        const stored = await redisCommand(['GET', key]);
        if (!stored) return response({ error: 'Player has not sent data' }, 404);
        return response({ player: { ...publicPlayer(decode(stored)), rounds: await history(id) } });
      }
      const body = await request.text();
      if (body.length > 96_000) return response({ error: 'Payload too large' }, 413);
      let data;
      try { data = JSON.parse(body); } catch { return response({ error: 'Invalid JSON' }, 400); }
      if (!name(data?.username) || String(data.userId) !== id) {
        return response({ error: 'Invalid player' }, 400);
      }
      if (data.event === 'round') {
        const r = data.round;
        if (!r || !/^[a-zA-Z0-9-]{1,80}$/.test(r.id || '') ||
            !amount(r.revision) || !amount(r.at) || r.at > Date.now() + 86400000)
          return response({ error: 'Invalid round' }, 400);
        const row = { id: r.id, at: r.at, revision: r.revision, mapId: name(r.mapId) || null, stageImage: imageId(r.stageImage), stage: name(r.stage),
          won: typeof r.won === 'boolean' ? r.won : null, duration: amount(r.duration), wave: amount(r.wave), gems: amount(r.gems), gold: amount(r.gold), items: cleanRewards(r.items) };
        await redisCommand(['EVAL', recordRound, 2, ...historyKeys(id), row.id, row.at, row.revision, JSON.stringify(row)]);
        return response({ acknowledged: row.id, revision: row.revision });
      }
      const readStatus = cleanStatus(data.readStatus);
      // An empty list only counts as "really empty" when the tracker says so; otherwise it is a failed read
      // and must not overwrite the last good data.
      let inventory = Array.isArray(data.inventory) ? cleanRewards(data.inventory, 240) : null;
      if (inventory && inventory.length === 0 && readStatus?.inventory !== 'empty') inventory = null;
      let units = cleanUnits(data.units);
      if (units && units.length === 0 && readStatus?.units !== 'empty') units = null;
      const stored = await redisCommand(['GET', key]);
      const prior = stored ? decode(stored) : null;
      const now = new Date().toISOString();
      const daily = mergeDaily(cleanDaily(data.daily), prior?.daily, prior?.dailyUpdatedAt, Date.parse(now));
      const player = {
        userId: id,
        gameId: validId(data.gameId) ? String(data.gameId) : null,
        placeId: validId(data.placeId) ? String(data.placeId) : null,
        username: name(data.username),
        displayName: name(data.displayName),
        gems: amount(data.gems),
        gold: amount(data.gold),
        wave: amount(data.wave),
        playerLevel: amount(data.playerLevel) ?? prior?.playerLevel ?? null,
        battlePassLevel: Object.hasOwn(data, 'battlePassLevel') ? amount(data.battlePassLevel) : prior?.battlePassLevel ?? null,
        daily,
        dailyUpdatedAt: daily && (daily.questObservedAt || daily.challengeObservedAt)
          ? new Date(Math.max(daily.questObservedAt || 0, daily.challengeObservedAt || 0)).toISOString()
          : prior?.dailyUpdatedAt ?? null,
        description: name(data.description),
        tracking: data.tracking !== false,
        team: cleanTeam(data.team),
        round: data.round && typeof data.round === 'object' ? {
          stage: name(data.round.stage),
          gems: amount(data.round.gems),
          gold: amount(data.round.gold),
          items: cleanRewards(data.round.items),
        } : prior?.round ?? null,
        inventory: inventory ?? prior?.inventory ?? null,
        inventoryUpdatedAt: inventory !== null ? now : prior?.inventoryUpdatedAt ?? null,
        units: units ?? prior?.units ?? null,
        unitsUpdatedAt: units !== null ? now : prior?.unitsUpdatedAt ?? null,
        readStatus,
        updatedAt: now,
      };
      await redisCommand(['SET', key, JSON.stringify(player), 'EX', 604800]);
      return response({ ok: true });
    } catch {
      return response({ error: 'Tracker storage unavailable' }, 503);
    }
  },
};
