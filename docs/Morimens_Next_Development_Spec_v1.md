# Morimens 다음 개발 명세 v1.0

- 작성 기준: 2026-11-26, `Morimens_P3_revision_v7.zip`
- 범위: P3 확정안 유지, P4~P8 잔여 이관, 스탯 시뮬레이터, Python 카탈로그 편집기 고도화, GitHub 기반 CI/CD 및 운영 이전.
- 상태: 구현 착수용 설계. 이 문서는 소스 수정 또는 운영 배포 결과가 아니다. 사용자 승인 대상과 검증 게이트를 구분한다.

## 1. 변경 기준과 개발 원칙

1. v7의 A 팔레트(종이색 #F5F3EF, 네이비 #344C64, 버건디 #7D4256, 황동 #876129, 본문 #24313E), 이미지 중심 그리드, 효과별 색상·볼드, 나눔스퀘어 네오 지정, 자동 저장, URL 해시 탐색을 유지한다. 실제 웹폰트 로딩은 검증 대상이다.
2. 각성체만 계역 → 등급 → 최신 출시일 → 안정적 ID 순으로 자동 정렬한다. D-Zone은 편성 가능 여부가 우선이다. 명륜·은열쇠 기존 순서는 변경하지 않는다.
3. 기존 게임 규칙, UI ID·source ID, 과거 저장·백업, 원본 이미지·라이선스를 유지한다. 목표 부 옵션, 파츠 메모, 보유 화면의 결속 사이드, 미기록 버튼은 이미 제거된 UI 정책을 유지한다. 과거 데이터는 삭제하지 않는다.
4. `/preview`는 샘플 기록 및 `morimens.preview.v4:` 네임스페이스를 사용하는 검수 화면이다. 운영 진입점은 아직 `/planner/index.html`이다. 미리보기 코드를 그대로 운영으로 바꾸거나 샘플 보유 기록을 실기록에 쓰지 않는다.
5. 스탯 수치, 적용 조건, 반올림, 단위의 근거가 없으면 추측하지 않는다. 확인된 기여량과 미확인 기여량을 구분한다. 수치의 정확성은 디자인 완료와 별도의 게이트다.
6. GitHub는 소스·카탈로그 버전의 기준 저장소가 되도록 한다. 개인 기록은 계속 브라우저에 보관한다. Python 도구는 로컬에서 실행한다. 웹 관리자 카탈로그 편집 화면은 만들지 않는다.

## 2. 현재 코드 및 미완료 범위

| 파일/기능 | v7 상태 | 다음 작업 |
|---|---|---|
| `features/preview/PreviewApp.tsx`, `navigation.ts` | 4탭 및 해시 탐색, fixture 연결 | 실사용 shell과 저장 adapter 분리, simulator route |
| `features/preview/{DeckPreview,CharacterPreview,CovenantPreview}.tsx` | 대표 화면 다수 기능 구현 | 원본 전체 기능 추적표에 따라 잔여 이관 |
| `lib/planner/domain/{growth,descriptions,deck-rules,wheel,covenant,bond,shared-exalt}.ts` | 공통 계산/검증 | 재사용, 필요한 순수 함수 추가 |
| `lib/planner/storage/`, `stores/planner-store.ts` | v4 저장, recovery, portable backup, 충돌 처리 기반 | 실제 브라우저와 운영 UI 연결, 전체 백업 UI |
| `app/api/names`, `app/api/admin`, `app/chatgpt-auth.ts`, `db/schema.ts` | D1 공개 이름 수정 및 Sites 인증 | 정적 전환 또는 별도 서버 유지 결정 |
| `tools/catalog_editor.py` | Tkinter+CLI 기본 정보/세부 JSON 편집 및 검증·백업 | 폼·diff·Git 연계·복구 개선 |
| `data-source/game.json`, `translations.json`, `public/planner/assets` | 원본 자료 | 출처 관리와 검증 강화, 기존 ID 유지 |
| `scripts/build-data.mjs`, `build-catalog-images.mjs` | hash manifest 및 ASCII 이미지 생성 | CI에서 결정적 빌드, base 경로 지원 |

v7 보고서상 planner 테스트 77개, Python 테스트 5개가 통과했다. React 16 오프라인 렌더링 기록은 React 19·vinext production build, 실제 IndexedDB/Web Locks, 실제 모바일 검증을 대신하지 않는다. 이번 명세 작성에서는 테스트를 다시 실행하지 않았다.

## 3. 스탯 시뮬레이터 — 기능 범위 (SIM)

### SIM-01 화면 진입

상단 기존 4탭에 `스탯 시뮬레이터`를 추가한다. 데스크톱 5탭, 모바일 하단 5탭(좁은 화면은 `스탯` 축약 가능). 탭 선택에 따라 좌표가 이동하지 않게 동일한 grid 기준을 사용한다. 제안 URL `#sim/owned/c1`, `#sim/virtual/c1`. 공개 URL에는 개인 프리셋·메모·보유 데이터 전체를 넣지 않는다. 뒤로/앞으로 가기, 직접 접속 및 새로고침 지원. D-Zone 멤버, 보유 상세에서 `스탯 시뮬레이터` 진입을 추가할 수 있다.

### SIM-02 두 모드

| 입력 | 보유 모드 (기본) | 가상 모드 |
|---|---|---|
| 각성체 | 보유한 각성체 | 전체 카탈로그 |
| 레벨 / 계령 | 실제 기록 읽기 전용 | 1~90 / 0~15 |
| 공통 특성 / 성장형 스킬 | 실제 기록 읽기 전용 | family·record ID에 따른 범위 |
| 명륜 | 보유 명륜 2장 이하, 실제 계령 | 미보유 포함, 슬롯별 계령 0~15 |
| 비밀계약 | 보유 상태 프리셋 또는 미장착 | 모든 프리셋 복사본 또는 새 가상 세팅 |
| 결속 | 기존 실제 결속 관계만 | 가상 적용 여부 토글 |
| 환경·전투 조건 | 선택 가능, 실기록 변경 없음 | 동일 |
| 원본 변경 | 없음 | 없음 |

보유 모드도 장비를 선택해서 비교할 수 있다. 보유는 실제 소유와 육성의 제약이지 반드시 D-Zone 현재 장착만 고정한다는 뜻이 아니다. `덱에서 불러오기`는 선택한 덱 멤버의 명륜 두 장을 가져온다. 비밀계약은 D-Zone 장착 필드가 없으므로 결속 프리셋이 있더라도 장착을 임의로 단정하지 않는다. 초기 제안으로 표시하고 명시적으로 선택한다. 일반 보유 프리셋도 결속 없이 장착 가능. 미분류 프리셋은 보유 모드 대상이 아니며 가상 모드에서 사용 가능하다. 다른 덱에서 사용 중인 보유 명륜은 비교 목적으로 선택 가능하되 사용 위치를 안내한다. 실제 덱을 변경하지 않는다.

가상 모드 최초 진입 시 보유 모드의 현재 세팅을 deep copy한다. 이전 가상 세팅이 있으면 그대로 복원한다. `보유 세팅 불러오기`는 사용자가 명시적으로 선택할 때만 현재 가상 세팅을 교체한다. 모드 전환은 상대 모드의 세팅을 덮어쓰지 않는다. 가상에서 선택한 미보유 각성체는 보유 모드로 돌아왔을 때 보유 모드의 마지막 각성체를 유지한다. 보유 각성체가 없으면 안내와 가상 모드 진입 버튼을 제공한다. 실제 기록이 변하면 보유 모드는 최신 스냅샷을 반영한다. 참조 항목이 삭제·미보유 전환되면 경고와 재선택을 제공하고 실제 기록을 자동 수정하지 않는다.

### SIM-03 육성/장비 규칙

- 레벨 1~90, 계령 0~15, 광기의 징조 1~12, 영혼 단련 0~10, 기초 능력치 잠재력 0~5(한정은 5 고정), 성장형 스킬 1~6. 고정형·스킬 종속 계령 효과에 독립 슬라이더 없음. 라모나와 회귀: 라모나 실보유 계령은 공유, 보유 여부 독립. 가상 단일 빌드는 실제 계령과 독립적이다.
- 명륜 0~2장. 동일 명륜 중복 장착 금지. SSR 2장 중 적어도 하나의 계령이 15여야 함. 가상 모드에서도 게임 규칙 준수. 임의로 계령을 올려 제한을 해소하지 않는다. 조력 ID는 시뮬레이션 각성체로 사용하지 않는다. 기존 D-Zone 전체 덱 중복 제약은 시뮬레이터의 순수 비교에 적용하지 않는다.
- 레벨과 계령의 실제 잠금 관계는 원본 자료/게임 검증 후 추가. 현재 독립 조작을 제공하되 확인되지 않은 조합에 대한 게임 내 가능 여부를 보증하지 않는다.
- 비밀계약 가상 세팅은 6파츠·주 옵션 후보 제한·강화 0~12·부 옵션 3개·단계 1~8을 지킨다. 가상 편집에 기존 프리셋 ID를 쓰더라도 별도 복사본을 수정한다. 세트 효과 발동 여부는 데이터와 조건을 확인한 후 판정한다.
- 결속은 주 옵션 기본값에만 +50%. 부 옵션·세트 효과는 미적용. 보유 모드에서는 `effectiveBond`와 `calculateCovenant` 사용. 가상 모드는 실제 bonds를 수정하지 않는 별도 계산 context로 처리. 결속 보너스를 이미 더한 값에 다시 1.5배 적용 금지.

### SIM-04 화면 구조

PC 3열을 기본으로 한다. 좌측 240~280px: 각성체 검색/선택, 프로필, 모드 토글. 중앙 가변: 육성, 명륜 2장, 비밀계약 프리셋/가상 편집, 일반/영혼 단련 적용 환경, 선택 가능한 전투 조건. 우측 300~360px: 결과 및 출처별 상세. 실제 컨테이너 너비에 따라 2열 또는 1열로 줄인다. 모바일은 상단 모드·프로필, 육성/장비, 결과 순이며 결과로 이동할 수 있는 작은 링크를 둔다. 별도 상단 홍보/검수 문구를 만들지 않는다.

결과는 기초 스탯 3종과 세부 스탯 8종을 기본으로 표시한다. `각성체 고유 보정`, `스킬별 보정`, `조건부 전투 효과`는 별도 섹션으로 구분. 수치 클릭/확장 시 출처별 증가량, 단위, 적용 근거, 미확인 상태 확인. 실제와 가상 두 모드의 차이(가상-보유)는 동일 각성체와 동일 환경에서만 계산하는 보조 기능으로 설계하며 1차 필수 기능은 아니다.

### SIM-05 상태 및 저장 계약

기존 PlannerV4를 읽는 순수 입력 어댑터와 별도의 시뮬레이션 저장소를 사용한다. 예시 타입(최종 구현 시 기존 ID 타입 재사용):

```ts
type Mode = 'owned' | 'virtual';
type SimWheel = { id: string; exalt: number } | null;
type VirtualBuild = {
  actorId: string;
  level: number;
  exalt: number;
  talents: Record<string, number>;
  skills: Record<string, number>;
  wheels: [SimWheel, SimWheel];
  covenant: { sourcePresetId?: string; snapshot: Preset } | null;
  bond: boolean;
  environment: 'normal' | 'astral-reign';
  conditions: Record<string, boolean | number | string>;
};
type SimSessionV1 = {
  schemaVersion: 1;
  mode: Mode;
  catalogVersion: string;
  ownedSelection: { actorId: string; wheelIds: [string|null,string|null]; presetId: string|null } | null;
  virtualBuild: VirtualBuild | null;
};
```

실제 구현에서는 모드별 환경/조건을 따로 저장하고, `ownedSelection`은 선택 ID만 기록한다. 실제 스탯 스냅샷과 시뮬레이터 입력을 합쳐 본 저장소에 쓰지 않는다. 제안 별도 키 `morimens.sim.v1` (검수 환경은 별도 prefix). 자동 저장, 오류 시 초안 유지, 별도 내보내기/가져오기 및 전체 백업 포함 정책을 제공한다. 기존 portable v4 백업의 계약을 깨지 않도록 별도 파일 또는 명시적 확장 포맷으로 설계한다. 시뮬레이터에서 기존 repository의 보유 수정·프리셋 수정·결속 명령을 호출하지 않는다. 저장 실패/두 탭 충돌은 실기록에 영향 없어야 한다.

과거 데이터에서 비어 있는 레벨은 0과 다르다. 신규 등록 기본값은 현 v7 정책을 유지한다. 구기록의 누락을 읽을 때 임시 기본값으로 표시하면 '입력 필요' 상태를 결과에서 구분하며 원본을 채우거나 사실로 계산하지 않는다. 원본 카탈로그 갱신 후 알 수 없는 ID와 이전 세팅을 삭제하지 말고 재선택하도록 안내한다.

## 4. 계산 엔진과 출처 검증 (CALC)

### CALC-01 자료와 신뢰도

기준 `data-source/game.json`, SKeyDB revision `6d5773b851cd01a60611c7691ffd73cc50070f72`. 각성체 62종의 `baseStatsLv1`, `statScaling`, `substatsLv1`, `substatScaling`, `primaryScalingBase`, `defaultPrimaryStatBonusLevel` 등을 사용한다. SKeyDB는 커뮤니티 자료이며 공식 API가 아니다. flinlabs Team Builder도 SKeyDB 계열이므로 독립 검증으로 계산하지 않는다. Gacha.gg는 추가 대조 자료이며 데이터 계보는 미확인. 게임 내 스테이터스 실측을 최종 확인 근거로 삼는다. 원본 자료를 배포할 권리와 정확성은 별개다.

신뢰도 태그는 `source-recorded`(원본 기록), `cross-checked`(다른 표시값과 대조), `game-verified`(게임 실측 및 조건 기록), `unverified`(근거 부족)로 구분. 실제 계산 결과의 상태 `complete`/`partial`과 별개로 기록한다. 자료 일치만으로 공식 확정이라고 표시하지 않는다.

### CALC-02 정규화 및 기초 성장

기초 3종 CON/ATK/DEF와 현재 `StatId` 8종을 확장한 시뮬레이터 전용 `SimStatId` 사용. 변환 매핑: CritRate→crit, CritDamage→critDmg, RealmMastery→mastery, DamageAmplification→amp, AliemusRegen→aliemus, KeyflareRegen→keyflare, SigilYield→sigil, DeathResistance→resist. 원본 키를 보존하고 표시 용어는 기존 `STAT_NAMES` 활용. % 값은 퍼센트포인트 단위(예: 5 = 5%)로 통일한다. 영역 숙련·광기 회복·은열쇠 충전은 원본의 단위/레벨 표현을 확인하며 퍼센트와 혼합하지 않는다. 부동소수점 오차는 경계 테스트를 통과하는 방식으로 처리하고 중간 단계마다 임의 반올림하지 않는다.

기초 성장식 후보: `ceil((primaryScalingBase + level) * statScaling[stat])`. v7 보고서에서 Lv.1 186개 및 「24」 Lv.1/60/90과 외부 표시값 대조가 완료되었다. 「24」의 체력 35/132/182, 공격력 45/168/231, 방어력 20/76/105를 golden fixture로 사용한다. 게임 실측 및 잠재력 미적용/포함 여부는 별도다. 보정 없는 수치와 실제 최종값을 구분한다.

### CALC-03 계령과 공통 특성

- `substatsLv1`에는 초기 보정이 이미 들어갈 수 있다. `substatScaling`을 캐릭터 레벨당 증가량으로 사용하지 않는다. 계령별 단계 테이블을 자료와 실측으로 작성하고 Lv.1 기준 보정과 중복 여부 확인. 명륜의 4~15 성장 규칙을 각성체에 그대로 적용하지 않는다.
- `gnostic_potential`의 공통 보너스 레벨과 개별 CON/ATK/DEF 값은 같은 효과의 다른 표현일 수 있다. 한정 34종의 UI 레벨 5와 원본 `defaultPrimaryStatBonusLevel=10`은 다른 개념이다. 두 항목 중 하나를 확인된 방식으로 적용하며 중복 합산 금지.
- 영혼 단련 0이면 효과 없음. 일반 환경에서 적용하지 않는다. Astral Reign에서만 원본 레코드의 확인된 효과를 적용한다. 전투 중 획득하는 광기·은열쇠 등은 정적 스탯에 더하지 않는다. 광기의 징조도 실제 적용되는 스탯 효과만 계산한다.
- 미확인 항목은 값 0으로 대체하거나 계산이 완료된 것처럼 출력하지 않는다. 확인된 부분합(예: 장비 기여량)은 표시하고 최종값은 '일부 계산' 또는 '확정 불가'로 구분한다.

### CALC-04 장비 및 스킬 규칙

1. 명륜 주 옵션은 기존 `wheelMainValue`, 효과 단계는 `wheelEffectRank`를 재사용. 옵션 이름·계수의 단위 일치 확인. 두 장의 기본 옵션과 항상 적용되는 효과를 분리.
2. 비밀계약은 `mainBase`, `subCurrent`, `bondBonus`, `currentTotal`을 재사용한다. 과거 목표값은 계산 제외. 세트 효과는 확인된 정적 효과/조건부 효과로 구분하며 미확인 효과는 제외 목록에 기재. 결속된 주 옵션은 실제 적용된 값을 고유 효과의 입력으로 전달(해당 효과가 장비 수치를 참조하는 경우).
3. 일반 스탯 효과, 특정 스킬 계수 변화, 전투 이벤트(자원 획득·적 상태·턴·중첩)를 구분한다. 도감의 설명 토큰은 표현용이고 수식 엔진으로 직접 사용하지 않는다. 자유 텍스트 자동 파싱 결과를 실제 보정으로 등록하지 않는다.
4. 고유 규칙은 원본 레코드 ID로 등록한다. 예: `enlighten.doresain.feasts-overture`(도어세인 계령 1, 식전 의례)는 자기 및 명륜·비밀계약의 크리티컬 피해 1%마다 크리티컬 확률 +0.1%p. 입력은 명시된 범위의 크리티컬 피해를 중복 없이 합산한다. 120% → +12%p. 실제 상한/동적 전투 적용 범위는 실측 검증. `talent.caecus.rebellious-spikes`(카이커스 고유 특성)는 검은 인장 드롭 1%당 기본 타격 반격 계수 +1%p; 전역 스탯이 아니라 타격 보정에만 반영. 예: 검은 인장 24% → +24%p. 계령 효과와 스킬별 성장 수치 참조를 원본 ID로 연결한다.
5. 규칙별 적용 시점, 대상, 입력 stat, 출력 stat/skill, 연산(+/비율/교체/상한), 조건, 근거 ID를 기록. 입력·출력 의존 그래프를 검사하고 순환 참조는 오류로 표시한다. 계산 결과에 기여량을 중복 등록하지 않는다. 정적/조건부 보정과 전투 피해 공식은 별도 계층. 1차 범위에는 전체 전투 턴·적 AI·DPS 최적화는 포함하지 않는다.

### CALC-05 순수 계산 계약 및 파일 설계

```
lib/planner/domain/simulator/
  types.ts             # 입력, stat 단위, 신뢰도, 결과
  actor-stats.ts       # 원본 정규화, 기초 성장
  progression.ts      # 계령·특성 보정
  equipment.ts        # 명륜/비밀계약/결속 기여량
  rules.ts            # 명시적 effect ID 규칙 registry
  conditions.ts       # 환경·전투 조건
  calculate.ts        # 계산 순서, 기여량 집계, 미확인 목록
  validate.ts         # 범위/장착/단위/참조 검증
features/simulator/
  SimulatorPage.tsx
  ModeSwitch.tsx
  ActorPicker.tsx
  ProgressionPanel.tsx
  EquipmentPanel.tsx
  CovenantDraftEditor.tsx
  ResultPanel.tsx
  StatBreakdown.tsx
stores/simulator-store.ts
 data-source/stat-rules.json  # 확인된 수식/단계/근거 metadata (제안)
 tests/unit/simulator-*.test.ts
 tests/fixtures/stat-verification/
 tests/e2e/simulator.spec.ts
```

`calculate(input, catalog, rules)`는 DOM·localStorage·네트워크에 의존하지 않고 입력을 변경하지 않는다. `result`는 stat별 `{knownValue, totalValue: number|null, unit, status, contributions[]}`와 `skillModifiers`, `unresolved`, `catalogVersion`, `ruleVersion`을 반환한다. contribution에는 source ID, 설명, 연산, 적용된 입력·출력 및 근거가 포함된다. 불완전한 경우 totalValue=null이 허용된다. 단위가 다른 값은 합산하지 않는다.

### CALC-06 게임 실측 검증 자료

사용자가 제공할 수 있는 게임 스테이터스 캡처의 필수 기록: 각성체, 게임 버전/날짜, 레벨/계령, 공통 특성, 명륜 ID 및 계령, 비밀계약 파츠와 결속, 환경, 전투 버프 유무. 가능하면 동일 캐릭터의 단일 요소 변경 전후 캡처를 사용한다.

우선 검증 세트: 「24」 기초 성장 Lv.1/60/80/90 중 확보 가능한 구간, 일반·한정 각성체의 잠재력 비교, 계령 0/1/3/4/7/15 및 각 증가 단계 전후, 영혼 단련 일반/전용 환경, 명륜 0/3/4/15, 두 장 장착, 결속 전후. 도어세인 식전 의례와 카이커스 반항의 가시를 별도 검증. 이미 육성한 캐릭터를 낮출 수 없으면 다른 계정/공개 자료 등 확인 가능한 샘플 사용; 없는 실측은 명시적으로 미확인 처리. 레벨/계령 값을 일괄 추정해서 채우지 않는다.

## 5. 로컬 Python 카탈로그 편집기 v2 (EDIT)

### EDIT-01 기능

기존 `tools/catalog_editor.py`의 Tkinter GUI·CLI와 백업 방식 재사용. 사이트 자체에 관리자 카탈로그 페이지를 추가하지 않는다. 각성체/명륜/은열쇠의 목록, 검색, 추가·수정, 이미지 미리보기 및 변경, 출처 URL/버전/확인일, 변경 사유, 영문·한국어 이름을 제공한다. 기존 ID 수정 금지. 신규 ID는 충돌 없는 값 제안, source ID는 출처에서 확인, 미존재·중복 참조 및 미검증 수치 안내. 삭제 기능은 기본 범위에서 제외하고 필요시 별도 승인·폐기 정책.

세부 폼: 각성체 기본 정보·기초/세부 스탯·성장 계수·특성 family·스킬·계령·강화 patch; 명륜 등급·주 옵션·효과/성장·전용 정보; 은열쇠 효과 및 이미지. raw JSON 편집과 구조화된 JSON import/export 유지. 알려지지 않은 필드를 왕복 보존. 고유 효과 registry의 근거 자료를 함께 입력 가능하도록 하되 수식 자동 생성은 하지 않는다. 신규 스탯 자료의 검증 상태를 별도 metadata로 기록한다.

### EDIT-02 검증 및 반영

임시 작업본에서 ID·참조·타입·범위·성장 배열·번역 placeholder·이미지 전체 디코딩·manifest 해시 검증 및 데이터 빌드. 기존 레코드 수치·효과의 의도치 않은 변경과 삭제 확인. 검증 결과와 변경 전후 diff를 보여준다. `검증 및 반영` 승인 후 `.catalog-backups/`에 원문/changes.json 저장 후 파일 반영. 복구 버튼 추가. 다중 편집 방지 및 중단 후 복구 절차를 마련한다. 파일시스템 전체의 원자적 변경을 보증하지 않는다.

### EDIT-03 Git 연계

- 초기에는 일반 Git CLI 또는 GitHub Desktop 사용. 편집기에서 원격 업로드를 자동 실행하지 않는다. `git status`, 변경 파일 목록, diff 및 HEAD 표시를 우선 제공. 사용자가 별도 승인 후 commit/push.
- 이후 편집기에서 Git 작업 지원 시 현재 branch와 upstream, 원격 변경 감지, 스테이징 대상 파일 whitelist, 커밋 메시지, push 결과를 표시. 자동 force push, 자동 rebase, 충돌 자동 덮어쓰기 금지. 인증은 OS 자격 증명 관리자/GitHub Desktop 또는 정상 Git 인증 사용. PAT를 코드·로그·설정 파일에 저장하지 않는다.
- 사용자가 카탈로그 변경 branch를 만들기 전 최신 main 동기화. AI의 코드 변경 branch와 분리한다. 데이터·이미지 변경이 겹치면 ID 기반 diff를 검토하여 수동 병합.
- tracked source는 `data-source/`, 원본 이미지, 코드·테스트·출처 metadata·라이선스. 현재 v7이 포함하는 생성물은 초기 baseline에서는 보존하고 CI 결정적 생성 검증 후 추적 정책을 변경한다. hash JSON, ASCII alias, 이름 카탈로그는 CI에서 재생성하며 이전 캐시와 호환되도록 정리 정책 작성. ZIP, work/ 캡처·로그, `.catalog-backups/`, 개인 백업·키·DB dump를 Git에 넣지 않는다. 생성물을 제거할 때 원본 이미지와 혼동하지 않는다.

## 6. GitHub 운영 및 배포 (DEP)

### DEP-01 구조 결정

GitHub를 source of truth로 하는 것은 확정 제안. 실제 호스팅은 다음 두 경로 중 선택한다.

**권장 경로 A: GitHub Pages + React/TypeScript/Vite 정적 앱.** 카탈로그 편집과 공개 이름 관리가 Git/Python으로 충분하다는 사용자 승인 시 선택. 핵심 D-Zone·보유·비밀계약·도감·스탯 계산은 브라우저 실행이므로 적합하다. 기존 이름 API/관리자 인증/D1은 정적 Pages에서 실행 불가. 먼저 공개 이름 override를 별도 백업하여 검토하고 정적 데이터에 이관하거나 정적 공개 override 파일로 유지한다. 기존 dynamic API 기능을 폐기하는 것은 별도 승인 대상이다. 과거 서버 코드·설정은 보존 branch/tag로 유지한다. Pages는 Python 서버를 실행하지 않지만 로컬 편집기와 Actions에서 Python 검증을 실행하는 것은 가능하다.

**경로 B: GitHub + Cloudflare Workers(또는 정적 Pages와 별도 Worker API).** 공개 이름 API/DB/실시간 관리자 기능을 계속 사용해야 할 경우 선택. Git push 자동 배포가 가능하나 기존 Sites 전용 binding·헤더 인증을 새 Worker가 그대로 신뢰해서는 안 된다. 실제 Cloudflare 계정/DB 소유권, D1 접근·내보내기, 새로운 신뢰 경계, 인증 및 환경 변수를 검증하고 이전 또는 유지. DB 자동 migration/운영 쓰기는 별도 승인. 이 구조는 기존 기능 보존에 유리하지만 운영 복잡도가 증가한다.

현재는 GitHub 저장소와 Pages 정적 빌드 검증 branch를 먼저 준비할 수 있다. 기존 운영 서버/API는 변경하지 않고, A의 정적 전환 및 실제 cutover는 이름 override 백업과 사용자 승인 후 진행한다. GitHub repo 이름, public/private, URL, 커스텀 도메인 및 실제 Cloudflare 접근권은 미확정. 공개 GitHub Pages에는 개인 기록/비공개 데이터를 포함하지 않는다. private repo Pages 지원은 GitHub 요금제 조건 확인. 게임 자료의 재배포 권리도 확인한다.

### DEP-02 파일 구조 및 경로

정적 경로 A: React 19 유지, 별도의 `vite.static.config.ts`, `index.html`, `src/main.tsx` 또는 동등한 별도 정적 entry. 현재 `vite.config.ts`는 vinext/Sites/Cloudflare 전용이므로 바로 재사용하지 않는다. 검증된 `features`, `lib/planner`, `styles`를 공유하고 운영 store adapter를 연결. 서버 import가 브라우저 번들로 유입되지 않도록 경계 검사. `build:static`, `dev:static`, `preview:static` script 제안. 원래 server build와 lockfile은 별도 branch에서 유지. 정적 앱은 단일 hash router로 `#deck`, `#inventory`, `#covenant`, `#codex`, `#sim`을 제공. `/planner/index.html#...` 및 기존 상세 해시를 bridge로 변환. repo Pages의 `/REPO/` base와 커스텀 도메인의 `/` 모두 검증. `imagePath`와 `loadPreviewModel`의 `/planner/` 하드코딩을 공통 base resolver로 수정하고 폰트·PNG export·manifest/cache·worker fetch·이전 주소까지 점검. 사용자 기록을 URL에 포함하지 않는다.

### DEP-03 CI/CD

초기에는 private 또는 승인된 공개 repository에 v7 baseline을 정리하여 commit, tag `baseline-p3-v7`. `main`은 검증·승인된 상태, `feature/*`는 개발, `catalog/*`는 데이터 변경. GitHub Actions PR 검사 + main 배포. branch protection을 지원하는 설정에서 필수 검사 및 병합 제한 활성화. 지원하지 않는 계정은 수동 승인으로 대체. PR CI는 읽기 최소 권한, deploy job만 Pages write/OIDC 권한(필요한 환경에서), 공식 action의 검토된 버전/SHA 사용. Node >=22.13 중 lockfile과 Vite 요구사항을 만족하는 버전, Python 3.10+, npm ci 사용. 다음 순서를 강제한다.

1. clean checkout → 의존성 설치 → 데이터/이미지 build 및 ID·출처·참조 검사 → Python unittest.
2. planner 및 legacy unit/integration → typecheck → lint → 실제 React 19 static production build (B는 server build와 local D1/auth test 추가).
3. 정적 산출물 HTTP serve → Playwright desktop/mobile, hash route/reload, image requests, data cache/manifest, storage/backup/import, UI 회귀 및 simulator 검증.
4. 테스트 실패 시 publish 금지. 성공 artifact만 Pages 또는 승인된 Worker에 게시. 같은 브랜치 동시 배포 serialize, 오래된 배포가 새 배포를 덮지 않게 처리. 미완료 PR의 미리보기는 운영 개인 저장소와 분리한다.
5. 성공 commit SHA·catalog version·rule version·배포 URL 기록. 문제 시 마지막 정상 commit으로 revert하고 CI 재배포. 배포 롤백은 브라우저 저장 스키마 롤백과 별개. 구버전이 v4를 못 읽는 문제를 별도 시험한다.

실제 GitHub 저장소 이름이 결정되면 `.github/workflows/ci.yml`, `deploy-pages.yml`(A) 또는 별도 worker deploy workflow(B), `.gitignore`, `README.md`, `DEPLOYMENT.md`를 구현한다. 지금은 워크플로 실행/저장소 생성/커밋/배포를 하지 않았다.

### DEP-04 사용자 기록과 운영 이전

기존 운영 localStorage `morimens.dzone.v2`, 구버전 `morimens.dzone.v05`, v4 archive/recovery IndexedDB, 개인 메모·결속·프리셋 모두 보존. 브라우저 저장소는 origin(프로토콜/호스트/포트)별로 격리되므로 GitHub 도메인으로 바뀌면 같은 키로도 기존 기록을 읽지 못한다. 같은 origin을 유지하는 경우에도 v4 호환과 구 writer 차단을 별도 확인한다.

이전 전에 기존 사이트에서 완전한 개인 백업(참조 archive 포함)을 다운로드, 공개 이름 override 백업은 별도 파일로 생성. 신규 사이트에서 백업 검증·마이그레이션 미리보기·원문 복구 사본 생성 후 명시적 복원. v05/v2/v3/후보 v4/정식 v4 지원, 누락 ID 보존, 미기록 및 legacy 데이터 보존, 라모나 계령 동기화 규칙 유지. 해시·개수·대표 기록 비교 후 전환. 부분 복구 백업은 완전한 백업으로 표시하지 않는다. 개인 기록을 GitHub에 업로드하거나 다른 방문자와 공유하지 않는다. 샘플/검수 데이터는 명시적 별도 가져오기 없이는 운영에 포함하지 않는다. 전환 전후 일정 기간 기존 사이트를 읽기 가능한 상태로 보존하고 두 writer 혼용을 방지한다. 커스텀 도메인이 있다면 동일 origin 유지 가능성 확인. 기존 호스팅 접근·DB export 가능 여부는 미검증.

### DEP-05 AI 협업 및 라이선스

GitHub 연결/권한을 사용자가 승인하면 저장소 읽기, 변경 branch·commit·PR 작성 및 diff 검토가 가능한 작업 흐름을 사용한다(기능·권한 범위 확인 필요). 사용자 개인 기록에는 접근하지 않는다. 별도 빌드 환경에서 검증하고 main 병합/운영 배포는 승인된 절차에 따름. 채팅에서 실행 가능한 테스트와 CI 실행 결과를 구분한다.

기존 `public/planner/DATA-LICENSE.md`, `Morimens.Info.kr-DATA-LICENSE.md`, `credits.html` 보존. SKeyDB 및 커뮤니티 데이터 CC BY-NC-SA 4.0 조건 및 출처 표시 준수. 이 라이선스가 게임 아트·인게임 원문 또는 외부 자료에 대한 재배포 권리까지 부여하지 않는다. 공개 저장소/호스팅 전에 해당 자료의 이용 근거, 코드 라이선스, 나눔스퀘어 네오 사용·재배포 조건을 확인. 시크릿/개인 파일/내부 호스팅 식별자·설정 등 공개 불필요 항목을 점검하며 실제 인증 헤더·DB 정보·토큰을 공개하지 않는다.

## 7. 잔여 기능 이관 및 개발 순서

| 단계 | 작업 | 진입/완료 게이트 |
|---|---|---|
| N0 | Git baseline 정리, 라이선스·민감정보 검토, 실행 환경 확보, 별도 static build 실험 | 실제 npm 설치/React 19 빌드, HTTP 검수. repo 및 배포 권한 확인 |
| N1 | P3 UI 확정 및 P4~P6 이관: D-Zone PNG/전체 편성 관리, 보유 SR/R 일괄 등록, 도감 4종 상세, 비밀계약, 전체 설정/언어/저장 연결 | 기존 추적표에서 의도된 삭제 제외 모든 기능 검증, 운영 키는 검증 전 쓰지 않음 |
| N2 | 기초/장비 스탯 순수 모듈 및 출처 registry, 실측 fixture 확보 | CALC-01~06 기초/장비 테스트, 미검증 수치 부분 결과로 구분 |
| N3 | 스탯 UI 보유·가상 모드, 자동 저장, 장비/프리셋 복사, 고유 규칙 초기 구현 | 모드 격리·SSR·결속·라모나·고유 효과 테스트 및 화면 검수 |
| N4 | 계령/잠재력/환경 및 확인된 각성체·장비 고유 효과 확대 | 게임 실측 대조, 각 효과별 근거 및 커버리지 보고, 미확인 목록 |
| N5 | Python v2 폼/diff/Git 연계 및 CI/CD | 추가·수정·복구·ID 보호·Git 충돌 테스트, PR 검사 실패 시 배포 차단 |
| N6 | 통합/이전 리허설/사용자 검수 | P7 전체 테스트 및 개인정보·라이선스 검토, 공개 이름 API 정책 승인, 백업 roundtrip |
| N7 | 운영 전환 및 롤백 검증 | 사용자 승인 후 P8 배포, 새 URL/기존 URL, commit 및 catalogVersion 기록 |

N2/N5의 순수 모듈/도구 작업은 N0 환경 준비와 병행 가능하나 N7은 선행 게이트 통과 전 실행 금지. 기존 명세의 승인된 UI 변경(미기록·목표 등)은 테스트 기대값에 반영한다. 추가 요구사항은 아래 추적표 ID와 연결한다.

## 8. 요구사항별 테스트/승인 조건

| ID | 필수 검증 | 합격 조건 |
|---|---|---|
| SIM-01 | 탭/해시/새로고침/뒤로가기 | 모드·각성체 복원, 개인 데이터 URL 노출 없음 |
| SIM-02 | 보유·가상 전환, 실제 변경, 복사/복원 | 실기록 deep equality 및 저장 bytes 불변 |
| SIM-03 | 범위, 고정5, SSR 14+14 / 15+0 / 0+15, 중복 명륜, 결속, 라모나 | 올바른 입력만 계산, 불가 조합 안내 |
| SIM-04 | 320/390/768/1440px 및 키보드 | 가로 넘침/이미지 오류 없음, 조작 가능한 결과 상세 |
| SIM-05 | 새로고침·저장실패·다중탭·누락 ID·백업 | 실기록 오염 없음, 가상 초안 보호 |
| CALC-01/02 | 62×3 Lv.1 및 24 골든 fixture | 단위/올림 일치, source provenance 표시 |
| CALC-03 | 계령/특성/환경 | 미확인 수치를 0으로 간주하지 않음, 중복 보너스 없음 |
| CALC-04/05 | 명륜 0~15, 비밀계약, 결속, 도어세인+12%p, 카이커스 타격+24%p, 순환 검사 | 참조 수치/단위/조건·적용 대상 일치, 입력 불변 |
| CALC-06 | 게임 실측 자료 및 근거 coverage | 검증된 부분만 최종으로 표기; 나머지 명확히 분리 |
| EDIT-01/02 | 3종 기존·추가·잘못된 자료·복구·이미지·ID | 원본 손실/ID 재사용 없음, 실패시 반영 차단 |
| EDIT-03 | Git diff, 동시 변경, 비밀파일 제외 | 승인한 파일만 commit, 원격 충돌 강제 덮어쓰기 없음 |
| DEP-01/02 | Pages base /repo/ 및 root, legacy bridge, backend policy | 실제 HTTP 200 및 새로고침, API 폐기 승인 또는 유지 확인 |
| DEP-03 | 실제 CI / 실패 branch / rollback | 통과한 artifact만 배포 |
| DEP-04 | v05/v2/v3/v4 이전, archive 포함, origin 변경 | 레코드 비교 일치 및 복원 실패시 기존 데이터 보호 |
| DEP-05 | 권한 및 자료 이용 근거 | 개인 정보·시크릿 유출 없음, 승인된 변경만 반영 |

## 9. 사용자 결정 및 검증 필요 사항

- 확정: A 팔레트, 각성체만 자동 정렬, 로컬 Python 편집기, 시뮬레이터 보유/가상 토글, 기존 계산 모듈 재사용, 검증된 출처 우선.
- 기술 설계 제안: 보유 모드에서 장비 후보를 바꿔볼 수 있으나 실기록은 읽기 전용, 가상 세팅 별도 저장, 일반/영혼 단련 환경 분리, GitHub main+PR/CI 운영, Pages 정적 구조 우선 검토. 비교 열, 별도 전투 계산은 추후 확장.
- 사용자 승인 필요: 기존 실시간 공개 이름 관리자/API를 정적 데이터로 전환해도 되는지(이 결정에 따라 DEP A/B 선택), repository 공개 여부/계정·이름, 기존 주소 유지 또는 신규 주소, 자료 공개·재배포 범위, 최종 배포.
- 검증 필요: 계령별 세부 능력치 증가 단계와 초기값 중복 여부, 기초 잠재력 적용식과 반올림, 환경/스킬 효과 조건 및 게임 실측, 실제 React 19 생산 빌드 및 Web Locks/IndexedDB/폰트, 운영 이름 override export 및 DB 접근 가능성.

## 10. 검토 근거

내부 자료(실제 열람): `Morimens_P3_revision_v7.zip`의 package.json, vite.config.ts, app/page.tsx, app/preview/page.tsx, app/api/**, app/chatgpt-auth.ts, db/schema.ts, features/preview/model.ts 및 navigation.ts, lib/planner/domain/*, storage/schema-v4.ts 및 backup.ts, stores/planner-store.ts, data-source/game.json, scripts/build-data.mjs, tools 관련 문서, 라이선스 파일. `Morimens_STATS_SOURCE_REVIEW.md`, `Morimens_Catalog_Editor_Guide.md`, `Morimens_P3_revision_v7_report.md`, 기존 `IMPLEMENTATION_PHASES.md` 참고.

외부 문서(2026-11-26 조회):
- GitHub Pages 개요: https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
- GitHub Pages 생성/서버 언어 제약: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
- GitHub Pages Actions: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- Vite 정적 배포: https://vite.dev/guide/static-deploy
- Cloudflare Git integration: https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/
- MDN localStorage: https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage
- SKeyDB: https://github.com/dansa/SKeyDB (v7 보고서의 pinned revision; 이번 문서에서 해당 revision 전체를 새로 다운로드한 것은 아님)
- Team Builder: https://github.com/flinlabs/morimens-team-builder
- Gacha.gg 「24」: https://www.gacha.gg/morimens/characters/24

이 명세는 기존 v7 소스를 변경하지 않았다. 스탯 식의 전체 게임 검증, 배포 및 GitHub 쓰기 작업은 수행하지 않았다.
