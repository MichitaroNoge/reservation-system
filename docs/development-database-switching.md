# 開発DBのDocker／Neon切り替え

2026-12-02採用、2026-12-04にNeonのアプリ用・保守用ロール分離を追加。現在のPCで実行するNext.jsアプリのDBだけを切り替える。Dockerの既存データ、Cloud SQL、公開先の設定は変更しない。旧資料の「development/testは常にループバックのみ」は、明示したNeon開発接続だけを例外とする。テストと既存ローカルDB操作コマンドのループバック制限は維持する。

## 切り替え方法

| 用途 | コマンド | DB設定ファイル |
| --- | --- | --- |
| Dockerで開発 | `npm run dev:local` | `.env.development`（既存） |
| Neonで開発 | `npm run dev:neon` | `.env.neon` |
| ビルド済みアプリ＋Docker | `npm run start:local` | `.env.development` |
| ビルド済みアプリ＋Neon | `npm run start:neon` | `.env.neon` |
| Neonの読み取り確認・容量確認 | `npm run db:neon -- check` | `.env.neon` |
| Neonのマイグレーション・Seed | `npm run db:neon -- migrate/seed --confirm ホスト/DB名` | `.env.neon.admin` |

起動中のアプリをCtrl+Cで停止してから別の起動コマンドを実行する。どちらも`http://localhost:3000`。同じポートで同時起動しない。Neon接続時はDocker不要で、Dockerのコンテナー・Volumeは停止・削除しない。切り替えは接続先の変更だけで、データの自動移行・同期・コピーは行わない。

`start:*`の前には通常の`npm run build`が必要。DB接続先はサーバー実行時に選ぶが、Firebase等の`NEXT_PUBLIC_*`はビルド時の設定を使う。Authの接続先を変更した場合は再ビルドする。`.next-check`は検証専用なので起動・配布に使わない。

起動時にDB種別・ホスト・DB名・ワーカー有無を表示し、必要なスキーマを読み取り確認する。接続できない場合に別DBへフォールバックせず、起動を止める。起動時にマイグレーション・Seedは実行しない。パスワードや接続URL全文はログへ出さない。

## Neonの初回準備

1. Neonで開発専用ブランチを用意し、その中に`reservation_system_dev`というDBを作る。本番・試用公開用のブランチと共用しない。PostgreSQL 17を選べる場合はDockerのメジャーバージョンに合わせる。
2. プロジェクトの`.env.neon.admin.example`を`.env.neon.admin`へコピーする。既にある場合は上書きせず確認する。接続情報のファイルはGit管理対象外で、URLやパスワードをチャットやコミットに貼らない。
3. Neonの接続画面で**直接接続**（ホストに`-pooler`がないもの）を選び、管理用の接続文字列を`.env.neon.admin`の`DATABASE_URL`へ保存する。パスワードはURLエンコードし、`sslmode=verify-full`を指定する。管理用接続はアプリとVercelへ設定しない。

```dotenv
DB_PROVIDER=drizzle
DB_TARGET=neon
APP_ENV=development
DATABASE_URL=postgresql://dev_owner:YOUR_ENCODED_PASSWORD@ep-YOUR-ENDPOINT.ap-southeast-1.aws.neon.tech/reservation_system_dev?sslmode=verify-full
```

エンドポイントは例示。Neonが発行した値を使う。`neondb`のままでは専用DB名のチェックで停止する。`CLOUD_SQL_*`はこのファイルに設定しない。

4. 未構築の空DBへ、以下で既存マイグレーションを適用する。`--confirm`には接続URL全文でなく、実際の`ホスト/DB名`を指定する。既存データがあるブランチへの更新前はNeonのスナップショット等で復元方法を確保し、適用するSQLを確認する。破壊的な変更は別途承認対象。

```powershell
npm run db:neon -- migrate --confirm ep-YOUR-ENDPOINT.ap-southeast-1.aws.neon.tech/reservation_system_dev
```

5. アプリ用ロールを初回作成する。スキーマの構築後、マイグレーションで使用するテーブル所有者の接続で実行する。新しいランダムなパスワードで`reservation_system_app`を作り、アプリ用の`.env.neon`を保存する。既存ロールのパスワード・権限や、別のアプリ用設定は上書きしない。

```powershell
npm run db:neon:setup-role -- --confirm ep-YOUR-ENDPOINT.ap-southeast-1.aws.neon.tech/reservation_system_dev
npm run db:neon -- check
```

6. 必要な場合だけ架空のサンプルデータを投入する。

```powershell
npm run db:neon -- seed --confirm ep-YOUR-ENDPOINT.ap-southeast-1.aws.neon.tech/reservation_system_dev
npm run dev:neon
```

Seedは既存のローカルSeedと共通で、編集済みデータを上書きせず、Authユーザーの作成・変更やメール送信を行わない。サンプルAccountを本人へ紐付ける場合は、事前に`.env.neon.admin`の`DEV_SEED_FIREBASE_UID`へ既存の開発用Firebase UIDを設定する。既存予約の後付け再紐付けは行わない。

`db:neon`はcheck/migrate/seedだけを提供し、reset・削除・自動ベースライン登録を提供しない。移行履歴がない既存テーブル、履歴のハッシュ・順序不一致は変更前に拒否する。migrate/seedは直接接続のセッションロックで直列化する。`db:cloud`は従来のCloud SQL専用のまま。

## 設定の優先順位と保護

- アプリ起動と`db:neon`は、選んだファイルのDB設定をシェル・`.env.local`より優先する。別DBの設定・Cloud SQL接続情報を残さない。
- アプリ起動・checkの`DB_ENV_FILE`と保守用の`DB_ADMIN_ENV_FILE`は別々のファイル選択。migrate/seed/setup-roleは`DB_ENV_FILE`を引き継がず、`DB_ADMIN_ENV_FILE`または`.env.neon.admin`だけを読む。保守用がない場合は停止し、アプリ用接続へ戻さない。通常はどちらの変数も設定しない。
- Auth・Googleログイン・Resendは既存のNext.js設定を維持する。**DBの切り替えではFirebaseプロジェクトや認証ユーザーは分離されない**。分離する場合はそれぞれの設定が必要。
- Firebaseの既存メール・パスワード／Googleアカウントで認証できても、Docker側の会員プロフィール・予約・問い合わせはNeonへ自動移行されない。Neonにプロフィールがない顧客は、認証後にお客様情報を登録して利用を開始する。ログイン用アカウントの再作成は不要。既存データの移行は別作業として扱う。
- Neonの開発接続は`APP_ENV=development`、`DB_PROVIDER=drizzle`、`DB_TARGET=neon`、直接接続の`ep-*.neon.tech`、DB名`reservation_system_dev`、証明書検証付きTLSを必須にする。URLのhost/options等による接続先上書き、重複パラメーター、Cloud SQLとの混在を拒否する。
- 既存のDocker操作・reset・Drizzle Studio・実PostgreSQLテストはNeonを受け付けない。自動テストはNeon設定を除去し、従来のPGlite／ローカルエミュレーターを使う。

## 既存の管理用接続からアプリ用接続への切り替え

既に`.env.neon`に所有者の接続がある場合は、アプリとワーカーを停止し、そのファイルを`.env.neon.admin`へコピーして保守用として保持する（既存の保守用ファイルがある場合は上書きしない）。上記の`db:neon:setup-role`と`db:neon -- check`を実行し、`npm run dev:neon`で再起動する。既存のデータ・所有者のパスワード・所有権は変更しない。初期化・Seedのやり直しは不要。

Neonコンソール/APIで作る通常ロールには`neon_superuser`が付くため、この手順ではSQLでロールを作成する。アプリ用はSELECT/INSERT/UPDATE/DELETE、シーケンスUSAGE、メール正規化関数EXECUTEを持ち、マイグレーション履歴のdrizzleスキーマには権限を付けない。将来のテーブルとシーケンスにも、同じ保守ロールが作成する場合のデフォルト権限を設定する。別の所有者でマイグレーションする場合は、その所有者のデフォルト権限も別途設定が必要。

作成途中に`.env.neon.pending`が残った場合はパスワードの回復用として非公開で保持する。ロールの有無と接続可否を確認するまで削除・再作成しない。ロールが作成済みなら、このファイルのアプリ用接続を`.env.neon`へ反映してcheckする。作成がロールバックされていた場合は、確認後にpendingファイルを取り除いて再実行する。

Vercelの`DATABASE_URL`には新しい`.env.neon`のアプリ用URLをSecretとして設定し、対象環境へ再デプロイする。`DB_PROVIDER=drizzle`、`APP_ENV=staging`を使い、PC専用の`DB_TARGET`・`DB_ENV_FILE`・`DB_ADMIN_ENV_FILE`や保守用URLを登録しない。アプリ起動時には実効権限を確認し、管理・所有者ロールやロール所属、DDL権限があれば接続を拒否する。切り替え前のプロセスは古い接続を保持するため再起動が必要。

公式資料: [Neonのロール](https://neon.com/docs/manage/roles)、[PostgreSQL 18のGRANT](https://www.postgresql.org/docs/18/sql-grant.html)、[デフォルト権限](https://www.postgresql.org/docs/18/sql-alterdefaultprivileges.html)。

## コスト・容量・外部連携

Neonのアプリ接続プールは最大2接続／アプリプロセス、保守コマンドは1接続。起動前のスキーマ確認用接続は終了する。常駐ポーリングによる計算量消費を避け、`dev:neon`／`start:neon`はメール・カレンダーワーカーを既定で起動しない。

ワーカーを使う開発では、対象データ・外部送信先を確認し、`npm run dev:neon -- --workers`（ビルド済みは`npm run start:neon -- --workers`）で明示する。Docker起動は従来どおり両ワーカーを起動し、`--no-workers`で止められる。通知メール・承認通知の再試行・Google連携の実行可否は、マスタ・設定「通知・外部連携」のDB設定で判定する。ワーカーは停止中も設定を定期確認するため、Neonで常駐処理が不要なら`--workers`を付けない。

予約・問い合わせの通知メールとGoogleカレンダー連携は、現在はマスタ画面のDB設定で既定無効。`--workers`だけでは送信・同期を開始しない。手動再送・定期ジョブも停止する。認証用メールは維持する。設定方法と既存の送信待ちデータの扱いは[外部通知の停止](outbound-notification-controls.md)を参照。

`npm run db:neon -- check`は読み取り専用で、スキーマと`pg_database_size`を表示する。Neon管理画面の使用量と合わせて容量・計算量・通信量を確認する。PostgreSQLのDBサイズとNeonが計上するストレージは定義が異なる場合があり、無料枠判定はNeon側を正とする。料金・無料枠の固定値をアプリへ埋め込まない。

公式資料: [通常のPostgreSQLクライアントによる接続](https://neon.com/docs/connect/connect-from-any-app)、[直接接続とプール接続の使い分け](https://neon.com/docs/connect/connection-pooling)、[料金](https://neon.com/pricing)。

## 実装時の検証（2026-12-02）

変更区分はDB接続・開発用起動・保守コマンド。型チェック、警告0件のLint、通常テスト262件、DBテスト105件成功・PostgreSQL専用14件skip、検証ビルド58ページが成功した。DBテストは一時PGliteで、実DB・実メールへ接続していない。`.env.neon`未設定時に`dev:neon`と`db:neon -- check`が案内を出して停止することも確認した。

実装時点ではNeonの接続情報が未設定だったため、実Neonへの接続、TLS・実権限、空DBへの実マイグレーション、実画面でのDB切り替えは未検証としていた。実施不要とした検証は、UI変更がないためPC／モバイルの表示監査、認証・認可を変更していないためAuthエミュレーター。この時点では既存の実接続設定ファイル・Docker DB・クラウド設定の変更、コミット・Push・公開は実施していない。

### 設定後の実接続確認（2026-12-02）

利用者がNeonの開発DB作成と`.env.neon`設定を完了した後、指定先が`reservation_system_dev`、PostgreSQL 18.7、publicテーブルなし・移行履歴なしであることを読み取り専用で確認した。接続URL・パスワードは表示・記録していない。

その空の開発DBへ既存マイグレーションと架空データのSeedを適用し、`db:neon -- check`が成功。テーブル作成直後の`pg_database_size`は9,428,992バイト。DockerのDB・既存設定・Firebaseユーザーは変更せず、メール送信やカレンダー連携も実行していない。Dockerの既存データは移行していない。

`npm run dev:neon`でワーカーを起動せずに開発アプリを起動し、HTTPでトップ画面200、メニュー6件、店舗3件の読み取りを確認した。通常のサンドボックスではDNS解決とlocalhost HTTP接続が制限されたため、その失敗を成功扱いにせず、接続可能な許可済み実行環境で確認した。ログインを伴う顧客・管理操作はこの追加確認では未実施。アプリのコード変更はなく、成功済みの全体チェックは繰り返していない。

### 最小権限ロールへの切り替え（2026-12-04）

実Neonの開発DBに`reservation_system_app`をSQLで作成し、管理用接続を非公開の`.env.neon.admin`へ保管、`.env.neon`をアプリ用へ更新した。新しい接続でcheckが成功し、管理属性・DB所有・DB作成・スキーマ作成/所有・オブジェクト所有・他ロールへの所属はすべてfalse。31テーブルに通常の読み書き権限があり、TRUNCATE・権限再付与・drizzleスキーマ利用は不可、切り替え前後の全31テーブルの件数は一致した。新しいテーブルとシーケンス向けのデフォルト権限も確認した。

実アプリのDB接続処理を`APP_ENV=staging`・`DB_TARGET`なしで読み取り専用実行し、新ロールでメニュー・店舗を取得、旧所有者ロールはアプリから拒否されることを確認した。Neonのパスワード登録はクライアント生成SCRAM verifierでは完了せずロールバックされたため、NeonのSQL作成手順に合わせ、ランダムな256bitパスワードを証明書検証付きTLSで渡す方式へ変更した。資格情報やSQL・DBエラー本文はログに出さない。

検証区分はDB接続・権限制御。型チェック・Lint・通常テスト267件、DBテスト110件（PostgreSQL専用14件skip）、認証エミュレーター2件、検証ビルド59ページが成功。Neon固有の修正後は関連テストを再実行した。隔離PGliteでは実マイグレーション後のDML・関数・ロック・将来テーブルの操作とDDL/TRUNCATE/ロール変更の拒否を確認した。PGliteの共有カタログの制約から、実権限チェックのSQLは実Neonで読み取り専用検証した。認証テストはサンドボックス内の終了処理が非0だったため、許可済み環境でコマンド全体の正常終了まで再確認した。UIは未変更のためPC／モバイルの表示確認は対象外。実データへの書き込みテスト・Vercelの環境変数変更・再デプロイは実施していない。起動中の既存アプリは利用者側で再起動が必要。
