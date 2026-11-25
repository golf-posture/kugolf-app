import React, {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { AppState, BackHandler, Platform, ScrollView, StyleSheet, View } from "react-native";
import Constants from "expo-constants";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { flow, initialState } from "./src/state/flow";
import { sampleVideo } from "./src/data/demo";
import { Button, Sheet, Txt, ui } from "./src/components/ui";
import {
  ErrorScreen,
  Home,
  Loading,
  Preview,
  Splash,
} from "./src/screens/FlowScreens";
import { ResultScreen } from "./src/screens/ResultScreen";
import { pickVideo } from "./src/services/pickVideo";
import { eventTransport, startEventSession } from "./src/services/eventJobs";
import { uploadBody } from "./src/services/uploadVideo";
import { resolveApiUrl } from "./src/services/apiUrl";
export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    NotoRegular: require("@expo-google-fonts/noto-sans-kr/400Regular/NotoSansKR_400Regular.ttf"),
    NotoBold: require("@expo-google-fonts/noto-sans-kr/700Bold/NotoSansKR_700Bold.ttf"),
  });
  const [state, dispatch] = useReducer(flow, initialState);
  const [demoOpen, setDemoOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const picking = useRef(false);
  const generation = useRef(0);
  const duration = useRef(0);
  const session = useRef<ReturnType<typeof startEventSession> | null>(null);
  const back = useCallback(() => {
    generation.current++;
    dispatch({ type: "back" });
  }, []);
  useEffect(() => {
    if ((!fontsLoaded && !fontError) || state.screen !== "splash") return;
    const timer = setTimeout(() => dispatch({ type: "splashDone" }), 1000);
    return () => clearTimeout(timer);
  }, [fontsLoaded, fontError, state.screen]);
  const submittedFrames = state.edit?.step === "running" ? state.edit.frames : undefined;
  useEffect(() => {
    if ((state.screen !== "analyzing" && !submittedFrames) || !state.video) return;
    const video = state.video;
    let apiUrl: string;
    try {
      apiUrl = resolveApiUrl({
        override: process.env.EXPO_PUBLIC_API_URL,
        expoHostUri: Constants.expoConfig?.hostUri,
        webHostname: Platform.OS === "web" ? window.location.hostname : undefined,
      });
    } catch (error) {
      dispatch({ type: "job", run: state.run, update: { stage: "failed", progress: null,
        error: error instanceof Error ? error.message : "분석 서버 주소를 확인할 수 없습니다." } });
      return;
    }
    const active = startEventSession(
      eventTransport(apiUrl),
      () => uploadBody(video, submittedFrames),
      (update) => dispatch({ type: "job", run: state.run, update }),
    );
    session.current = active;
    const listener = AppState.addEventListener("change", (value) => {
      if (value === "active") active.refresh();
    });
    return () => { listener.remove(); active.dispose(); session.current = null; };
  }, [state.screen, state.run, state.video, submittedFrames]);
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (state.screen === "home" || state.screen === "splash") return false;
      back();
      return true;
    });
    return () => listener.remove();
  }, [state.screen, back]);
  const choose = async () => {
    if (picking.current) return;
    picking.current = true;
    setBusy(true);
    const attempt = ++generation.current;
    const result = await pickVideo();
    picking.current = false;
    setBusy(false);
    if (attempt !== generation.current || result === null) return;
    if (typeof result === "string") dispatch({ type: "error", kind: result });
    else {
      setReady(false);
      duration.current = result.duration;
      dispatch({ type: "selected", video: result });
    }
  };
  const home = () => {
    generation.current++;
    dispatch({ type: "home" });
  };
  const readError = useCallback(() => {
    if (state.screen === "analyzing" || submittedFrames) {
      dispatch({ type: "stop" });
      session.current?.cancel();
    } else dispatch({ type: "error", kind: "read" });
  }, [state.screen, submittedFrames]);
  const start = () => {
    if (!ready || !state.video) return;
    dispatch({
      type: "selected",
      video: { ...state.video, duration: duration.current },
    });
    dispatch({ type: "start" });
  };
  const sample = () => {
    setDemoOpen(false);
    setReady(false);
    duration.current = sampleVideo.duration;
    dispatch({ type: "selected", video: sampleVideo });
  };
  const video = state.video && state.result ?
    { ...state.video, duration: state.result.duration_seconds, events: state.result.events, skeleton: state.result.skeleton,
      frameTimes: state.result.frame_times ?? state.result.skeleton?.frame_times,
      lastFrameSeek: state.result.last_frame_seek_seconds } : state.video;
  return (
    <SafeAreaProvider>
      <View style={s.root}>
        <StatusBar style="dark" />
        {state.screen === "splash" && <Splash />}
        {state.screen === "home" && (
          <Home onPick={choose} onDemo={() => setDemoOpen(true)} busy={busy} />
        )}
        {state.screen === "preview" && video && (
          <Preview
            key={state.run}
            video={video}
            onBack={back}
            onPick={choose}
            onStart={start}
            onError={readError}
            ready={ready}
            busy={busy}
            onReady={(length) => {
              duration.current = length;
              setReady(length > 0);
            }}
          />
        )}
        {state.screen === "analyzing" && video && (
          <Loading
            video={video}
            progress={state.progress}
            stage={state.stage}
            error={state.analysisError}
            onBack={back}
            onError={readError}
          />
        )}
        {state.screen === "result" && video && (
          <ResultScreen
            video={video}
            state={state}
            dispatch={dispatch}
            onBack={home}
            onAnother={choose}
            onError={readError}
          />
        )}
        {(state.screen === "permission" ||
          state.screen === "read" ||
          state.screen === "unavailable") && (
          <ErrorScreen
            kind={state.screen}
            message={state.analysisError}
            onAction={state.screen === "unavailable" ?
              state.analysisError && state.video ? () => dispatch({ type: "selected", video: state.video! }) : choose : home}
          />
        )}
        <Sheet
          title={submittedFrames ? "재계산을 중단할까요?" : "분석을 중단할까요?"}
          visible={state.confirmStop}
          onClose={() => dispatch({ type: "continue" })}
        >
          {!submittedFrames && <Txt style={ui.muted}>
            {
              "중단하면 처음부터 다시 분석해야 해요.\n선택한 영상은 그대로 유지돼요."
            }
          </Txt>}
          <Button
            label={submittedFrames ? "계속 계산" : "계속 분석하기"}
            onPress={() => dispatch({ type: "continue" })}
          />
          <Button
            secondary
            label={submittedFrames ? "중단하고 돌아가기" : "분석 중단"}
            onPress={() => { dispatch({ type: "stop" }); session.current?.cancel(); }}
          />
        </Sheet>
        {__DEV__ && (
          <Sheet
            title="화면 테스트"
            visible={demoOpen}
            onClose={() => setDemoOpen(false)}
          >
            <ScrollView contentContainerStyle={{ gap: 10 }}>
              <Txt style={ui.muted}>
                예시 영상을 서버에서 분석해 실제 점수와 피드백을 확인해요.
              </Txt>
              <Button label="10번 영상으로 시작" onPress={sample} />
              <Button
                secondary
                label="권한 거부 화면"
                onPress={() => {
                  setDemoOpen(false);
                  dispatch({ type: "error", kind: "permission" });
                }}
              />
              <Button
                secondary
                label="읽기 실패 화면"
                onPress={() => {
                  setDemoOpen(false);
                  dispatch({ type: "error", kind: "read" });
                }}
              />
            </ScrollView>
          </Sheet>
        )}
      </View>
    </SafeAreaProvider>
  );
}
const s = StyleSheet.create({ root: { flex: 1, backgroundColor: "#EEF2EF" } });
