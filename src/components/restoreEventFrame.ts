import type { VideoPlayer } from "expo-video";

type SeekPlayer = Pick<VideoPlayer, "currentTime" | "status" | "playing" | "pause">;

// Run after the video surface has drawn its first frame. A ready player may still
// be at the start of the file even though the result already has its event number.
export function restoreEventFrame(player: SeekPlayer, target: number, start: number, end: number, onReady: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  let nextSeek = 0;
  let retryDelay = 250;
  function verify() {
    if (player.status === "error") return;
    if (player.status === "readyToPlay") {
      const time = player.currentTime;
      if (nextSeek !== 0 && !player.playing && time >= start && time < end) {
        onReady();
        return;
      }
      if (Date.now() >= nextSeek) {
        player.pause();
        player.currentTime = target;
        // Give an asynchronous seek time to finish before issuing another.
        nextSeek = Date.now() + retryDelay;
        retryDelay = Math.min(retryDelay * 2, 1000);
      }
    }
    timer = setTimeout(verify, 40);
  }
  verify();
  return () => clearTimeout(timer);
}
