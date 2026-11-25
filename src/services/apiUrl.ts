type ApiAddress = {
  override?: string;
  expoHostUri?: string | null;
  webHostname?: string;
};

export function resolveApiUrl({ override, expoHostUri, webHostname }: ApiAddress): string {
  const explicit = override?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");

  // Expo supplies host:port on phones; browsers use the host serving the page.
  const source = (webHostname ?? expoHostUri)?.trim().replace(/^(?:https?|exps?):\/\//i, "");
  const host = source?.match(/^(\[[^\]]+\]|[^:/?#\s]+)(?::\d+)?\/?$/)?.[1].toLowerCase();
  const octets = host && /^\d+\.\d+\.\d+\.\d+$/.test(host) ? host.split(".").map(Number) : [];
  const lan = octets.length === 4 && octets.every((part) => part >= 0 && part <= 255) &&
    (octets[0] === 10 || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
      (octets[0] === 192 && octets[1] === 168));
  const localWeb = webHostname !== undefined && ["localhost", "127.0.0.1", "[::1]"].includes(host ?? "");
  if (lan || localWeb) return `http://${host}:8000`;

  // A tunnel host reaches Metro, not the PC's separate analysis server.
  throw new Error("분석 서버 주소를 자동으로 확인할 수 없어요. 같은 Wi-Fi에서 Expo를 다시 연결하거나 서버 주소 설정을 확인해주세요.");
}
