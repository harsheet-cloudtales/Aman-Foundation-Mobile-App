import { MaterialIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Svg, {
  Circle,
  G,
  Line,
  Polyline,
  Text as SvgText,
} from "react-native-svg";
import { EDU } from "./educationTheme";

const PHASES = [
  { key: "BASELINE", label: "Baseline" },
  { key: "MIDLINE", label: "Midline" },
  { key: "ENDLINE", label: "Endline" },
] as const;

function buildPoints(summary: any) {
  return PHASES.map((phase) => ({
    ...phase,
    ...(summary?.phases?.[phase.key] || {}),
  }));
}

function trendColor(points: ReturnType<typeof buildPoints>) {
  const values = points
    .map((point) => point.scorePercent)
    .filter(
      (value): value is number => value !== null && value !== undefined,
    );
  if (values.length < 2) return EDU.primary;
  const first = values[0];
  const last = values[values.length - 1];
  if (last > first) return EDU.emerald600;
  if (last < first) return EDU.rose600;
  return EDU.primary;
}

/**
 * React Native port of the web app's inline Baseline -> Midline -> Endline
 * reading-fluency growth chart.
 */
export function StudentGrowthChart({
  summary,
  compact = false,
  initialWidth,
}: {
  summary?: any;
  compact?: boolean;
  initialWidth?: number;
}) {
  const [measuredWidth, setMeasuredWidth] = useState(
    initialWidth || (compact ? 140 : 320),
  );

  const handleLayout = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    if (!next) return;
    setMeasuredWidth(
      compact
        ? Math.min(140, Math.max(100, next))
        : Math.max(260, Math.round(next)),
    );
  };

  const points = buildPoints(summary);
  const hasData = points.some(
    (point) => point.scorePercent !== null && point.scorePercent !== undefined,
  );
  const color = trendColor(points);

  if (!hasData) {
    return (
      <View onLayout={handleLayout}>
        <Text style={styles.noDataText}>No reading fluency data</Text>
      </View>
    );
  }

  const width = measuredWidth;
  const height = compact ? 44 : 240;
  const padding = compact
    ? { left: 8, right: 8, top: 6, bottom: 14 }
    : width < 380
      ? { left: 46, right: 20, top: 26, bottom: 44 }
      : { left: 58, right: 30, top: 30, bottom: 50 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const xFor = (index: number) =>
    padding.left + (plotWidth * index) / (PHASES.length - 1);
  const yFor = (score: number) =>
    padding.top +
    plotHeight -
    (Math.max(0, Math.min(100, score)) / 100) * plotHeight;

  const plotted = points.map((point, index) => ({
    ...point,
    index,
    x: xFor(index),
    y:
      point.scorePercent !== null && point.scorePercent !== undefined
        ? yFor(Number(point.scorePercent))
        : null,
  }));

  // Break the line where a phase has no data.
  const segments: typeof plotted[] = [];
  let current: typeof plotted = [];
  for (const point of plotted) {
    if (point.y === null) {
      if (current.length) segments.push(current);
      current = [];
    } else {
      current.push(point);
    }
  }
  if (current.length) segments.push(current);

  return (
    <View onLayout={handleLayout} style={compact ? { width: "100%" } : undefined}>
      <Svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        accessibilityLabel="Reading fluency growth from Baseline to Midline to Endline"
      >
        {!compact
          ? [0, 25, 50, 75, 100].map((value) => {
              const y = yFor(value);
              return (
                <G key={value}>
                  <Line
                    x1={padding.left}
                    x2={width - padding.right}
                    y1={y}
                    y2={y}
                    stroke={color}
                    strokeOpacity={0.12}
                    strokeWidth={1}
                  />
                  <SvgText
                    x={padding.left - 10}
                    y={y + 4}
                    textAnchor="end"
                    fill={EDU.onSurfaceVariant}
                    fontSize={10}
                  >
                    {`${value}%`}
                  </SvgText>
                </G>
              );
            })
          : null}

        {segments.map((segment, segmentIndex) => {
          if (segment.length < 2) return null;
          const path = segment
            .map((point) => `${point.x},${point.y}`)
            .join(" ");
          return (
            <Polyline
              key={`segment-${segmentIndex}`}
              points={path}
              fill="none"
              stroke={color}
              strokeWidth={compact ? 2.5 : 3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}

        {plotted.map((point) => {
          if (point.y === null) return null;
          const isFirst = point.index === 0;
          const isLast = point.index === PHASES.length - 1;
          const labelX = isFirst
            ? point.x + 10
            : isLast
              ? point.x - 10
              : point.x;
          const labelY = Math.max(padding.top + 12, point.y - 12);
          return (
            <G key={point.key}>
              <Circle
                cx={point.x}
                cy={point.y}
                r={compact ? 3 : 6}
                fill={color}
                stroke="#ffffff"
                strokeWidth={compact ? 0 : 2}
              />
              {!compact ? (
                <SvgText
                  x={labelX}
                  y={labelY}
                  textAnchor={isFirst ? "start" : isLast ? "end" : "middle"}
                  fill={EDU.onSurface}
                  stroke="#ffffff"
                  strokeWidth={3}
                  fontSize={11}
                  fontWeight="600"
                >
                  {`${point.scorePercent}%`}
                </SvgText>
              ) : null}
            </G>
          );
        })}

        {PHASES.map((phase, index) => {
          const isFirst = index === 0;
          const isLast = index === PHASES.length - 1;
          return (
            <SvgText
              key={phase.key}
              x={
                isFirst
                  ? padding.left
                  : isLast
                    ? width - padding.right
                    : xFor(index)
              }
              y={height - (compact ? 3 : 14)}
              textAnchor={isFirst ? "start" : isLast ? "end" : "middle"}
              fill={EDU.onSurfaceVariant}
              fontSize={compact ? 8 : 11}
            >
              {compact ? phase.label.charAt(0) : phase.label}
            </SvgText>
          );
        })}
      </Svg>

      {!compact ? (
        <View style={styles.summaryCards}>
          {points.map((point) => (
            <View key={point.key} style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>{point.label}</Text>
              <Text style={styles.summaryValue}>
                {point.scorePercent !== null && point.scorePercent !== undefined
                  ? `${point.scorePercent}%`
                  : "—"}
              </Text>
              <Text style={styles.summaryLevel}>
                {point.level || "Not assessed"}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Centered Reading Fluency Growth dialog from the web directory. */
export function StudentGrowthModal({
  visible,
  summary,
  studentName,
  session,
  onClose,
}: {
  visible: boolean;
  summary?: any;
  studentName?: string;
  session?: string | null;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.modalRoot}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.modalCard}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.modalBody}
          >
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.modalTitle}>Reading Fluency Growth</Text>
                <Text style={styles.modalSubtitle}>
                  {studentName || "Student"} · Session{" "}
                  {summary?.session || session}
                </Text>
                <Text style={styles.modalHint}>
                  Baseline → Midline → Endline score (%)
                </Text>
              </View>
              <TouchableOpacity
                onPress={onClose}
                hitSlop={10}
                style={styles.modalClose}
                accessibilityLabel="Close growth chart"
              >
                <MaterialIcons
                  name="close"
                  size={20}
                  color={EDU.onSurfaceVariant}
                />
              </TouchableOpacity>
            </View>
            <StudentGrowthChart summary={summary} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  noDataText: { fontSize: 10, color: EDU.onSurfaceVariant },
  summaryCards: { marginTop: 16, gap: 12 },
  summaryCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.3)",
    backgroundColor: "rgba(243,244,245,0.4)",
    padding: 12,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  summaryValue: {
    marginTop: 4,
    fontSize: 18,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  summaryLevel: { fontSize: 12, color: EDU.onSurfaceVariant },
  modalRoot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.5)",
    padding: 16,
  },
  modalCard: {
    width: "100%",
    maxWidth: 672,
    maxHeight: "90%",
    borderRadius: 16,
    backgroundColor: EDU.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.1)",
    shadowColor: "#000000",
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 18,
    overflow: "hidden",
  },
  modalBody: { padding: 20 },
  modalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 16,
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  modalSubtitle: {
    marginTop: 2,
    fontSize: 14,
    color: EDU.onSurfaceVariant,
  },
  modalHint: {
    marginTop: 4,
    fontSize: 12,
    color: EDU.onSurfaceVariant,
  },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
});
