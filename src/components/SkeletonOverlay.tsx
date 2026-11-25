import React from "react";
import { StyleSheet } from "react-native";
import Svg, { Circle, G, Line } from "react-native-svg";
import type { Skeleton } from "../services/eventJobs";
import { skeletonFrame, visibleBones } from "../services/skeleton";
import { colors } from "./ui";

export function SkeletonOverlay({ skeleton, time }: { skeleton: Skeleton; time: number }) {
  const index = skeletonFrame(skeleton, time);
  if (index < 0) return null;
  const points = skeleton.frames[index];
  const bones = visibleBones(points);
  const unit = Math.min(skeleton.width, skeleton.height) / 180;
  return (
    <Svg
      testID="skeleton-overlay"
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      viewBox={`0 0 ${skeleton.width} ${skeleton.height}`}
      preserveAspectRatio="xMidYMid meet"
    >
      {[{ color: "white", width: unit * 1.8 }, { color: colors.green, width: unit }].map((stroke) => (
        <G key={stroke.color} stroke={stroke.color} strokeWidth={stroke.width} strokeLinecap="round">
          {bones.map(([a, b]) => (
            <Line key={`${a}-${b}`}
              x1={points[a]![0] * skeleton.width} y1={points[a]![1] * skeleton.height}
              x2={points[b]![0] * skeleton.width} y2={points[b]![1] * skeleton.height} />
          ))}
        </G>
      ))}
      {/* COCO17: keep nose (0) and body (5-16); hide eyes and ears (1-4). */}
      {points.map((point, i) => point && (i === 0 || i >= 5) && (
        <Circle key={i} cx={point[0] * skeleton.width} cy={point[1] * skeleton.height}
          r={unit} fill="white" stroke={colors.green} strokeWidth={unit / 2} />
      ))}
    </Svg>
  );
}

export function SkeletonIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" pointerEvents="none">
      <Circle cx={12} cy={4} r={2} fill="white" />
      <G stroke="white" strokeWidth={2} strokeLinecap="round">
        <Line x1={12} y1={8} x2={12} y2={14} />
        <Line x1={5} y1={11} x2={12} y2={8} />
        <Line x1={19} y1={11} x2={12} y2={8} />
        <Line x1={12} y1={14} x2={8} y2={21} />
        <Line x1={12} y1={14} x2={16} y2={21} />
      </G>
    </Svg>
  );
}
