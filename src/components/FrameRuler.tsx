import React, { useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { colors, Txt } from "./ui";

const slots = [-3, -2, -1, 0, 1, 2, 3];

export function FrameRuler({ frame, total, onMove }: {
  frame: number; total: number; onMove: (steps: number) => void;
}) {
  const [width, setWidth] = useState(224);
  const gesture = useRef({ start: 0, local: 0, stepped: 0, dragged: false });
  const spacing = width / slots.length;
  const arrow = (direction: -1 | 1) => {
    const disabled = direction < 0 ? frame === 0 : frame === total - 1;
    return <Pressable accessibilityRole="button" accessibilityLabel={direction < 0 ? "이전 프레임" : "다음 프레임"}
      accessibilityState={{ disabled }} disabled={disabled} onPress={() => onMove(direction)}
      style={[s.arrow, disabled && { opacity: 0.35 }]}>
      <View style={[s.chevron, { transform: [{ rotate: direction < 0 ? "225deg" : "45deg" }] }]} />
    </Pressable>;
  };
  return <View style={s.panel}>
    <View style={s.legend}><Txt style={s.small}>현재 프레임</Txt><Txt bold style={s.current}>{frame + 1}</Txt>
      <Txt style={s.small}>총 {total}프레임</Txt></View>
    <View style={s.row}>
      {arrow(-1)}
      <View accessible accessibilityRole="adjustable" accessibilityLabel="프레임 눈금자"
        aria-valuemin={1} aria-valuemax={total} aria-valuenow={frame + 1}
        accessibilityValue={{ min: 1, max: total, now: frame + 1 }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={e => onMove(e.nativeEvent.actionName === "increment" ? 1 : -1)}
        style={s.ticks} onLayout={e => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={e => { gesture.current = { start: e.nativeEvent.pageX, local: e.nativeEvent.locationX, stepped: 0, dragged: false }; }}
        onResponderMove={e => {
          const g = gesture.current;
          const dx = g.start - e.nativeEvent.pageX;
          if (Math.abs(dx) > 6) g.dragged = true;
          const steps = Math.trunc(dx / spacing);
          if (steps !== g.stepped) { onMove(steps - g.stepped); g.stepped = steps; }
        }}
        onResponderRelease={e => {
          const g = gesture.current;
          const dx = g.start - e.nativeEvent.pageX;
          if (g.dragged || Math.abs(dx) > 6) {
            const remaining = Math.trunc(dx / spacing) - g.stepped;
            if (remaining) onMove(remaining);
          } else {
            const offset = Math.min(6, Math.max(0, Math.floor(g.local / spacing))) - 3;
            if (offset && frame + offset >= 0 && frame + offset < total) onMove(offset);
          }
        }}>
        <View pointerEvents="none" style={s.scale}>
          <View style={s.line} />
          {slots.map(offset => {
            const valid = frame + offset >= 0 && frame + offset < total;
            return <View key={offset} style={[s.slot, !valid && { opacity: 0 }]}>
              <View style={[s.mark, offset === 0 && s.center]} />
              <Txt selectable={false} bold={offset === 0} style={[s.number, offset === 0 && { color: colors.green }]}>{frame + offset + 1}</Txt>
            </View>;
          })}
        </View>
      </View>
      {arrow(1)}
    </View>
  </View>;
}
const s = StyleSheet.create({
  panel: { padding: 8, backgroundColor: colors.card, borderRadius: 12, gap: 2 },
  legend: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 24, paddingHorizontal: 4 },
  small: { fontSize: 10, lineHeight: 15, color: colors.muted },
  current: { position: "absolute", width: "100%", textAlign: "center", color: colors.green, fontSize: 20, lineHeight: 26 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 3 },
  arrow: { width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: "white",
    borderWidth: 1, borderColor: colors.line, borderRadius: 9 },
  chevron: { width: 9, height: 9, borderRightWidth: 2, borderTopWidth: 2, borderColor: colors.green },
  ticks: { flex: 1, maxWidth: 224, height: 48, justifyContent: "center", userSelect: "none" },
  scale: { flexDirection: "row", alignItems: "center" },
  line: { position: "absolute", top: 15, left: "7%", right: "7%", height: 1, backgroundColor: "#A9B9AD" },
  slot: { flex: 1, alignItems: "center", justifyContent: "flex-end", height: 44 },
  mark: { width: 1, height: 16, backgroundColor: colors.muted, marginBottom: 5 },
  center: { width: 3, height: 28, backgroundColor: colors.green, marginBottom: 1 },
  number: { color: colors.muted, fontSize: 10, lineHeight: 15 },
});
