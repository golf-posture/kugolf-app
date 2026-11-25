import React, { useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { colors, Screen, Txt, ui } from "../components/ui";
import { SwingVideo } from "../components/SwingVideo";
import type { AppFeedback, FeedbackCard, IssueCard } from "../services/eventJobs";
import type { Video } from "../state/flow";

export function issueColors(code: string) {
  return code === "priority" ? { ink: "#B63F30", soft: "#FBEFEB" } : { ink: "#865E20", soft: "#FBF4E7" };
}

export function FeedbackScene({ card, video, compact, onError }: {
  card: FeedbackCard; video: Video; compact?: boolean; onError: () => void;
}) {
  const event = video.events?.find(e => e.name === card.event?.key);
  if (!event || event.frame_index === null) return null;
  return <View style={{ marginTop: 12 }}>
    <SwingVideo key={event.name + event.frame_index} mode="still" event={event.id} video={video}
      stillAspectRatio={compact ? 342 / 150 : 342 / 198} onError={onError} />
    <View style={s.phase}><Txt bold style={s.phaseText}>{card.event?.label}</Txt></View>
  </View>;
}

export function ScoreBar({ score, color }: { score: number; color: string }) {
  return <View style={s.track}><View style={{ width: `${score}%`, height: 5, backgroundColor: color, borderRadius: 4 }} /></View>;
}

function Comparison({ stats }: { stats: IssueCard["stats"] }) {
  return <>{stats.map((stat, i) => <View key={i} style={s.comparison}>
    <View style={s.value}><Txt style={s.caption}>내 {stat.label} · {stat.at}</Txt>
      <Txt bold style={[s.number, s.green]}>{stat.value_text ?? "—"}</Txt></View>
    <View style={[s.value, s.right]}><Txt style={s.caption}>프로 기준</Txt>
      <Txt bold style={s.number}>{stat.pro_text ?? "—"}</Txt>
      {stat.range_text && <Txt style={s.caption}>{stat.range_text}</Txt>}</View>
  </View>)}</>;
}

function Sections({ card, titles, stats }: { card: FeedbackCard; titles: AppFeedback["section_titles"]; stats?: IssueCard["stats"] }) {
  const sections = [...new Set(card.body.map(item => item.section))];
  return <>{sections.map(section => (
    <View key={section} style={[s.section, section === "practice" && s.practice]}>
      <Txt bold style={s.sectionTitle}>{titles[section] ?? section}</Txt>
      {card.body.filter(item => item.section === section).map((item, i) => <View key={i} style={s.line}>
        {item.step != null && <View style={s.step}><Txt bold style={s.phaseText}>{item.step}</Txt></View>}
        <Txt style={[s.copy, section === "note" && s.caption]}>{item.text}</Txt>
      </View>)}
      {section === "diagnosis" && stats && <Comparison stats={stats} />}
    </View>
  ))}</>;
}

export function FeedbackPanel({ panel, feedback, issue, video, onClose, onError }: {
  panel: "issue" | "praise"; feedback: AppFeedback; issue?: IssueCard;
  video: Video; onClose: () => void; onError: () => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(() =>
    feedback.praise.find(card => card.event !== null)?.id ?? feedback.praise[0]?.id ?? null);
  const title = panel === "issue" ? "피드백 자세히 보기" : "이번 스윙에서 잘한 점";
  return <Modal visible presentationStyle="fullScreen" animationType="slide" onRequestClose={onClose}>
    <Screen title={title} onBack={onClose} style={{ paddingTop: 10, paddingBottom: 26 }}>
      {panel === "issue" && issue ? <>
        <Txt bold style={ui.heading}>{issue.title}</Txt>
        <View style={[s.row, s.status]}>
          <Txt bold style={{ color: issueColors(issue.status.code).ink }}>{issue.status.label}</Txt>
          <Txt bold style={{ color: issueColors(issue.status.code).ink }}>{issue.score} / 100</Txt>
        </View>
        <Sections card={issue} titles={feedback.section_titles} stats={issue.stats} />
      </> : <>
        <Txt bold style={ui.heading}>잘한 점 {feedback.praise.length}가지</Txt>
        <Txt style={[ui.muted, { marginTop: 6, marginBottom: 10 }]}>{feedback.praise_header?.message}</Txt>
        {feedback.praise.map(card => {
          const open = expanded === card.id;
          return <View key={card.id} style={{ marginTop: 12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={card.title} accessibilityState={{ expanded: open }}
              style={[s.praise, open && { backgroundColor: colors.soft }]} onPress={() => setExpanded(open ? null : card.id)}>
              <View style={s.row}><Txt bold style={s.cardTitle}>{card.title}</Txt>
                <Txt bold style={s.green}>{card.score} / 100</Txt></View>
              <Txt style={s.copy}>{card.subtitle}</Txt>
              {open && <ScoreBar score={card.score} color={colors.green} />}
            </Pressable>
            {open && <>
              <FeedbackScene card={card} video={video} onError={onError} />
              <Sections card={card} titles={feedback.section_titles} />
            </>}
          </View>;
        })}
      </>}
    </Screen>
  </Modal>;
}

const s = StyleSheet.create({
  phase: { position: "absolute", top: 10, left: 10, backgroundColor: "white", paddingHorizontal: 12, paddingVertical: 2, borderRadius: 7 },
  phaseText: { color: colors.green, fontSize: 11, lineHeight: 20 },
  track: { height: 5, borderRadius: 4, backgroundColor: "white", overflow: "hidden", marginTop: 5 },
  row: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 10 },
  status: { paddingTop: 6, paddingBottom: 14, borderBottomWidth: 1, borderColor: colors.line },
  section: { gap: 7, marginTop: 18 },
  sectionTitle: { fontSize: 16, lineHeight: 25 },
  practice: { padding: 16, backgroundColor: colors.card, borderRadius: 12 },
  line: { flexDirection: "row", gap: 9, alignItems: "flex-start" },
  copy: { flexShrink: 1, fontSize: 14, lineHeight: 23 },
  step: { width: 22, height: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#DDECE2", borderRadius: 11 },
  comparison: { flexDirection: "row", paddingVertical: 12, marginTop: 4, backgroundColor: colors.card, borderRadius: 10 },
  value: { flex: 1, paddingHorizontal: 14 }, right: { borderLeftColor: colors.line, borderLeftWidth: 1 },
  number: { fontSize: 20, lineHeight: 30 }, green: { color: colors.green }, caption: { color: colors.muted, fontSize: 12, lineHeight: 20 },
  praise: { backgroundColor: colors.card, borderRadius: 12, padding: 16, gap: 6 }, cardTitle: { fontSize: 16, flex: 1 },
});
