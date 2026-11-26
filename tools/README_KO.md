# Morimens 로컬 카탈로그 편집기 (1차)

웹 관리자 기능이 아니라 프로젝트 폴더에서 실행하는 독립 로컬 Python 프로그램입니다. Python 3.10 이상(표준 tkinter), Node.js 22.13 이상 필요. pip 설치 및 npm 의존성 설치는 필요하지 않습니다. Linux는 tkinter가 별도 패키지일 수 있습니다. 운영 사이트/DB/개인 저장에는 연결하지 않습니다.

## 시작

프로젝트 루트에서 `python tools/catalog_editor.py` (Windows: `py tools/catalog_editor.py`).

왼쪽에서 character / wheel / key 및 검색어를 선택합니다. 기존 항목 클릭 또는 신규 항목 버튼. 한국어·영어 이름, 출처/수정 사유, 이미지 선택을 사용합니다. 나머지 데이터는 JSON 영역에서 수정합니다. 기존 원본/효과 ID는 바꾸지 마십시오. 신규는 사용하지 않는 UI ID를 제안하며, 실제 원본 source ID는 확인된 자료에서 입력합니다. 새 각성체의 sourceIndex 및 특성·스킬·계령 효과, 신규 명륜의 sourceIndex 및 효과 레코드, 신규 은열쇠의 keyDetails를 입력합니다. 확인하지 않은 능력치/효과를 임의로 채우지 않습니다. 기존 항목을 JSON 내보내기로 구조 참고할 수 있습니다. 신규 레코드로 복제할 때는 반드시 실제 출처 및 모든 새 ID와 참조를 확인해야 합니다. 모든 번역 필드는 필요 시 JSON에서 수정합니다. 기존 번역이 생략되면 삭제하지 않습니다. 기존 명칭의 공개 이름 오버라이드는 별도로 남아 있을 수 있습니다.

검증만 버튼은 임시 작업본에서 기존 데이터 빌드/이미지 생성/활성 manifest 해시 및 로더 구조 검증을 수행합니다. 검증 및 반영은 사용자 승인 뒤 그 결과를 로컬 파일에 반영하고, 이전 파일을 `.catalog-backups/`에 보관합니다. 게임 내용의 정확성을 자동으로 판단하지는 않습니다. 사이트 배포/운영 인증/DB 변경 없음. 동시 실행하지 말고 개발 서버와 다른 편집기를 닫은 후 사용하십시오. 일반 실행 오류에는 롤백을 시도하지만 강제 종료/전원 장애 시 여러 파일의 완전한 원자성은 보장하지 않습니다. 원본 ZIP은 별도로 보존하십시오. 복구할 때 `.catalog-backups/<timestamp>/changes.json`의 changed 목록에 대응하는 백업 파일을 복원하고 created에 나열된 파일만 제거합니다. 백업 자체를 외부 배포에 포함하지 마십시오.

## 명령행 (GUI 없이 가능)

```
python tools/catalog_editor.py list character
python tools/catalog_editor.py export c1 c1.json
python tools/catalog_editor.py new wheel new-wheel.json
python tools/catalog_editor.py import c1.json --edit c1
python tools/catalog_editor.py import c1.json --edit c1 --apply
python tools/catalog_editor.py import new-wheel.json --image new-wheel.webp
python tools/catalog_editor.py import new-wheel.json --image new-wheel.webp --apply
```

--apply가 없으면 검증만 실행. JSON에서 sourceNote를 채우십시오. 이미지 선택은 WebP/PNG/JPEG만 지원(파일 헤더 및 크기 검사, 전체 픽셀 디코딩은 별도 확인). 검증·반영 이후에는 `npm run test:planner`, `npm run test:legacy`, `npm run build`와 실제 브라우저 검수를 거쳐 별도로 배포합니다. CLI에서 기존 ID를 편집할 경우 --edit에 정확한 기존 ID를 지정합니다. 신규 등록은 --edit 미사용.

## 1차 도구의 범위

- 기본 이름/이미지 GUI, 세부 JSON, 가져오기/내보내기, 검증 및 적용, 백업 지원.
- 각성체 스킬을 개별 폼으로 편집하는 기능, 외부 DB 자동 동기화, 이미지 미리보기, 복구 GUI, 여러 항목 일괄 가져오기, 출처 내용의 자동 검증은 미구현.
- 기존 라이선스/출처 표시를 유지하고, 새 자료의 권리 및 출처는 사용자가 확인합니다.
