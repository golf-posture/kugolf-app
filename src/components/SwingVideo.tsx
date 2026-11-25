import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, StyleSheet, View } from "react-native";
import { useEvent } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { eventLabels, eventTime, type FrameEdit, type Video } from "../state/flow";
import { colors, Txt, ui } from "./ui";
import { SkeletonIcon, SkeletonOverlay } from "./SkeletonOverlay";
import { FrameRuler } from "./FrameRuler";
import { frameAtTime, frameSeekTime } from "../services/skeleton";
import { restoreEventFrame } from "./restoreEventFrame";
type Props = {
  video: Video;
  mode: "preview" | "full" | "still";
  event?: number;
  stillAspectRatio?: number;
  onError: () => void;
  onReady?: (duration: number) => void;
  playbackRate?: 1 | 0.5;
  onPlaybackRateChange?: (rate: 1 | 0.5) => void;
  showSkeleton?: boolean;
  onSkeletonChange?: (show: boolean) => void;
  edit?: FrameEdit;
  onEvent?: (index: number) => void;
  onFrame?: (frame: number) => void;
  changed?: number[];
};
const stamp = (time: number) =>
  `${Math.floor(time / 60)
    .toString()
    .padStart(2, "0")}:${(time % 60).toFixed(2).padStart(5, "0")}`;
export function SwingVideo({
  video, mode, event, stillAspectRatio, onError, onReady, playbackRate = 1, onPlaybackRateChange,
  showSkeleton = false, onSkeletonChange, edit, onEvent, onFrame, changed = [],
}: Props) {
  const player = useVideoPlayer(video.source, (p) => {
    p.muted = true;
    p.loop = false;
    p.timeUpdateEventInterval = 0.1;
  });
  const { status } = useEvent(player, "statusChange", {
    status: player.status,
  });
  const { isPlaying } = useEvent(player, "playingChange", {
    isPlaying: player.playing,
  });
  const { currentTime } = useEvent(player, "timeUpdate", {
    currentTime: 0,
    currentLiveTimestamp: null,
    currentOffsetFromLive: null,
    bufferedPosition: 0,
  });
  const [selected, setSelected] = useState<number | null>(event ?? null);
  const [duration, setDuration] = useState(video.duration);
  const initialized = useRef(false);
  const pendingEvent = useRef<number | null>(event ?? null);
  const times = video.frameTimes;
  const editing = !!edit;
  const editIndex = edit?.selected;
  const editFrame = edit ? edit.frames[edit.selected] : undefined;
  const entryFrame = editing ? editFrame ?? 0 : event === undefined ? null : video.events?.[event]?.frame_index ?? null;
  const cursor = useRef<number | null>(entryFrame);
  const syncedEdit = useRef<{ event: number | undefined; frame: number | null | undefined } | null>(null);
  const [pausedFrame, setPausedFrame] = useState<number | null>(entryFrame);
  const [restoreEvent, setRestoreEvent] = useState<number | null>(
    mode !== "preview" && !editing && entryFrame !== null ? event ?? null : null,
  );
  const [surfaceReady, setSurfaceReady] = useState(false);
  const cancelRestore = useRef<(() => void) | undefined>(undefined);
  const takeControl = () => {
    cancelRestore.current?.();
    setRestoreEvent(null);
  };
  const seekFrame = (index: number) => {
    if (!times) return;
    player.pause();
    cursor.current = index;
    setPausedFrame(index);
    player.currentTime = frameSeekTime(times, index, video.duration, video.lastFrameSeek);
  };
  const callbacks = useRef({ onError, onReady });
  callbacks.current = { onError, onReady };
  useEffect(() => {
    player.timeUpdateEventInterval = mode === "full" && showSkeleton && video.skeleton ? 1 / 30 : 0.1;
  }, [player, mode, showSkeleton, video.skeleton]);
  useEffect(() => {
    if (mode !== "full" || player.playbackRate === playbackRate) return;
    const wasPlaying = player.playing;
    player.playbackRate = playbackRate;
    // On iOS, setting the rate can resume playback. Preserve a paused frame.
    if (!wasPlaying) player.pause();
  }, [player, playbackRate, mode]);
  useEffect(() => {
    if (status === "error") {
      callbacks.current.onError();
      return;
    }
    if (player.status !== "readyToPlay" || initialized.current) return;
    initialized.current = true;
    const length = player.duration || video.duration;
    setDuration(length);
    callbacks.current.onReady?.(length);
    if (editing) player.pause();
    else if (pendingEvent.current !== null) {
      player.pause();
      const target = eventTime(pendingEvent.current, length, video.events);
      if (target !== null) player.currentTime = target;
    } else if (mode === "full") player.play();
  }, [status, surfaceReady, player, mode, video.duration, video.events, editing]);
  useEffect(() => {
    if (restoreEvent === null || !surfaceReady) return;
    const point = video.events?.[restoreEvent];
    if (point?.frame_index == null || point.time_seconds == null) return;
    const frame = point.frame_index;
    const target = point.time_seconds;
    const start = times?.[frame] ?? target - 0.001;
    const end = times ? times[frame + 1] ?? video.duration : target + 0.001;
    const cancel = restoreEventFrame(player, target, start, end, () => setRestoreEvent(null));
    cancelRestore.current = cancel;
    return () => { cancel(); cancelRestore.current = undefined; };
  }, [player, restoreEvent, surfaceReady, times, video.duration, video.events]);
  useEffect(() => {
    if (!editing || !times || status !== "readyToPlay") return;
    // Buffering and seeking may report ready again while previewing the same draft.
    if (syncedEdit.current && syncedEdit.current.event === editIndex && syncedEdit.current.frame === editFrame) return;
    syncedEdit.current = { event: editIndex, frame: editFrame };
    const index = editFrame ?? 0;
    player.pause();
    cursor.current = index;
    setPausedFrame(index);
    player.currentTime = frameSeekTime(times, index, video.duration, video.lastFrameSeek);
  }, [editing, editIndex, editFrame, times, status, player, video.duration, video.lastFrameSeek]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") player.pause();
    });
    return () => sub.remove();
  }, [player]);
  const selectEvent = (index: number) => {
    if (edit) {
      onEvent?.(index);
      seekFrame(edit.frames[index] ?? 0);
      return;
    }
    const target = eventTime(index, duration, video.events);
    if (target === null) return;
    takeControl();
    pendingEvent.current = index;
    setSelected(index);
    cursor.current = video.events?.[index]?.frame_index ?? null;
    setPausedFrame(cursor.current);
    onEvent?.(index);
    player.pause();
    if (initialized.current) player.currentTime = target;
  };
  const toggle = () => {
    if (mode === "still" || !initialized.current) return;
    takeControl();
    if (player.playing) player.pause();
    else {
      if ((times && cursor.current === times.length - 1) || player.currentTime >= duration - 0.03) player.currentTime = 0;
      pendingEvent.current = null;
      cursor.current = null;
      setPausedFrame(null);
      setSelected(null);
      player.play();
    }
  };
  const shownTime = pausedFrame !== null && times
    ? frameSeekTime(times, pausedFrame, video.duration, video.lastFrameSeek)
    : selected !== null && !isPlaying
      ? eventTime(selected, duration, video.events) ?? currentTime
      : currentTime;
  const activeEvent = edit?.selected ?? selected;
  const frame = times ? (pausedFrame ?? Math.max(0, frameAtTime(times, shownTime))) : 0;
  const move = (steps: number) => {
    if (!times || !initialized.current) return;
    takeControl();
    const base = cursor.current ?? Math.max(0, frameAtTime(times, player.currentTime));
    const target = Math.max(0, Math.min(times.length - 1, base + steps));
    seekFrame(target);
    pendingEvent.current = null;
    setSelected(null);
    if (editing) onFrame?.(target);
  };
  return (
    <View style={{ gap: editing ? 7 : 12 }}>
      {mode === "full" && (
        <View style={styles.row}>
          <Txt bold style={{ fontSize: 18 }}>
            {activeEvent === null ? "스윙 전체" : eventLabels[activeEvent]}
          </Txt>
          <Txt style={ui.muted}>
            {editing && changed.length ? `변경 ${changed.length}개` : activeEvent === null
              ? "FULL SWING"
              : `${String(activeEvent + 1).padStart(2, "0")} / 08`}
          </Txt>
        </View>
      )}
      {editing && <Txt style={[ui.muted, { fontSize: 12 }]}>이벤트를 고르고 한 프레임씩 맞춰주세요.</Txt>}
      <View style={[styles.video, mode === "preview" && { aspectRatio: 342 / 365 }, stillAspectRatio !== undefined && { aspectRatio: stillAspectRatio }]}>
        <Pressable
          testID="swing-video"
          accessibilityRole={mode === "still" ? "image" : "button"}
          accessibilityLabel={
            mode === "still"
              ? "선택한 자세 영상"
              : isPlaying
                ? "영상 일시 정지"
                : "영상 이어 재생"
          }
          onPress={toggle}
          disabled={mode === "still"}
          style={StyleSheet.absoluteFill}
        >
          {/* Native View excludes the SVG subtree from iOS hit testing. */}
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <VideoView
              testID="video-player"
              style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]}
              player={player}
              onFirstFrameRender={() => setSurfaceReady(true)}
              nativeControls={false}
              allowsVideoFrameAnalysis={false}
              contentFit={stillAspectRatio ? "cover" : "contain"}
              playsInline
              allowsPictureInPicture={false}
              fullscreenOptions={{ enable: false }}
            />
            {mode === "full" && showSkeleton && video.skeleton && (
              <SkeletonOverlay skeleton={video.skeleton} time={shownTime} />
            )}
            {restoreEvent !== null && (
              <View accessibilityLabel="선택한 프레임을 불러오는 중" style={styles.frameLoading}>
                <ActivityIndicator color="white" />
              </View>
            )}
          </View>
        </Pressable>
        {mode === "full" && onSkeletonChange && (
          <Pressable
            accessibilityRole="switch"
            aria-checked={showSkeleton}
            accessibilityLabel={video.skeleton ? "스켈레톤 표시" : "스켈레톤 정보 없음"}
            accessibilityState={{ checked: showSkeleton, disabled: !video.skeleton }}
            accessibilityHint="재생 중에도 골퍼의 관절과 연결선을 표시해요."
            disabled={!video.skeleton}
            onPress={() => onSkeletonChange(!showSkeleton)}
            hitSlop={6}
            style={[styles.skeleton, !video.skeleton && { opacity: 0.4 },
              showSkeleton && { borderColor: "white" }]}
          >
            <SkeletonIcon />
          </Pressable>
        )}
        {mode === "full" && onPlaybackRateChange && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`재생 속도 ${playbackRate}배속`}
            accessibilityHint={`누르면 ${playbackRate === 1 ? 0.5 : 1}배속으로 변경해요.`}
            onPress={() => onPlaybackRateChange(playbackRate === 1 ? 0.5 : 1)}
            hitSlop={8}
            style={styles.speed}
          >
            <Txt bold style={{ color: "#FFFFFF", fontSize: 14, lineHeight: 20 }}>{playbackRate}×</Txt>
          </Pressable>
        )}
      </View>
      {mode !== "still" && (
        <>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel="영상 재생 위치"
            accessibilityValue={{
              min: 0,
              max: 100,
              // Fabric requires integer values; keep the player's time in seconds.
              now:
                duration > 0
                  ? Math.round(Math.min(1, Math.max(0, shownTime / duration)) * 100)
                  : 0,
            }}
            style={styles.track}
          >
            <View
              style={[
                styles.fill,
                {
                  width: `${Math.min(100, duration ? (shownTime / duration) * 100 : 0)}%`,
                },
              ]}
            >
              <View style={styles.dot} />
            </View>
          </View>
          <View style={styles.row}>
            <Txt style={styles.time}>{stamp(shownTime)}</Txt>
            <Txt style={styles.time}>{stamp(duration)}</Txt>
          </View>
          {(mode !== "full" || !times) && <Txt style={[ui.muted, { fontSize: 11 }]}>
            {status === "loading" || status === "idle"
              ? "영상을 불러오고 있어요."
              : isPlaying
                ? "영상을 누르면 일시 정지해요."
                : "영상을 누르면 이 위치부터 재생해요."}
          </Txt>}
        </>
      )}
      {mode === "full" && times && <FrameRuler frame={frame} total={times.length} onMove={move} />}
      {mode === "full" && (
        <View style={styles.events}>
          {eventLabels.map((label, index) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={`${label} 프레임`}
              accessibilityState={{
                selected: activeEvent === index && (editing || !isPlaying),
                disabled: !editing && eventTime(index, duration, video.events) === null,
              }}
              disabled={!editing && eventTime(index, duration, video.events) === null}
              onPress={() => selectEvent(index)}
              style={[
                styles.event,
                !editing && eventTime(index, duration, video.events) === null && { opacity: 0.4 },
                activeEvent === index && (editing || !isPlaying) && styles.active,
              ]}
            >
              <Txt
                bold={activeEvent === index && (editing || !isPlaying)}
                style={{
                  fontSize: 12,
                  color:
                    activeEvent === index && (editing || !isPlaying)
                      ? colors.green
                      : colors.ink,
                }}
              >
                {label}
              </Txt>
              {changed.includes(index) && <View style={styles.changed} />}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  frameLoading: { ...StyleSheet.absoluteFillObject, backgroundColor: "#10251B", alignItems: "center", justifyContent: "center" },
  skeleton: {
    position: "absolute",
    left: 12,
    top: 12,
    width: 36,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "transparent",
    borderRadius: 8,
    backgroundColor: "rgba(16, 37, 27, 0.35)",
  },
  speed: {
    position: "absolute",
    right: 12,
    bottom: 12,
    minWidth: 48,
    minHeight: 28,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: "rgba(16, 37, 27, 0.35)",
  },
  video: {
    width: "100%",
    aspectRatio: 1024 / 720,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#10251B",
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  track: {
    height: 3,
    backgroundColor: colors.line,
    borderRadius: 2,
    marginTop: 6,
  },
  fill: { height: 3, backgroundColor: colors.green, borderRadius: 2 },
  dot: {
    position: "absolute",
    right: -3,
    top: -2,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.green,
  },
  time: { fontSize: 10, lineHeight: 15, color: colors.muted },
  events: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 4 },
  event: {
    flexBasis: "23%",
    flexGrow: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
  },
  active: { backgroundColor: colors.soft, borderColor: colors.green },
  changed: { position: "absolute", top: 5, right: 5, width: 5, height: 5, borderRadius: 3, backgroundColor: colors.green },
});
