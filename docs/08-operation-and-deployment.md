# 運用・デプロイ

## ローカル開発DB

起動・停止・マイグレーション・Seed・初期化・テストはルートREADMEの手順を使用します。
従来のdb:up/migrate/seed/reset等はローカル専用で、本番・検証DBやVercelでの実行を拒否します。クラウドには `db:cloud` を分離しました。
アプリ起動・ビルド時にはマイグレーションを実行しません。既存Vercelの環境設定も変更していません。
Cloud SQLの既存ベースライン照合は完了しました。IAM接続・移行・バックアップ・切り戻しは `15-cloud-sql-operation.md` を使用します。無料トライアルのバックアップ制限により実反映は保留です。

## Data Connect変更時

`dataconnect/schema/schema.gql`、`queries.gql`、`mutations.gql` を変更した場合は、`npm run dataconnect:generate` でData Connect SDKを再生成し、生成物をコミットします。

Account分離移行では生成SDKが旧Customerモデルのままだとアプリ実装と不整合になるため、SDK再生成前の状態を本番へデプロイしないでください。

## リリース確認

### Firebase認証APIの起動互換性

2026-12-04のVercel公開時に、`firebase-admin` → `jwks-rsa` → ESM形式の`jose`の読み込みで`ERR_REQUIRE_ESM`が発生し、認証・会員情報・メニュー取得など複数のAPIが処理開始前に500になった。`next.config.ts`の`transpilePackages`でこの3パッケージをビルド対象に含め、Vercel上のCommonJSによる直接読み込みを避ける。ライブラリのバージョンや署名検証・失効確認・管理者認可の仕様は変更しない。

ビルドの成功だけでは起動時エラーを検出できないため、`npm run build:check`はビルド成果物のHTTP起動確認まで行う。検証方法は[検証手順](validation.md)を参照。環境変数の再登録ではなく、修正を含むコードの新しいデプロイが必要。Vercel上での復旧確認は公開後に実施する。

### 業務機能

- 管理者代理予約でAccountが作成されないこと
- 非会員予約でAccountが作成されないこと
- ログイン済み本人予約だけAccountに紐付くこと
- Account登録後も過去の代理予約がマイページに現れないこと
- Accountプロフィール変更で過去予約の予約者情報が変わらないこと
