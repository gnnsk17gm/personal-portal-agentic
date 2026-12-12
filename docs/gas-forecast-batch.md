# ガソリン予報 日次自動バッチ運用ガイド

ガソリン料金・給油タイミング予報機能（Spec 030 / ADR 0024）の日次データ収集バッチのセットアップおよび運用手順です。

## 1. 無料枠 `GEMINI_API_KEY` の設定（完全無課金 ¥0 運用）

1. [Google AI Studio](https://aistudio.google.com/apikey) を開き、**請求先アカウントを紐付けずに** API キーを発行します（無料枠上限到達時は自動停止するため課金リスクは 0 円です）。
2. プロジェクトルートに `.env.local` を作成（または追記）します：

```bash
GEMINI_API_KEY=AIzaSy...
# 任意: 使用モデルを上書きする場合（既定値: gemini-3-flash-preview）
# GEMINI_MODEL=gemini-3-flash-preview
```

> `GEMINI_API_KEY` が未設定の場合でも、Web アプリ本体およびバッチスクリプトはクラッシュせず「未取得」または設定案内として安全に動作します。

## 2. 手動実行（動作確認）

必ず**プロジェクトルート**から実行してください（SQLite マイグレーション参照のため）：

```bash
npm run batch:gas-forecast
```

または、詳細画面（`/gas-forecast`）右上の **「最新情報に更新」** ボタンからも同じ収集処理を実行できます。

## 3. 毎日 07:00 の自動起動設定

### 方法 A: `pm2` を使用する場合（推奨）

プロジェクトルートの `ecosystem.config.cjs` を使用します：

```bash
pm2 start ecosystem.config.cjs
pm2 save
```

ログ確認:

```bash
pm2 logs gas-forecast-daily-batch
```

### 方法 B: macOS `launchd` を使用する場合

`~/Library/LaunchAgents/local.portal.gas-forecast.plist` を作成し、プロジェクトパスと Node/npm パスを環境に合わせて設定してください：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>local.portal.gas-forecast</string>
  <key>WorkingDirectory</key>
  <string>/Users/gin/develop/personal-portal-agentic</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/local/bin/npm</string>
    <string>run</string>
    <string>batch:gas-forecast</string>
  </array>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key>
    <integer>7</integer>
    <key>Minute</key>
    <integer>0</integer>
  </dict>
  <key>StandardOutPath</key>
  <string>/tmp/gas-forecast-batch.out.log</string>
  <key>StandardErrorPath</key>
  <string>/tmp/gas-forecast-batch.err.log</string>
</dict>
</plist>
```

登録コマンド：

```bash
launchctl load ~/Library/LaunchAgents/local.portal.gas-forecast.plist
```
