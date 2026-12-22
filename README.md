# DOT — 이서라

현재 배포된 버전 3의 정적 웹사이트 소스입니다.

- dist/index.html: HTML, CSS, JavaScript
- 별도 패키지 설치 없이 브라우저에서 실행할 수 있습니다.

## 실행

macOS: open dist/index.html

로컬 서버가 필요한 경우: python3 -m http.server 8000 --directory dist

## 아직 구현하지 않은 아이디어

- 물리 효과 기반의 Dot GNB 및 모바일 기울기 센서
- 경험별 초점/빛을 이용한 탐색과 GitHub 연결

Sites 배포 설정과 Git 인증정보는 이 로컬용 압축 파일에 포함하지 않았습니다.
