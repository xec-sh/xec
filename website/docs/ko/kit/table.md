---
title: "테이블"
description: "정적 테이블 렌더링, 정렬 및 필터링을 지원하는 대화형 탐색, 데이터 내보내기"
slug: "/ko/docs/kit/table"
locale: "ko"
canonicalId: "kit/table"
canonicalSha256: "83cdba564a02b1fe"
---

# 테이블 {#tables}

`table`은 데이터를 한 번 렌더링합니다. `interactiveTable`은 키보드 탐색, 선택, 정렬, 필터링 및 편집 기능을 추가합니다.

## 정적 테이블 {#static-table}

```typescript
import { table } from '@xec-sh/kit';

table({
  data: [
    { name: 'api', status: 'running' },
    { name: 'web', status: 'stopped' },
  ],
  columns: [
    { key: 'name', header: 'Name' },
    { key: 'status', header: 'Status' },
  ],
});
```

### 열(Columns) {#columns}

열은 `{ key, header }`에 다음 속성을 추가하여 구성합니다:

- `width` - 양의 정수, `'auto'`, 또는 `'content'`
- `align` - `'left'` (기본값), `'center'`, `'right'`
- `format: (value, row) => string` - 셀 값을 렌더링
- `style: (text, value, row) => string` - 렌더링된 텍스트에 색상 적용 (`prism` 등을 통해 ANSI 문자열 반환)
- `ellipsis` - 잘릴 때 `...` 표시
- `priority` - 좁은 출력에서 값이 높을수록 열이 더 오래 유지됨

```typescript
import { table, prism } from '@xec-sh/kit';

table({
  data: [
    { name: 'api', status: 'running', memory: 128.5 },
    { name: 'web', status: 'stopped', memory: 0 },
  ],
  columns: [
    { key: 'name', header: 'Service' },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      style: (text, value) => (value === 'running' ? prism.green(text) : prism.red(text)),
    },
    { key: 'memory', header: 'MB', align: 'right', format: (v) => v.toFixed(1) },
  ],
});
```

### 테이블 옵션 {#table-options}

- `borders` - `'single'` (기본값), `'double'`, `'rounded'`, `'ascii'`, `'none'`
- `width` - `'full'` (기본값, 터미널 너비), `'auto'` (콘텐츠에 맞춤), 또는 0보다 크고 1 이하인 비율
- `compact` - 가로 셀 여백 제거
- `showHeader` (기본값 `true`), `showRowNumbers`, `alternateRows`
- `wordWrap` - `'truncate'` (기본값) 또는 `'wrap'`
- `alignment` - 모든 열의 기본 정렬
- `maxHeight` - 렌더링되는 행 수 제한
- `headerStyle` / `cellStyle` - 테이블 전체에 적용되는 스타일 함수
- `footer` - 문자열 또는 열별 푸터가 포함된 `{ text, columns }`; 함수는 데이터를 전달받음

열 키는 고유해야 합니다. 일반 헤더와 값에서는 터미널 제어 시퀀스가 제거됩니다. 포매팅 및 스타일링 콜백은 신뢰할 수 있는 표시 출력을 제공합니다. 내보내기(export) 시에는 원본 데이터가 유지됩니다.

열이 출력 너비를 초과하면 테이블은 숨겨진 열의 수를 표시합니다. 대화형 테이블은 좌우로 이동할 때 포커스된 열이 계속 보이도록 유지합니다. 창 크기가 변경되면 레이아웃이 다시 계산됩니다. `width: 'auto'`는 모든 열을 콘텐츠 너비에 맞게 렌더링합니다.

## 대화형 테이블 {#interactive-table}

`interactiveTable`은 동일한 데이터와 열을 받아 라이브 뷰를 렌더링하고, 선택된 행 또는 취소 심볼로 이행됩니다:

```typescript
import { interactiveTable, isCancel } from '@xec-sh/kit';

const picked = await interactiveTable({
  data: [
    { id: 1, name: 'Ada', role: 'developer' },
    { id: 2, name: 'Sam', role: 'operator' },
  ],
  columns: [
    { key: 'id', header: 'ID', width: 5 },
    { key: 'name', header: 'Name', sortable: true },
    { key: 'role', header: 'Role' },
  ],
  selectable: 'multiple',   // 'none' | 'single' | 'multiple'
  sortable: true,
  filterable: true,
});

if (isCancel(picked)) process.exit(0);
console.log(`Selected ${picked.length} rows`);
```

### 옵션 {#options}

- `selectable` - `'none'` (기본값), `'single'`, `'multiple'`; `initialSelection`은 `data`에 전달된 것과 동일한 행 객체를 미리 선택
- `sortable` - 정렬 활성화; `initialSort: { key, direction }`으로 정렬된 상태로 시작; 열별 `sortable: false`로 특정 열 제외
- `filterable` - 필터 라인 활성화; `filterPlaceholder`, `filterColumns` (검색할 키), 또는 `customFilter: (row, query) => boolean`
- `pageSize` - 페이지당 표시할 행 수 (기본값 10)
- `message` - 테이블 위에 표시되는 프롬프트 스타일 제목
- 콜백: `onSelect(rows)`, `onNavigate(row, index)`, `onSort(key, direction)`, `onFilter(query)`
- `validate` - 동기 또는 비동기 콜백, 혹은 Standard Schema. 반환된 메시지는 테이블을 열린 상태로 유지합니다. 유효성 검사 대기 중에도 취소가 동작합니다.

### 키 단축키 {#keys}

| 키 | 동작 |
|-----|--------|
| `↑` / `↓` (또는 `k` / `j`) | 행 간 이동 |
| `PageUp` / `PageDown`, `Home` / `End` | 페이지 및 처음/끝 이동 |
| `Space` | 포커스된 행 선택 토글 |
| `Ctrl+A` | 전체 선택 (`selectable: 'multiple'`) |
| `←` / `→` | 좁은 뷰포트에서 숨겨진 열을 포함하여 열 포커스 이동 |
| `s` | 포커스된 열의 정렬을 오름차순, 내림차순, 해제 순으로 순환 |
| `e` | 포커스된 셀 편집 |
| `Ctrl+U` | 선택 해제, 또는 활성 필터/편집기 입력 지우기 |
| `/` 또는 `Ctrl+F` | 필터 모드 진입; 입력하여 필터링, `Ctrl+U`로 지우기, `Escape`로 종료 |
| `Enter` | 선택 제출 |
| `Ctrl+C` / `Escape` | 취소 — 프로미스가 취소 심볼로 이행됨 |

## 내보내기 {#export}

내보내기 함수는 `(data, columns, options?)`를 문자열로 변환합니다:

```typescript
import { exportToCSV, exportToJSON, exportToMarkdown } from '@xec-sh/kit';

const rows = [{ id: 1, name: 'Ada' }, { id: 2, name: 'Sam' }];
const columns = [
  { key: 'id', header: 'ID' },
  { key: 'name', header: 'Name' },
];

exportToCSV(rows, columns);                          // "ID","Name" ...
exportToJSON(rows, columns, { prettyPrint: true });  // array of objects, keyed by column key
exportToMarkdown(rows, columns);                     // | ID | Name | ...
```

사용 가능한 함수: `exportToCSV`, `exportToTSV`, `exportToJSON`, `exportToHTML`, `exportToMarkdown`, `exportToText`. 텍스트 형식은 열의 `format` 함수를 적용하며, JSON은 원시 값을 내보냅니다. `options.columns`는 내보낼 열 키의 하위 집합을 지정합니다.

## 편집 {#editing}

`editable: true`는 제자리 셀 편집기를 엽니다. `editableColumns`는 편집을 허용할 열을 제한하고, `validateEdit`는 다른 프롬프트 오류와 동일하게 렌더링되는 메시지로 값을 거부하며, 변경 사항이 커밋되면 `onEdit`가 실행됩니다:

```typescript
import { interactiveTable } from '@xec-sh/kit';

const data = [{ id: 1, name: 'Ada' }];
const columns = [{ key: 'id', header: 'ID' }, { key: 'name', header: 'Name' }];
const changes: { id: number; column: string; oldValue: unknown; newValue: unknown }[] = [];

const rows = await interactiveTable({
  data,
  columns,
  editable: true,
  editableColumns: ['name'],
  validateEdit: (row, column, value) =>
    String(value).trim() === '' ? 'Cannot be empty' : undefined,
  onEdit: (row, column, oldValue, newValue) => {
    changes.push({ id: row.id, column, oldValue, newValue });
  },
});
```

Escape는 커밋하지 않고 편집기를 종료합니다. Enter는 커밋합니다. 숫자 및 불리언 셀은 잘못된 값을 거부합니다. 성공적인 편집은 선택, 정렬 및 필터링을 함께 업데이트하며, 편집된 행이 보이는 동안 해당 행에 포커스를 유지합니다.

## 대용량 데이터 {#large-data}

렌더러는 보이는 행 창만 그립니다. 필터링과 정렬은 로드된 모든 행에 대해 동작합니다. 배치 단위로 도착하는 데이터의 경우 `hasMore`가 `true`인 상태에서 탐색이 로드된 데이터의 끝에 가까워지면 `loadMore`가 호출되며, 더 많은 데이터가 존재할 수 있는 동안 행 카운터는 `N+`로 표시됩니다. 빈 배치를 반환하면 끝으로 간주됩니다. 이 예제에서는 두 개의 메모리 내 페이지를 사용하지만, 애플리케이션에서는 `loadMore` 내부에서 다음 배치를 가져올 수 있습니다.

```typescript
import { interactiveTable } from '@xec-sh/kit';

const pages = [
  [{ id: 1, name: 'api' }],
  [{ id: 2, name: 'web' }],
];
let page = 1;

await interactiveTable({
  data: pages[0],
  columns: [{ key: 'id', header: 'ID' }, { key: 'name', header: 'Name' }],
  hasMore: true,
  loadMore: async signal => {
    signal.throwIfAborted();
    return pages[page++] ?? [];
  },
});
```

전달된 signal을 네트워크 요청에 넘기세요. 프롬프트가 완료되거나 취소되거나 실패하면 이 signal이 중단됩니다. 늦게 도착한 결과는 무시됩니다. 로더 오류는 화면에 계속 표시되며 다음 탐색 시 다시 로드를 시도할 수 있습니다.

`streamToArray`는 조기에 중단될 때 리더를 해제하고 소스를 취소합니다. `asyncIterableToArray`는 이터레이터를 닫고 각 yield 사이에 취소를 확인합니다. 대기 중인 I/O가 중단될 수 있도록 동일한 signal을 비동기 프로듀서에도 전달하세요. `loadChunked`는 실제 페이지 길이만큼 진행합니다. `batchAsync`는 동시성을 제한하고, 실패 시 추가 진입을 중단하며, 이미 진입한 작업이 끝날 때까지 기다린 후 거부합니다.

## 내보내기 보안 {#export-safety}

CSV 및 TSV 내보내기는 `escapeFormulas: true` 옵션을 지원하며, 이를 설정하면 스프레드시트가 실행하지 못하도록 `=`, `+`, `-` 또는 `@`로 시작하는 값 앞에 접두사를 붙입니다. 내보내기 기능이 데이터를 임의로 변경해서는 안 되므로 기본값은 꺼져 있지만, 행에 신뢰할 수 없는 입력이 포함된 경우에는 항상 켜 두는 것이 좋습니다.

## 참고 항목 {#see-also}

- [컴포넌트](./components.md)
- [색상 및 테마](./theming.md)
