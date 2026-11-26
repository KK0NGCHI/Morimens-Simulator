# GitHub Pages 무료 운영 준비 (후보판)

**공개 저장소 생성 전에 게임 원본 이미지·텍스트의 재배포 조건을 확인하십시오.** 기존 서비스 공개 이름 변경 기록도 최신 상태인지 확인해야 합니다. 아직 운영 배포를 승인할 수 있는 테스트가 전부 완료되지 않았습니다.

## 1. 로컬 검증

ZIP을 풀고 morimens 폴더에서 Node 22.13 이상, Python 3.10 이상을 사용합니다.

```sh
npm ci
npm test
npm run typecheck:static
npm run dev:static
```

개발 서버가 출력하는 주소의 루트에서 접속합니다. /preview가 아닌 루트가 새 정적 진입점입니다. GitHub Pages 하위 경로용 빌드는 CI에서 자동 설정됩니다. 기존 사이트의 기록은 별도 백업으로 옮기십시오. 이 후보판의 실제 운영 저장 기능은 아직 통합 검증이 필요합니다.

## 2. 공개 저장소 준비 (권리 확인 후)

https://github.com/new 에서 이름 `morimens`, Public, 초기 README 등의 자동 생성을 끈 빈 저장소를 만듭니다. GitHub Desktop을 사용해 ZIP의 morimens 폴더를 로컬 저장소로 만들거나 아래 명령을 사용합니다.

```sh
git init -b main
git add .
git diff --cached --stat
git commit -m "Initial static site candidate"
git remote add origin https://github.com/YOUR_ACCOUNT/morimens.git
git push -u origin main
```

YOUR_ACCOUNT는 실제 계정명으로 변경. 비밀 설정, 개인 백업, 과거 ZIP, 복구 폴더를 업로드하지 않도록 staged 파일을 확인하십시오. 제공 후보에는 기존 Sites 호스팅 설정, 계정 토큰, DB 데이터, 과거 내보내기 파일을 포함하지 않았습니다. 제공 게임 자료의 공개 권리 검토는 별도입니다.

## 3. CI 확인 및 배포

- Actions 탭에서 `Static validation and Pages`의 validate 작업 결과를 확인합니다. 실패하면 소스를 수정한 뒤 다시 실행합니다. 현재 로컬에서는 의존성 설치와 전체 빌드를 완료하지 못했으므로 최초 CI가 필요합니다.
- 권리 확인·기능 검수·개인 기록 백업 검증을 끝낸 뒤 Settings → Pages → Build and deployment → Source에서 GitHub Actions를 선택합니다.
- Settings → Secrets and variables → Actions → Variables에서 `PAGES_RELEASE_READY`를 `true`로 등록합니다. 그 전에는 워크플로의 배포 작업이 건너뛰어집니다.
- Actions에서 workflow_dispatch를 실행하거나 main에 변경을 push합니다. 성공 시 Actions의 deployment URL을 확인합니다.
- 이후 Python 도구로 파일을 수정하고 GitHub Desktop으로 diff 확인, commit, push. 검증이 통과한 main만 자동 반영됩니다.

## 4. Python 편집기

```sh
python tools/catalog_editor.py
```

로컬 데이터만 수정합니다. 변경 비교 및 Git 상태 버튼을 제공합니다. 기존 백업과 검증 기능은 유지합니다. Git 인증과 push는 GitHub Desktop에서 사용자가 직접 합니다. 게임의 신규 수치는 출처를 기록합니다.

## 5. 배포 이후 문제 발생 시

PAGES_RELEASE_READY를 false로 바꾸어 후속 자동 배포를 중지할 수 있습니다(이미 게시된 사이트를 내리는 기능은 아님). 문제가 있는 커밋을 revert한 뒤 검증 및 재배포합니다. 기존 개인 기록의 복원/롤백은 버전별 저장 형식을 확인하고 원문 백업을 사용합니다. 운영 서버나 유료 서비스는 추가하지 않습니다.
