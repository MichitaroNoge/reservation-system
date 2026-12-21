# reservation-system

団体予約管理システム。

プロジェクト管理・セッション引き継ぎ: [管理ファイルの入口](docs/management/PROJECT.md)。

## Account と予約者情報の方針

- ログイン可能な利用者だけを `Account` マスタとして保持します。
- 予約時の氏名・メール・電話・住所・旅行会社情報は `Reservation` にスナップショット保存します。
- 管理者代理予約・非会員予約では Account を検索・作成・紐付けしません。
- ログイン済み本人が作成した予約だけ Account に紐付けます。
- Firebase Authユーザーに対応するAccountがまだ無い場合は、初回の本人予約時にFirebase UIDをキーとして作成します。
- メールアドレス等が一致しても、過去の代理予約を後から Account に紐付けません。
- Accountプロフィール変更で過去予約の予約者情報は更新しません。

詳細は `docs/04-database-design.md` を参照してください。

## 開発

開発DBはDocker ComposeのPostgreSQLまたはNeonの開発専用PostgreSQLをコマンドで切り替え、どちらもDrizzleを使用します。Firebase AuthenticationとResendは既存構成を維持します。既定はDockerです。Neonの準備・制限・切り替えは[開発DB切り替え手順](docs/development-database-switching.md)を参照してください。
検証・本番向けにCloud SQL IAM Connector＋Drizzleの接続を用意しました。実環境への反映はバックアップ制限により保留です。`DB_PROVIDER`未設定時の旧Data Connectは読み取り専用で、書き込みは503で停止します。クラウド手順は[運用手順](docs/15-cloud-sql-operation.md)、対応状況は[作業記録](docs/14-p1-remediation-2026-10-15.md)を参照してください。

### Windowsの準備

1. Node.js 22.12以上を準備します。Dockerを使う場合はDocker DesktopとWSL 2も準備し、Linuxコンテナーで起動してください。Neonだけを使う場合はDocker不要です。
2. Dockerを使う場合は`docker --version`、`docker compose version`、`docker info`が成功することを確認します。
3. `npm install`を実行します。
4. `.env.example`を`.env.development`へコピーして、ローカル専用のパスワードを設定します。
   既に`.env.development`がある場合は上書きせず、設定を確認してください。

Docker Desktopの無料利用には組織規模等の条件があります。https://docs.docker.com/desktop/setup/install/windows-install/

### 共通UIの確認（Storybook）

共通UIだけを確認する場合は、DB・認証・メールの準備なしで次を実行できます。

```powershell
npm run storybook
```

`http://127.0.0.1:6006`で既存のデザイントークン・CSSを使った部品、管理一覧、顧客フォームを確認できます。`npm run dev:ui`も同じStorybookを起動します。旧`/design-system`カタログはStorybookへ移行しました。使用例と追加方法は[UI標準](docs/ui-design-system.md)を参照してください。

`npm run build-storybook`で静的ファイルを`storybook-static/`へ出力します。このコマンドは公開・デプロイを行いません。

### 環境変数

`.env.development`はGit管理対象外です。ComposeとDB操作コマンドはこのファイルを明示的に読み込みます。

```dotenv
DB_PROVIDER=drizzle
APP_ENV=development
POSTGRES_DB=reservation_system_dev
POSTGRES_USER=reservation_dev
POSTGRES_PASSWORD=<ローカル専用パスワード>
POSTGRES_PORT=5433
DATABASE_URL=postgresql://reservation_dev:<URLエンコードしたパスワード>@127.0.0.1:5433/reservation_system_dev
```

Firebaseの公開設定、Firebase Admin認証情報、Resend設定も従来どおり設定します。DBをローカル化してもFirebase AdminによるIDトークン検証には認証情報が必要です。
`DATABASE_URL`はサーバー専用です。`NEXT_PUBLIC_`を付けないでください。

`APP_ENV`は接続先の環境を識別するための設定です。ビルドで`NODE_ENV=production`になることとは別に扱います。
`npm run dev:local`／`start:local`は`.env.development`、`dev:neon`／`start:neon`は`.env.neon`のDB設定を優先して読み込みます。シェルや`.env.local`の古いDB接続先・Cloud SQL設定を引き継がず、チェックした値をNext.jsとワーカーへ明示的に渡します。Auth・Resendの設定は従来の優先順位を維持します。
既存のローカルDB操作コマンド（`db:up`等）は従来どおりシェル環境変数を優先するため、過去に設定した`DATABASE_URL`等が残っている場合は解除してください。`DB_ENV_FILE`は設定ファイルを明示指定する既存の上書き設定です。通常の切り替えでは設定せず、指定した場合もコマンドと接続先が一致しなければ停止します。

### DockerとNeonの切り替え

起動中のアプリをCtrl+Cで停止してから、使いたい方のコマンドを実行します。接続先はサーバー起動時に固定され、データは自動コピー・同期されません。

```powershell
# DockerのローカルDB（既存データを継続使用）
npm run dev:local

# Neonの開発専用DB（.env.neonの準備とマイグレーションが必要）
npm run dev:neon
```

どちらもアプリのURLは`http://localhost:3000`です。NeonではDockerの起動は不要です。Neonの接続確認・容量確認は`npm run db:neon -- check`、初期構築・更新は[専用手順](docs/development-database-switching.md)を使います。既存の`db:reset`などはNeonへの接続を拒否します。

開発でメールを試す場合は`RESEND_TEST_RECIPIENT`を自分の検証先に設定してください。Seedはメールを送信しません。

### PostgreSQLの起動・マイグレーション・Seed

PowerShellから順番に実行します。

```powershell
npm run db:up
npm run db:migrate
npm run db:seed
npm run dev:local
```

`db:up`はヘルスチェック完了まで待ち、さらに実接続を確認します。接続ポートは`127.0.0.1:5433`のみです。
PostgreSQLイメージは`postgres:17.11-bookworm`に固定しています。既存Cloud SQLはPostgreSQL 18で、物理スキーマは読み取り専用で照合済みです。クラウドへの変更はまだ適用していません。

Seedは店舗・メニュー・メールテンプレート・サンプルAccount・旧顧客・予約・明細・店舗割り当てを投入します。
固定UUID等で重複を防ぎ、再実行しても編集済みデータは上書きしません。サンプル予約の受付日時は有効なISO日時へ変換しています。
サンプル予約を本人の予約一覧で確認する場合は、**既存のFirebase Authユーザー**のUIDを`DEV_SEED_FIREBASE_UID`に指定してからSeedを実行します。
SeedはFirebase Authユーザーを作成・変更しません。UID未指定のサンプルAccountはログイン用途ではありません。
Seed後にUIDを変えても既存予約は再紐付けされません。紐付けし直す場合は必要なローカルデータをバックアップし、初期化してください。

### 普段の画面確認（ビルド済みで高速起動）

コードを変更した後は、既存のサーバーをCtrl+Cで止めてから次を実行してください。

```powershell
npm run preview:local
```

ビルド済みでコードに変更がない場合は `npm run start:local` で起動できます。画面は従来どおり `http://localhost:3000` です。開発時の自動再読み込みが必要な場合は `npm run dev:local` を使います。開発用とビルド済みの出力フォルダーは分離されていますが、同じポートでは同時起動できません。

`start:local` と `dev:local` は、アプリと一緒にGoogleカレンダーワーカーとメールワーカーを起動・停止します。予約の受付メール、問い合わせの受付・回答メールはDBへ送信予定を保存し、メールワーカーが30秒間隔で処理します。予約承認・変更・キャンセル通知の自動再試行は従来どおり `APPROVAL_EMAIL_WORKER_ENABLED=true` の場合だけ実行します。ワーカーを別に起動する場合は `npm run mail:worker` を使用し、通常起動と重複させないでください。旧 `approval-email:worker` コマンドも同じワーカーを起動します。

メール配送を待たずに画面へ保存完了を返します。メールの送信結果は管理画面の通知・問い合わせ履歴で確認できます。アプリを停止しても送信予定はDBに残ります。今回のマイグレーション `0015` はキューテーブルだけを追加し、過去の停止済みメールを送信対象へ登録しません。

変更点・性能測定・確認範囲は[性能改善の作業記録](docs/45-performance-improvements-2026-10-22.md)を参照してください。

### 停止・再起動・データ再構築

ブラウザーでローカルDBを確認する場合は、別のPowerShellで`npm run db:studio`を実行し、表示されたDrizzle StudioのURLを開きます。
`reservation`（予約）、`account`（会員）、`store`（店舗）、`menu`（メニュー）などのテーブルを表示できます。
Studioは127.0.0.1:4983に限定し、既存の接続先保護を使用します。編集・削除も可能なため、閲覧時は保存や削除を実行しないでください。終了はCtrl+Cです。

```powershell
npm run db:check
npm run db:stop
npm run db:up
```

`db:stop`はコンテナーを停止し、`db:down`はコンテナーとネットワークを除去します。どちらもVolume内のDBデータを保持します。
初期化する場合は、**ローカル開発DBのデータがすべて失われる**ことを確認して次を実行します。

```powershell
npm run db:reset -- --confirm reservation_system_dev
```

初期化は専用DBのスキーマを再構築し、同じマイグレーションとSeedを再実行します。Volumeの再作成ではないため、元のDBユーザーとパスワードは維持されます。
通常の停止で`docker compose down -v`を使用しないでください。Volumeの削除は復元不能なデータ削除になります。

DBコマンドは`APP_ENV=development/test`、ループバック接続、専用DB名を検証し、Vercel上やリモートDBでは実行を拒否します。
ローカル用コマンドは本番マイグレーションには使用できません。クラウドには保護された別コマンド `npm run db:cloud` を使用します。

### スキーマ変更

```powershell
# lib/db/schema.tsの変更後、SQLを生成して内容をレビュー
npm run db:generate
npm run db:migrate
```

`lib/db/schema.ts`と`drizzle/`内のSQL・メタデータを一緒にGit管理します。適用済みSQLは書き換えず、新しいマイグレーションを追加します。
アプリ起動・ビルド時にマイグレーションやSeedを自動実行しません。DBへの`push`による直接変更も標準手順に含めません。

### テスト

日常の修正は[変更範囲別の検証仕様](docs/validation.md)で必要なチェックを選びます。文書のみは差分と整合性、文言・見た目のみは型チェック・Lint・対象画面の確認、UI操作の変更は関連テスト・検証ビルドを追加します。DB・認証テストは関連する変更で実行します。

広範囲の変更、影響範囲が不明な変更、アプリ公開前の全体検証では次の2コマンドを使用します。CIの全体検証は維持します。Docker・実Firebase設定・実メール設定は不要です。

```powershell
npm run verify
npm run test:auth
```

`verify`は型チェック・警告0件のLint・通常テスト・一時PGliteのDBテスト・検証用ビルドを順番に実行し、失敗した時点で停止します。検証用ビルドはダミー設定を使い`.next-check`へ出力します。通常の`.next`／開発用の`.next-dev`と分離され、公開用の生成物としては使用しません。

個別に実行する場合:

```powershell
npm run typecheck
npm run lint
npm test
npm run test:db
npm run build:check
```

`test:db`は独立したPGliteのPostgreSQLエンジンで、実SQLマイグレーション・制約・Repository・認可・ロールバックを検証します。
直列実行でメモリー使用を抑え、外部DB接続設定・PostgreSQL初期化の確認値は引き継ぎません。Firebaseトークン検証とメール送信はテストで代替します。PGliteは複数接続の競合テストを代替しません。

`test:auth`は`demo-reservation-google`のローカル認証エミュレーターを起動し、契約テスト後に停止します。9099・4400・4500番ポートを使用します。検証コマンドの一覧、対象範囲、エラーへの対処は[検証環境の使い方](docs/validation.md)を参照してください。

DockerのPostgreSQLとnode-postgresドライバーで全DBテストを実行する場合は、隔離したテストDBを準備します。

```powershell
docker compose --env-file .env.development exec postgres sh -c 'createdb -U "$POSTGRES_USER" reservation_system_test'
```

`.env.development`の`TEST_DATABASE_URL`を同じユーザー・パスワード・ポートの`reservation_system_test`に設定して実行します。

```powershell
npm run test:db:postgres -- --confirm reservation_system_test
```

このコマンドは**テストDB内のデータを初期化**します。開発DB名やリモートホストは拒否します。
予約番号の同時採番、承認と却下の競合も複数接続で検証します。

### よくあるエラー

| 症状 | 対処 |
|---|---|
| Docker CLIが見つからない | Docker Desktopをインストールし、ターミナルを開き直す |
| Docker daemonに接続できない | Docker Desktopを起動し、WSL 2とLinuxコンテナーを確認する |
| ポート5433が使用中 | `POSTGRES_PORT`と`DATABASE_URL`のポートを同じ空きポートに変更する |
| パスワード認証エラー | Volume作成時のパスワードと一致させる。環境ファイルの変更だけでは既存DBのパスワードは変わらない |
| relation does not exist | `npm run db:migrate`を実行する |
| 環境・DB名の検証に失敗 | `APP_ENV`、ホスト、専用DB名、シェルの既存設定を確認する。保護を解除しない |
| Firebase Admin認証情報のエラー | 従来のサービスアカウントまたはADCを設定する。DB移行でAuthの設定は不要にならない |
| 本人のサンプル予約が出ない | `DEV_SEED_FIREBASE_UID`とログインユーザーのUIDを確認する |
| テストDBが既に存在する | `createdb`は省略する。通常テストは専用DB内だけを再構築する |

### 既存Cloud SQLのデータと将来の移行

今回Cloud SQLへの接続、バックアップ取得、停止、削除、Vercel設定変更は実施していません。Data Connectの定義・SDK・Repositoryは保持しています。
既存クラウドリソースが残っている間は、その費用が自動的になくなるわけではありません。

既存データを利用する場合は、利用者側で承認済みの対象DBについてバックアップとスキーマのみのダンプを取得し、別途提供してください。
復元先は一時的な隔離ローカルDBとし、物理テーブル名・カラム名・Enum名・インデックス・削除規則・デフォルト値を比較してからデータを取り込みます。
内部UUID、Firebase UID、予約コード、関連明細、メールの送信済み記録を保持し、件数・外部キー・予約金額・所有者・日時を照合します。
Cloud SQLのダンプを新しいDBへ無条件に流し込む手順にはしません。

ローカルモデルはGraphQL定義から翻訳したものです。既存Cloud SQLの物理DDLとの完全一致は未検証です。
将来、検証・本番を移行する際は同じDrizzleスキーマとRepositoryを使えますが、TLS、接続数、バックアップ、既存DBのベースライン、移行・切り戻し手順を別途確認します。
環境切り替えには`DB_PROVIDER=drizzle`、`APP_ENV`、`DATABASE_URL`を使用します。今回追加したローカル専用コマンドを本番向けに転用しません。

## Data Connect

`dataconnect/schema/schema.gql`、`dataconnect/reservation/queries.gql`、`dataconnect/reservation/mutations.gql` を変更した場合は Data Connect SDK を再生成し、`src/generated/dataconnect*` を更新してください。

Admin SDKのCJS/ESM操作ラッパーはAccountモデルへ追随済みです。生成型定義・クライアントSDKは正式なCLI再生成で更新するのが望ましいです。

## Account分離の回帰確認

`tests/account-reservation-separation.test.ts` で次を確認します。

1. 管理者予約はAccountに紐付かない
2. ログイン本人の予約だけAccountに紐付く
3. 同じメールアドレスの管理者予約は本人の予約一覧に出ない
4. Accountプロフィール変更で過去予約の予約者スナップショットが変わらない

既存の `tests/reservation-workflows.test.ts` も、予約作成時にAccountを暗黙作成しない新仕様へ更新しています。

`.github/workflows/refactor-check.yml`では、push・pull request・手動起動時に`npm ci`、`npm run verify`、`npm run test:auth`を実行します。実環境のFirebase設定やGitHub Secretsは不要です。公開・デプロイ・DB初期化は行いません。

## 問い合わせ機能

- 一般問い合わせ：`/contact`。未ログインでも受付できます。
- 本人の問い合わせ履歴：`/contact/history`。予約カードから予約に紐づく問い合わせもできます。
- 管理画面の「問い合わせ管理」で確認・回答・状況変更・同じメールの再試行を行います。
- お客様の予約確認、管理者の予約詳細・予約承認にある「問い合わせ・回答履歴」から、その予約のやり取りを確認できます。[予約ごとの問い合わせ・回答履歴](docs/39-reservation-inquiry-history-2026-10-20.md)を参照してください。
- Drizzle構成と追加マイグレーションが必要です。匿名フォームにはサーバー専用の `INQUIRY_FORM_SECRET`（32文字以上のランダム値）を設定してください。現在のローカル環境には生成済みです。
- メールは既存のResend送信元設定を利用します。受付直後は宛先の1分クールダウンで回答の再試行が必要になる場合があります。

[実装・検証・運用上の制約](docs/38-inquiry-implementation-2026-10-20.md)を参照してください。

管理者が送信操作で保存した回答は、メール送信に失敗した場合も本人の履歴から確認できます。本文とメール状態は別々に表示します。[変更記録](docs/40-inquiry-replies-without-email-2026-10-20.md)

## 管理者向けGoogleカレンダー連携

マスタ管理「その他」からGoogleへ接続し、専用カレンダーに承認済みの仮予約・本予約を反映します。キャンセル確定・却下分は対象外です。ローカルでは `npm run dev:local` が同期ワーカーも起動します。Google側のOAuth設定・管理者の許可が必要です。[設定手順と検証記録](docs/41-google-calendar-integration-2026-10-20.md)を参照してください。

承認通知メールのローカル自動再試行は `APPROVAL_EMAIL_WORKER_ENABLED=true` を明示した `npm run dev:local` で起動します（30秒間隔、既定は無効）。実際の予約の登録宛先へ送信するため、運用開始時に送信設定と送信対象を確認してください。停止・期限切れ通知は「マスタ管理 → 予約通知メール」で確認できます。

## 開発運用手順

[Codex・GitHub操作手順一覧](docs/workflows/README.md)
