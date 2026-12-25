# 競馬でGO!（勝ち筋解析システム）

JRA（中央）・NAR（地方）の両方に対応した競馬予想・成績管理Webアプリケーション。  
AI解析による予想の提案に加え、公式レース結果との自動照合、的中判定、回収率の自動集計までを1つの画面フローで扱えます。

公開デモ: https://keiba-kachisuji-web.onrender.com （Render無料プランのため、アイドル後の初回アクセスは起動に数十秒かかります）

---

## 主な機能

### 1. JRA/NAR予想の統合
* 中央・地方のレースを共通のデータモデル（`races` / `entries` / `payouts` / `predictions`）で保持
* 予想の生成・保存・買い目（3連単・3連複・馬連・馬単・ワイド）の管理を共通経路で処理
* 結果照合と成績集計も中央・地方で同じロジック（`server/raceSettlementSummary.ts`）を使用

### 2. 本物馬名交代
* 予想エンジンが出力する「馬A・馬B…」等のダミー馬名は保存値を書き換えずそのまま保持
* レースごとの出走表マスター（`race_entry_master`、キーは `raceKey + 馬番`）と照合し、表示面への解釈的解決
* 出走表・買い目・解説文・レース結果・成績集計のすべてで実名表示（`shared/horseNameMapping.ts`）
* マスター未登録時は元の保存値をそのまま表示するため、間違った馬名を出さない

### 3. 的中判定・回収率の自動集計ダッシュボード
* 公式着順（1〜3着）と確定払い戻しを保持し、推奨買い目と自動照合して「的中 / 不的中」を判定（`server/resultSettlement.ts`）
* 券種ごとの順不同性を正しく扱う（3連単・馬単は順序依存、3連複・馬連・ワイドは順序非依存）
* 着順確定済みで未精算の予想は、画面表示時に公式払い戻しから自動精算しDBへ永続化（`settlePendingConfirmedRaces`）
* レース詳細・今日の予想一覧に「1〜3着の馬名と馬番 / 判定 / 回収金額 / 回収率 [%]」を表示
* 予想履歴・ダッシュボードで通算および日別の「総投資額 / 総回収額 / 連続回収率 / 収支」をグラフ・数値で表示
* 回収率 = 回収額 ÷ 投資額 × 100、収支 = 回収額 - 投資額（`shared/settlementDisplay.ts`）
* 買い目・払い戻し・着順のいずれかが未取得の場合は「未精算」として扱い、誤って不的中扱いにしない

### 4. 買い目表示の整形
* フォーメーション表記の重複馬番を表示用ロジックで排除し、「1着5 → 2着4,2,3 → 3着4,2,3,6 (9点)」形式へ自動整形（`client/src/lib/ticketDisplay.ts`）
* 数量や分別自体は変更せず、表示するだけを整形

### 5. 日付・時刻表示
* レース日・更新時刻はすべて JST（Asia/Tokyo）固定で整形し、見る人のタイムゾーンによる日付ズレを防ぐ

### 6. 実データ取得（JRA / NAR）
* JRA開催日程・NAR開催日程・出馬表・公式単勝オッズ・確定着順・確定払戻を定期取得し、取得できた実データだけをDBへ保存（`server/scheduled/`）
* 単勝オッズは専用ジョブが3分毎に取得し、予想画面へ自動反映する。取得元が403/429/503を返した場合は間隔を最大60分まで延ばす（`server/scraping/oddsUpdater.ts`）
* 取得に失敗した場合はHTTPステータス・DOM解析失敗・対象レース不在をログへ残し、架空の馬名・オッズ・着順は生成しない
* 画面側は未取得レースを「未発表 / 保留」として表示し、デモデータへフォールバックしない
* 起動時取込は段階化（当日カード → 直近結果 → 先読み → 過去バックフィル）し、当日分を最短で利用可能にする

### 7. 予想アルゴリズム
* 能力スコア（適性・騎手成績・馬体重・枠・血統など）を `server/predictionRouter.ts` の `calculateScore` で算出
* 公式単勝オッズを暗黙確率へ変換し、能力スコア由来のsoftmax確率と対数空間でブレンド（`server/probabilityModel.ts`）
* 買い目は上位4頭のスコア差が小さい混戦なら三連単/三連複ボックス、軸が明確ならフォーメーションへ自動切替（`server/valueBetting.ts`）。JRA/NARで同一ロジックを共有

### 8. アクセス制御（既定は全機能無料公開）
* 既定（`REQUIRE_PREMIUM` 未設定）では全ページ・全APIを誰でも無料で閲覧できる。アカウント登録もアクセスキーも不要（`server/_core/env.ts`）
* `REQUIRE_PREMIUM=1` を設定した場合のみ、以下の有料ゲートが有効になる

#### 有料モード（`REQUIRE_PREMIUM=1`）
* 有料ページ（`/todays-predictions`、`/predictions`、`/nar-predictions`、`/dashboard`、`/prediction-history`）は未購入だと `/access-pass` へリダイレクト（`client/src/components/PremiumRoute.tsx`）
* サーバー側でも `premiumProcedure` により有料APIを保護。クライアント変更ではデータを取得できない（`server/access/premiumAccess.ts`）
* 有料判定は2系統：①ログインユーザーのストライプサブスクリプション（アクティブ/トライアル中） ②アカウント不要の期限付きアクセスパス（1日パス ¥480 / 30日パス ¥1,980）
* アクセスパスは Stripe Checkout（都度払い）で購入。決済完了時に Webhook と成功画面のクレーム処理の両方が同じキーを決定論的に導出するため、二重発行されない（`server/access/issueAccessPass.ts`）
* DBにはキーの SHA-256 ハッシュのみを保存し、生キーは購入者への表示と HttpOnly Cookie にのみ保持（`drizzle/0019_access_passes.sql`）
* 期限切れ・失効済みキーは拒否します。別端末では `/access-pass` キー入力欄で解放できる

---

## 構成技術

| レイヤー | 技術 |
| :--- | :--- |
| **フロントエンド** | React 19, Vite, TypeScript, Tailwind CSS, Radix UI, React Query, wouter |
| **API** | Express, tRPC v11, Zod |
| **データベース** | MySQL, Drizzle ORM（マイグレーションは drizzle） |
| **決済** | Stripe（サブスクリプション + 都度払いアクセスパス） |
| **テスト** | Vitest（50ファイル / 168テスト） |
| **ビルド** | Vite（クライアント） + esbuild（サーバー） |
| **インフラ** | Docker, Render（Web Service） |

---

## アーキテクチャ

```text
ブラウザ (React 19 + Vite)
   │  React Query + tRPC client（型は AppRouter から推論）
   ▼
Express (server/_core/index.ts)
   ├─ /api/health, /healthz        ヘルスチェック（DB非依存・ボディパーサより前段）
   ├─ /api/trpc/*                  tRPC ルーター（server/routers.ts に集約）
   ├─ /api/stripe/webhook          Stripe Webhook（rawボディ）
   └─ 静的配信（dist/public）
   │
   ├─ ドメインロジック: 予想スコア / 確率モデル / 買い目生成 / 結果精算 / 成績集計
   └─ Drizzle ORM ──▶ MySQL（races / entries / raceOdds / payouts / predictions ...）
        ▲
        └─ 定期取込（server/scheduled/*）──▶ JRA・NAR の公開データ
```

リクエストは「UI → tRPC procedure → ドメインモジュール → Drizzle」と一方向に流れ、
スクレイピングや精算などの副作用は procedure から専用モジュールへ委譲しています（単一責任）。

## ディレクトリ構成

```text
client/src/pages/       画面（予想・レース結果・今日の予想・履歴・ダッシュボード等）
client/src/components/  RaceSettlementCard / PerformanceSummaryPanel 等の共通UI
client/src/lib/         買い目整形・tRPCクライアント等の表示系ロジック
client/src/types/       画面表示用のドメイン型
server/                 tRPCルーター、結果照合・精算、成績集計、出走表マスター
server/scheduled/       JRA/NARの日程・出馬表・オッズ・結果の取得処理
server/access/          有料判定・アクセスパス発行
shared/                 馬名変換・買い目整形などクライアント/サーバー共通ロジック
drizzle/                スキーマ定義とマイグレーション
```

---

## セットアップ

```bash
npm install
npm run db:push     # DATABASE_URL のMySQLへスキーマ適用
npm run dev         # 開発サーバー（http://localhost:3000）
```

### 型チェック・テスト・ビルド

```bash
npx tsc --noEmit    # 型チェック（npm run check と同じ）
npx vitest run      # ユニットテスト（50ファイル / 168テスト）
npm run build       # クライアント(Vite) + サーバー(esbuild) ビルド
npm start           # ビルド済みサーバーを起動
```

## 環境変数

| 変数 | 用途 |
| :--- | :--- |
| `DATABASE_URL` | MySQL接続文字列（必須）例: `mysql://user:pass@host:3306/keiba` |
| `JWT_SECRET` | セッション署名・アクセスキー導出の秘密鍵（必須） |
| `STRIPE_SECRET_KEY` | Stripeシークレットキー（決済に必須） |
| `STRIPE_WEBHOOK_SECRET` | Stripe Webhook署名検証用（決済に必須） |
| `VITE_APP_ID` | アプリ識別子 |
| `OAUTH_SERVER_URL` / `OWNER_OPEN_ID` | ログイン連携を使う場合に設定 |
| `BUILT_IN_FORGE_API_URL` / `BUILT_IN_FORGE_API_KEY` | AI解析APIを使う場合に設定 |
| `INGESTION_BACKFILL_DAYS` / `INGESTION_FORWARD_DAYS` | 起動時に取り込む過去日数・先読み日数（既定7） |
| `INGESTION_BACKFILL_SKIP_THRESHOLD` | 過去分がこの件数以上確定済みなら起動時の過去取込を省略（既定50） |
| `DISABLE_DATA_INGESTION` | `1` で自動取込を停止 |
| `NODE_ENV` / `PORT` | 実行モードと待受ポート（既定 3000） |

## ヘルスチェック

| パス | 内容 |
| :--- | :--- |
| `/api/health` | `{"status":"ok","uptimeSeconds":...}` を返す軽量エンドポイント |
| `/healthz` | 同一ハンドラの別名。GET / HEAD に対応 |

DB・スクレイピング・認証を一切経由しないため、UptimeRobot等からのスリープ防止pingに利用できます（`server/health.ts`）。

Stripe Webhook は `https://<本番ドメイン>/api/stripe/webhook` を登録し、`checkout.session.completed` を購読してください。

## 無料での公開デプロイ（Render + 無料MySQL）

Express常駐サーバー＋MySQL構成のため、静的ホスティング（Vercel/Netlifyの静的公開）では動作しません。無料枠で公開する場合は Render（Web Service / Free）＋ MySQL互換の無料DB（TiDB Cloud Serverless など）を使います。

1. Render で「New +」→「Blueprint」からこのリポジトリを選ぶと、ルートの `render.yaml`（`runtime: docker`）が読み込まれる。
2. データを永続させる場合は無料MySQLを作成し `DATABASE_URL` を設定する（TiDB Cloud Serverless はTLS必須のため `?ssl={"minVersion":"TLSv1.2"}` を付与）:
   `mysql://<user>:<pass>@<host>:4000/keiba?ssl={"minVersion":"TLSv1.2"}`
   `DATABASE_URL` を空のままにすると、コンテナ同梱の MariaDB とデモシードで起動する（外部DB不要だが、再起動でデータは消えるためデモ用途）。
3. `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` はRenderのダッシュボードで設定する（`render.yaml` では `sync: false` にしており値はリポジトリに保存しない）。未設定でもサーバーは起動し、決済導線のみ無効になる。`JWT_SECRET` はRenderが自動生成する。
4. デプロイ時に `pnpm build` と `drizzle-kit push`（`drizzle/schema.ts` を正としてスキーマ反映）が実行され、`https://<service>.onrender.com` が発行される。

無料プランは一定時間アクセスがないとスリープし、次のアクセスで数十秒かかる点に注意してください。
