import { videoUrl, type Reel } from "./data";

/**
 * The one `<video>` element every reel plays through.
 *
 * One element, moved from slide to slide, for two reasons:
 *
 * - data: only the reel on screen is ever downloading. Pointing the element
 *   at the next file ends the previous download;
 * - sound: a phone lets a video play with sound only from inside a tap. The
 *   tile's click handler calls `startReel`, which plays this element there
 *   and then; an element started that way may go on to play the next reels
 *   without another tap.
 *
 * It lives in this small module rather than with the viewer, because the
 * viewer's code loads on demand and `startReel` has to run inside the tap,
 * not after a download.
 */
let shared: HTMLVideoElement | null = null;
/** The visitor's choice for this visit. */
let soundOff = false;

export function sharedVideo(): HTMLVideoElement {
  if (!shared) {
    const el = document.createElement("video");
    el.playsInline = true;
    el.setAttribute("playsinline", "");
    el.loop = true;
    el.preload = "auto";
    el.controls = false;
    shared = el;
  }
  return shared;
}

/** The reel the element is pointed at, if any. */
export function loadedSlug(): string | undefined {
  return shared?.dataset.slug;
}

export function isSoundOff(): boolean {
  return soundOff;
}

export function setSoundOff(off: boolean): void {
  soundOff = off;
  if (shared) shared.muted = off;
}

export function loadReel(el: HTMLVideoElement, reel: Reel): void {
  if (el.dataset.slug === reel.slug) return;
  el.pause();
  el.dataset.slug = reel.slug;
  // `data-on` marks "a frame of this reel is on screen" for the stylesheet.
  el.removeAttribute("data-on");
  el.src = videoUrl(reel);
}

/** Stops the element and whatever it was still downloading. */
export function releaseVideo(): void {
  const el = shared;
  if (!el) return;
  el.pause();
  delete el.dataset.slug;
  el.removeAttribute("data-on");
  el.removeAttribute("src");
  el.load();
  el.remove();
}

/**
 * Plays with sound when the browser allows it and muted when it does not
 * (a reel opened from a shared link has no tap behind it). False when it
 * could not start at all.
 */
export async function playVideo(el: HTMLVideoElement): Promise<boolean> {
  el.muted = soundOff;
  try {
    await el.play();
    return true;
  } catch (first) {
    // A newer load replaced this one: not a failure.
    if ((first as DOMException)?.name === "AbortError") return true;
    if (el.muted) return false;
    el.muted = true;
    try {
      await el.play();
      return true;
    } catch (second) {
      return (second as DOMException)?.name === "AbortError";
    }
  }
}

/** Call from the tap that opens the viewer: this is what earns sound on phones. */
export function startReel(reel: Reel): void {
  const el = sharedVideo();
  loadReel(el, reel);
  void playVideo(el);
}
