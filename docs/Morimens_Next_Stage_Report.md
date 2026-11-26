# Morimens — 정적 사이트 / 스탯 시뮬레이터 개발 후보

기준: Morimens_P3_revision_v7.zip, Morimens_Next_Development_Spec_v1.md. 원본 ZIP 및 원본 game.json/translations.json은 변경하지 않았다. 새 정적 프로젝트만 별도 구성했다. 배포 완료본이 아니다.

## 구현
- `static/main.tsx`, `vite.static.config.ts`, `scripts/prepare-static.mjs`: Vite 정적 진입점, repository base 경로, 원본 자료의 활성 manifest 및 SHA 검증, 이전 planner/index.html 해시 진입 호환.
- `.github/workflows/pages.yml`: 공개 저장소 표준 Linux runner, npm ci, 단위/통합/Python 테스트, 전체 타입 검사, 정적 빌드, Playwright HTTP smoke, 검증 성공 및 main + PAGES_RELEASE_READY=true 조건에서만 Pages 배포. CI는 작성만 했으며 원격 실행하지 않았다.
- 새 root package.json / lock: 기존 lock을 기반으로 npm --package-lock-only --offline으로 React/Vite/TypeScript 의존성만 남김. 실제 npm ci와 production build는 DNS/캐시 제약으로 미검증.
- 운영 저장: 실제 morimens.dzone.v2 저장 키, 이전 기록 명시적 이관, Web Locks 및 IndexedDB recovery, 백업/복원 UI, 제한 저장 확인. fixture 저장소와 분리. 운영 브라우저에서 영구 저장·archive 복구를 직접 검증하지 못함.
- 도감 4종, 덱 PNG 내보내기, 장착 해제, SR/R 일괄 등록 버튼 연결. SR/R 개별 선택 대화상자, 전체 KR/EN 전환, 기존 기능 전수 추적·검증, 캐시 fallback 연결은 남음. 이관한 신규 화면 전체 E2E도 남음.
- `lib/planner/domain/simulator`: 원본 초기값, 레벨별 무보정 기초 성장, 두 명륜, 비밀계약, 결속, 도어세인·카이커스 부분 계산. 미검증 계령/잠재력/영혼 단련/세트/명륜 성능 효과는 최종값에 합산하지 않음. 전체 스탯은 부분합이며 최종값 null. 실제 게임 대조 필요.
- `features/simulator/SimulatorPage.tsx`: 보유/가상 토글, 독립 세팅 저장 키, 실제 보유 정보 읽기, 가상 성장/장비/파츠 편집, 가상 결속, 환경, 덱 명륜 불러오기, 출처별 수치, 내보내기. 세션 복원 입력, 저장 레코드의 전체 검증, 가상 세트 선택 UI 등은 남음. 소유 변경으로 사용할 수 없는 장비 선택은 다시 선택해야 함. 시뮬레이션 전체 백업은 개인 기록 백업과 별도 파일.
- `tools/catalog_editor.py`: 기존 GUI/JSON 편집 유지, 변경 diff 및 Git 상태 표시, 명시적 이름 변경 시 기존 공개 이름 override 해제. 구조화 스킬/스탯 폼 및 Git commit/push UI 미구현.
- 공개 이름: 기존 제공 snapshot revision 1의 override 1개를 정적 파일로 포함. 실제 운영 DB 최신 상태와 대조하지 못함. 기존 D1/인증/호스팅 설정은 후보에서 제외. 과거 레거시 계산·검증 소스와 이름 서비스 단위 테스트용 SQL만 보존하며 Pages 결과물에는 포함하지 않음.

## 검증 (실행 완료)
- planner 테스트 84/84 (신규 7 포함), 레거시 단위 14/14, Python 5/5. D1 통합 테스트는 정적 운영 범위에서 제외했고 독립 실행하지 않았다.
- 핵심 lib/planner, stores, model/navigation/autosave TypeScript strict/noEmit 통과 (전역 TypeScript 사용; React 전체 타입 검증 아님).
- 정적 자료 준비 및 검사 성공: 12,022,005 bytes, 활성 manifest hash 3종 대조, 금지 경로 점검. 실제 Vite 산출물 검사는 아직 아님.
- 오프라인 Chromium React 16 UMD에서 시뮬레이터 보유/가상 전환, 가상 레벨 변경 및 실제 기록 불변, 1440/768/390/320px 총 5 화면의 가로 넘침/이미지 검증 성공. 실제 HTTP 운영, React 19, 외부 폰트, IndexedDB/Web Locks 통합 검증이 아님. 화면 캡처는 이후 도감/PNG/편집기 보완 전 시뮬레이터 화면이다.
- Python 편집기 기존 5개 테스트 재실행. 추가 Git GUI 조작 자체 미검증.

## 배포 차단 사항
- GitHub 연결 계정 확인, 접근 가능한 morimens 검색 결과 없음. 현재 제공된 GitHub 연결에는 저장소 생성/Pages 설정 기능 없음. 원격 생성·push·배포는 하지 않았다.
- 공개 저장소 및 Pages의 게임 이미지/텍스트 재배포 권한 확인 필요. 커뮤니티 자료 라이선스가 게임 원본 이미지의 권리를 부여하지 않는다.
- 새 운영 원본으로 복원할 기존 사용자의 기록은 이전 사이트에서 먼저 백업해야 한다. 출처(origin) 변경으로 기존 localStorage 자동 이전 불가.
- PAGES_RELEASE_READY는 권리 확인, CI 통과, 회귀 검증 후에만 true로 설정한다. 현재는 배포 보류 상태.
- 월 비용 0원 조건: 공개 저장소, 표준 GitHub-hosted runner, github.io 주소, 유료 서버/DB/API 미사용. 무료 한도와 정책 변경은 별도 고려.
