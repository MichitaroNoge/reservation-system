# プロジェクト概要と引き継ぎの入口

確認日: 2026-12-21 UTC。実装確認の基点: `220bcb85fcf5702a494dba71d2988ca9b6e1309f`。管理ファイルの更新責任者: チーフエージェント。

## 管理情報の読み方

新セッションでは [AGENTS.md](../../AGENTS.md) → 本書 → [TASKS.md](TASKS.md) → [DECISIONS.md](DECISIONS.md) を読み、Gitの実状態と対象タスクの仕様を確認する。本書は概要と参照先、TASKSは変動する進捗、DECISIONSは重要判断の理由を保持する。仕様本文・コマンドの詳細は既存文書を正本とする。

最新のユーザー指示を優先し、未承認の提案を要件へ変換しない。古い文書・過去のCI成功・当時の対象外を現在の実環境や検証結果として扱わない。矛盾と不明点はTASKSへ根拠とともに記録する。

## 目的と機能領域

団体予約を中心とする予約管理システム。管理者の予約受付・承認・変更／キャンセル対応・店舗割当・催促・マスタ管理と、顧客の予約申請・確認・変更・アカウント管理、匿名／本人の問い合わせ、通知とカレンダー連携を備える。詳細は [システム概要](../00-system-overview.md)、[機能仕様](../01-functional-specification.md)、[業務フロー](../06-business-flow.md) を参照する。

## 技術構成と実装の入口

依存バージョンと実行コマンドの正本は [package.json](../../package.json) と [lockfile](../../package-lock.json)。採用技術を最初に選んだ理由は、既存資料で確認できないものについて推測しない。

| 領域 | 確認した構成・入口 | 正本・参照先 |
| --- | --- | --- |
| アプリ | Next.js App Router、React、TypeScript。`app/`に画面・API、`app/reservations/`に管理・顧客アプリ | [アーキテクチャ](../03-system-architecture.md)、[画面仕様](../02-screen-specification.md)、[API設計](../05-api-design.md) |
| 共通UI | Tailwind CSS、shadcn/ui形式の部品、Radix Primitives、Lucide。`components/ui/`、`stories/`、`.storybook/` | [UI標準](../ui-design-system.md)、[顧客画面標準](../customer-screen-standard.md) |
| 入力 | React Hook Form、Zod。画面側とAPI側の入力検証 | [AGENTS.md](../../AGENTS.md)、[UI標準](../ui-design-system.md) |
| 業務処理 | `app/api/`、`lib/services/`、`lib/reservation-*.ts`、`lib/inquiries/` | [標準仕様](../standard-specification.md)、[申請・承認履歴](../81-reservation-application-history-2026-11-11.md)、[問い合わせ実装](../38-inquiry-implementation-2026-10-20.md) |
| 永続化 | PostgreSQL／Drizzle、`lib/db/`、`lib/repositories/`、SQLマイグレーション`drizzle/`。旧Data Connect定義・生成SDKも保持 | [DB設計](../04-database-design.md)、[開発DB移行記録](../10-local-db-migration.md)、[Docker／Neon切替](../development-database-switching.md) |
| 認証・認可 | Firebase Authentication、サーバー側の本人所有権・管理者権限確認 | [認証設計](../07-authentication-and-security.md)、[管理者管理](../administrator-management.md) |
| 外部連携 | Resend、Google Calendar。`lib/email/`、`lib/google-calendar/`、ジョブAPI・ワーカー | [運用・デプロイ](../08-operation-and-deployment.md)、[通知制御](../outbound-notification-controls.md)、[カレンダー連携](../41-google-calendar-integration-2026-10-20.md) |
| 検証 | Node test runner／tsx、PGlite、Firebase Authエミュレーター、Storybook | [検証手順](../validation.md)、[CI設定](../../.github/workflows/refactor-check.yml) |

実装上、開発DBはDockerまたはNeonの開発専用PostgreSQLを明示選択し、どちらもDrizzleを使う。Cloud SQL IAM Connectorの対応コードもある。`DB_PROVIDER`未設定時の旧Data Connectは読取専用で、書き込み・トランザクションを503で拒否する。根拠は [README](../../README.md)、[接続先判定](../../lib/db/environment.ts)、[Repository選択](../../lib/repositories/index.ts)、[旧Repository](../../lib/repositories/firebase-sql-connect-repository.ts)。

これは対応コードの確認であり、現在の公開環境の接続先・適用済みマイグレーション・外部連携の稼働確認ではない。古いDB設計書には後続文書と異なる記述が残るため、現環境は [TASKSのPM-01・PM-03](TASKS.md) の確認対象とする。既存のクラウド反映保留の記録だけで現在の本番状態を断定しない。

## 維持する設計方針

次の項目は引き継ぎに必要な境界であり、詳細ルールの代替ではない。理由と根拠は [DECISIONS.md](DECISIONS.md) を参照する。

- Accountはログイン主体、Reservationは予約時点の顧客情報のスナップショット。本人のログイン予約だけを関連付け、メール一致で過去予約を取り込まない。
- 認証・管理者認可・本人所有権をサーバーで確認する。画面表示や顧客側共有データを認可根拠にしない。
- 予約の画面・APIと永続化実装を共通Repositoryで分離し、業務上の一連の更新は対象仕様に従って原子的に保存する。
- 回答・予約処理の保存結果とメール配送状態を分離する。配送の失敗や再試行で業務結果を推定し直さない。
- 顧客セッション・お客様情報の共有と共通UIを利用し、新しい画面ごとに同じ仕組みを作り直さない。
- 変更範囲別の隔離検証を使う。成功済みチェックの反復、既存DB・実メールを利用する独自検証を標準手順にしない。

## 開発・運用文書への参照

- セットアップ、Node要件、環境設定、起動: [README](../../README.md)。秘密情報の値は管理文書に複製しない。
- 確定仕様の入口: [標準仕様](../standard-specification.md)、[文書索引](../README.md)。実装前は対象に関係する文書へ絞って確認する。
- 検証範囲・関連テスト指定・CI・UI確認幅: [validation.md](../validation.md)。
- Git・Worktree・レビュー: [運用手順索引](../workflows/README.md)。古い一律検証の記述より最新AGENTS／validationを優先する。
- 進捗、既存差分、承認範囲、次の操作: [TASKS.md](TASKS.md)。管理体制とセッション再開の共通ルール: [AGENTS.md §9](../../AGENTS.md#9-チーフ管理とセッション間の引き継ぎ)。
