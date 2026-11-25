import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { changedEvents, eventLabels, type Action, type FrameEdit, type State, type Video } from "../state/flow";
import { frameSeekTime } from "../services/skeleton";
import { Button, colors, Screen, Sheet, Txt, ui } from "../components/ui";
import { SwingVideo } from "../components/SwingVideo";

const label = (index: number | null) => index === null ? "미검출" : String(index + 1);

export function FrameEditScreen({ state, edit, video, dispatch, player, onError }: {
  state: State; edit: FrameEdit; video: Video; dispatch: React.Dispatch<Action>;
  player: Pick<React.ComponentProps<typeof SwingVideo>, "playbackRate" | "onPlaybackRateChange" | "showSkeleton" | "onSkeletonChange">;
  onError: () => void;
}) {
  const result = state.result!;
  const changed = changedEvents(result.events, edit.frames);
  const original = state.automatic[edit.selected];
  const current = edit.frames[edit.selected];
  const back = () => dispatch({ type: "back" });
  const oldToNew = (id: number) => `${label(result.events[id].frame_index)} → ${label(edit.frames[id])}`;
  const summary = <View style={s.card}>{changed.map(e =>
    <View key={e.id} style={s.row}><Txt bold style={s.green}>{eventLabels[e.id]}</Txt>
      <Txt bold>{oldToNew(e.id)} 프레임</Txt></View>)}</View>;

  if (edit.step === "edit") return <Screen title="이벤트 프레임 조정" onBack={back} style={s.content}
    action={<Pressable accessibilityRole="button" accessibilityLabel="전체 초기화"
      onPress={() => dispatch({ type: "resetAll" })} style={s.textButton}><Txt style={s.green}>전체 초기화</Txt></Pressable>}>
    <SwingVideo mode="full" video={video} edit={edit} onEvent={event => dispatch({ type: "event", event })}
      onFrame={frame => dispatch({ type: "frame", frame })} changed={changed.map(e => e.id)} {...player} onError={onError} />
    <Txt bold={current !== original} style={[s.center, current !== original && s.green]}>
      {current === original ? (current === null ? "자동 검출된 프레임이 없어요." : "자동 검출과 같은 프레임이에요.") :
        `자동 검출 ${label(original)} → ${label(current)}${original !== null && current !== null ?
          ` (${current > original ? "+" : ""}${current - original} 프레임)` : ""}`}
    </Txt>
    <View style={s.actions}>
      <Button label="선택한 이벤트 초기화" secondary disabled={current === original} onPress={() => dispatch({ type: "resetEvent" })} />
      <Button label={changed.length ? `변경 ${changed.length}개 확인` : "프레임을 조정해주세요"} disabled={!changed.length} onPress={() => dispatch({ type: "review" })} />
    </View>
    <Sheet visible={state.confirmDiscard} title="프레임 조정을 취소할까요?" onClose={() => dispatch({ type: "keepEditing" })}>
      <Button label="계속 수정" onPress={() => dispatch({ type: "keepEditing" })} />
      <Button label="변경 사항 버리기" secondary onPress={() => dispatch({ type: "discard" })} />
    </Sheet>
  </Screen>;
  if (edit.step === "review") return <Screen title="변경 내용 확인" onBack={back} style={s.content}>
    <Txt bold style={ui.heading}>{changed.length}개 이벤트를 조정했어요.</Txt>
    {summary}
    <View style={s.table}>
      <View style={s.row}><Txt style={s.cell}>이벤트</Txt><Txt style={s.value}>자동 검출</Txt><Txt style={s.value}>적용할 프레임</Txt></View>
      {result.events.map(({ id, frame_index }) => <View key={id} style={[s.row, s.tableRow]}>
        <Txt bold={frame_index !== edit.frames[id]} style={s.cell}>{eventLabels[id]}</Txt>
        <Txt style={s.value}>{label(state.automatic[id])}</Txt>
        <Txt bold={frame_index !== edit.frames[id]} style={[s.value, frame_index !== edit.frames[id] && s.green]}>{label(edit.frames[id])}</Txt>
      </View>)}
    </View>
    <Button label="이 프레임으로 재계산" onPress={() => dispatch({ type: "recalculate" })} />
  </Screen>;
  if (edit.step === "failure") return <Screen title="프레임 재계산" onBack={back} style={s.content}>
    <Txt bold style={ui.heading}>재계산을 완료하지 못했어요.</Txt>
    <Txt style={ui.muted}>{state.analysisError}</Txt>
    {summary}
    <View style={s.actions}>
      <Button label="다시 계산" onPress={() => dispatch({ type: "recalculate" })} />
      <Button secondary label="프레임 조정으로 돌아가기" onPress={back} />
      <Button secondary label="이전 결과 보기" onPress={() => dispatch({ type: "previousResult" })} />
    </View>
  </Screen>;
  const steps = ["영상 다시 전송", "수정한 장면 준비", "자세 피드백 재계산"];
  const active = ["feedback", "finalizing"].includes(state.stage) ? 2 :
    ["queued", "preparing", "preparing_frames"].includes(state.stage) ? 1 : 0;
  const previewEvent = changed.find(e => edit.frames[e.id] !== null)?.id ?? edit.selected;
  const previewFrame = edit.frames[previewEvent];
  const preview = { ...video, events: result.events.map(e => e.id === previewEvent && previewFrame !== null ?
    { ...e, frame_index: previewFrame, time_seconds: frameSeekTime(video.frameTimes!, previewFrame, video.duration, video.lastFrameSeek) } : e) };
  return <Screen title="프레임 재계산 중" onBack={back} style={s.content}>
    <Txt bold style={ui.heading}>수정한 프레임으로{"\n"}스윙을 다시 살펴보고 있어요.</Txt>
    <SwingVideo mode="still" video={preview} event={previewEvent} onError={onError} />
    <View style={s.row}><Txt bold>{state.cancelling ? "재계산 중단 중" : steps[active]}</Txt>
      {state.progress === null ? <ActivityIndicator color={colors.green} /> : <Txt bold style={s.green}>{Math.round(state.progress * 100)}%</Txt>}</View>
    {state.progress !== null && <View style={s.track}><View style={[s.fill, { width: `${state.progress * 100}%` }]} /></View>}
    {state.analysisError && <Txt style={ui.muted}>{state.analysisError}</Txt>}
    <View>{steps.map((step, i) => <View key={step} style={[s.row, s.tableRow]}>
      <Txt>{i + 1}　{step}</Txt><Txt style={i <= active ? s.green : ui.muted}>{i < active ? "완료" : i === active ? "진행 중" : "대기"}</Txt>
    </View>)}</View>
    <Button secondary label="재계산 중단" disabled={state.cancelling} onPress={back} />
  </Screen>;
}
const s = StyleSheet.create({
  content: { gap: 16, paddingBottom: 24 }, green: { color: colors.green },
  textButton: { minHeight: 44, justifyContent: "center" },
  center: { textAlign: "center", color: colors.muted, fontSize: 12 },
  actions: { gap: 10, marginTop: "auto", paddingTop: 10 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  card: { gap: 8, backgroundColor: colors.soft, borderRadius: 12, padding: 16 },
  table: { gap: 2 }, tableRow: { minHeight: 40, borderBottomWidth: 1, borderColor: colors.line },
  cell: { flex: 1, fontSize: 13 }, value: { width: "28%", textAlign: "right", fontSize: 13 },
  track: { height: 5, borderRadius: 3, backgroundColor: colors.line }, fill: { height: 5, borderRadius: 3, backgroundColor: colors.green },
});
