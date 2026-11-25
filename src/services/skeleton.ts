import type { Skeleton } from "./eventJobs";

// Display body connections only; the nose is a standalone point.
export const skeletonBones = [
  [5, 6], [5, 7], [7, 9], [6, 8], [8, 10],
  [5, 11], [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
] as const;

export function skeletonFrame(skeleton: Skeleton, time: number): number {
  return frameAtTime(skeleton.frame_times, time);
}

export function frameAtTime(times: number[], time: number): number {
  if (!Number.isFinite(time) || time < times[0]) return -1;
  let low = 0;
  let high = times.length;
  // Use source presentation times, including variable-FPS gaps. No interpolation.
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (times[middle] <= time) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

export function frameSeekTime(times: number[], index: number, duration: number, lastFrameSeek?: number): number {
  const start = times[index];
  if (index === times.length - 1 && lastFrameSeek !== undefined) return lastFrameSeek;
  const end = times[index + 1] ?? Math.min(duration, start + (start - (times[index - 1] ?? 0)));
  return (start + end) / 2;
}

export function visibleBones(points: Skeleton["frames"][number]) {
  return skeletonBones.filter(([a, b]) => points[a] !== null && points[b] !== null);
}
