/**
 * The reels' code, fetched ahead of the tap that needs it: as a pointer or a
 * finger arrives on a tile, not after the click.
 */
export const loadViewer = () => import("./ReelViewer");
export const loadReelsPage = () => import("../Reels");

export function warmReels(): void {
  void loadViewer();
  void loadReelsPage();
}
