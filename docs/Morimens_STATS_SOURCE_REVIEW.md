# 스탯 시뮬레이터 데이터 출처 및 검증 (P3 v7)

## 확보된 데이터
- `data-source/game.json`의 SKeyDB 원본 revision: `6d5773b851cd01a60611c7691ffd73cc50070f72`.
- 62종 모두 baseStatsLv1, statScaling, substatsLv1, substatScaling, releaseDate 존재. 3개 기초 스탯과 8개 부가 스탯의 필드가 모두 있음.
- SKeyDB의 공개 자료는 공식 게임 API가 아니라 커뮤니티 데이터이며 기존 credits.html의 출처/라이선스 유지. https://github.com/dansa/SKeyDB (정확한 pinned revision의 웹 접근은 실패).
- flinlabs Team Builder의 공개 stats.ts (https://github.com/flinlabs/morimens-team-builder/blob/main/lib/stats.ts)는 SKeyDB 기반. 독립 데이터 출처로 볼 수 없음.
- Gacha.gg 24 (https://www.gacha.gg/morimens/characters/24)는 무장비/무특성 기준 Lv.1/60/90 수치를 공개. 데이터 계보가 독립적인지는 미확인.

## 후보 기초 성장식
장비·특성·기타 보너스가 없는 기초 능력치 = ceil((primaryScalingBase + level) × statScaling). 부동소수점 오차 방지는 구현 시 별도 고려.
현재 저장 데이터의 62×3개 Lv.1 수치 186개가 모두 일치. 24의 Lv.1/60/90의 CON 35/132/182, ATK 45/168/231, DEF 20/76/105도 Gacha.gg에 표시된 값과 일치. 이 결과는 무보정 기초 스탯의 교차 대조이며 게임 실측 또는 모든 성장/계령 구간 검증은 아님.

## 별도 확인 사항
- Gnostic Potential: 공통 보너스 레벨과 개별 스탯 표시값을 중복 합산하지 않음. 한정 34종의 defaultPrimaryStatBonusLevel=10. 28종에는 값 없음. 이전 합의한 한정 5 고정 정책 유지. 실제 게임에서 기본 스탯이 보너스 포함인지 확인 필요.
- 부가 스탯: 24의 CritRate 초기 6.6, 증가계수 1.6; AliemusRegen 초기 0.4, 증가계수 0.4. Gacha.gg는 계령 4 이후의 단계에 이 보정을 표기. 적용 시점/횟수/단위와 예외 각성체를 게임에서 대조해야 함. 레벨당 선형이라고 가정 금지.
- 레벨 상한과 계령의 대응: 외부 계산기의 표현 방식이 다르므로 기존 0~15 정책과 혼동 금지.
- 영혼 단련의 Astral Reign 환경 보정, 명륜 및 비밀계약 주/부 옵션, 결속 주 옵션 50% 보정, 세트/명륜 효과는 출처별로 분리.
- 도어세인의 식전 의례는 스탯 간 보정, 카이커스의 반항의 가시는 기본 타격의 반격 계수 보정. 동일 단계에 무조건 합산 금지.
- 필요 검증: 게임의 무장비 스탯 화면(각성체 레벨 1/60/80/90, 계령/공통 특성 수준 명시), 특정 계령 전후, 명륜 1장/2장, 비밀계약 및 결속 전후. 실제 적용 수치가 확인되기 전 전체 계산 결과를 확정하지 않음.

이번 P3 v7에서는 시뮬레이터 UI 또는 미검증 성장/계령 수식의 운영 코드 구현을 수행하지 않음.
