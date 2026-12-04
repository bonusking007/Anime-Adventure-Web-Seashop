local BaseUrl = "https://animeadventurewebseashop.vercel.app"
local TrackerKey = "YOUR_TRACKER_API_KEY"
local Interval = 20

local Players = game:GetService("Players")
local HttpService = game:GetService("HttpService")
local Player = Players.LocalPlayer
local SendRequest = request
if not Player or type(SendRequest) ~= "function" then
    warn("Seashop Tracker: LocalPlayer or HTTP request is unavailable")
    return
end
local function child(parent, name)
    return parent and parent:FindFirstChild(name)
end

local function textOf(object)
    return object and object:IsA("TextLabel") and object.Text or nil
end

local function shown(object, playerGui)
    while object and object ~= playerGui do
        if object:IsA("GuiObject") and not object.Visible then return false end
        if object:IsA("ScreenGui") and not object.Enabled then return false end
        object = object.Parent
    end
    return object == playerGui
end

local function readInventory()
    local gui = child(Player, "PlayerGui")
    if not gui then return nil end
    local inventoryLayer
    for _, object in ipairs(gui:GetDescendants()) do
        local text = textOf(object)
        if text and text:lower():match("^%s*inventory%s*$") and shown(object, gui) then
            inventoryLayer = object:FindFirstAncestorOfClass("ScreenGui")
            if inventoryLayer then break end
        end
    end
    if not inventoryLayer then return nil end
    local items, byName = {}, {}
    for _, card in ipairs(inventoryLayer:GetDescendants()) do
        if card:IsA("ImageButton") or card:IsA("Frame") then
            local main = child(card, "Main")
            local quantity = child(main, "Quantity")
            local quantityTag = child(main, "QuantityText")
            local rawName = textOf(child(card, "name")) or textOf(child(main, "Name"))
            local name = rawName and rawName:match("^%s*(.-)%s*$")
            local quantityText = textOf(quantity)
            if name and name ~= "" and not name:match("^%?+$") and quantityTag
                and child(main, "View") and quantityText and shown(card, gui) then
                local value = tonumber(quantityText:gsub(",", ""):match("^%s*(%d+)%s*$"))
                if not quantity.Visible then value = 1 end
                if value and value >= 1 then
                    local key = name:lower()
                    if byName[key] then
                        byName[key].amount = byName[key].amount + value
                    elseif #items < 160 then
                        local row = {name = name, amount = value}
                        byName[key] = row
                        table.insert(items, row)
                    end
                end
            end
        end
    end
    if #items == 0 then return nil end
    return items
end

-- BEGIN SESSION READER
-- Paths confirmed from the in-game report (Seashop_Path_Finder.lua), nothing guessed:
--   session.inventory.inventory_profile_data.normal_items[item_id]   = count
--   session.inventory.inventory_profile_data.unique_items[n]         = {item_id, uuid, ...}   (one row per copy)
--   session.collection.collection_profile_data.owned_units[uuid]     = {unit_id, xp, shiny, traits = {{trait, tier}}, ...}
--   session.collection.collection_profile_data.equipped_units[slot]  = uuid
-- The unit LEVEL is not stored, only xp. It is sent only if the game's own calculate_level is verified
-- against the levels shown on the team HUD; otherwise the website simply shows no level.
local sessionRef
local function isSession(t)
    if type(t) ~= "table" then return false end
    local ok, result = pcall(function()
        return rawget(t, "profile_data") ~= nil and rawget(t, "inventory") ~= nil
            and rawget(t, "collection") ~= nil and rawget(t, "player") == Player
    end)
    return ok and result
end

local function findSession()
    if sessionRef and isSession(sessionRef) then return sessionRef end
    sessionRef = nil
    if type(getgc) ~= "function" then return nil, "getgc is not available in this executor" end
    local ok, all = pcall(getgc, true)
    if not ok or type(all) ~= "table" then return nil, "getgc failed" end
    for i = 1, #all do
        local t = all[i]
        if type(t) == "table" and isSession(t) then sessionRef = t return t end
        if i % 4000 == 0 then task.wait() end
    end
    return nil, "session object not found in game memory"
end

local function displayName(catalog, id)
    local def = type(catalog) == "table" and catalog[id]
    if type(def) == "table" and type(def.name) == "string" and def.name ~= "" then return def.name end
    return id
end

local function definitionMetadata(catalog, id, isShiny)
    local def = type(catalog) == "table" and catalog[id]
    if type(def) ~= "table" then return nil, nil end
    local limited = type(def.limited) == "table" or def.limited == true or def.limited_time == true or def.is_limited == true
    local note = isShiny and (def.special_note_shiny or def.special_note) or def.special_note
    if type(note) == "string" and note:lower():find("[limited]", 1, true) then limited = true end
    return type(def.rarity) == "string" and def.rarity or nil, limited
end

local function definitionImage(catalog, id)
    local def = type(catalog) == "table" and catalog[id]
    if type(def) ~= "table" then return nil end
    local fields = {"icon", "Icon", "icon_id", "IconId", "image", "Image", "image_id", "ImageId", "portrait", "thumbnail"}
    for _, field in ipairs(fields) do
        local value = rawget(def, field)
        if type(value) == "number" and value > 0 and value % 1 == 0 then
            value = string.format("%.0f", value)
        end
        if type(value) == "string" then
            local idText = value:match("^rbxassetid://([1-9]%d*)$") or value:match("^([1-9]%d*)$")
            if idText and #idText <= 16 then return idText end
        end
    end
end

local function readOwnedItems(session, catalog)
    local inventory = rawget(session, "inventory")
    local data = type(inventory) == "table" and rawget(inventory, "inventory_profile_data")
    if type(data) ~= "table" then return nil, "session.inventory.inventory_profile_data missing" end
    local normal, unique = rawget(data, "normal_items"), rawget(data, "unique_items")
    if type(normal) ~= "table" and type(unique) ~= "table" then return nil, "normal_items / unique_items missing" end
    local counts = {}
    for id, count in next, (type(normal) == "table" and normal or {}) do
        if type(id) == "string" and type(count) == "number" and count >= 1 and count == math.floor(count) and count <= 1e12 then
            counts[id] = (counts[id] or 0) + count
        end
    end
    for _, row in next, (type(unique) == "table" and unique or {}) do
        if type(row) == "table" and type(row.item_id) == "string" then counts[row.item_id] = (counts[row.item_id] or 0) + 1 end
    end
    local ids = {}
    for id in pairs(counts) do table.insert(ids, id) end
    table.sort(ids)
    local rows = {}
    for index = 1, math.min(#ids, 240) do
        local id = ids[index]
        local rarity, limited = definitionMetadata(catalog, id)
        table.insert(rows, {id = id, name = displayName(catalog, id), imageId = definitionImage(catalog, id), amount = counts[id], rarity = rarity, limited = limited})
    end
    return rows, (#ids > 240) and ("bag truncated to 240 of " .. #ids) or nil
end

local function ownedUnits(session)
    local collection = rawget(session, "collection")
    local data = type(collection) == "table" and rawget(collection, "collection_profile_data")
    local owned = type(data) == "table" and rawget(data, "owned_units")
    if type(owned) ~= "table" then return nil, nil, "session.collection.collection_profile_data.owned_units missing" end
    return owned, rawget(data, "equipped_units")
end

local function unitTraits(unit, catalog)
    local rows = {}
    local definitions = type(catalog) == "table" and catalog.info or nil
    for _, entry in ipairs(type(unit.traits) == "table" and unit.traits or {}) do
        if type(entry) == "table" and type(entry.trait) == "string" and #rows < 4 then
            local id = entry.trait:lower()
            local tier = type(entry.tier) == "number" and entry.tier == math.floor(entry.tier)
                and entry.tier >= 1 and entry.tier <= 3 and entry.tier or nil
            local def = type(definitions) == "table" and definitions[id]
            local rarity = type(def) == "table" and def.rarity or nil
            if tier and type(def) == "table" and type(def.tier_rarity) == "table" then
                rarity = def.tier_rarity[tier] or rarity
            end
            table.insert(rows, {trait = id, tier = tier, rarity = type(rarity) == "string" and rarity or nil})
        end
    end
    return rows
end

local function readOwnedUnits(session, catalog, levelOf, traitCatalog)
    local owned, _, why = ownedUnits(session)
    if not owned then return nil, why end
    local rows = {}
    for _, unit in next, owned do
        if type(unit) == "table" and type(unit.unit_id) == "string" then
            local traits = unitTraits(unit, traitCatalog)
            local rarity, limited = definitionMetadata(catalog, unit.unit_id, unit.shiny == true)
            table.insert(rows, {
                id = unit.unit_id, name = displayName(catalog, unit.unit_id), imageId = definitionImage(catalog, unit.unit_id),
                rarity = rarity, limited = limited,
                level = levelOf and levelOf(unit) or nil, traits = traits,
                xp = type(unit.xp) == "number" and math.floor(unit.xp) or nil, shiny = unit.shiny == true,
            })
        end
    end
    table.sort(rows, function(x, y)
        if x.name ~= y.name then return x.name < y.name end
        return (x.xp or 0) > (y.xp or 0)
    end)
    while #rows > 300 do table.remove(rows) end
    return rows
end

local function readEquippedTeam(session, catalog, levelOf, traitCatalog, hud)
    local owned, equipped = ownedUnits(session)
    if not owned or type(equipped) ~= "table" then return hud end
    local levels = {}
    for _, row in ipairs(hud or {}) do levels[row.slot] = row.level end
    local team = {}
    for slot = 1, 6 do
        local uuid = equipped[slot] or equipped[tostring(slot)]
        local unit = uuid and owned[uuid]
        if type(unit) == "table" and type(unit.unit_id) == "string" then
            local rarity, limited = definitionMetadata(catalog, unit.unit_id, unit.shiny == true)
            table.insert(team, {slot = slot, id = unit.unit_id, name = displayName(catalog, unit.unit_id), imageId = definitionImage(catalog, unit.unit_id),
                rarity = rarity, limited = limited, shiny = unit.shiny == true,
                level = levelOf and levelOf(unit) or levels[slot], traits = unitTraits(unit, traitCatalog)})
        end
    end
    return team
end

-- Find the game's own calculate_level and accept a calling convention only if it reproduces the levels
-- shown on the team HUD for every equipped unit. Returns a function(unit) or nil + reason.
local levelFunction
local function resolveLevel(session, hudTeam)
    if not levelFunction then
        if type(getgc) ~= "function" then return nil, "getgc unavailable" end
        local ok, all = pcall(getgc, true)
        if not ok then return nil, "getgc failed" end
        for i = 1, #all do
            local t = all[i]
            if type(t) == "table" and type(rawget(t, "calculate_level")) == "function" and type(rawget(t, "calculate_xp")) == "function" then
                levelFunction = rawget(t, "calculate_level")
                break
            end
            if i % 4000 == 0 then task.wait() end
        end
        if not levelFunction then return nil, "calculate_level not found" end
    end
    local owned, equipped = ownedUnits(session)
    if not owned or type(equipped) ~= "table" or type(hudTeam) ~= "table" then return nil, "waiting for team HUD to verify levels" end
    local checks = {}
    for _, slotRow in ipairs(hudTeam) do
        local uuid = equipped[slotRow.slot] or equipped[tostring(slotRow.slot)]
        local unit = uuid and owned[uuid]
        if type(unit) == "table" and slotRow.level and type(unit.xp) == "number" then table.insert(checks, {unit = unit, level = slotRow.level}) end
    end
    if #checks == 0 then return nil, "no equipped unit to verify levels against" end
    local variants = {
        {"calculate_level(xp)", function(u) return levelFunction(u.xp) end},
        {"calculate_level(xp, unit_id)", function(u) return levelFunction(u.xp, u.unit_id) end},
        {"calculate_level(unit_id, xp)", function(u) return levelFunction(u.unit_id, u.xp) end},
        {"calculate_level(unit)", function(u) return levelFunction(u) end},
    }
    for _, variant in ipairs(variants) do
        local good = true
        for _, check in ipairs(checks) do
            local ok, value = pcall(variant[2], check.unit)
            if not (ok and type(value) == "number" and value == check.level) then good = false break end
        end
        if good then
            return function(u)
                local ok, value = pcall(variant[2], u)
                return ok and type(value) == "number" and value == math.floor(value) and value or nil
            end, variant[1] .. " verified on " .. #checks .. " equipped unit(s)"
        end
    end
    return nil, "calculate_level did not match the team HUD levels"
end
-- END SESSION READER

local function readTeam()
    local gui = child(Player, "PlayerGui")
    local hud = child(gui, "spawn_units")
    local lives = child(hud, "Lives")
    local container = child(child(lives, "Frame"), "Units")
    if not container or not shown(container, gui) then return nil end
    local team = {}
    for slot = 1, 6 do
        local card = child(container, tostring(slot))
        local main = child(card, "Main")
        local title = child(main, "Name")
        local label = shown(title, gui) and textOf(title)
        if not label or label == "" then
            title = child(card, "name")
            label = shown(main, gui) and shown(title, gui) and textOf(title)
        end
        local name = label and label:match("^%s*(.-)%s*$")
        if name and name ~= "" and not name:match("^%?+$") then
            local levelText = textOf(child(main, "Level"))
            local traits, seen = {}, {}
            local tray = child(main, "TraitIcons")
            if tray then
                for _, icon in ipairs(tray:GetChildren()) do
                    local key = icon.Name:lower()
                    if (icon:IsA("ImageLabel") or icon:IsA("ImageButton")) and icon.Visible
                        and icon.Image ~= "" and not seen[key] then
                        seen[key] = true
                        table.insert(traits, key)
                    end
                end
            end
            table.insert(team, {
                slot = slot, name = name, level = levelText and tonumber(levelText:match("%d+")),
                traits = traits,
            })
        end
    end
    return team
end

local function numberValue(parent, name)
    local value = child(parent, name)
    if value and value:IsA("ValueBase") then
        return tonumber(value.Value)
    end
end

local function playerLevel(stats)
    local xp = numberValue(stats, "player_xp")
    if xp and xp >= 0 and xp < math.huge then
        return math.max(0, math.floor((math.sqrt(56 * xp + 37249) - 179) / 14))
    end
end

local function battlePassLevel(profile, definitions)
    if type(profile) ~= "table" then return nil end
    local passes = rawget(profile, "battlepass_data")
    if type(passes) ~= "table" then return nil end
    local bestTime, bestLevel
    for id, pass in next, passes do
        local def = definitions[id]
        local xp = type(pass) == "table" and tonumber(rawget(pass, "xp"))
        if xp and xp >= 0 and xp < math.huge and type(def) == "table" and type(def.tiers) == "table" then
            local newest, level, hasTier = tonumber(def._unlock_time), 0, false
            for key, tier in next, def.tiers do
                if type(tier) == "table" then
                    local unlock = tonumber(tier._unlock_time)
                    if unlock and (not newest or unlock > newest) then newest = unlock end
                    local index, required = tonumber(key), tonumber(tier.xp_required)
                    if index and index >= 1 and index == math.floor(index) and required and required >= 0 then
                        hasTier = true
                        if required <= xp and index > level then level = index end
                    end
                end
            end
            if hasTier and newest and (not bestTime or newest > bestTime or (newest == bestTime and level > bestLevel)) then
                bestTime, bestLevel = newest, level
            end
        end
    end
    return bestLevel
end

local function readDailyProfile(profile)
    if type(profile) ~= "table" then return nil end
    local quests = rawget(profile, "daily_quests")
    local challenge = rawget(profile, "daily_challenge")
    local snapshot = {}
    if type(challenge) == "table" then
        local label, completed = rawget(challenge, "name"), rawget(challenge, "completed")
        if type(label) == "string" and label:match("%S") and type(completed) == "boolean" then
            snapshot.challenge = {name = label:sub(1, 80), completed = completed}
        end
    end
    if type(quests) == "table" then
        local rows = {}
        for _, quest in next, quests do
            if type(quest) == "table" then
                local label = rawget(quest, "name")
                local progress, goal = rawget(quest, "progress"), rawget(quest, "goal")
                if type(label) == "string" and label:match("%S")
                    and type(progress) == "number" and progress >= 0 and progress <= 1e12 and progress % 1 == 0
                    and type(goal) == "number" and goal > 0 and goal <= 1e12 and goal % 1 == 0 then
                    local row = {name = label:sub(1, 80), progress = progress, goal = goal, claimed = rawget(quest, "claimed") == true}
                    local rewards = rawget(quest, "rewards")
                    if type(rewards) == "table" then
                        row.rewards = {}
                        for _, reward in ipairs(rewards) do
                            if type(reward) == "table" and type(rawget(reward, "name")) == "string"
                                and type(rawget(reward, "amount")) == "number" and reward.amount > 0 and reward.amount <= 1e12 and reward.amount % 1 == 0 then
                                table.insert(row.rewards, {name = reward.name:sub(1, 80), amount = reward.amount})
                                if #row.rewards == 8 then break end
                            end
                        end
                    end
                    table.insert(rows, row)
                    if #rows == 50 then break end
                end
            end
        end
        if #rows > 0 then
            table.sort(rows, function(a, b) return a.name < b.name end)
            snapshot.quests = rows
        end
        local resetAt = rawget(quests, "reset_at")
        if type(resetAt) == "number" and resetAt > 0 and resetAt < 1e13 then
            snapshot.resetAt = math.floor(resetAt < 1e11 and resetAt * 1000 or resetAt)
        end
    end
    if snapshot.quests or snapshot.challenge then return snapshot end
end

local function dailyText(object)
    if not (object:IsA("TextLabel") or object:IsA("TextButton")) then return nil end
    local value = object.ContentText or object.Text
    if type(value) ~= "string" then return nil end
    return value:gsub("<[^>]*>", ""):match("^%s*(.-)%s*$")
end

local dailyQuestTitles = {
    kills = true, multiplayer = true, summoning = true, story = true,
    challenge = true, infinite = true, raids = true, raid = true,
}

local function dailyQuestName(value)
    local family = value:lower():match("^(%a+)%s+[ivx]+$")
    return dailyQuestTitles[family] == true or value:lower() == "free!"
end

local function dailyProgress(value)
    local current, goal = value:lower():gsub(",", ""):match("^progress%s*:?%s*(%d+)%s*/%s*(%d+)%s*$")
    if not current then current, goal = value:gsub(",", ""):match("^(%d+)%s*/%s*(%d+)%s*$") end
    current, goal = tonumber(current), tonumber(goal)
    if current and goal and goal > 0 and current <= 1e12 and goal <= 1e12 then return current, goal end
end

local function dailyPanelText(root, gui, cap)
    local labels = {}
    for _, object in ipairs(root:GetDescendants()) do
        local text = dailyText(object)
        if text and text ~= "" and shown(object, gui) then
            table.insert(labels, text)
            if #labels > cap then return nil end
        end
    end
    return labels
end

local function readQuestCard(title, layer, gui)
    local card = title.Parent
    while card and card ~= layer do
        local labels = dailyPanelText(card, gui, 18)
        if not labels then return nil end
        local countTitles, progress, goal = 0, nil, nil
        local claimed, ready, rewards = false, false, {}
        for _, value in ipairs(labels) do
            local lower = value:lower()
            if dailyQuestName(value) then countTitles = countTitles + 1 end
            local current, target = dailyProgress(value)
            if current and progress then return nil end
            if current then progress, goal = current, target end
            claimed = claimed or lower == "claimed" or lower == "already claimed" or lower == "reward claimed"
            ready = ready or lower == "completed" or lower == "completed!"
            local gems = lower:gsub(",", ""):match("^%+?%s*(%d+)%s+gems$")
            if gems then rewards[1] = {name = "Gems", amount = tonumber(gems)} end
        end
        if countTitles > 1 then return nil end
        if countTitles == 1 and (progress or claimed or ready) then
            return {name = dailyText(title), progress = progress, goal = goal, claimed = claimed, completed = ready, rewards = rewards}
        end
        card = card.Parent
    end
end

local function readChallengeCard(heading, layer, gui)
    local card = heading.Parent
    while card and card ~= layer do
        local labels = dailyPanelText(card, gui, 18)
        if not labels then return nil end
        local titleCount, name, complete = 0, nil, nil
        for _, value in ipairs(labels) do
            local lower = value:lower()
            if lower == "daily challenge" or lower == "challenge" or lower == "challenges" then titleCount = titleCount + 1 end
            if lower:match("^map%s*:") or lower:match("^stage%s*:") then name = value:match(":%s*(.+)") end
            if lower == "completed" or lower == "completed!" or lower == "cleared" or lower == "already completed" then complete = true end
            if lower == "not completed" or lower == "not cleared" then complete = false end
        end
        if titleCount > 1 then return nil end
        if titleCount == 1 and (name or complete ~= nil) then
            return {name = name or "Daily Challenge", completed = complete}
        end
        card = card.Parent
    end
end

local function readDailyGui(gui)
    if not gui then return nil end
    local output = {}
    for _, layer in ipairs(gui:GetChildren()) do
        if layer:IsA("ScreenGui") and layer.Enabled then
            local questMenu, questTitles, seen = false, {}, {}
            for _, object in ipairs(layer:GetDescendants()) do
                local value = dailyText(object)
                if value and shown(object, gui) then
                    local lower = value:lower()
                    questMenu = questMenu or lower == "your quests" or lower == "daily quests"
                    if dailyQuestName(value) then table.insert(questTitles, object) end
                    if lower == "daily challenge" and not output.challenge then
                        output.challenge = readChallengeCard(object, layer, gui)
                    end
                end
            end
            if questMenu and #questTitles > 0 then
                local quests = {}
                for _, title in ipairs(questTitles) do
                    local quest = readQuestCard(title, layer, gui)
                    if quest and not seen[quest.name] then
                        table.insert(quests, quest)
                        seen[quest.name] = true
                    end
                end
                if #quests > 0 and #quests <= 5 then output.quests = quests end
            end
        end
    end
    if output.quests or output.challenge then return output end
end

local function reward(entry)
    if not entry or not entry:IsA("GuiObject") or not entry.Visible then
        return
    end
    local label = child(child(entry, "Main"), "Amount")
    if label and label:IsA("TextLabel") then
        local cleaned = label.Text:gsub(",", ""):match("%d+")
        return tonumber(cleaned)
    end
end

local function itemImage(entry)
    for _, object in ipairs(entry:GetDescendants()) do
        if object:IsA("ImageLabel") or object:IsA("ImageButton") then
            local n = object.Name:lower()
            if n == "icon" or n == "image" or n == "itemimage" or n == "itemicon" then
                local id = object.Image:match("rbxassetid://(%d+)") or object.Image:match("[?&]id=(%d+)")
                if id then return id end
            end
        end
    end
end
local function readRound()
    local results = child(child(Player, "PlayerGui"), "ResultsUI")
    if not results or not results:IsA("ScreenGui") or not results.Enabled then
        return
    end
    local holder = child(results, "Holder")
    local stage = child(holder, "LevelName")
    local list = child(child(holder, "LevelRewards"), "ScrollingFrame")
    if not list then return end
    local items = {}
    if list then
        for _, entry in ipairs(list:GetChildren()) do
            if entry.Name ~= "GemReward" and entry.Name ~= "GoldReward" then
                local count = reward(entry)
                if count and #items < 50 then
                    local title = child(child(entry, "Main"), "Name")
                    local label = title and title:IsA("TextLabel") and title.Text or entry.Name
                    table.insert(items, {name = label, amount = count, imageId = itemImage(entry)})
                end
            end
        end
    end
    return {
        items = items,
        stage = stage and stage:IsA("TextLabel") and stage.Text or "",
        gems = reward(child(list, "GemReward")),
        gold = reward(child(list, "GoldReward")),
    }
end


---------------------------------------------------------------------------
-- Debug log (saved to the executor workspace, never sent anywhere)
-- Files: SeashopTracker/debug_log.txt (events) and SeashopTracker/debug_session.txt (schema dump)
---------------------------------------------------------------------------
local LOG_DIR = "SeashopTracker"
local function ensureDir()
    if type(makefolder) == "function" and type(isfolder) == "function" and not isfolder(LOG_DIR) then pcall(makefolder, LOG_DIR) end
end
local function logLine(text)
    if type(writefile) ~= "function" then return end
    ensureDir()
    local path = LOG_DIR .. "/debug_log.txt"
    local line = os.date("%Y-%m-%d %H:%M:%S") .. "  " .. tostring(text) .. "\n"
    pcall(function()
        local old = (type(isfile) == "function" and isfile(path) and type(readfile) == "function") and readfile(path) or ""
        if #old > 150000 then old = old:sub(-100000) end
        writefile(path, old .. line)
    end)
end
local SENSITIVE = {"token", "secret", "password", "cookie", "auth", "apikey", "api_key", "credential"}
local function sensitive(key)
    if type(key) ~= "string" then return false end
    local k = key:lower()
    for _, word in ipairs(SENSITIVE) do
        if k:find(word, 1, true) then return true end
    end
    return false
end

local function safeNumber(n)
    if n ~= n or n == math.huge or n == -math.huge then return tostring(n) end
    return n
end

local function shortString(s, limit)
    limit = limit or 60
    local printable = s:gsub("[%c\128-\255]", "?")
    if #printable > limit then printable = printable:sub(1, limit) .. "…(" .. #s .. " chars)" end
    return printable
end

local function keyName(k)
    local t = typeof(k)
    if t == "string" then return k end
    if t == "number" then return "#" .. tostring(k) end
    return "<" .. t .. ">"
end

---------------------------------------------------------------------------
-- schema dump: bounded, cycle-safe, JSON-safe. Returns plain tables only.
---------------------------------------------------------------------------
local DUMP = {maxDepth = 6, maxEntries = 14, budget = 2500}

local function describe(value, state, depth)
    state = state or {seen = {}, left = DUMP.budget}
    depth = depth or 0
    local t = typeof(value)
    if t == "nil" or t == "boolean" then return {type = t, value = value} end
    if t == "number" then return {type = t, value = safeNumber(value)} end
    if t == "string" then return {type = t, length = #value, value = shortString(value)} end
    if t == "Instance" then
        local ok, full = pcall(function() return value:GetFullName() end)
        return {type = t, class = value.ClassName, path = ok and full or nil}
    end
    if t ~= "table" then return {type = t} end

    if state.seen[value] then return {type = "table", cycle = true} end
    if depth >= DUMP.maxDepth or state.left <= 0 then return {type = "table", truncated = true} end
    state.seen[value] = true
    state.left = state.left - 1

    local out = {type = "table", count = 0, keyTypes = {}, valueTypes = {}, entries = {}}
    local arrayLike, sequence = true, 0
    local iterated = 0
    for k, v in next, value do
        iterated = iterated + 1
        if iterated > 3000 then out.partial = true break end
        out.count = out.count + 1
        local kt, vt = typeof(k), typeof(v)
        out.keyTypes[kt] = (out.keyTypes[kt] or 0) + 1
        out.valueTypes[vt] = (out.valueTypes[vt] or 0) + 1
        if kt == "number" and k == sequence + 1 then sequence = k else arrayLike = false end
        if #out.entries < DUMP.maxEntries then
            local entry = {key = keyName(k)}
            if sensitive(k) then entry.value = {type = vt, redacted = true}
            else entry.value = describe(v, state, depth + 1) end
            table.insert(out.entries, entry)
        end
    end
    out.arrayLike = arrayLike and out.count > 0
    if out.count > #out.entries then out.moreEntries = out.count - #out.entries end

    local okMeta, meta = pcall(getmetatable, value)
    if okMeta and type(meta) == "table" then
        out.hasMetatable = true
        local index = rawget(meta, "__index")
        if type(index) == "table" and index ~= value then
            local methods = {}
            for k, v in next, index do
                if type(k) == "string" and #methods < 40 then
                    table.insert(methods, k .. (type(v) == "function" and "()" or ":" .. typeof(v)))
                end
            end
            table.sort(methods)
            out.metaIndexKeys = methods
        end
    elseif okMeta and meta ~= nil then
        out.hasMetatable = true
        out.metatableLocked = true
    end
    state.seen[value] = nil
    return out
end

-- Human-readable lines for the .txt report and the on-screen log.
local function render(desc, name, indent, lines)
    indent = indent or ""
    local head = indent .. name .. ": " .. tostring(desc.type)
    if desc.redacted then
        lines[#lines + 1] = head .. " <redacted>"
    elseif desc.type == "table" then
        if desc.cycle then lines[#lines + 1] = head .. " (cycle)" return end
        if desc.truncated then lines[#lines + 1] = head .. " (truncated)" return end
        head = head .. " n=" .. tostring(desc.count) .. (desc.arrayLike and " array" or "")
        if desc.partial then head = head .. " (partial)" end
        if desc.hasMetatable then head = head .. " [metatable]" end
        lines[#lines + 1] = head
        if desc.metaIndexKeys then
            lines[#lines + 1] = indent .. "  methods: " .. table.concat(desc.metaIndexKeys, ", ")
        end
        for _, entry in ipairs(desc.entries or {}) do
            render(entry.value, entry.key, indent .. "  ", lines)
        end
        if desc.moreEntries then lines[#lines + 1] = indent .. "  … +" .. desc.moreEntries .. " more" end
    elseif desc.type == "string" then
        lines[#lines + 1] = head .. " (" .. desc.length .. ") " .. desc.value
    elseif desc.type == "Instance" then
        lines[#lines + 1] = head .. " " .. tostring(desc.class) .. " " .. tostring(desc.path)
    elseif desc.value ~= nil then
        lines[#lines + 1] = head .. " = " .. tostring(desc.value)
    else
        lines[#lines + 1] = head
    end
end

local function findHits(root, rootName, itemCatalog, unitCatalog)
    local patterns = {}
    local seen, budget = {}, 60000
    local function record(kind, pattern, example, as)
        local k = kind .. "|" .. pattern
        local row = patterns[k]
        if not row then
            row = {kind = kind, pattern = pattern, as = as, count = 0, examples = {}}
            patterns[k] = row
        end
        row.count = row.count + 1
        if #row.examples < 3 then table.insert(row.examples, example) end
    end
    local function walk(node, here, depth)
        if type(node) ~= "table" or seen[node] or depth > 8 or budget <= 0 then return end
        seen[node] = true
        for k, v in next, node do
            budget = budget - 1
            if budget <= 0 then break end
            -- Path keeps real field names; only numeric indexes and catalog-id keys are generalized.
            local isItemKey = type(k) == "string" and type(itemCatalog[k]) == "table"
            local isUnitKey = type(k) == "string" and type(unitCatalog[k]) == "table"
            local childPath
            if type(k) == "number" then childPath = here .. "[*]"
            elseif isItemKey or isUnitKey then childPath = here .. "[id]"
            elseif type(k) == "string" and k:match("^[%a_][%w_]*$") then childPath = here .. "." .. k
            else childPath = here .. "[" .. HttpService:JSONEncode(tostring(k)) .. "]" end
            if not sensitive(k) then
                if isItemKey then record("item", childPath, k, "key") end
                if isUnitKey then record("unit", childPath, k, "key") end
            end
            if type(v) == "string" and not sensitive(k) then
                if type(itemCatalog[v]) == "table" then record("item", childPath, v, "value") end
                if type(unitCatalog[v]) == "table" then record("unit", childPath, v, "value") end
            elseif type(v) == "table" then
                walk(v, childPath, depth + 1)
            end
        end
    end
    walk(root, rootName, 0)
    local list = {}
    for _, row in pairs(patterns) do table.insert(list, row) end
    table.sort(list, function(a, b)
        if a.count ~= b.count then return a.count > b.count end
        return a.pattern < b.pattern
    end)
    while #list > 30 do table.remove(list) end
    return list, budget <= 0
end


local function loadCatalog(name, lines)
    local obj = child(child(child(game:GetService("ReplicatedStorage"), "src"), "Data"), name)
    local catalog = {}
    if not obj then lines[#lines + 1] = "definition " .. name .. ": NOT FOUND" return catalog end
    local function merge(source) for k, v in next, source do if catalog[k] == nil then catalog[k] = v end end end
    if obj:IsA("ModuleScript") then
        local ok, result = pcall(require, obj)
        lines[#lines + 1] = "definition " .. name .. ": ModuleScript require=" .. tostring(ok) .. " type=" .. typeof(result)
        if ok and type(result) == "table" then merge(result) elseif not ok then lines[#lines + 1] = "  error: " .. tostring(result):sub(1, 160) end
    else
        lines[#lines + 1] = "definition " .. name .. ": " .. obj.ClassName .. " with " .. #obj:GetChildren() .. " child(ren)"
        for _, mod in ipairs(obj:GetChildren()) do
            if mod:IsA("ModuleScript") then
                local ok, result = pcall(require, mod)
                if ok and type(result) == "table" then merge(result) end
            end
        end
    end
    local n = 0
    for _ in next, catalog do n = n + 1 end
    lines[#lines + 1] = "  entries: " .. n
    return catalog
end

local function dumpSession(reason)
    local lines = {"== Seashop session dump " .. os.date("%Y-%m-%d %H:%M:%S") .. " | reason: " .. tostring(reason)
        .. " | place " .. tostring(game.PlaceId)}
    local ok, err = pcall(function()
        local storage = game:GetService("ReplicatedStorage")
        local itemCatalog, unitCatalog = loadCatalog("Items", lines), loadCatalog("Units", lines)
        local remote = child(child(child(storage, "endpoints"), "client_to_server"), "get_player_session")
        if not (remote and remote:IsA("RemoteFunction")) then lines[#lines + 1] = "get_player_session: NOT FOUND" return end
        lines[#lines + 1] = "remote: " .. remote:GetFullName()
        local packed = table.pack(pcall(function() return remote:InvokeServer() end))
        if not packed[1] then lines[#lines + 1] = "InvokeServer error: " .. tostring(packed[2]):sub(1, 200) return end
        lines[#lines + 1] = "returned " .. (packed.n - 1) .. " value(s)"
        for i = 2, packed.n do
            local value = packed[i]
            render(describe(value), "return[" .. (i - 1) .. "]", "  ", lines)
            if type(value) == "table" then
                local found, cut = findHits(value, "return[" .. (i - 1) .. "]", itemCatalog, unitCatalog)
                for _, hit in ipairs(found) do
                    lines[#lines + 1] = string.format("  HIT %s ids as %s x%d  %s  e.g. %s", hit.kind, hit.as, hit.count, hit.pattern, tostring(hit.examples[1]))
                end
                if #found == 0 then lines[#lines + 1] = "  no Item/Unit catalog ids found inside return[" .. (i - 1) .. "]" .. (cut and " (search cut short)" or "") end
            end
        end
    end)
    if not ok then lines[#lines + 1] = "dump failed: " .. tostring(err):sub(1, 200) end
    if type(writefile) == "function" then
        ensureDir()
        pcall(writefile, LOG_DIR .. "/debug_session.txt", table.concat(lines, "\n"))
    end
    logLine("session dump saved (" .. #lines .. " lines) reason=" .. tostring(reason))
    return #lines
end

local env = getgenv and getgenv() or _G
if env.SEASHOP_AA_STOP then env.SEASHOP_AA_STOP() end
local function loadModule(url)
    local r = SendRequest({Url = url, Method = "GET"})
    assert(r and r.StatusCode == 200, "Seashop UI download failed")
    return assert(loadstring(r.Body))()
end
local ok, Fluent = pcall(loadModule, "https://github.com/dawid-scripts/Fluent/releases/latest/download/main.lua")
if not ok then warn("Seashop: Fluent download failed") return end
local Window = Fluent:CreateWindow({
    Title = "Seashop | Anime Adventures", SubTitle = "Tracker",
    TabWidth = 150, Size = UDim2.fromOffset(580, 460),
    Acrylic = false, Theme = "Dark", MinimizeKey = Enum.KeyCode.LeftControl
})
local Tabs = {
    Main = Window:AddTab({Title = "Tracker", Icon = "radio"}),
    Settings = Window:AddTab({Title = "Settings", Icon = "settings"})
}
local running, enabled, busy = true, true, false
local description, draft = "", ""
local sessionBag, inventoryMessage, sessionBattlePass
local sessionDaily = {}
local dailyMessage = Tabs.Main:AddParagraph({Title = "Daily tracker", Content = "Open Quests > Daily and the Daily Challenge panel"})
local function observeDaily(snapshot)
    if not snapshot then return end
    local now = DateTime.now().UnixTimestampMillis
    if snapshot.quests then
        sessionDaily.quests, sessionDaily.resetAt, sessionDaily.questObservedAt = snapshot.quests, snapshot.resetAt, now
    end
    if snapshot.challenge then
        sessionDaily.challenge, sessionDaily.challengeObservedAt = snapshot.challenge, now
    end
    dailyMessage:SetDesc(string.format("Daily quests: %s | Daily Challenge: %s",
        sessionDaily.quests and tostring(#sessionDaily.quests) .. " read" or "waiting",
        sessionDaily.challenge and "read" or "waiting"))
end
local autoDumped = false
local inventoryState, inventoryReason = "pending", "Waiting for first read"
local sessionUnits, sessionTeam
local unitsState, unitsReason = "pending", nil
local status = Tabs.Main:AddParagraph({Title = "Connection", Content = "Tracking is off"})
inventoryMessage = Tabs.Main:AddParagraph({Title = "Inventory", Content = "Waiting for game data"})
local url = BaseUrl:gsub("/+$", "") .. "/api/player?id=" .. tostring(Player.UserId)
-- Keep each result until the matching revision is acknowledged, including across teleports.
local queuePath = LOG_DIR .. "/rounds_" .. tostring(Player.UserId) .. ".json"
local outbox = {}
pcall(function()
    if isfile(queuePath) then outbox = HttpService:JSONDecode(readfile(queuePath)) end
end)
local function persistRounds()
    ensureDir()
    if type(writefile) == "function" then
        local ok = pcall(writefile, queuePath, HttpService:JSONEncode(outbox))
        if not ok then logLine("round queue write failed") end
    end
end
local function parsedResult(payload, catalogs, owned)
    if type(payload) ~= "table" then return end
    local stats = type(payload.stats) == "table" and payload.stats or {}
    local won = payload.victory
    if type(won) ~= "boolean" then won = stats.victory end
    if type(won) ~= "boolean" then return end
    local function integer(v)
        local n = tonumber(v)
        if n and n >= 0 and n <= 1e12 and n == math.floor(n) then return n end
    end
    local rows, byKey = {}, {}
    local function collect(values, kind)
        if type(values) ~= "table" then return end
        for k,v in pairs(values) do
            local id, n
            if type(v) == "table" then
                id = v.unit_id or v.item_id or v.id or v.uuid or k
                n = integer(v.amount or v.count or v.Amount or 1)
            elseif type(k) == "string" and tonumber(v) then
                id, n = k, integer(v)
            elseif type(k) == "number" and type(v) == "string" then
                id, n = v, 1
            end
            if type(id) == "string" and n and n > 0 then
                if kind == "unit" and owned and type(owned[id]) == "table" then id = owned[id].unit_id or id end
                local key = kind .. ":" .. id
                local row = byKey[key]
                if row then row.amount = row.amount + n
                elseif #rows < 50 then
                    local catalog = kind == "unit" and catalogs.units or catalogs.items
                    local rarity, limited = definitionMetadata(catalog, id)
                    row = {id=id, name=displayName(catalog,id), kind=kind, amount=n, rarity=rarity, limited=limited}
                    byKey[key] = row
                    table.insert(rows,row)
                end
            end
        end
    end
    collect(payload.resource_reward, "currency")
    collect(payload.new_items, "item")
    collect(payload.new_units, "unit")
    table.sort(rows,function(a,b) return a.kind .. ":" .. a.id < b.kind .. ":" .. b.id end)
    return {won=won, wave=integer(stats.waves_completed), duration=integer(stats.time_taken),
        gems=integer(payload.gem_reward), gold=integer(payload.gold_reward), items=rows}
end
local resultCatalogs = {}
local stageInfo = {}
task.spawn(function()
    local rs = game:GetService("ReplicatedStorage")
    local loader
    while running do
        if enabled and game.GameId == 3183403065 then
            local module = child(child(rs,"src"),"Loader")
            if not loader and module then
                local ok,value = pcall(require,module)
                if ok and type(value) == "table" then loader = value end
            end
            local level = loader and loader.LevelData
            local info = {}
            if type(level) == "table" then
                info.mapId = type(level.map) == "string" and level.map or nil
                info.name = type(level._location_name) == "string" and level._location_name or nil
                local icons = child(child(child(rs,"packages"),"assets"),"MapIcons")
                local icon = type(level.map) == "string" and child(child(icons,level.map),"main")
                if icon and (icon:IsA("ImageLabel") or icon:IsA("ImageButton")) then
                    info.image = icon.Image:match("^rbxassetid://(%d+)$") or icon.Image:match("[?&]id=(%d+)") or icon.Image:match("^(%d+)$")
                end
            end
            stageInfo = info
        end
        task.wait(2)
    end
end)
task.spawn(function()
    local rs = game:GetService("ReplicatedStorage")
    local gui, guiConn, event, eventConn, current, previous
    local function start()
        return {id=HttpService:GenerateGUID(false), at=DateTime.now().UnixTimestampMillis, revision=0}
    end
    local function store(run,row)
        local signature = HttpService:JSONEncode(row)
        if signature == run.signature then return end
        run.signature,run.revision = signature,run.revision + 1
        row.id,row.at,row.revision = run.id,run.at,run.revision
        outbox[run.id] = row
        persistRounds()
    end
    local function capture()
        if not running or not enabled then return end
        if not gui or not gui.Enabled then
            if current and current.visible then
                previous,current = current,nil
                previous.closed = os.clock()
            end
            return
        end
        current = current or start()
        current.visible = true
        local row = readRound()
        if not row then return end
        current.stage = stageInfo.name or row.stage
        if current.result then
            row = table.clone(current.result)
        else
            row.wave = numberValue(workspace,"_wave_num")
        end
        row.stage = current.stage
        row.mapId = stageInfo.mapId or row.mapId
        row.stageImage = stageInfo.image or row.stageImage
        store(current,row)
    end
    local function finished(payload)
        if not running or not enabled then return end
        local owned = sessionRef and ownedUnits(sessionRef)
        local row = parsedResult(payload,resultCatalogs,owned)
        if not row then return end
        local run = current
        if not run and previous and not previous.result and os.clock()-previous.closed < 4 then run = previous end
        if run and run.result then
            if os.clock()-run.received < 3 then return end
            run = nil
        end
        if not run then current=start(); run=current end
        row.mapId = stageInfo.mapId or row.mapId
        row.stageImage = stageInfo.image
        run.result,run.received = row,os.clock()
        local copy = table.clone(row)
        copy.stage = stageInfo.name or run.stage
        store(run,copy)
    end
    while running do
        local source = child(child(child(rs,"endpoints"),"server_to_client"),"game_finished")
        if source ~= event then
            if eventConn then eventConn:Disconnect() end
            event = source
            if event and event:IsA("RemoteEvent") then eventConn=event.OnClientEvent:Connect(finished) end
        end
        local nextGui = child(child(Player,"PlayerGui"),"ResultsUI")
        if nextGui ~= gui then
            if guiConn then guiConn:Disconnect() end
            gui = nextGui
            if gui and gui:IsA("ScreenGui") then guiConn=gui:GetPropertyChangedSignal("Enabled"):Connect(capture) end
        end
        capture()
        task.wait(0.1)
    end
    if guiConn then guiConn:Disconnect() end
    if eventConn then eventConn:Disconnect() end
end)
task.spawn(function()
    while running do
        local id, row = next(outbox)
        if row then
            local ok, ack = pcall(function()
                local result = SendRequest({Url = url, Method = "POST",
                    Headers = {["Content-Type"] = "application/json", ["X-API-Key"] = TrackerKey},
                    Body = HttpService:JSONEncode({event = "round", userId = Player.UserId,
                        username = Player.Name, round = row})})
                if result.StatusCode == 200 then return HttpService:JSONDecode(result.Body) end
            end)
            if not running then break end
            if ok and ack and ack.acknowledged == id and ack.revision == row.revision then
                if outbox[id] == row then outbox[id] = nil; persistRounds() end
            else
                task.wait(3)
            end
        end
        task.wait(0.25)
    end
end)
local function send()
    if busy or not running then return end
    busy = true
    local success, r = pcall(function()
        local inventory = sessionBag or readInventory()
        -- Tell the website what we really could read: unreadable / not loaded / truly empty are different things.
        local state, reason = inventoryState, inventoryReason
        if inventory then state, reason = (#inventory > 0 and "ok" or "empty"), nil end
        local units = sessionUnits
        local stats = child(Player, "_stats")
        local now = DateTime.now().UnixTimestampMillis
        local daily = {}
        if sessionDaily.questObservedAt and now - sessionDaily.questObservedAt < 86400000
            and (not sessionDaily.resetAt or sessionDaily.resetAt > now) then
            daily.quests, daily.questObservedAt, daily.resetAt = sessionDaily.quests, sessionDaily.questObservedAt, sessionDaily.resetAt
        end
        if sessionDaily.challengeObservedAt and now - sessionDaily.challengeObservedAt < 86400000 then
            daily.challenge, daily.challengeObservedAt = sessionDaily.challenge, sessionDaily.challengeObservedAt
        end
        return SendRequest({
            Url = url, Method = "POST",
            Headers = {["Content-Type"] = "application/json", ["X-API-Key"] = TrackerKey},
            Body = HttpService:JSONEncode({
                userId = Player.UserId, username = Player.Name, displayName = Player.DisplayName,
                gameId = tostring(game.GameId), placeId = tostring(game.PlaceId),
                gems = numberValue(stats, "gem_amount"), gold = numberValue(stats, "gold_amount"),
                wave = numberValue(workspace, "_wave_num"),
                playerLevel = playerLevel(stats), battlePassLevel = sessionBattlePass or false, daily = next(daily) and daily or nil,
                description = description, tracking = enabled, team = sessionTeam or readTeam(), inventory = inventory, units = units,
                readStatus = {inventory = state, units = unitsState, reason = reason or unitsReason}
            })
        })
    end)
    busy = false
    if not running then return end
    local code = success and type(r) == "table" and r.StatusCode
    if code ~= 200 then logLine("sync failed: " .. tostring(code or "request error")) end
    status:SetDesc(code == 200 and (enabled and "Synced at " .. os.date("%H:%M:%S") or "Tracking paused")
        or ("Sync failed: " .. tostring(code or "request error")))
end
local function queueSend()
    task.spawn(function()
        while busy and running do task.wait(0.1) end
        if running then send() end
    end)
end
local toggle = Tabs.Main:AddToggle("AutoTrack", {Title = "Auto Track", Default = enabled})
toggle:OnChanged(function(value)
    enabled = value == true
    queueSend()
end)
Tabs.Main:AddInput("FarmDescription", {
    Title = "Farm description", Default = "", Placeholder = "Farming gems / Summer Hunt",
    Numeric = false, Finished = false,
    Callback = function(value) draft = tostring(value) end
})
local function applyDescription()
    local boundary = utf8.offset(draft, 81)
    description = boundary and draft:sub(1, boundary - 1) or draft
end
Tabs.Main:AddButton({
    Title = "Set status", Description = "Apply the description to your website",
    Callback = function() applyDescription() queueSend() end
})
Tabs.Main:AddButton({
    Title = "Save debug dump", Description = "Writes SeashopTracker/debug_session.txt in your executor workspace",
    Callback = function()
        task.spawn(function()
            local lineCount = dumpSession("manual")
            Fluent:Notify({Title = "Debug", Content = lineCount and ("Saved " .. lineCount .. " lines to SeashopTracker/debug_session.txt") or "Dump failed", Duration = 6})
        end)
    end
})
Tabs.Main:AddButton({Title = "Sync now", Description = "Tracking refreshes your inventory in the background", Callback = queueSend})
local restore = Instance.new("TextButton")
restore.Name = "SeashopRestore"
restore.Size = UDim2.fromOffset(90, 40)
restore.Position = UDim2.new(1, -105, 0, 20)
restore.Text = "Seashop"
restore.TextColor3 = Color3.fromRGB(92, 230, 203)
restore.BackgroundColor3 = Color3.fromRGB(18, 30, 40)
restore.Visible = false
restore.Parent = Fluent.GUI
local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 10)
corner.Parent = restore
local originalMinimize = Window.Minimize
function Window:Minimize()
    originalMinimize(self)
    restore.Visible = Window.Minimized == true
end
restore.Activated:Connect(function() Window:Minimize() end)
env.SEASHOP_AA_STOP = function()
    running = false
    restore:Destroy()
    if not Fluent.Unloaded then Fluent:Destroy() end
end
local loaded = pcall(function()
    local SaveManager = loadModule("https://raw.githubusercontent.com/dawid-scripts/Fluent/master/Addons/SaveManager.lua")
    local InterfaceManager = loadModule("https://raw.githubusercontent.com/dawid-scripts/Fluent/master/Addons/InterfaceManager.lua")
    SaveManager:SetLibrary(Fluent)
    InterfaceManager:SetLibrary(Fluent)
    SaveManager:IgnoreThemeSettings()
    SaveManager:SetIgnoreIndexes({})
    InterfaceManager:SetFolder("SeashopTracker")
    SaveManager:SetFolder("SeashopTracker/AnimeAdventures/" .. tostring(Player.UserId))
    InterfaceManager:BuildInterfaceSection(Tabs.Settings)
    SaveManager:BuildConfigSection(Tabs.Settings)
    SaveManager:LoadAutoloadConfig()
    draft = Fluent.Options.FarmDescription.Value or draft
    applyDescription()
end)
if not loaded then
    Fluent:Notify({Title = "Settings", Content = "Config unavailable. Tracker still works.", Duration = 5})
end
Window:SelectTab(1)
task.spawn(function()
    local nextRead = 0
    local itemCatalog, unitCatalog, traitCatalog, passDefinitions
    local levelOf, levelNote
    local function showInventoryState(value)
        if running and not Fluent.Unloaded then inventoryMessage:SetDesc(value) end
    end
    while running and not Fluent.Unloaded do
        if not enabled then nextRead = 0 end
        if enabled and os.clock() >= nextRead then
            nextRead = os.clock() + 20
            local ok, err = pcall(function()
                local session, why = findSession()
                if not session then error(why or "session not found", 0) end
                local profile = rawget(session, "profile_data")
                observeDaily(readDailyProfile(profile))
                if type(profile) == "table" and type(rawget(profile, "battlepass_data")) == "table" then
                    if not passDefinitions then
                        local definitions = loadCatalog("BattlePass", {})
                        if next(definitions) then passDefinitions = definitions end
                    end
                    sessionBattlePass = passDefinitions and battlePassLevel(profile, passDefinitions)
                else
                    sessionBattlePass = nil
                end
                itemCatalog = itemCatalog or loadCatalog("Items", {})
                unitCatalog = unitCatalog or loadCatalog("Units", {})
                traitCatalog = traitCatalog or loadCatalog("Traits", {})
                resultCatalogs.items, resultCatalogs.units = itemCatalog, unitCatalog
                local items, itemNote = readOwnedItems(session, itemCatalog)
                if not items then error(itemNote, 0) end
                local hudTeam = readTeam()
                if not levelOf then levelOf, levelNote = resolveLevel(session, hudTeam) end
                local units, unitWhy = readOwnedUnits(session, unitCatalog, levelOf, traitCatalog)
                sessionTeam = readEquippedTeam(session, unitCatalog, levelOf, traitCatalog, hudTeam)
                sessionBag = items
                inventoryState, inventoryReason = (#items > 0 and "ok" or "empty"), itemNote
                if units then
                    sessionUnits = units
                    unitsState, unitsReason = (#units > 0 and "ok" or "empty"), nil
                    if not levelOf then unitsReason = levelNote end
                else
                    sessionUnits = nil
                    unitsState, unitsReason = "unavailable", unitWhy
                end
                showInventoryState(string.format("%d item types · %d units%s", #items, units and #units or 0,
                    levelOf and " · levels verified" or (" · levels: " .. tostring(levelNote))))
            end)
            if ok and running and enabled then
                queueSend()
            elseif running and enabled then
                sessionBag, sessionUnits, sessionTeam, sessionBattlePass = nil, nil, nil, nil
                inventoryState, inventoryReason = "unavailable", tostring(err):sub(1, 120)
                unitsState, unitsReason = "unavailable", inventoryReason
                logLine("owned data unavailable: " .. inventoryReason)
                showInventoryState("Unavailable: " .. inventoryReason .. " (watching Items UI)")
            end
        end
        task.wait(1)
    end
end)
task.spawn(function()
    while running and not Fluent.Unloaded do
        if enabled then
            local ok, snapshot = pcall(readDailyGui, child(Player, "PlayerGui"))
            if ok and running and not Fluent.Unloaded then observeDaily(snapshot) end
        end
        task.wait(3)
    end
end)
task.spawn(function()
    local nextSend = 0
    while running and not Fluent.Unloaded do
        if enabled and os.clock() >= nextSend then
            send()
            nextSend = os.clock() + Interval
        end
        task.wait(0.5)
    end
    if running then env.SEASHOP_AA_STOP() end
end)
