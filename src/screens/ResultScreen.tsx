import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { FeedbackPanel, FeedbackScene, issueColors, ScoreBar } from "./FeedbackPanel";
import { type Action, type State, type Video } from "../state/flow";
import type { IssueCard } from "../services/eventJobs";
import { Button, colors, Screen, Sheet, Txt, ui } from "../components/ui";
import { SwingVideo } from "../components/SwingVideo";
import { FrameEditScreen } from "./FrameEditScreen";
export function ResultScreen({
  video,
  state, dispatch,
  onBack,
  onAnother,
  onError,
}: {
  video: Video;
  state: State;
  dispatch: React.Dispatch<Action>;
  onBack: () => void;
  onAnother: () => void;
  onError: () => void;
}) {
  const [tab, setTab] = useState<"diagnosis" | "full">("diagnosis");
  const [selected, setSelected] = useState<IssueCard>();
  const [panel, setPanel] = useState<"issue" | "praise" | null>(null);
  const [showIssues, setShowIssues] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<1 | 0.5>(1);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [lastEvent, setLastEvent] = useState<number>();
  const editedEvent = state.edit?.selected;
  useEffect(() => {
    if (editedEvent !== undefined) setLastEvent(editedEvent);
  }, [editedEvent]);
  const player = { playbackRate, onPlaybackRateChange: setPlaybackRate, showSkeleton, onSkeletonChange: setShowSkeleton };
  if (state.edit && state.edit.step !== "parked") return (
    <FrameEditScreen key={state.edit.step} state={state} edit={state.edit} video={video} dispatch={dispatch} player={player} onError={onError} />
  );
  const feedback = state.result?.feedback;
  const visibleIssues = feedback?.issues ?? [];
  const issue = selected && visibleIssues.includes(selected) ? selected : visibleIssues[0];
  const issueIndex = visibleIssues.indexOf(issue);
  const tone = issue ? issueColors(issue.status.code) : null;
  const score = feedback?.summary.posture_score;
  const tempo = feedback?.summary.tempo;
  const modified = video.events?.filter(e => e.frame_index !== state.automatic[e.id]).map(e => e.id) ?? [];
  return (
    <Screen title="분석 결과" onBack={onBack}>
      <View style={s.metrics}>
        <View style={s.metric}>
          <Txt style={ui.muted}>자세 점수</Txt>
          <View style={s.baseline}>
            <Txt bold style={s.score}>
              {score == null ? "—" : (score / 10).toFixed(1)}
            </Txt>
            <Txt style={ui.muted}> / 10</Txt>
          </View>
        </View>
        <View style={[s.metric, s.metricRight]}>
          <Txt style={ui.muted}>스윙 리듬</Txt>
          <View style={s.baseline}>
            <Txt bold style={[s.score, { color: colors.ink, fontSize: 35 }]}>
              {tempo?.ratio == null ? "—" : tempo.ratio.toFixed(1)}
            </Txt>
            {tempo?.ratio != null && <Txt style={{ fontSize: 24, color: colors.muted }}> : 1</Txt>}
          </View>
          <Txt style={{ fontSize: 10, lineHeight: 16, color: colors.muted }}>
            {tempo?.status === "ok" ? tempo.caption : "측정 보류"}
          </Txt>
        </View>
      </View>
      {feedback?.notice && <View style={s.notice}><Txt style={s.noticeText}>
        {feedback.notice.code === "tempo_excluded" ? "리듬 구간을 구분하기 어려워 자세 결과만 표시해요." : feedback.notice.message}
      </Txt></View>}
      <View style={s.tabs}>
        {(["diagnosis", "full"] as const).map((key, i) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={i ? "풀스윙" : "자세 진단"}
            accessibilityState={{ selected: tab === key }}
            onPress={() => setTab(key)}
            style={[s.tab, tab === key && s.activeTab]}
          >
            <Txt
              bold={tab === key}
              style={{
                color: tab === key ? colors.green : colors.muted,
                fontSize: 16,
              }}
            >
              {i ? "풀스윙" : "자세 진단"}
            </Txt>
          </Pressable>
        ))}
      </View>
      {tab === "full" ? (
        <>
        <SwingVideo
          video={video}
          mode="full"
          onError={onError}
          event={lastEvent}
          onEvent={setLastEvent}
          changed={modified}
          {...player}
        />
        <View style={{ marginTop: 10 }}>
          {modified.length > 0 && <Txt style={{ color: colors.green, fontSize: 12, marginBottom: 8 }}>수정한 프레임을 반영했어요.</Txt>}
          <Button secondary label={modified.length ? "이벤트 프레임 다시 조정" : "이벤트 프레임 조정"} disabled={!video.frameTimes}
            onPress={() => dispatch({ type: "edit", event: lastEvent ?? 0 })} />
          {!video.frameTimes && <Txt style={ui.muted}>프레임별 탐색을 사용하려면 최신 서버에서 영상을 다시 분석해주세요.</Txt>}
        </View>
        </>
      ) : <>
        {issue && tone ? <>
          <View style={s.row}><Txt style={s.caption}>{issueIndex === 0 ? "우선 확인할 자세" : "선택한 자세"}</Txt>
            <Txt style={s.caption}>{issueIndex + 1} / {visibleIssues.length}</Txt></View>
          <View style={[s.issue, { backgroundColor: tone.soft }]}>
            <Txt bold style={{ fontSize: 19, lineHeight: 28 }}>{issue.title}</Txt>
            <View style={s.row}><Txt bold style={{ color: tone.ink, fontSize: 12 }}>{issue.status.label}</Txt>
              <Txt bold style={{ color: tone.ink }}>{issue.score} / 100</Txt></View>
            <ScoreBar score={issue.score} color={tone.ink} />
          </View>
          {!panel && <FeedbackScene video={video} card={issue} onError={onError} compact={tempo?.status === "excluded"} />}
          <Txt style={{ marginTop: 10, fontSize: 13 }}>{issue.subtitle}</Txt>
          <Pressable accessibilityRole="button" accessibilityLabel="피드백 자세히 보기" style={s.detail}
            onPress={() => setPanel("issue")}><Txt bold style={s.green}>피드백 자세히 보기 ›</Txt></Pressable>
        </> : <View style={s.empty}>
          <Txt bold style={[ui.heading, { textAlign: "center" }]}>{!feedback ? "자세 피드백이 없어요"
            : score == null ? "자세 점수를 측정하지 못했어요" : feedback.empty_state?.title}</Txt>
          <Txt style={[ui.muted, { textAlign: "center" }]}>{!feedback ? "최신 서버에서 영상을 다시 분석해주세요."
            : score == null ? "풀스윙 탭에서 검출한 장면을 확인해주세요." : feedback.empty_state?.message}</Txt>
        </View>}
        {!!feedback?.praise.length && <Pressable accessibilityRole="button" accessibilityLabel="이번 스윙에서 잘한 점"
          style={[s.row, s.praise]} onPress={() => setPanel("praise")}>
          <Txt bold>이번 스윙에서 잘한 점</Txt><Txt bold style={s.green}>{feedback.praise.length}개 ›</Txt>
        </Pressable>}
        <View style={s.footer}><Button label={visibleIssues.length > 1 ? `다른 문제점 보기 · ${visibleIssues.length}개` : "다른 영상 분석"}
          onPress={visibleIssues.length > 1 ? () => setShowIssues(true) : onAnother} /></View>
      </>}
      {panel && feedback && <FeedbackPanel panel={panel} issue={issue} feedback={feedback} video={video}
        onClose={() => setPanel(null)} onError={onError} />}
      <Sheet
        title="어떤 자세를 볼까요?"
        visible={showIssues}
        onClose={() => setShowIssues(false)}
      >
        <Txt style={ui.muted}>먼저 확인하면 좋은 순서로 정리했어요.</Txt>
        <ScrollView contentContainerStyle={{ gap: 12 }}>
          {visibleIssues.map((item, i) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`${item.title} 보기`}
              onPress={() => {
                setSelected(item);
                setShowIssues(false);
              }}
              style={[
                s.issueOption,
                issueIndex === i && {
                  borderColor: colors.green,
                  backgroundColor: colors.card,
                },
              ]}
            >
              <View style={s.row}>
                <Txt bold style={{ fontSize: 15 }}>
                  {item.title}
                </Txt>
                <Txt style={{ color: colors.green }}>
                  {issueIndex === i ? "●" : "○"}
                </Txt>
              </View>
              <View style={s.row}>
                <Txt style={{ color: issueColors(item.status.code).ink, fontSize: 12 }}>
                  {item.status.label}
                </Txt>
                <Txt style={{ color: issueColors(item.status.code).ink, fontSize: 12 }}>
                  {item.score} / 100
                </Txt>
              </View>
              <View style={[s.track, { backgroundColor: colors.line }]}>
                <View
                  style={{
                    height: 5,
                    width: `${item.score}%`,
                    backgroundColor: issueColors(item.status.code).ink,
                  }}
                />
              </View>
              <Txt style={[ui.muted, { fontSize: 11 }]}>
                {item.event?.label} 장면 보기 →
              </Txt>
            </Pressable>
          ))}
        </ScrollView>
      </Sheet>
    </Screen>
  );
}
const s = StyleSheet.create({
  metrics: {
    flexDirection: "row",
    paddingVertical: 17,
    paddingHorizontal: 18,
    backgroundColor: colors.card,
    borderRadius: 16,
    marginTop: 8,
  },
  metric: { flex: 1 },
  metricRight: {
    borderLeftWidth: 1,
    borderLeftColor: colors.line,
    paddingLeft: 22,
  },
  baseline: { flexDirection: "row", alignItems: "baseline" },
  score: { fontSize: 39, lineHeight: 53, color: colors.green },
  tabs: { flexDirection: "row", marginTop: 14, marginBottom: 16 },
  tab: {
    flex: 1,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    borderBottomWidth: 2,
    borderColor: colors.line,
  },
  activeTab: { borderColor: colors.green },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  issue: { borderRadius: 12, padding: 16, gap: 4, marginTop: 8 },
  track: {
    height: 5,
    backgroundColor: "#fff",
    borderRadius: 3,
    overflow: "hidden",
    marginTop: 6,
  },
  caption: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  notice: { paddingVertical: 10, paddingHorizontal: 12, backgroundColor: "#FFF6E9", borderRadius: 9, marginTop: 8 },
  noticeText: { color: "#85571D", fontSize: 12, lineHeight: 19 },
  detail: { minHeight: 42, justifyContent: "center", alignSelf: "flex-start" },
  green: { color: colors.green },
  praise: { backgroundColor: colors.card, borderRadius: 10, paddingHorizontal: 16, minHeight: 46, marginTop: 6 },
  footer: { marginTop: "auto", paddingTop: 12 },
  empty: {
    padding: 26,
    paddingVertical: 38,
    alignItems: "center",
    gap: 16,
    borderRadius: 16,
    backgroundColor: colors.card,
    marginTop: 24,
  },
  issueOption: {
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    borderRadius: 12,
    gap: 8,
  },
});
