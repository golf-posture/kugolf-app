# KUGOLF

정면에서 촬영한 드라이버 스윙 한 편을 분석하는 Expo 앱입니다. 영상을 올리면 8개 이벤트의 장면, 자세 점수와 교정·칭찬 피드백을 볼 수 있습니다. 풀스윙 화면에서는 재생 속도와 스켈레톤 표시를 바꾸거나 이벤트 프레임을 직접 조정할 수 있습니다.

## 1. 분석 서버 실행

분석용 PC에 백엔드를 받고 필수 가중치를 준비합니다. SwingNet과 골퍼 검출 모델의 위치, GolfPose 가중치 두 개를 `models/golfpose/`에 배치하는 방법은 [백엔드 설치 안내](https://github.com/golf-posture/golf-posture#빠른-시작)를 참고하세요.

```powershell
git clone https://github.com/golf-posture/golf-posture.git
Set-Location golf-posture
pixi install --locked
pixi run --locked start
```

PC에서 `http://localhost:8000/health`를 열어 `"status":"ok"`를 확인합니다. GPU를 사용할 때도 모델은 이 PC에서 실행됩니다.

## 2. 앱 실행

Node.js 24와 npm을 설치한 뒤 **새 터미널**에서 실행합니다.

```powershell
git clone https://github.com/golf-posture/kugolf-app.git
Set-Location kugolf-app
npm ci
npm start
```

iPhone과 Expo를 실행한 PC를 같은 Wi-Fi에 연결하고, 카메라로 터미널의 QR 코드를 읽어 Expo Go(SDK 54 호환 버전)에서 엽니다. PC 브라우저로 확인하려면 Expo 터미널에서 `w`를 누릅니다.

## 3. 영상 분석과 프레임 수정

1. **영상 불러오기 → 분석하기**로 MP4 또는 MOV 영상 한 편을 업로드합니다. 최대 30초·200MB이며 오른손잡이의 정면 드라이버 스윙을 기준으로 분석합니다.
2. **자세 진단**에서 10점 만점 자세 점수, 리듬, 교정 항목과 잘한 점을 확인합니다.
3. **풀스윙 → 이벤트 프레임 조정**에서 원하는 장면으로 옮긴 뒤 변경을 확인하고 재계산합니다. 앱이 같은 영상을 다시 전송하고, 서버가 수정된 프레임으로 점수와 피드백을 갱신합니다. **전체 초기화**로 최초 자동 검출 위치를 복원할 수 있습니다.

## 분석 서버가 다른 PC에 있을 때

기본 설정은 Expo를 실행한 PC의 LAN 주소와 8000번 포트를 사용합니다. 별도의 GPU PC를 사용한다면 앱 저장소의 `.env.example`을 `.env.local`로 복사하고 `EXPO_PUBLIC_API_URL`에 **아이폰에서 접속할 수 있는 분석 서버 주소**를 지정하세요. 같은 공유기라면 GPU PC의 LAN 주소를, 외부에서 접속한다면 사용 중인 VPN이나 API 터널 주소를 사용합니다.

서버 주소 뒤에 `/health`를 붙여 iPhone Safari에서 응답을 확인한 뒤 Expo를 재시작하고 앱을 Reload합니다. Expo의 `--tunnel`은 앱 개발 서버에만 적용되므로 분석 API 주소는 별도로 설정해야 합니다.
