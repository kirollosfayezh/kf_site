/**
 * Builds the media for the /reels page from the finished social reels.
 *
 *   node build/make-reels.mjs            encode what is missing, rewrite the manifest
 *   node build/make-reels.mjs --force    re-encode everything
 *   node build/make-reels.mjs R1 E3      only these ids (the manifest still lists all)
 *
 * For each entry of build/reels/sources.json it writes, into public/reel-media/:
 *
 *   <slug>.mp4        720×1280 H.264 + AAC, about 2 MB for a 40 s reel. The
 *                     upload copies are 1080p at 5–8 MB; a phone screen does
 *                     not show the difference and the visitor pays for the bytes.
 *   <slug>-360.webp   the grid thumbnail (a phone shows three across)
 *   <slug>-720.webp   the poster the player shows until the video starts
 *
 * and src/pages/reels/manifest.json, which is all the page reads. Nothing on
 * the page loads a video until the visitor asks for it: the grid is thumbnails.
 *
 * The thumbnails ship with the site and are committed. The videos do not:
 * the live site plays them from Cloudflare R2 (media.kftechsolutions.dev/reels),
 * where traffic is free, and the .mp4 files here are git-ignored (the dev
 * server plays them). Each video is also copied to build/reels/upload/ as
 * <slug>-<hash>.mp4, the name it has in the bucket: the bucket's files are
 * cached for a year, so a re-edited reel must get a new name, and the hash of
 * its bytes gives it one. After this script, send them up from kf_backend:
 *
 *   npm run r2-upload -- ../kf_site/build/reels/upload --prefix reels           # dry run
 *   npm run r2-upload -- ../kf_site/build/reels/upload --prefix reels --apply
 *
 * (files already in the bucket are skipped), then deploy the site.
 *
 * The sources live outside this repo (../social), so this runs on the machine
 * that made the reels.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const social = resolve(root, "..", "social");
const outDir = join(root, "public", "reel-media");
const uploadDir = join(here, "reels", "upload");
const manifestFile = join(root, "src", "pages", "reels", "manifest.json");

const args = process.argv.slice(2);
const force = args.includes("--force");
const only = new Set(args.filter((a) => !a.startsWith("--")));

const sources = JSON.parse(readFileSync(join(here, "reels", "sources.json"), "utf8"));
mkdirSync(outDir, { recursive: true });
mkdirSync(uploadDir, { recursive: true });

const ff = (list) => execFileSync("ffmpeg", ["-v", "error", "-y", ...list], { stdio: ["ignore", "pipe", "inherit"] });
const probe = (file) =>
  Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());

const hex = (n) => Math.round(n).toString(16).padStart(2, "0");

const items = [];
for (const s of sources) {
  const src = join(social, s.src);
  const mp4 = join(outDir, `${s.slug}.mp4`);
  const small = join(outDir, `${s.slug}-360.webp`);
  const large = join(outDir, `${s.slug}-720.webp`);
  const wanted = only.size === 0 || only.has(s.id);

  if (wanted && (force || !existsSync(mp4))) {
    if (!existsSync(src)) throw new Error(`${s.id}: source video not found: ${src}`);
    process.stdout.write(`${s.id} ${s.slug}: video… `);
    ff([
      "-i", src,
      "-vf", "scale=720:1280:flags=lanczos",
      "-c:v", "libx264", "-preset", "slow", "-crf", "28", "-profile:v", "high", "-level", "4.0",
      "-pix_fmt", "yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
      // A keyframe every 2 s: seeking on the progress line lands close.
      "-g", "60", "-keyint_min", "30",
      "-c:a", "aac", "-b:a", "80k", "-ac", "2", "-ar", "44100",
      // The index first, so playback starts before the file has finished arriving.
      "-movflags", "+faststart",
      mp4,
    ]);
    console.log(`${(statSync(mp4).size / 1048576).toFixed(2)} MB`);
  }

  if (wanted && (force || !existsSync(small) || !existsSync(large))) {
    // The poster comes from the 1080p source, not the re-encode.
    const frame = join(outDir, `.${s.slug}.png`);
    ff(["-ss", String(s.posterAt), "-i", src, "-frames:v", "1", frame]);
    await sharp(frame).resize(360, 640, { fit: "cover" }).webp({ quality: 70, effort: 6 }).toFile(small);
    await sharp(frame).resize(720, 1280, { fit: "cover" }).webp({ quality: 72, effort: 6 }).toFile(large);
    rmSync(frame);
  }

  if (!existsSync(mp4) || !existsSync(small)) {
    console.warn(`${s.id}: no media yet, left out of the manifest`);
    continue;
  }

  // The tile's colour while its thumbnail loads: the picture's average.
  const { dominant } = await sharp(small).stats();
  const { data } = await sharp(small).resize(1, 1).raw().toBuffer({ resolveWithObject: true });
  void dominant;

  const item = {
    id: s.id,
    slug: s.slug,
    lang: s.lang,
    kind: s.kind,
    title: s.title,
    desc: s.desc,
    publishAt: s.publishAt,
    duration: Math.round(probe(mp4)),
    bytes: statSync(mp4).size,
    // The video's name in the bucket: new bytes, new name.
    file: `${s.slug}-${createHash("sha256").update(readFileSync(mp4)).digest("hex").slice(0, 10)}.mp4`,
    bg: `#${hex(data[0])}${hex(data[1])}${hex(data[2])}`,
  };
  if (s.until) item.until = s.until;
  if (s.demo) item.demo = s.demo;
  items.push(item);
  if (!existsSync(join(uploadDir, item.file))) copyFileSync(mp4, join(uploadDir, item.file));
}

// Copies of videos that have since been re-edited or removed: not for upload.
const current = new Set(items.map((i) => i.file));
for (const name of readdirSync(uploadDir)) if (name.endsWith(".mp4") && !current.has(name)) rmSync(join(uploadDir, name));

// Newest first, the order a feed reads in.
items.sort((a, b) => (a.publishAt < b.publishAt ? 1 : -1));

/**
 * `builtAt` is the moment the page's first render is pinned to: the prerender
 * and the browser's first pass both show exactly the reels due by then, so
 * they agree; after that the page shows whatever has become due since.
 * Kept when the list has not changed, so a no-op run is a no-op diff.
 */
let builtAt = new Date().toISOString();
if (existsSync(manifestFile)) {
  const old = JSON.parse(readFileSync(manifestFile, "utf8"));
  if (JSON.stringify(old.items) === JSON.stringify(items)) builtAt = old.builtAt;
}
mkdirSync(dirname(manifestFile), { recursive: true });
writeFileSync(manifestFile, JSON.stringify({ builtAt, items }, null, 1) + "\n");

const total = items.reduce((n, i) => n + i.bytes, 0);
console.log(`\n${items.length} reels, ${(total / 1048576).toFixed(1)} MB of video, manifest written.`);
console.log("Videos for the bucket are in build/reels/upload/ (see the top of this file for the upload command).");
