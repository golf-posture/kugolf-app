export type EventPoint = {
  id: number;
  name: string;
  frame_index: number | null;
  time_seconds: number | null;
  model_score: number | null;
  status: "candidate" | "withheld";
};
export type Skeleton = {
  format: "coco17";
  width: number;
  height: number;
  frame_times: number[];
  frames: ([number, number] | null)[][];
};
export type FeedbackCard = {
  id: string;
  title: string;
  subtitle: string;
  score: number;
  event: { key: string; label: string } | null;
  body: { kind: string; text: string; section: string; step?: number }[];
};
export type IssueCard = FeedbackCard & {
  status: { code: string; label: string };
  stats: { label: string; at: string; value_text: string | null; pro_text: string | null; range_text: string | null }[];
};
export type AppFeedback = {
  schema_version: number;
  summary: { posture_score: number | null; tempo: { status: "ok" | "excluded"; ratio: number | null; caption: string } };
  notice: { code: string; message: string } | null;
  empty_state: { title: string; message: string } | null;
  events: { key: string; frame_index: number | null }[];
  issues: IssueCard[];
  praise: FeedbackCard[];
  praise_header: { title: string; message: string } | null;
  section_titles: Record<string, string>;
};
export type EventResult = {
  duration_seconds: number;
  total_frames: number;
  frame_times?: number[];
  last_frame_seek_seconds?: number;
  events: EventPoint[];
  skeleton?: Skeleton | null;
  feedback?: AppFeedback;
};
export type Job = {
  id: string;
  status: "created" | "uploading" | "queued" | "running" | "cancelling" | "cancelled" | "completed" | "failed";
  stage: string;
  processed_frames: number;
  total_frames: number | null;
  result: EventResult | null;
  error: string | null;
};
export type JobUpdate = {
  stage: string;
  progress: number | null;
  job?: Job;
  error?: string | null;
};
export const terminal = (job: Job) => ["completed", "cancelled", "failed"].includes(job.status);

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

class InvalidResult extends Error {}

function matchesFeedback(feedback: AppFeedback, events: EventPoint[]) {
  if (feedback?.schema_version !== 3) return false;
  const validScore = (n: number) => Number.isInteger(n) && n >= 0 && n <= 100;
  const optionalText = (n: unknown) => n === null || typeof n === "string";
  const cardIsValid = (card: FeedbackCard) => card && typeof card.id === "string" &&
    typeof card.title === "string" && typeof card.subtitle === "string" && validScore(card.score) &&
    (card.event === null || (typeof card.event?.label === "string" && events.some(e => e.name === card.event?.key))) &&
    Array.isArray(card.body) && card.body.every(b => b && typeof b.text === "string" && typeof b.section === "string" &&
      (b.step === undefined || Number.isInteger(b.step)));
  const score = feedback.summary?.posture_score;
  const tempo = feedback.summary?.tempo;
  return (score === null || validScore(score)) && tempo && typeof tempo.caption === "string" &&
    (tempo.status === "excluded" ? tempo.ratio === null : tempo.status === "ok" && Number.isFinite(tempo.ratio)) &&
    Array.isArray(feedback.events) && feedback.events.length === events.length &&
    feedback.events.every((e, i) => e && e.key === events[i].name && e.frame_index === events[i].frame_index) &&
    Array.isArray(feedback.issues) && feedback.issues.every(c => cardIsValid(c) && typeof c.status?.label === "string" &&
      Array.isArray(c.stats) && c.stats.every(row => row && typeof row.label === "string" && typeof row.at === "string" &&
        optionalText(row.value_text) && optionalText(row.pro_text) && optionalText(row.range_text))) &&
    Array.isArray(feedback.praise) && feedback.praise.every(cardIsValid) &&
    feedback.section_titles && Object.values(feedback.section_titles).every(t => typeof t === "string") &&
    (feedback.notice === null || typeof feedback.notice?.message === "string") &&
    (feedback.empty_state === null || (typeof feedback.empty_state?.title === "string" && typeof feedback.empty_state.message === "string")) &&
    (feedback.praise_header === null || typeof feedback.praise_header?.message === "string");
}

export function parseJob(value: unknown): Job {
  const job = value as Job;
  if (!job || typeof job.id !== "string" || typeof job.stage !== "string" ||
      !["created", "uploading", "queued", "running", "cancelling", "cancelled", "completed", "failed"].includes(job.status)) {
    throw new Error("서버 응답을 확인할 수 없습니다.");
  }
  if (job.status === "completed") {
    const result = job.result;
    if (!result || !Number.isFinite(result.duration_seconds) || result.duration_seconds <= 0 ||
        !Number.isInteger(result.total_frames) || result.total_frames < 8 ||
        !Array.isArray(result.events) || result.events.length !== 8 ||
        result.events.some((event, i) => event.id !== i ||
          (event.status !== "candidate" && event.status !== "withheld") ||
          (event.status === "withheld" ? event.time_seconds !== null || event.frame_index !== null :
            !Number.isInteger(event.frame_index) || event.frame_index! < 0 || event.frame_index! >= result.total_frames ||
            !Number.isFinite(event.time_seconds) || event.time_seconds! < 0 || event.time_seconds! >= result.duration_seconds))) {
      throw new Error("이벤트 검출 결과의 형식이 올바르지 않습니다.");
    }
    const feedback = result.feedback;
    if (feedback !== undefined && !matchesFeedback(feedback, result.events)) {
      throw new InvalidResult("자세 피드백과 이벤트 프레임을 확인할 수 없습니다.");
    }
    const skeleton = result.skeleton;
    const times = result.frame_times;
    if (times !== undefined && (!Array.isArray(times) || times.length !== result.total_frames ||
        times.some((t, i) => !Number.isFinite(t) || t < 0 || t >= result.duration_seconds ||
          (i > 0 && t <= times[i - 1])))) throw new Error("영상 프레임 시각이 올바르지 않습니다.");
    const last = result.last_frame_seek_seconds;
    if (last !== undefined && (!times || !Number.isFinite(last) || last < times[times.length - 1] ||
        last >= result.duration_seconds)) throw new Error("마지막 프레임 시각이 올바르지 않습니다.");
    if (skeleton != null && (skeleton.format !== "coco17" ||
        !Number.isInteger(skeleton.width) || skeleton.width <= 0 ||
        !Number.isInteger(skeleton.height) || skeleton.height <= 0 ||
        !Array.isArray(skeleton.frame_times) || skeleton.frame_times.length !== result.total_frames ||
        skeleton.frame_times.some((time, i) => !Number.isFinite(time) || time < 0 ||
          time >= result.duration_seconds || (i > 0 && time <= skeleton.frame_times[i - 1])) ||
        !Array.isArray(skeleton.frames) || skeleton.frames.length !== result.total_frames ||
        skeleton.frames.some((pose) => !Array.isArray(pose) || pose.length !== 17 ||
          pose.some((point) => point !== null && (!Array.isArray(point) || point.length !== 2 ||
            point.some((value) => !Number.isFinite(value) || value < 0 || value > 1)))))) {
      throw new Error("스켈레톤 결과의 형식이 올바르지 않습니다.");
    }
  }
  return job;
}

export interface EventTransport {
  create(): Promise<Job>;
  get(id: string): Promise<Job>;
  cancel(id: string): Promise<Job>;
  upload(id: string, body: FormData, progress: (fraction: number | null) => void, signal: AbortSignal): Promise<Job>;
}

export function eventTransport(base: string): EventTransport {
  const url = base.replace(/\/$/, "");
  async function request(path: string, method = "GET") {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      let response: Response;
      try {
        response = await fetch(`${url}${path}`, { method, signal: controller.signal });
      } catch (error) {
        const timedOut = controller.signal.aborted || (error instanceof Error && error.name === "AbortError");
        throw new Error(timedOut
          ? "분석 서버 연결 시간이 초과됐어요. PC의 서버와 Wi-Fi 연결을 확인해주세요."
          : "분석 서버에 연결할 수 없어요. PC의 서버가 켜져 있는지, 같은 Wi-Fi에 연결됐는지 확인해주세요.");
      }
      const data = await response.json();
      if (!response.ok) throw new ApiError(data.detail || "서버 요청에 실패했습니다.", response.status);
      return parseJob(data);
    } finally { clearTimeout(timeout); }
  }
  return {
    create: () => request("/event-jobs", "POST"),
    get: (id) => request(`/event-jobs/${id}`),
    cancel: (id) => request(`/event-jobs/${id}/cancel`, "POST"),
    upload: (id, body, progress, signal) => new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const abort = () => xhr.abort();
      const finish = () => signal.removeEventListener("abort", abort);
      xhr.open("PUT", `${url}/event-jobs/${id}/video`);
      xhr.upload.onprogress = (event) => progress(event.lengthComputable && event.total > 0 ? event.loaded / event.total : null);
      xhr.onload = () => {
        finish();
        try {
          const data = JSON.parse(xhr.responseText);
          if (xhr.status < 200 || xhr.status >= 300) throw new ApiError(data.detail || "영상 전송에 실패했습니다.", xhr.status);
          resolve(parseJob(data));
        } catch (error) { reject(error); }
      };
      xhr.onerror = () => { finish(); reject(new Error("영상 전송 연결을 확인해주세요.")); };
      xhr.onabort = () => { finish(); reject(new Error("영상 전송을 중단했습니다.")); };
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) { finish(); reject(new Error("영상 전송을 중단했습니다.")); }
      else xhr.send(body);
    }),
  };
}

// Poll independently of the upload response: a lost response must not start a second inference.
export function startEventSession(api: EventTransport, prepare: () => Promise<FormData>, notify: (update: JobUpdate) => void) {
  let id: string | null = null;
  let cancelling = false;
  let disposed = false;
  let uploadProgress: number | null = 0;
  let uploadFailed = false;
  let wake: (() => void) | undefined;
  const uploadAbort = new AbortController();
  const emit = (update: JobUpdate) => { if (!disposed) notify(update); };
  const pause = () => new Promise<void>((resolve) => {
    const timer = setTimeout(done, 1000);
    function done() { clearTimeout(timer); wake = undefined; resolve(); }
    wake = done;
  });
  const done = (job: Job) => {
    if (!terminal(job)) return false;
    uploadAbort.abort();
    emit({ stage: cancelling ? "cancelled" : job.status, progress: null, job, error: job.error });
    return true;
  };
  async function run() {
    try {
      emit({ stage: "preparing_upload", progress: null });
      const body = await prepare();
      if (cancelling || disposed) { emit({ stage: "cancelled", progress: null }); return; }
      const created = await api.create();
      id = created.id;
      if (disposed) { await api.cancel(id); return; }
      if (!cancelling) {
        emit({ stage: "uploading", progress: 0, job: created });
        // Completion is always reconciled through GET, including HTTP/upload failures.
        void api.upload(id, body, (fraction) => {
          uploadProgress = fraction;
          if (!cancelling) emit({ stage: "uploading", progress: fraction });
        }, uploadAbort.signal).catch(() => {
          uploadFailed = true;
          if (!cancelling) emit({ stage: "reconnecting", progress: null, error: "전송 상태를 서버에서 확인하고 있어요." });
        }).finally(() => wake?.());
      }
      while (!disposed) {
        try {
          const job = cancelling ? await api.cancel(id) : await api.get(id);
          if (cancelling) uploadAbort.abort();
          if (!cancelling && uploadFailed && job.status === "created") {
            // No bytes reached the server. Close this unused job before offering a new attempt.
            await api.cancel(id);
            emit({ stage: "failed", progress: null, error: "영상 전송에 실패했습니다. 연결을 확인하고 다시 시도해주세요." });
            return;
          }
          if (done(job)) return;
          const progress = ["locating_golfer", "extracting_features", "detecting"].includes(job.stage) && job.total_frames
            ? Math.min(1, job.processed_frames / job.total_frames)
            : job.status === "uploading" ? uploadProgress : null;
          emit({ stage: cancelling ? "cancelling" : job.stage, progress, job, error: null });
        } catch (error) {
          if (error instanceof InvalidResult || (error instanceof ApiError && error.status === 404)) {
            uploadAbort.abort();
            emit({ stage: "failed", progress: null, error: error.message });
            return;
          }
          if (cancelling) uploadAbort.abort();
          emit({ stage: cancelling ? "cancelling" : "reconnecting", progress: null,
            error: cancelling ? "서버의 중단 여부를 확인 중이에요. 연결되면 다시 요청해요." : "서버 연결을 확인 중이에요. 연결되면 진행 상황이 다시 표시돼요." });
        }
        await pause();
      }
    } catch (error) {
      emit({ stage: cancelling ? "cancelled" : "failed", progress: null,
        error: error instanceof Error ? error.message : "분석을 시작하지 못했습니다." });
    }
  }
  void run();
  return {
    cancel() { cancelling = true; emit({ stage: "cancelling", progress: null }); wake?.(); },
    refresh() { wake?.(); },
    dispose() {
      disposed = true;
      cancelling = true;
      uploadAbort.abort();
      wake?.();
      if (id) void api.cancel(id).catch(() => {});
    },
  };
}
