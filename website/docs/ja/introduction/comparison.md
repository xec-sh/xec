---
title: "他ツールとの比較"
description: "Xec と類似ツールの比較および使い分けの指針"
slug: "/ja/docs/introduction/comparison"
locale: "ja"
canonicalId: "introduction/comparison"
canonicalSha256: "fc29a1a78b4c55e0"
---

# 他ツールとの比較 {#comparison-with-other-tools}

Xec と他のツールとの違いを理解することで、ニーズに合った適切なソリューションを選択できます。

## クイック比較マトリックス {#quick-comparison-matrix}

チェックマークの数を数えるのではなく、責務に基づいて選択してください。Xec は型付きの実行とオーケストレーションを提供します。既存ツールの状態モデルを奪うことなく、そのツールを呼び出すことができます。

| 責務 | Xec の役割 | 補完的なツール |
| --- | --- | --- |
| スクリプトとプロジェクトコマンド | TypeScript 実行、ターゲット、動的 CLI、Kit プロンプト | 小規模なローカルコマンドにはネイティブシェル |
| パッケージビルドグラフと成果物再利用 | チェックを調整し、リポジトリのビルドコマンドを呼び出す | [Turbo](https://turborepo.com/docs/crafting-your-repository/caching) が入力をフィンガープリント化し、キャッシュされたタスク出力を復元 |
| ホスト設定 | 型付きの運用ワークフローと明示的な検証を実行 | [Ansible](https://docs.ansible.com/ansible/latest/getting_started/index.html) がインベントリとモジュールを通じて望ましい状態を管理 |
| インフラストラクチャプロビジョニング | プランニング・適用ステップとアプリ固有のチェックを呼び出す | [Terraform](https://developer.hashicorp.com/terraform/intro) がリソース状態とプロビジョニングプランを所有 |
| コンテナと Pod | 一貫した実行・結果・転送・フォワーディング API を提供 | Docker と Kubernetes が引き続きコンテナ・クラスター状態を所有 |
| アプリケーションライフサイクル | デプロイフックを実行し、その結果を検査 | プロセススーパーバイザーまたはプラットフォームが常駐サービスを所有 |

Xec の `Pipeline` マトリックスは現在のエグゼキューター上でパラメーターを展開します。OS のプロビジョニングや Node バージョンのインストールは行いません。`cache` フィールドは予約済みであり、ビルドツールの成果物キャッシュを使用してください。コマンド結果のキャッシュは Core で別途利用可能ですが、適切な無効化ポリシーが必要です。

## 詳細な比較 {#detailed-comparisons}

## Xec vs SSH/シェルスクリプト {#xec-vs-sshshell-scripts}

### 従来のシェルスクリプト {#traditional-shell-scripts}
```bash
# Shell script
ssh user@server1 "cd /app && git pull && npm install"
ssh user@server2 "cd /app && git pull && npm install"
docker exec container1 "python manage.py migrate"
```

### Xec のアプローチ {#xec-approach}
```typescript
// Xec script
import { $, parallel } from '@xec-sh/core';

const servers = ['server1', 'server2'];
await parallel(servers.map(s => $.ssh(s)`
  cd /app
  git pull
  npm install
`));
await $.docker({ container: 'container1' })`python manage.py migrate`;
```

**シェルスクリプトを使うべき場面:**
- シンプルで一回限りのタスク
- Node.js がないシステム
- 最小限の依存関係が求められる場合

**Xec を使うべき場面:**
- 複雑なマルチ環境ワークフロー
- エラーハンドリングやリトライが必要な場合
- 型安全性と IDE サポートが求められる場合
- コネクションプーリングが必要な場合

## Xec vs Ansible {#xec-vs-ansible}

### Ansible Playbook {#ansible-playbook}
```yaml
# ansible-playbook.yml
- hosts: webservers
  tasks:
    - name: Update code
      git:
        repo: https://github.com/example/app
        dest: /app
    - name: Install dependencies
      npm:
        path: /app
```

### Xec での同等実装 {#xec-equivalent}
```typescript
// Xec script
import { $, parallel } from '@xec-sh/core';

const webservers = ['deploy@web-1', 'deploy@web-2'];
await parallel(webservers.map(host => $.ssh(host)`
  cd /app
  git pull
  npm install
`));
```

Ansible は通常、コントロールノードから管理対象ホストを制御するため、常駐の Ansible エージェントをインストールする必要はありません。

**Ansible を使うべき場面:**
- 大規模な構成管理
- べき等な操作が必須な場合
- 複雑なインベントリ管理
- チームが YAML / 宣言的アプローチを好む場合

**Xec を使うべき場面:**
- 開発者中心の自動化
- TypeScript/JavaScript チーム
- よりシンプルなデプロイワークフロー
- エージェントのオーバーヘッドがない高速な実行

## Xec vs Terraform {#xec-vs-terraform}

### Terraform 設定 {#terraform-configuration}
```hcl
# main.tf
resource "null_resource" "deploy" {
  provisioner "remote-exec" {
    inline = [
      "cd /app",
      "git pull",
      "docker-compose up -d"
    ]
  }
}
```

### Xec のアプローチ {#xec-approach-1}
```typescript
// Xec script
await $.ssh('server')`
  cd /app
  git pull
  docker-compose up -d
`;
```

**Terraform を使うべき場面:**
- インフラストラクチャのプロビジョニング
- クラウドリソースの管理
- 宣言的なインフラ状態管理
- マルチクラウドデプロイ

**Xec を使うべき場面:**
- アプリケーションのデプロイと自動化
- コマンド実行ワークフロー
- プロビジョニング後の設定
- 命令的なタスクの自動化

## Xec vs Docker/Kubernetes CLI {#xec-vs-dockerkubernetes-cli}

### 従来の CLI コマンド {#traditional-cli-commands}
```bash
# Docker commands
docker exec app-container npm run migrate
docker logs -f app-container

# Kubernetes commands
kubectl exec -it app-pod -- npm run migrate
kubectl logs -f app-pod
```

### Xec の統合アプローチ {#xec-unified-approach}
```typescript
// Xec - same API for both
await $.docker({ container: 'app-container' })`npm run migrate`;
await $.k8s('app-pod')`npm run migrate`;

// Fetch logs from both
const dockerLogs = await $.docker().container('app-container').logs();
const k8sLogs = await $.k8s().pod('app-pod').logs();
```

**ネイティブ CLI を使うべき場面:**
- シンプルで一回限りのコマンド
- インタラクティブなデバッグセッション
- 直接的なクラスター管理

**Xec を使うべき場面:**
- 複数コンテナ・Pod にまたがる操作
- 自動化されたワークフロー
- 環境間の一貫性確保
- プログラムによるログ処理

## Xec vs zx/shelljs {#xec-vs-zxshelljs}

### zx スクリプト {#zx-script}

<!-- doc-check: skip — comparison uses zx, which is not an Xec workspace dependency -->
```javascript
// zx script
import 'zx/globals';

await $`npm install`;
await $`npm run build`;
// No built-in remote execution
```

### Xec スクリプト {#xec-script}
```typescript
// Xec script
import { $ } from '@xec-sh/core';

await $`npm install`;
await $`npm run build`;
// Plus remote execution
await $.ssh('server')`npm run deploy`;
await $.docker({ container: 'container' })`npm run migrate`;
```

**zx/shelljs を使うべき場面:**
- ローカルのみの自動化
- JS でのシンプルなシェルスクリプト作成
- 最小限のセットアップが求められる場合

**Xec を使うべき場面:**
- マルチ環境での実行が必要な場合
- SSH/Docker/K8s 統合が必要な場合
- コネクションプーリングや高度な機能が必要な場合
- エンタープライズ向けのデプロイワークフロー

## Xec vs Fabric (Python) {#xec-vs-fabric-python}

### Fabric スクリプト {#fabric-script}
```python
# fabfile.py
from fabric import Connection

def deploy(c):
    c.run('cd /app && git pull')
    c.run('npm install')
    c.run('pm2 restart app')

# Run with: fab -H server1,server2 deploy
```

### Xec スクリプト {#xec-script-1}
```typescript
// deploy.ts
import { $, parallel } from '@xec-sh/core';

async function deploy(servers: string[]) {
  await parallel(servers.map(host => $.ssh(host)`
    cd /app
    git pull
    npm install
    pm2 restart app
  `));
}

// Run with: xec deploy.ts
```

**Fabric を使うべき場面:**
- Python ベースのチーム
- 既存の Fabric インフラがある場合
- Python 固有の自動化

**Xec を使うべき場面:**
- JavaScript/TypeScript チーム
- モダンな async/await パターン
- 型安全性が求められる場合
- 環境を横断した実行

## Xec vs GitHub Actions / CI/CD {#xec-vs-github-actions--cicd}

### GitHub Actions {#github-actions}

イベント、ランナー、権限、マトリックスの選択はワークフローに任せます。成果物のアップロードなどプロバイダー固有のジョブは完全にワークフロー内に留めて構いません。複数のジョブが同じテスト手順を繰り返す場合は、その手順を[プロジェクトタスク](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)に移行してください。

### CI/CD における Xec {#xec-in-cicd}

[ロックされたインストール](../recipes/integration/github-actions.md#complete-cicd-workflow)の後、開発者がローカルで使用するものと同じチェックを実行します。

```yaml
- name: Check the project
  run: pnpm exec xec run ci
```

オペレーターが入力を選択したり構造化レポートを確認したりする必要がある場合は、[プロジェクトコマンド](../guides/automation/workflow-design.md)を使用してください。承認と本番認証情報のバインディングは保護されたジョブ内に保持してください。

## Xec vs Make {#xec-vs-make}

### Makefile {#makefile}
```makefile
deploy:
	ssh server1 'cd /app && git pull && npm install'
	ssh server2 'cd /app && git pull && npm install'
	docker exec container 'npm run migrate'
```

### Xec タスク {#xec-task}
```yaml
# .xec/config.yaml
tasks:
  deploy:
    targets: [server1, server2]
    steps:
      - command: cd /app && git pull && npm install
      - target: container
        command: npm run migrate
```

**Make を使うべき場面:**
- C/C++ プロジェクト
- シンプルなコマンドオーケストレーション
- POSIX のみの環境

**Xec を使うべき場面:**
- JavaScript/TypeScript プロジェクト
- 複雑なマルチ環境タスク
- プログラミングロジックが必要な場合
- モダンな非同期実行

## 判断マトリックス {#decision-matrix}

### 以下が必要な場合は Xec を選択: {#choose-xec-when-you-need}

✅ **マルチ環境実行** - ローカル、SSH、Docker、Kubernetes
✅ **TypeScript/JavaScript** - ネイティブ言語サポート
✅ **型安全性** - 完全な IntelliSense と型チェック
✅ **コネクションプーリング** - 効率的な SSH 接続の再利用
✅ **モダンな非同期パターン** - Promise、async/await、ストリーミング
✅ **統一 API** - すべての環境で同じコード
✅ **開発者体験** - 優れた IDE サポートとデバッグ

### 以下の場合は代替ツールを検討: {#consider-alternatives-when}

❌ **インフラストラクチャのプロビジョニング** - Terraform/Pulumi を使用
❌ **構成管理** - Ansible/Puppet/Chef を使用
❌ **Python エコシステム** - Fabric/Invoke を使用
❌ **シンプルなローカルスクリプト** - シェルスクリプトまたは zx を使用
❌ **Kubernetes 専用** - Helm/Kustomize を使用
❌ **CI/CD のみ** - ネイティブの CI/CD 機能を使用

## 移行パス {#migration-paths}

### シェルスクリプトから Xec へ {#from-shell-scripts-to-xec}
```bash
# Before: shell script
ssh user@server "deploy.sh"

# After: Xec
await $.ssh('server')`deploy.sh`;
```

### Ansible から Xec へ {#from-ansible-to-xec}
```yaml
# Before: Ansible
- command: deploy.sh
  delegate_to: "{{ item }}"
  with_items: "{{ servers }}"
```
```typescript
// After: Xec
import { $, parallel } from '@xec-sh/core';

const servers = ['deploy@web-1', 'deploy@web-2'];
await parallel(servers.map(host => $.ssh(host)`deploy.sh`));
```

### zx から Xec へ {#from-zx-to-xec}
```javascript
// Before: zx (local only)
await $`deploy.sh`;

// After: Xec (anywhere) — target local, SSH, Docker or Kubernetes with the
// same chain, e.g. an SSH host:
await $.ssh('deploy@web-1')`deploy.sh`;
```

## パフォーマンス比較 {#performance-comparison}

同じコマンド、ターゲット、接続再利用ポリシー、出力ボリュームを条件としてツールを計測してください。このプロジェクトでは、再現可能なツール横断のメモリ・レイテンシベンチマークはここには公開していません。コネクションプーリングは繰り返される SSH セットアップコストを削減できますが、任意のコマンド自体を高速化するわけではなく、デプロイツールにはそれぞれ異なるセマンティクスがあります。

## まとめ {#summary}

Xec は自動化ツールエコシステムの中で独自の役割を担います。

- **開発者向け**: 自然な TypeScript/JavaScript 構文
- **DevOps 向け**: 統一されたマルチ環境実行
- **チーム向け**: 型安全性と保守性
- **スケール向け**: コネクションプーリングと並列処理

命令型プログラミングの柔軟性と宣言的設定の利便性を兼ね備えた、モダンで型安全なマルチ環境コマンド実行アプローチが必要な場合は、Xec を選択してください。

## 関連ドキュメント {#related-documentation}

- [Xec を使うべき場面](./when-to-use.md) - 詳細なユースケース
- [移行ガイド](../migration/from-shell-scripts.md) - 他ツールからの移行
- [クイックスタート](./quick-start.md) - Xec を始める
- [実装例](../recipes/index.md) - 実践的なサンプル
