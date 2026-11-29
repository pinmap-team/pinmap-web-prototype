# Button 계약

- 구현: ../../button-state.js, ../../design-alignment.css. app.html에서 map-live.js보다 먼저 로드한다.
- 기존 유형: primary `.filled/.ob-next/.cm-next`, secondary `.outlined/.tonal`, ghost `.textbtn` 및 아이콘 버튼, danger `.dtdelete`와 기존 삭제 확인 흐름.
- 입력: 실제 `<button>`, `disabled`, 접근 가능한 이름. 선택 토글은 `aria-pressed`, 펼침은 `aria-expanded`로 현재 상태를 표시한다.
- 비동기 API: `PinmapButton.run(button, task, busyLabel)` → task의 결과/오류를 그대로 반환한다. pending 중 disabled+aria-busy, 완료/실패 시 원래 disabled 및 aria-label 복원. pending 또는 disabled이면 재실행하지 않는다.
- 상태: default, pressed(:active), focus(:focus-visible), disabled(native), loading(aria-busy + 진행 표시). 오류 문구는 실제 호출부에서 처리한다.
- 크기: 실제 터치 박스 최소 44×44px, 일반 버튼 높이 44/48/56px. 시각적 아이콘 크기는 별도이며 겹치는 가상 터치 영역으로 늘리지 않는다.
- 가운데 정렬 버튼은 내용 묶음의 좌우 여백을 같게 하고, 아이콘·글자는 버튼의 시각적 중심에 둔다. 폴더의 `선택/취소`·`담기`와 캘린더 카테고리 칩은 대칭 패딩을 사용한다. 캘린더 아이콘의 기존 광학적 위치 보정은 내용 요소에만 적용한다.
- 마이 화면의 `즐겨찾기`와 `내 코스` 바로가기 카드는 아이콘과 글자를 각 카드의 가로·세로 가운데에 배치한다.
- 검증: 키보드 Tab 포커스, Enter 동작, 비활성 클릭 차단, 중복 호출 차단, 성공/오류 후 재사용 가능 여부. 자동 검사 tests/button-state.test.cjs.

정상 예:
```js
await PinmapButton.run(searchButton, () => searchPlaces(query), '장소 검색 중');
```
반례: CSS로만 흐리게 하고 클릭을 허용하기; 로딩 스피너만 보이며 중복 요청하기; 존재하지 않는 React Button을 import하기.

- 2026-11-19 로컬 정리: 초점은 추가 outline 테두리 대신 밝기 변화로 표시한다. 메뉴는 기존 배경 변화도 함께 사용한다. 원래 테두리·선택 표시는 유지하며 키보드 Tab·Enter로 같은 동작을 검증한다.

- 로딩은 공통 pm-spin(0.8초 linear), 16px 원형을 버튼 정중앙에 표시한다. 대기 중 기존 내용은 시각적으로 숨기고 aria-label로 동작을 설명하며 기존 버튼 크기와 중복 실행 방지를 유지한다. 모션 축소에서는 회전을 멈춘다. 화면·진행 상태의 로딩은 .pm-loading 안에 .pm-spinner를 놓아 중앙 정렬하고 처리 완료/실패/중단 때 제거한다.
