import { Platform } from "react-native";
import { Asset } from "expo-asset";
import type { Video } from "../state/flow";

export async function uploadBody(video: Video, frames?: (number | null)[]): Promise<FormData> {
  if (video.duration > 30) throw new Error("30초 이하의 영상을 선택해주세요.");
  if (video.fileSize !== undefined && video.fileSize > 200_000_000) throw new Error("200MB 이하의 영상을 선택해주세요.");
  let uri: string;
  if (typeof video.source === "number") {
    const asset = await Asset.fromModule(video.source).downloadAsync();
    uri = asset.localUri || asset.uri;
  } else uri = video.source;
  const name = video.fileName || (video.mimeType === "video/quicktime" || /\.mov(?:\?|$)/i.test(uri) ? "swing.mov" : "swing.mp4");
  const type = video.mimeType || (/\.mov$/i.test(name) ? "video/quicktime" : "video/mp4");
  const form = new FormData();
  if (frames) form.append("event_frames", JSON.stringify(frames));
  if (Platform.OS === "web") {
    const file = video.file || await (await fetch(uri)).blob();
    if (file.size > 200_000_000) throw new Error("200MB 이하의 영상을 선택해주세요.");
    form.append("file", file, name);
  } else {
    // React Native's FormData accepts a local URI without reading the full video into JS memory.
    form.append("file", { uri, name, type } as unknown as Blob);
  }
  return form;
}
