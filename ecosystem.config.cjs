/**
 * pm2 用エコシステム定義（ガソリン料金・給油タイミング予報 日次バッチ）
 *
 * 使い方:
 *   pm2 start ecosystem.config.cjs
 *   pm2 save
 *
 * 毎日 07:00（ローカル時刻）に scripts/fetch-gas-forecast.ts を1回だけ起動します。
 */
module.exports = {
  apps: [
    {
      name: 'gas-forecast-daily-batch',
      cwd: __dirname,
      script: 'npm',
      args: 'run batch:gas-forecast',
      autorestart: false,
      watch: false,
      cron_restart: '0 7 * * *',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
