"""Capture only the marked artwork square; never save a full desktop screenshot."""
import ctypes
import json
import os
import re
import shutil
import time
from pathlib import Path
from PIL import Image, ImageChops, ImageGrab, ImageDraw

COLORS = [(253, 17, 179), (14, 247, 173), (251, 103, 19), (122, 26, 247)]
CATEGORIES = {"items", "units", "traits"}
VERSION = "3.6.1"


def artwork_bounds(image, screenshot=False):
    """Ignore isolated capture specks without dropping separate icon pieces."""
    rgba = image.convert("RGBA")
    mask = rgba.getchannel("A").point(lambda n: 255 if n > 24 else 0)
    if screenshot:
        rgb = rgba.convert("RGB")
        channels = rgb.split()
        visible = ImageChops.lighter(ImageChops.lighter(channels[0], channels[1]), channels[2])
        mask = ImageChops.multiply(mask, visible.point(lambda n: 255 if n > 12 else 0))
    small = mask.copy()
    small.thumbnail((160, 160), Image.Resampling.NEAREST)
    pixels = bytearray(small.tobytes())
    width, height = small.size
    components = []
    for start in range(len(pixels)):
        if not pixels[start]:
            continue
        pixels[start] = 0
        queue = [start]
        left = right = start % width
        top = bottom = start // width
        size = 0
        while queue:
            point = queue.pop()
            x, y = point % width, point // width
            size += 1
            left, right, top, bottom = min(left, x), max(right, x), min(top, y), max(bottom, y)
            for nx, ny in ((x-1,y), (x+1,y), (x,y-1), (x,y+1)):
                if 0 <= nx < width and 0 <= ny < height:
                    index = ny * width + nx
                    if pixels[index]:
                        pixels[index] = 0
                        queue.append(index)
        components.append((size, left, top, right+1, bottom+1))
    if not components:
        raise ValueError("Artwork has no visible content")
    cutoff = max(3, max(c[0] for c in components) * .015)
    kept = [c for c in components if c[0] >= cutoff]
    sx, sy = rgba.width / width, rgba.height / height
    return (max(0, int(min(c[1] for c in kept) * sx)-2),
            max(0, int(min(c[2] for c in kept) * sy)-2),
            min(rgba.width, int(max(c[3] for c in kept) * sx)+2),
            min(rgba.height, int(max(c[4] for c in kept) * sy)+2))


def prepare_artwork(image, category, record):
    screenshot = record.get("renderMode") in {"world_stage", "viewport"}
    bounds = artwork_bounds(image, screenshot)
    rgba = image.convert("RGBA")
    gamma = 1.0
    if category == "units" or record.get("portrait") is True:
        # Original captures stay intact; a separate display copy frames the upper body.
        if screenshot:
            left, top, right, bottom = bounds
            body_height = bottom - top
            side = min(rgba.width, max(body_height * .78, (right-left) * .78))
            cx = rgba.width / 2
            y = max(0, top - body_height * .04)
            bounds = (max(0, round(cx-side/2)), round(y), min(rgba.width, round(cx+side/2)), min(rgba.height, round(y+side)))
            rgba = rgba.crop(bounds)
            if record.get("renderMode") == "world_stage":
                gamma = .72
                lut = [round(255 * (n/255) ** gamma) for n in range(256)]
                rgba = Image.merge("RGBA", tuple(c.point(lut) for c in rgba.split()[:3]) + (rgba.getchannel("A"),))
        else:
            rgba = rgba.crop(bounds)
        scale = 512 / max(rgba.size)
        rgba = rgba.resize((max(1, round(rgba.width*scale)), max(1, round(rgba.height*scale))), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (512, 512), (0, 0, 0, 255) if screenshot else (0, 0, 0, 0))
        canvas.paste(rgba, ((512-rgba.width)//2, 0), rgba)
    else:
        rgba = rgba.crop(bounds)
        scale = 450 / max(rgba.size)
        rgba = rgba.resize((max(1, round(rgba.width*scale)), max(1, round(rgba.height*scale))), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (512, 512))
        canvas.paste(rgba, ((512-rgba.width)//2, (512-rgba.height)//2))
    return canvas, {"bounds": list(bounds), "gamma": gamma, "displaySize": [512, 512]}


def resolve_capture_folder(path):
    base = Path(path).expanduser().resolve()
    if base.is_file():
        if base.name not in {"capture_request.json", "artwork_manifest.json", "coverage.json"}:
            raise ValueError("Choose an executor workspace folder or an export JSON file")
        base = base.parent
    if not base.is_dir():
        raise ValueError("The selected folder does not exist")
    if base.name.casefold() == "png_checked":
        folder = base
    elif base.name.casefold() == "seashop_targeted_paths":
        folder = base / "PNG_Checked"
    else:
        candidates = [base / "Seashop_Targeted_Paths" / "PNG_Checked",
                      base / "workspace" / "Seashop_Targeted_Paths" / "PNG_Checked",
                      base / "Workspace" / "Seashop_Targeted_Paths" / "PNG_Checked"]
        existing = list(dict.fromkeys(p.resolve() for p in candidates if p.is_dir()))
        if len(existing) > 1:
            raise ValueError("Several capture folders found. Select the intended PNG_Checked folder directly")
        folder = existing[0] if existing else candidates[0]
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def last_completed_token(folder):
    try:
        reply = json.loads((folder / "capture_reply.json").read_text(encoding="utf-8"))
        return reply.get("token") if isinstance(reply, dict) else None
    except (OSError, ValueError):
        return None


def answer_helper_probe(folder, active=True):
    try:
        probe = json.loads((folder / "helper_probe.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if not isinstance(probe, dict) or probe.get("format") != "SeashopHelperProbeV1":
        return None
    nonce, code = probe.get("nonce"), probe.get("code")
    if not isinstance(nonce, str) or not 1 <= len(nonce) <= 160:
        return None
    if not isinstance(code, str) or not re.fullmatch(r"[A-Za-z0-9]{8}", code):
        return None
    reply = {"format": "SeashopHelperReplyV1", "nonce": nonce, "code": code,
             "active": active and probe.get("stopped") is not True, "version": VERSION, "folder": str(folder.resolve())}
    try:
        old = json.loads((folder / "helper_reply.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        old = None
    if old != reply:
        atomic_json(folder / "helper_reply.json", reply)
    return reply


def update_metadata(public, records):
    path = public / "assets" / "game-metadata.js"
    catalog = {"format": "SeashopMetadataV1", "items": {}, "units": {}}
    if path.is_file():
        text = path.read_text(encoding="utf-8")
        catalog = json.loads(text[text.index("{"):].strip().rstrip(";"))
    names = {}
    updates = []
    rarities = {"common", "uncommon", "rare", "epic", "legendary", "mythic", "mythical", "secret", "exclusive"}
    for record in records:
        group, ident = record.get("category"), record.get("id")
        if group not in {"items", "units"} or not isinstance(ident, str) or not ident:
            continue
        name = key(record.get("name", ""))
        names.setdefault((group, name), set()).add(ident)
        raw_rarity = record.get("rarity")
        rarity = raw_rarity.strip().lower() if isinstance(raw_rarity, str) else None
        live = record.get("provenance") == "live_data"
        values = {}
        if rarity in rarities:
            values["rarity"] = rarity
        for field in ["limited", "limitedShiny"]:
            if type(record.get(field)) is bool and (live or rarity in rarities or record[field]):
                values[field] = record[field]
        if values:
            updates.append((group, ident, name, values))
    for (group, name), ids in names.items():
        if len(ids) > 1:
            catalog.setdefault(group, {}).pop(name, None)
    for group, ident, name, values in updates:
        entries = catalog.setdefault(group, {})
        entries["id:" + ident] = {**entries.get("id:" + ident, {}), **values}
        if name and len(names[(group, name)]) == 1:
            entries[name] = {**entries.get(name, {}), **values}
    if updates:
        path.write_text("globalThis.seashopGameMetadata = " + json.dumps(catalog, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
    return len(updates)


def clean_model_item(image):
    rgb = image.convert("RGB")
    backdrop = rgb.getpixel((0, 0))
    diff = ImageChops.difference(rgb, Image.new("RGB", rgb.size, backdrop))
    bands = diff.split()
    distance = ImageChops.lighter(ImageChops.lighter(bands[0], bands[1]), bands[2])
    mask = distance.point([255 if n <= 4 else 0 for n in range(256)])
    for point in [(0, 0), (rgb.width-1, 0), (0, rgb.height-1), (rgb.width-1, rgb.height-1)]:
        if mask.getpixel(point) == 255:
            ImageDraw.floodfill(mask, point, 128, thresh=0)
    alpha = mask.point([0 if n == 128 else 255 for n in range(256)])
    bounds = alpha.getbbox()
    if not bounds:
        raise ValueError("Model render contains only background")
    result = rgb.convert("RGBA")
    result.putalpha(alpha)
    result = result.crop(bounds)
    edge = max(result.size)
    padding = max(8, round(edge * .09))
    canvas = Image.new("RGBA", (edge+padding*2, edge+padding*2))
    canvas.paste(result, ((canvas.width-result.width)//2, (canvas.height-result.height)//2))
    return canvas


def key(value):
    return re.sub(r"[^a-z0-9]", "", str(value).lower())


def atomic_json(path, value):
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")
    os.replace(temp, path)


def locate_art(screen, expected, cached_bounds=None, with_bounds=False):
    rgb = screen.convert("RGB")
    if cached_bounds:
        x0, y0, x1, y1 = cached_bounds
        corners = [(x0-12, y0-12, x0, y0), (x1, y0-12, x1+12, y0),
                   (x0-12, y1, x0, y1+12), (x1, y1, x1+12, y1+12)]
        valid = (x0 >= 12 and y0 >= 12 and x1+12 <= rgb.width and y1+12 <= rgb.height
                 and abs(x1-x0-int(expected)) <= 2 and abs(y1-y0-int(expected)) <= 2)
        for box, color in zip(corners, COLORS):
            if not valid:
                break
            extrema = rgb.crop(box).getextrema()
            valid = all(abs(lo-target) <= 5 and abs(hi-target) <= 5
                        for (lo, hi), target in zip(extrema, color))
        if valid:
            art = rgb.crop(cached_bounds)
            return (art, cached_bounds) if with_bounds else art
    positions = []
    for color in COLORS:
        masks = [band.point([255 if abs(n - target) <= 5 else 0 for n in range(256)])
                 for band, target in zip(rgb.split(), color)]
        mask = ImageChops.multiply(ImageChops.multiply(masks[0], masks[1]), masks[2])
        box = mask.getbbox()
        if not box:
            raise ValueError("Keep the Roblox artwork window fully visible; four corner markers must be unobstructed")
        if 9 <= box[2] - box[0] <= 16 and 9 <= box[3] - box[1] <= 16:
            positions.append([box])
            continue
        # Artwork may contain a marker color too. Find separate solid components.
        region = mask.crop(box)
        points = {(i % region.width + box[0], i // region.width + box[1])
                  for i, value in enumerate(region.getdata()) if value}
        candidates = []
        while points:
            start = points.pop()
            stack, component = [start], [start]
            while stack:
                x, y = stack.pop()
                for p in ((x-1,y),(x+1,y),(x,y-1),(x,y+1)):
                    if p in points:
                        points.remove(p)
                        stack.append(p)
                        component.append(p)
            xs, ys = zip(*component)
            bounds = (min(xs), min(ys), max(xs)+1, max(ys)+1)
            w, h = bounds[2]-bounds[0], bounds[3]-bounds[1]
            if 9 <= w <= 16 and 9 <= h <= 16 and len(component) >= w*h*.85:
                candidates.append(bounds)
        positions.append(candidates)
    match = None
    for tl in positions[0]:
        for tr in positions[1]:
            if abs(tl[1]-tr[1]) > 2 or abs(tr[0]-tl[2]-int(expected)) > 2:
                continue
            for bl in positions[2]:
                if abs(tl[0]-bl[0]) > 2 or abs(bl[1]-tl[3]-int(expected)) > 2:
                    continue
                for br in positions[3]:
                    if abs(tr[2]-br[2]) <= 2 and abs(bl[3]-br[3]) <= 2:
                        match = tl, tr, bl, br
    if match is None:
        raise ValueError("Corner markers do not describe one unobstructed artwork square")
    tl, tr, bl, br = match
    bounds = (tl[2], tl[3], tr[0], bl[1])
    width, height = bounds[2] - bounds[0], bounds[3] - bounds[1]
    if abs(width - height) > 2 or abs(width - int(expected)) > 2 or width < 256:
        raise ValueError(f"Unexpected capture size {width}x{height}; expected {expected}px. Use Windows display scaling 100% or relaunch helper after changing DPI")
    art = rgb.crop(bounds)
    return (art, bounds) if with_bounds else art


def validate_job(job):
    if job.get("format") != "SeashopCaptureJobV2" or job.get("category") not in CATEGORIES:
        raise ValueError("Unsupported capture request")
    if not isinstance(job.get("token"), str) or not job["token"]:
        raise ValueError("Missing job token")
    if not key(job.get("name", "")):
        raise ValueError("Missing artwork name")
    if not 256 <= int(job.get("pixels", 0)) <= 1024:
        raise ValueError("Invalid artwork dimensions")
    if job.get("filename") and not re.fullmatch(r"id_[A-Za-z0-9_-]{1,65}_[0-9a-f]{8}", job["filename"]):
        raise ValueError("Invalid ID filename")


def capture_job(folder, job, screenshot, cached_bounds=None):
    validate_job(job)
    artwork, bounds = locate_art(screenshot, job["pixels"], cached_bounds, with_bounds=True)
    # Refuse blank renders. Low-complexity but valid models still contain several colors.
    if len(artwork.getcolors(4) or []) == 1:
        raise ValueError("Render is blank; image was not saved")
    if job.get("kind") == "model_item":
        artwork = clean_model_item(artwork)
    path = folder / job["category"] / (job.get("filename") or key(job["name"]))
    path = path.with_name(path.name + ".png")
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(".pending.png")
    artwork.save(temp, format="PNG", compress_level=1)
    with Image.open(temp) as check:
        check.verify()
    os.replace(temp, path)
    return {"token": job["token"], "ok": True, "file": "Seashop_Targeted_Paths/PNG_Checked/" + job["category"] + "/" + path.name,
            "width": artwork.width, "height": artwork.height, "captureBounds": bounds}


def apply_to_website(folder, project):
    public = project / "public"
    catalog_path = public / "assets" / "game-images.js"
    if not catalog_path.is_file():
        raise ValueError("Select the project folder containing public/assets/game-images.js")
    manifest = json.loads((folder / "artwork_manifest.json").read_text(encoding="utf-8"))
    if manifest.get("format") not in {"SeashopArtworkV2", "SeashopArtworkV3"}:
        raise ValueError("No current export manifest found")
    text = catalog_path.read_text(encoding="utf-8")
    catalog = json.loads(text[text.index("{"):].strip().rstrip(";"))
    valid = []
    name_ids = {}
    for record in manifest["records"]:
        if record.get("category") in CATEGORIES:
            name_ids.setdefault((record["category"], key(record["name"])), set()).add(str(record.get("id") or record["name"]))
    for record in manifest["records"]:
        if record.get("status") != "saved" or record.get("category") not in CATEGORIES:
            continue
        category, name = record["category"], key(record["name"])
        filename = record.get("filename") or name
        if Path(filename).name != filename or not re.fullmatch(r"[A-Za-z0-9_-]+", filename):
            raise ValueError("Invalid manifest filename")
        source = folder / category / (filename + ".png")
        if not source.is_file():
            # Older Windows exports use Traits instead of traits.
            source = next((p for p in folder.rglob("*.png") if p.relative_to(folder).as_posix().casefold() == f"{category}/{filename}.png".casefold()), source)
        if not source.is_file():
            raise ValueError(f"Missing exported file: {source.name}")
        with Image.open(source) as image:
            image.verify()
        valid.append((record, source, category, name, filename))
    if not valid:
        raise ValueError("No successfully exported PNGs to import")
    update_metadata(public, manifest["records"])
    backup = catalog_path.with_suffix(".js.before-artwork")
    if not backup.exists():
        shutil.copy2(catalog_path, backup)
    aliases = {"senzubean": "spiritbean", "rerollstatall": "statcube", "gems": "gems", "summerpearls": "summerpearls"}
    review_path = project / "tools" / "artwork" / "artwork-review.json"
    review = json.loads(review_path.read_text(encoding="utf-8")) if review_path.is_file() else {}
    for (category, name), ids in name_ids.items():
        if len(ids) > 1:
            catalog.setdefault(category, {}).pop(name, None)
    for record, source, category, name, filename in valid:
        target = public / "assets" / "artwork" / category / (filename + ".png")
        target.parent.mkdir(parents=True, exist_ok=True)
        target = target.with_suffix(".webp")
        with Image.open(source) as image:
            prepared, _ = prepare_artwork(image, category, record)
            prepared.save(target, format="WEBP", lossless=True, method=4)
        path = "artwork/" + category + "/" + target.name
        preferred = review.get("preferredUnits", {}).get(str(record.get("id"))) if category == "units" else None
        if (preferred and record.get("renderVersion") == review.get("renderVersion")
                and preferred.startswith(("wiki/units/", "artwork/units/")) and ".." not in Path(preferred).parts
                and (public / "assets" / preferred).is_file()):
            path = preferred
        entries = catalog.setdefault(category, {})
        if len(name_ids[(category, name)]) == 1:
            entries[name] = path
        if name in aliases and len(name_ids[(category, name)]) == 1:
            entries[aliases[name]] = path
        if record.get("id"):
            entries["id:" + str(record["id"])] = path
        if record.get("assetId"):
            entries[str(record["assetId"])] = path
    catalog_path.write_text("globalThis.seashopGameImages = " + json.dumps(catalog, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
    index = public / "index.html"
    html = index.read_text(encoding="utf-8")
    html = re.sub(r'game-images\.js(?:\?v=[^"\s<>]+)?', "game-images.js?v=" + str(time.time_ns()), html)
    if 'game-metadata.js' not in html:
        html = html.replace('</head>', '<script src="/assets/game-metadata.js" defer></script></head>')
    html = re.sub(r'game-metadata\.js(?:\?v=[^"\s<>]+)?', "game-metadata.js?v=" + str(time.time_ns()), html)
    index.write_text(html, encoding="utf-8")
    (public / "assets" / "artwork-coverage.json").write_text(json.dumps({
        "format": "SeashopCoverageV1", "counts": manifest.get("counts"),
        "complete": manifest.get("complete", False),
        "ambiguousNames": [{"category": c, "nameKey": n, "ids": sorted(ids)} for (c, n), ids in name_ids.items() if len(ids) > 1]
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    return len(valid)


def main():
    if os.name == "nt":
        try:
            ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
        except Exception:
            try:
                ctypes.windll.shcore.SetProcessDpiAwareness(2)
            except Exception:
                pass
    import tkinter as tk
    from tkinter import filedialog, messagebox
    app = tk.Tk()
    app.title("SEASHOP / PNG capture helper v" + VERSION)
    app.geometry("660x390")
    state = {"folder": None, "running": False, "last": None, "pending": None, "attempt": 0,
             "bounds": None, "heartbeat": 0, "link": None}
    selected = tk.StringVar(value="Select the executor workspace folder")
    status = tk.StringVar(value="Select your executor workspace or Seashop_Targeted_Paths / PNG_Checked. You can start the watcher at any time.")
    connection = tk.StringVar(value="Lua link: waiting for a connection code")
    tk.Label(app, text="SEASHOP / Automatic PNG capture", font=("Arial", 14, "bold")).pack(pady=12)
    tk.Label(app, textvariable=selected, wraplength=540).pack(pady=5)
    tk.Label(app, textvariable=connection, wraplength=600, fg="#145c66").pack(pady=5)
    tk.Label(app, textvariable=status, wraplength=540).pack(pady=8)

    def choose():
        path = filedialog.askdirectory(title="Choose executor workspace, Seashop_Targeted_Paths, or PNG_Checked")
        if not path:
            return
        try:
            folder = resolve_capture_folder(path)
        except (OSError, ValueError) as err:
            messagebox.showerror("Cannot select folder", str(err))
            return
        if state["running"]:
            stop()
        state["folder"] = folder
        state["bounds"] = None
        state["last"] = None
        state["pending"] = None
        state["heartbeat"] = 0
        state["link"] = None
        connection.set("Lua link: waiting. Compare the code with the Roblox window.")
        selected.set(str(folder))
        status.set("Folder selected. Start watcher to wait for capture jobs here.")

    def start():
        if not state["folder"]:
            choose()
        if not state["folder"]:
            return
        state["last"] = last_completed_token(state["folder"])
        state["pending"] = None
        state["attempt"] = 0
        state["heartbeat"] = 0
        try:
            atomic_json(state["folder"] / "watcher_ready.json", {"time": int(time.time()), "version": VERSION})
        except OSError as err:
            messagebox.showerror("Cannot write to selected folder", str(err))
            return
        state["running"] = True
        connection.set("Lua link: waiting. If Roblox is waiting too, select its actual executor workspace.")
        status.set("Watching this folder. Waiting for capture jobs; click Save All in Roblox when ready. Keep the artwork square visible.")

    def stop():
        state["running"] = False
        connection.set("Lua link: watcher stopped")
        status.set("Stopped. Click Start watcher to resume.")
        if state["folder"]:
            try:
                atomic_json(state["folder"] / "watcher_ready.json", {"time": 0, "version": VERSION})
                answer_helper_probe(state["folder"], active=False)
            except OSError as err:
                status.set(str(err))

    def import_images():
        if not state["folder"]:
            choose()
        if not state["folder"]:
            return
        path = filedialog.askdirectory(title="Choose website project root (contains public folder)")
        if not path:
            return
        try:
            n = apply_to_website(state["folder"], Path(path))
            messagebox.showinfo("Imported", f"{n} PNGs imported. Upload this project to your existing repository. Keep the same Vercel Root Directory.")
        except Exception as err:
            messagebox.showerror("Import failed", str(err))

    def tick():
        if state["running"]:
            folder = state["folder"]
            try:
                link = answer_helper_probe(folder)
                if link:
                    state["link"] = link["code"]
                    connection.set("Lua link code: " + link["code"] + " / reply sent. Match this with Roblox.")
                if time.monotonic() >= state["heartbeat"]:
                    atomic_json(folder / "watcher_ready.json", {"time": int(time.time()), "version": VERSION})
                    state["heartbeat"] = time.monotonic() + 1
                request_path = folder / "capture_request.json"
                if request_path.is_file():
                    job = json.loads(request_path.read_text(encoding="utf-8"))
                    if not isinstance(job, dict) or not isinstance(job.get("token"), str) or not job["token"]:
                        raise ValueError("Invalid capture request; waiting for a valid job")
                    requested_at = job.get("requestedAt")
                    if job.get("linkNonce") is not None and (not link or not link["active"] or job["linkNonce"] != link["nonce"] or job.get("code") != link["code"]) and job["token"] != state["last"]:
                        atomic_json(folder / "capture_reply.json", {"token": job["token"], "ok": False, "error": "Capture request belongs to an old or different Lua connection; retry Save All"})
                        state["last"] = job["token"]
                    if job.get("linkNonce") is None and isinstance(requested_at, (int, float)) and time.time() - requested_at > 35 and job["token"] != state["last"]:
                        atomic_json(folder / "capture_reply.json", {"token": job["token"], "ok": False, "error": "Capture request expired; retry Save All"})
                        state["last"] = job["token"]
                    if job.get("token") != state["last"]:
                        if state["pending"] != job.get("token"):
                            state["pending"] = job.get("token")
                            state["attempt"] = 0
                        state["attempt"] += 1
                        try:
                            result = capture_job(folder, job, ImageGrab.grab(all_screens=True), state["bounds"])
                            state["bounds"] = result.pop("captureBounds")
                        except Exception as err:
                            status.set(str(err))
                            if state["attempt"] < 25:
                                app.after(400, tick)
                                return
                            result = {"token": job.get("token"), "ok": False, "error": str(err)}
                        atomic_json(folder / "capture_reply.json", result)
                        state["last"] = job.get("token")
                        status.set(("Saved " if result["ok"] else "Failed ") + job.get("name", ""))
            except (OSError, ValueError) as err:
                status.set(str(err))
        app.after(60 if state["running"] else 400, tick)

    tk.Button(app, text="1. Select executor workspace", command=choose).pack(fill="x", padx=25, pady=3)
    tk.Button(app, text="2. Start watcher", command=start).pack(fill="x", padx=25, pady=3)
    tk.Button(app, text="Stop watcher", command=stop).pack(fill="x", padx=25, pady=3)
    tk.Button(app, text="3. Apply saved PNGs to website", command=import_images).pack(fill="x", padx=25, pady=3)
    def close():
        stop()
        app.destroy()
    app.protocol("WM_DELETE_WINDOW", close)
    tick()
    app.mainloop()


if __name__ == "__main__":
    main()
