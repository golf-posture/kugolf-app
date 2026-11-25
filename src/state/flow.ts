import type { EventPoint, EventResult, JobUpdate, Skeleton } from "../services/eventJobs";
export type Screen =
  | "splash"
  | "home"
  | "preview"
  | "analyzing"
  | "result"
  | "permission"
  | "read"
  | "unavailable";
export type Video = {
  source: number | string;
  sample: boolean;
  duration: number;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  file?: File;
  events?: EventPoint[];
  skeleton?: Skeleton | null;
  frameTimes?: number[];
  lastFrameSeek?: number;
};
export type Frames = (number | null)[];
export type FrameEdit = {
  step: "edit" | "review" | "running" | "failure" | "parked";
  selected: number;
  frames: Frames;
};
export function changedEvents(applied: EventPoint[], frames: Frames) {
  return applied.filter(({ id, frame_index }) => frames[id] !== frame_index);
}
export type State = {
  screen: Screen;
  video: Video | null;
  progress: number | null;
  stage: string;
  result: EventResult | null;
  automatic: Frames;
  edit: FrameEdit | null;
  confirmDiscard: boolean;
  analysisError: string | null;
  cancelling: boolean;
  confirmStop: boolean;
  run: number;
};
export const initialState: State = {
  screen: "splash",
  video: null,
  progress: 0,
  stage: "created",
  result: null,
  automatic: [],
  edit: null,
  confirmDiscard: false,
  analysisError: null,
  cancelling: false,
  confirmStop: false,
  run: 0,
};
export type Action =
  | { type: "edit"; event: number }
  | { type: "event"; event: number }
  | { type: "frame"; frame: number }
  | { type: "resetEvent" | "resetAll" | "review" | "recalculate" | "discard" | "keepEditing" | "previousResult" }
  | { type: "home" | "splashDone" | "start" | "back" | "continue" | "stop" }
  | { type: "selected"; video: Video }
  | { type: "error"; kind: "permission" | "read" }
  | { type: "job"; run: number; update: JobUpdate };
export function flow(state: State, action: Action): State {
  switch (action.type) {
    case "home":
      return {
        ...initialState,
        screen: "home",
        run: state.run + 1,
      };
    case "splashDone":
      return state.screen === "splash" ? { ...state, screen: "home" } : state;
    case "selected":
      return {
        ...initialState,
        video: action.video,
        screen: "preview",
        progress: 0,
        result: null,
        analysisError: null,
        cancelling: false,
        confirmStop: false,
        run: state.run + 1,
      };
    case "error":
      return {
        ...state,
        screen: action.kind,
        confirmStop: false,
        run: state.run + 1,
      };
    case "start":
      return state.video && state.screen === "preview"
        ? { ...state, screen: "analyzing", progress: null, stage: "preparing_upload", result: null, analysisError: null, cancelling: false, run: state.run + 1 }
        : state;
    case "edit":
      if (state.screen !== "result" || !state.result || state.edit?.step === "running") return state;
      return { ...state, edit: { step: "edit", selected: action.event,
        frames: state.edit?.frames ?? state.result.events.map(e => e.frame_index) } };
    case "event":
      return state.edit?.step === "edit" ? { ...state, edit: { ...state.edit, selected: action.event } } : state;
    case "frame":
    case "resetEvent":
    case "resetAll": {
      const { edit, result } = state;
      if (edit?.step !== "edit" || !result) return state;
      if (action.type === "frame" && (!Number.isInteger(action.frame) || action.frame < 0 || action.frame >= result.total_frames)) return state;
      const frames = action.type === "resetAll" ? [...state.automatic] : [...edit.frames];
      if (action.type !== "resetAll") frames[edit.selected] = action.type === "frame" ? action.frame : state.automatic[edit.selected];
      return { ...state, edit: { ...edit, frames } };
    }
    case "review":
      return state.edit?.step === "edit" && state.result && changedEvents(state.result.events, state.edit.frames).length ?
        { ...state, edit: { ...state.edit, step: "review" } } : state;
    case "recalculate":
      return state.edit && ["review", "failure"].includes(state.edit.step) ?
        { ...state, edit: { ...state.edit, step: "running" }, stage: "preparing_upload", progress: null,
          analysisError: null, cancelling: false, confirmStop: false, run: state.run + 1 } : state;
    case "discard":
      return { ...state, edit: null, confirmDiscard: false, analysisError: null };
    case "keepEditing":
      return { ...state, confirmDiscard: false };
    case "previousResult":
      return state.edit?.step === "failure" ? { ...state, edit: { ...state.edit, step: "parked" }, analysisError: null } : state;
    case "back":
      if (state.edit?.step === "review" || state.edit?.step === "failure")
        return { ...state, edit: { ...state.edit, step: "edit" }, analysisError: null };
      if (state.edit?.step === "edit" && state.screen === "result") {
        if (state.result && changedEvents(state.result.events, state.edit.frames).length)
          return { ...state, confirmDiscard: true };
        return { ...state, edit: null };
      }
      return state.screen === "analyzing" || state.edit?.step === "running"
        ? { ...state, confirmStop: !state.cancelling }
        : { ...state, screen: "home", run: state.run + 1 };
    case "continue":
      return { ...state, confirmStop: false };
    case "stop":
      return state.screen === "analyzing" || state.edit?.step === "running"
        ? {
            ...state,
            cancelling: true,
            stage: "cancelling",
            progress: null,
            confirmStop: false,
          }
        : state;
    case "job":
      if (
        (state.screen !== "analyzing" && state.edit?.step !== "running") ||
        state.run !== action.run
      )
        return state;
      if (state.edit?.step === "running" && state.result) {
        const edit = state.edit;
        const stage = action.update.stage;
        if (stage === "cancelled" || (state.cancelling && ["completed", "failed"].includes(stage)))
          return { ...state, edit: { ...edit, step: "edit" }, cancelling: false, confirmStop: false, analysisError: null };
        if (stage === "completed") {
          const result = action.update.job?.result;
          if (result && (!state.result.feedback || result.feedback) && result.total_frames === state.result.total_frames &&
              result.events.every(e => e.frame_index === edit.frames[e.id])) {
            return { ...state, edit: null, confirmStop: false, analysisError: null,
              result: { ...result, skeleton: result.skeleton ?? state.result.skeleton } };
          }
        }
        if (stage === "failed" || stage === "completed")
          return { ...state, edit: { ...edit, step: "failure" }, confirmStop: false,
            analysisError: action.update.error || "수정한 프레임을 적용하지 못했어요." };
      }
      if (action.update.stage === "cancelled" ||
          (state.cancelling && ["completed", "failed"].includes(action.update.stage))) {
        return { ...state, screen: "preview", progress: 0, confirmStop: false, cancelling: false, analysisError: null, run: state.run + 1 };
      }
      if (action.update.stage === "completed" && action.update.job?.result) {
        return { ...state, screen: "result", result: action.update.job.result,
          automatic: action.update.job.result.events.map(e => e.frame_index), confirmStop: false, progress: 1, analysisError: null };
      }
      if (action.update.stage === "failed") {
        return { ...state, screen: "unavailable", confirmStop: false, analysisError: action.update.error || "이벤트 검출에 실패했습니다." };
      }
      return { ...state, stage: state.cancelling ? "cancelling" : action.update.stage,
        progress: state.cancelling ? null : action.update.progress, analysisError: action.update.error ?? null };
  }
}
export const eventLabels = [
  "어드레스",
  "토업",
  "백스윙",
  "탑",
  "다운스윙",
  "임팩트",
  "팔로스루",
  "피니시",
];
export const eventFrames = [80, 93, 97, 104, 109, 112, 114, 129];
// Placeholder stills before analysis; completed results always use server timestamps.
export function eventTime(index: number, duration: number, events?: EventPoint[]): number | null {
  if (events) return events.find((item) => item.id === index)?.time_seconds ?? null;
  return ((eventFrames[index] + 0.5) / 170) * Math.max(0, duration);
}
