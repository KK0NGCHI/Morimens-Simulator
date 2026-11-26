# Morimens-Simulator — 최초 배포 및 운영 안내

현재 상태: 초기 저장소. 전체 정적 사이트 후보 소스의 최초 Push 및 CI 검증이 필요합니다. 이 문서 자체는 배포 완료를 의미하지 않습니다.

## 최초 업로드 (한 번만)
1. 게임 이미지와 텍스트의 공개 재배포 조건을 확인합니다.
2. GitHub Desktop에서 이 저장소를 Clone합니다.
3. ChatGPT에서 제공한 Morimens_Next_stage_candidate.zip을 풀고, 내부 morimens 폴더의 내용 전체(숨김 .github 폴더, .gitignore 포함)를 복제한 저장소의 최상위에 복사합니다. 기존 .git 폴더는 그대로 둡니다. ZIP 파일 자체를 커밋하지 않습니다.
4. Changes에서 개인 기록, 인증 정보, 백업, 과거 ZIP 등이 없는지 확인합니다. Commit to main 후 Push origin을 누릅니다.

## Pages 활성화
- Settings → Pages → Build and deployment → Source: GitHub Actions.
- Actions → Static validation and Pages에서 validate 작업을 확인합니다.
- 최초 CI 성공 및 권리 확인, 로컬 검수 후 Settings → Secrets and variables → Actions → Variables → New repository variable에서 PAGES_RELEASE_READY 값을 true로 등록합니다.
- Actions → Static validation and Pages → Run workflow → main → Run workflow.
- validate와 deploy가 모두 성공해야 실제 배포 완료입니다.
- 예상 주소: https://kk0ngchi.github.io/Morimens-Simulator/ (배포 전에는 작동하지 않을 수 있습니다.)

## 검수
- 기존 사이트에서 개인 기록을 백업한 뒤 별도 브라우저/프로필에서 새 사이트를 시험합니다. 주소가 달라지면 로컬 저장소는 자동 이전되지 않습니다.
- D-Zone: 각성체·명륜 장착 제한, 계역 필터, 덱 저장, PNG 내보내기.
- 보유 관리: 등록/해제, 계령 수정, 라모나 계령 공유, 새로고침 후 유지.
- 비밀계약: 프리셋·주/부 옵션·결속 계산, 저장.
- 도감: 목록, 상세, 이미지, 강화 설명, 뒤로/앞으로 가기.
- 시뮬레이터: 보유/가상 전환, 가상값 변경이 실기록에 반영되지 않는지 확인. 아직 계령/잠재력/조건부 효과 등 미검증 계산은 최종 스탯이 아닙니다.
- 백업 및 복원: 원본 백업을 보관하고 테스트용 기록으로 복원 검증.
- 모바일: 5탭, 가로 넘침, 팝업 및 터치 조작.

## 이후 업데이트
GitHub Desktop의 Fetch/Pull → 로컬 프로젝트에서 `python tools/catalog_editor.py` (Windows에서는 `py tools/catalog_editor.py`) → 검증 및 저장 → Changes 확인 → Commit → Push. Python 3.10+, Node.js 22.13+ 필요. 기능 수정은 별도 브랜치 및 PR을 권장합니다. main에 반영된 변경만 검증 후 자동 배포됩니다.

실패 시 Actions의 실패 단계 및 로그를 확인하고 수정합니다. 이전 정상 커밋을 revert하여 재배포할 수 있습니다. PAGES_RELEASE_READY=false는 이후 자동 배포를 멈추지만 기존 게시 사이트를 내리지는 않습니다.

무료 운영: 공개 저장소, GitHub Pages, 표준 Linux Actions, 기본 github.io 주소 사용. 유료 서비스는 추가하지 않습니다.
