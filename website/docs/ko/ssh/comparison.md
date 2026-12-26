---
title: "ssh2와의 비교"
description: "보안 수정, API 변경 사항 및 의도적 제한을 포함한 @xec-sh/ssh와 ssh2 1.17.0의 근거 기반 비교"
slug: "/ko/docs/ssh/comparison"
locale: "ko"
canonicalId: "ssh/comparison"
canonicalSha256: "9d5d07f6483f149a"
---

# ssh2와의 비교 {#compared-with-ssh2}

`@xec-sh/ssh`는 내부 유선 프로토콜 구현을 [ssh2 1.17.0](https://github.com/mscdex/ssh2/tree/v1.17.0)에서 파생했습니다.
이는 해당 프로토콜 계보와 이전까지 Xec Core 내부에서 유지 관리하던 연결, 신뢰, 스트리밍 및 소유권 메커니즘을 결합한 것입니다. 상위 수준 클라이언트는 [node-ssh 계보](https://github.com/steelbrain/node-ssh)에 대한 MIT 저작권 고지도 유지합니다.

아래의 비교는 고정된 해당 업스트림 릴리스와 개발 중인 Xec 0.13.0 소스를 기준으로 합니다. 업스트림 프로젝트가 중단되었다거나, 이후의 모든 업스트림 커밋에 동일한 결함이 있다거나, Xec이 완전한 드롭인(drop-in) 대체재임을 주장하는 것은 아닙니다.
[PROVENANCE.json](https://github.com/xec-sh/xec/blob/main/packages/ssh/PROVENANCE.json)에는 소스와 검토된 패치 계보가 기록되어 있으며, 업스트림 고지 사항은 패키지에 그대로 남아 있습니다.

## 아키텍처 차이점 {#architectural-differences}

| 항목 | ssh2 1.17.0 | @xec-sh/ssh |
| --- | --- | --- |
| 범위 | 클라이언트, 서버 및 도우미 에이전트 | 클라이언트 연결, 채널, SFTP, 풀링 및 포워딩 |
| 공개 API | 이벤트/콜백 트랜스포트 API; 외부 TypeScript 선언 | ESM, 자체 소유 TypeScript 계약, Promise 작업 및 타입 지정 스트림 |
| 호스트 신뢰 | 호출자가 검증 정책을 제공 | 기본적으로 엄격한 `known_hosts`; 명시적 핀(pin) 또는 사용자 정의 검증기 |
| 연결 | 호출자가 재사용 및 폐기를 관리 | 리스(lease), 용량 예약, 최신 신뢰 상태 및 키 식별자 |
| 원격 부수 효과 | 애플리케이션이 트랜스포트 이벤트를 해석 | 명시적인 미확인(unknown) 결과; 자동 명령 재실행 없음 |
| 암호화 배포 | 선택적 네이티브 바인딩 및 JavaScript 경로 | 런타임 암호화; 자체 OpenSSH 키 파생; 애드온이나 설치 빌드 없음 |
| 알고리즘 | 호환성 알고리즘 및 압축 포함 | 엄격한 기능 확인 정책; [협상](./security.md#negotiation) 참조 |
| 통합 | 소비자가 자체 소유권 계층을 구축 | Core가 동일한 독립 실행형 패키지에 SSH 메커니즘을 위임 |

업스트림도 이미 실제 SSH 멀티플렉싱, PTY, SFTP, 포워딩 및 백프레셔(backpressure)를 제공합니다. 이러한 기능은 이 포크에서 새로 발명한 것이 아니라 계승하여 적용한 것입니다. 변경된 부분은 소유권, 지원되는 정책, 공개 계약 및 검증 기준입니다. 업스트림의 [API](https://github.com/mscdex/ssh2/tree/v1.17.0#api)와 [암호화 구현](https://github.com/mscdex/ssh2/blob/v1.17.0/lib/protocol/crypto.js)을 참조하세요.

## 구체적인 수정 사항 및 검증 항목 {#concrete-fixes-and-checks}

다음 사례들은 구체적인 회귀 검증 기준(oracle)을 갖추고 있습니다. 업스트림 리포트는 배경 맥락일 뿐이며, 통과하는 검사는 반드시 후보 대상의 실제 구현을 실행해 검증해야 합니다.

| 경계 | 해결하려는 실패 | 필수 동작 |
| --- | --- | --- |
| 채널 열기 | 패킷 크기가 0이면 송신 진행이 막힐 수 있음 ([1504](https://github.com/mscdex/ssh2/issues/1504)) | 피어의 잘못된 채널 매개변수 거부 |
| 수신 크레딧 | 초과 데이터가 윈도우를 음수로 만들 수 있음 ([1505](https://github.com/mscdex/ssh2/issues/1505)) | 전달 전에 초과 바이트 거부; 유효한 크레딧 보존 |
| 송신 크레딧 | 윈도우 조정이 프로토콜 범위를 오버플로할 수 있음 | 오버플로 거부; 사용 가능한 크레딧을 부풀리지 않음 |
| 대기 중인 쓰기 | 채널을 닫을 때 대기 중인 라이터가 해결되지 않은 채 남을 수 있음 ([1509](https://github.com/mscdex/ssh2/pull/1509)) | 최종 종료 시 소유된 쓰기 작업 완료 처리 |
| 패킷 암호화 | 중첩 쓰기가 가변 nonce 상태를 재사용할 수 있음 ([1523](https://github.com/mscdex/ssh2/pull/1523)) | 콜백 전에 nonce/카운터 상태 예약 |
| SFTP 종료 | 서버가 시작한 종료에 응답(acknowledgement)이 누락될 수 있음 ([1522](https://github.com/mscdex/ssh2/issues/1522)) | 한 번 응답하고 보류 중인 작업 완료 처리 |
| SFTP 스트림 | 보류 중인 OPEN/CLOSE 및 취소가 핸들을 미해결 상태로 남길 수 있음 | 응답 및 정리 소유권 보존 |
| 호스트 신뢰 | 캐시된 결정, 철회된 항목 및 최초 사용 시 경합 조건 | 최신 철회 상태 관찰; 최초 사용 쓰기 직렬화 및 확인 |
| 호스트 패턴 | 역추적 정규식이 CPU를 독점할 수 있음 | 제한된 와일드카드 매칭 |
| 키 디코딩 | PEM 형태의 텍스트가 유효한 키로 오인될 수 있음 | 실제 키 데이터를 디코딩하고 검증 |
| 에이전트 서명 | 초대형 프레임 또는 일치하지 않는 반환 알고리즘 | 입력 크기 제한 및 서명 계약 검증 |
| 디스패치 | 유실된 완료 응답이 안전한 실패로 오인될 수 있음 | 미확인(unknown) 결과 보고 및 무분별한 재실행 금지 |

모든 행이 업스트림 결함인 것은 아닙니다. 호스트 신뢰, 연결 리스, 키 파일 접근 및 결과 분류 항목에는 Xec의 기존 래퍼를 수정하거나 통합한 내용도 포함되어 있습니다. 이 구분은 출처와 영향 범위를 평가할 때 중요합니다.

## 의도적인 호환성 변경 사항 {#intentional-compatibility-changes}

이 패키지에는 공개 `Server`, `HTTPAgent`, `HTTPSAgent`, Pageant 브리지 또는 Cygwin 브리지가 없습니다. 구형 Node 호환성 분기, PuTTY PPK, SHA1 서명, DSA, CBC/RC4 또는 압축도 유지하지 않습니다. 유선 엔진으로 직접 들어가는 공개 임포트 경로는 없습니다.

일부 업스트림 내부 프로토콜 파일은 JavaScript로 유지되며, 공개 API 선언은 TypeScript로 관리됩니다. 이 패키지는 완전한 TypeScript 재작성으로 설명되지 않습니다. 외부 npm 런타임 종속성은 없습니다. 네이티브 IEEE-P1363 서명은 ASN.1 종속성을 제거했으며, 출처가 명시된 최소한의 OpenSSH bcrypt 구현은 TweetNaCl 대신 네이티브 SHA512를 사용합니다. 계승된 소스는 라이선스 및 출처(provenance) 파일에 계속 문서화되어 있습니다.

제거된 알고리즘을 요구하는 서버는 협상에 실패합니다. 해당 서버의 정책을 수정하거나 명시적으로 승인된 다른 클라이언트를 선택하세요. 조용한 호환성 폴백은 제공하지 않습니다.

## 애플리케이션 마이그레이션 {#migrating-an-application}

| 이전 사용 방식 | 현재 API |
| --- | --- |
| `new ssh2.Client()` 및 `ready` 콜백 | `await new SSHClient().connect(config)` |
| `@xec-sh/core/ssh`의 Xec `NodeSSH` | `@xec-sh/ssh`의 `SSHClient` |
| `execCommand(command)` | `exec(command, options)` |
| 저수준 `cwd` 또는 argv 문자열 연결 | Core `$.ssh(target).cd(path)` 및 태그된 템플릿 |
| 원시 트랜스포트 핸들 | 타입이 지정된 채널/서브시스템/포워딩 메서드 |
| 애플리케이션별 연결 맵 | `SSHConnectionPool` 및 명시적 리스 |
| 루트 전용 pnpm 패치 | 자체 소유 소스 및 일반 배포 SSH 아카이브 |
| 연결 끊김 후 성공 추론 | 결과 검사, 원격 상태 조정 후 결정 |

사용자 정의 호스트 검증기는 원시 키 바이트를 받아 불리언 또는 Promise를 반환합니다. 해시 선택 및 트랜스포트 콜백 오버로드는 제거되었습니다. 편의를 위해 `hostVerifier: () => true`를 그대로 이식하지 마세요. 알려진 호스트를 프로비저닝하거나 독립적으로 검증된 핀(pin)을 사용하세요.

비교 가능한 측정치 없이는 처리량이나 시작 속도의 우위를 단정하지 않습니다. 소유권 계층 축소와 네이티브 설치 빌드 제거는 구조적인 변화이며, 실제 지연 시간은 런타임, 서버 및 워크로드에 따라 달라집니다.

## 검증 경계 {#verification-boundaries}

소스에는 네이티브 암호화/키/에이전트/프로토콜 테스트, 독립적인 ssh2 서버 픽스처, 연결 및 취소 회귀 테스트, 그리고 패키지된 소비자(packed-consumer) 게이트가 포함됩니다. 후자는 검증되지 않은 변형을 다시 패키징하는 대신 릴리스될 정확한 Core 및 SSH 아카이브를 설치해야 합니다.

런타임 상호 운용성 검사와 소스 테스트가 Linux/Windows CI 또는 설치된 아티팩트 인수 테스트를 대체하지는 않습니다. 통과한 릴리스 게이트는 해당 정확한 바이트와 시나리오를 검증할 뿐, 가능한 모든 피어나 프로덕션 환경 전체를 보증하는 것은 아닙니다.

## 참고 {#see-also}

- [SSH 라이브러리](./overview.md)
- [신뢰 및 암호화](./security.md)
- [채널 및 파일](./channels-and-files.md)
- [검증된 릴리스](../ops/release.md)
