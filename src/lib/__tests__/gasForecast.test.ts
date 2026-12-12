import { describe, expect, it, vi } from 'vitest';
import { createTestDb } from '@/db';
import { gasStationPrices } from '@/db/schema';
import {
  DEFAULT_STATION_BRAND,
  DEFAULT_STATION_NAME,
  createGasFavoriteStation,
  deleteGasFavoriteStation,
  ensureDefaultGasStation,
  getGasDetailViewData,
  getGasTileSummary,
  listGasFavoriteStations,
  parseGeminiGasForecastPayload,
  runGasForecastCollection,
  setPrimaryGasStation,
  updateGasFavoriteStation,
  upsertGasMarketForecast,
  upsertGasStationPrice,
} from '@/lib/gasForecast';
import { eq } from 'drizzle-orm';

describe('gasForecast', () => {
  describe('お気に入り店舗の初期シードとCRUD・メイン店舗一意性', () => {
    it('初期シードが冪等であり、デフォルトでコスモ石油×レギュラー×メイン店舗を作成する', () => {
      const db = createTestDb();

      const first = ensureDefaultGasStation(db);
      const second = ensureDefaultGasStation(db);
      const all = listGasFavoriteStations(db);

      expect(all).toHaveLength(1);
      expect(first.id).toBe(second.id);
      expect(first.brand).toBe(DEFAULT_STATION_BRAND);
      expect(first.stationName).toBe(DEFAULT_STATION_NAME);
      expect(first.primaryFuel).toBe('regular');
      expect(first.isPrimary).toBe(true);
    });

    it('新しい店舗をメインとして追加すると、旧メイン店舗の isPrimary が自動解除される', () => {
      const db = createTestDb();
      const initial = ensureDefaultGasStation(db);

      const added = createGasFavoriteStation(
        {
          brand: 'コスモ石油',
          stationName: 'コスモ石油 セルフ練馬SS',
          area: '東京都練馬区',
          primaryFuel: 'high_octane',
          isPrimary: true,
        },
        db,
      );

      const stations = listGasFavoriteStations(db);
      expect(stations).toHaveLength(2);
      expect(stations.filter((s) => s.isPrimary)).toHaveLength(1);
      expect(stations[0].id).toBe(added.id);
      expect(stations[0].isPrimary).toBe(true);
      expect(stations[0].primaryFuel).toBe('high_octane');

      const oldPrimary = stations.find((s) => s.id === initial.id);
      expect(oldPrimary?.isPrimary).toBe(false);
    });

    it('setPrimaryGasStation でメイン店舗を切り替えると一意性が保たれる', () => {
      const db = createTestDb();
      const s1 = ensureDefaultGasStation(db);
      const s2 = createGasFavoriteStation(
        { brand: 'ENEOS', stationName: 'ENEOS 練馬北町SS', primaryFuel: 'diesel', isPrimary: false },
        db,
      );

      expect(listGasFavoriteStations(db).find((s) => s.id === s1.id)?.isPrimary).toBe(true);
      expect(listGasFavoriteStations(db).find((s) => s.id === s2.id)?.isPrimary).toBe(false);

      setPrimaryGasStation(s2.id, db);
      const after = listGasFavoriteStations(db);
      expect(after.filter((s) => s.isPrimary)).toHaveLength(1);
      expect(after[0].id).toBe(s2.id);
      expect(after[0].isPrimary).toBe(true);
    });

    it('店舗名・油種・エリアを更新でき、店舗名空欄時は「ブランド エリア目安」に補完される', () => {
      const db = createTestDb();
      const s1 = ensureDefaultGasStation(db);

      const updated = updateGasFavoriteStation(
        s1.id,
        { brand: 'apollostation', stationName: '', area: '神奈川県横浜市', primaryFuel: 'diesel' },
        db,
      );

      expect(updated.brand).toBe('apollostation');
      expect(updated.stationName).toBe('apollostation エリア目安');
      expect(updated.area).toBe('神奈川県横浜市');
      expect(updated.primaryFuel).toBe('diesel');
    });

    it('メイン店舗を削除すると残存店舗がメインに昇格し、全削除時はデフォルトが再シードされる', () => {
      const db = createTestDb();
      const s1 = ensureDefaultGasStation(db);
      const s2 = createGasFavoriteStation(
        { brand: 'ENEOS', stationName: 'ENEOS テストSS', isPrimary: false },
        db,
      );

      deleteGasFavoriteStation(s1.id, db);
      const afterFirstDelete = listGasFavoriteStations(db);
      expect(afterFirstDelete).toHaveLength(1);
      expect(afterFirstDelete[0].id).toBe(s2.id);
      expect(afterFirstDelete[0].isPrimary).toBe(true);

      deleteGasFavoriteStation(s2.id, db);
      const afterAllDeleted = listGasFavoriteStations(db);
      expect(afterAllDeleted).toHaveLength(1);
      expect(afterAllDeleted[0].brand).toBe(DEFAULT_STATION_BRAND);
      expect(afterAllDeleted[0].isPrimary).toBe(true);
    });
  });

  describe('価格スナップショットの同日UPSERTとフォールバック整形', () => {
    it('同日の価格スナップショットは UPSERT で上書きされ、別日は履歴として保持される', () => {
      const db = createTestDb();
      const station = ensureDefaultGasStation(db);

      upsertGasStationPrice(
        {
          stationId: station.id,
          fetchedDate: '2026-12-10',
          regularPrice: 170,
          highOctanePrice: 181,
          dieselPrice: 150,
          regularDiff: 1,
          highOctaneDiff: 1,
          dieselDiff: 0,
          sourceNote: '初回取得',
        },
        db,
      );

      upsertGasStationPrice(
        {
          stationId: station.id,
          fetchedDate: '2026-12-11',
          regularPrice: 171,
          highOctanePrice: 182,
          dieselPrice: 151,
          regularDiff: 1,
          highOctaneDiff: 1,
          dieselDiff: 1,
          sourceNote: '朝バッチ',
        },
        db,
      );

      upsertGasStationPrice(
        {
          stationId: station.id,
          fetchedDate: '2026-12-11',
          regularPrice: 172,
          highOctanePrice: 183,
          dieselPrice: 152,
          regularDiff: 2,
          highOctaneDiff: 2,
          dieselDiff: 2,
          sourceNote: '手動再取得',
        },
        db,
      );

      const rows = db
        .select()
        .from(gasStationPrices)
        .where(eq(gasStationPrices.stationId, station.id))
        .all();

      expect(rows).toHaveLength(2);
      const dec11 = rows.find((r) => r.fetchedDate === '2026-12-11');
      expect(dec11?.regularPrice).toBe(172);
      expect(dec11?.sourceNote).toBe('手動再取得');
    });

    it('データ未取得時でもタイルサマリーと詳細ビューデータが安全にフォールバック整形される', () => {
      const db = createTestDb();

      const tile = getGasTileSummary(db);
      expect(tile.stationName).toBe(DEFAULT_STATION_NAME);
      expect(tile.hasData).toBe(false);
      expect(tile.updatedDateLabel).toBe('未取得');
      expect(tile.primaryPrice).toBeNull();
      expect(tile.actionLabel).toBe('データ未取得');
      expect(tile.fuels).toHaveLength(3);
      expect(tile.fuels.every((f) => f.todayPrice === null && f.nextWeekPrice === null)).toBe(true);

      const detail = getGasDetailViewData(db);
      expect(detail.primaryStation.brand).toBe(DEFAULT_STATION_BRAND);
      expect(detail.primaryLatestPrice).toBeNull();
      expect(detail.latestForecast).toBeNull();
      expect(detail.primaryPriceHistory).toEqual([]);
    });

    it('価格と予測が保存されている場合、タイルサマリーに来週予想価格と3油種比較が反映される', () => {
      const db = createTestDb();
      const station = ensureDefaultGasStation(db);

      upsertGasStationPrice(
        {
          stationId: station.id,
          fetchedDate: '2026-12-11',
          regularPrice: 172,
          highOctanePrice: 183,
          dieselPrice: 152,
          regularDiff: 2,
          highOctaneDiff: 2,
          dieselDiff: 1,
          sourceNote: '本日投稿価格',
        },
        db,
      );
      upsertGasMarketForecast(
        {
          forecastDate: '2026-12-11',
          trend: 'up',
          actionLabel: '今週給油推奨',
          expectedDeltaYen: 3,
          summary: '原油高と補助金縮小により来週は3円前後の値上がりが見込まれます。',
          nationalRegularAvg: 174.5,
          sources: [{ title: '資源エネルギー庁', url: 'https://www.enecho.meti.go.jp/' }],
        },
        db,
      );

      const tile = getGasTileSummary(db);
      expect(tile.hasData).toBe(true);
      expect(tile.updatedDateLabel).toBe('12/11 更新');
      expect(tile.primaryPrice).toBe(172);
      expect(tile.primaryDiff).toBe(2);
      expect(tile.trend).toBe('up');
      expect(tile.actionLabel).toBe('今週給油推奨');
      expect(tile.nextWeekPrimaryPrice).toBe(175);
      expect(tile.fuels.map((f) => f.todayPrice)).toEqual([172, 183, 152]);
    });
  });

  describe('parseGeminiGasForecastPayload', () => {
    it('コードフェンス付き JSON を正しくパースし、店舗価格と予測を正規化する', () => {
      const db = createTestDb();
      const station = ensureDefaultGasStation(db);

      const raw = [
        '以下が最新データです。',
        '```json',
        JSON.stringify({
          forecast: {
            trend: 'up',
            actionLabel: '今週給油推奨',
            expectedDeltaYen: 3.8,
            summary: '原油価格上昇の影響で来週は値上がり見込みです。',
            nationalRegularAvg: 174.6,
            sources: [
              { title: '経産省調査', url: 'https://www.enecho.meti.go.jp/' },
              { title: '不正URL', url: 'javascript:alert(1)' },
            ],
          },
          stations: [
            {
              stationId: station.id,
              regularPrice: 172.4,
              highOctanePrice: 183.2,
              dieselPrice: 152.9,
              regularDiff: 2,
              highOctaneDiff: 2,
              dieselDiff: 1,
              sourceNote: '本日投稿価格',
            },
          ],
        }),
        '```',
      ].join('\n');

      const parsed = parseGeminiGasForecastPayload(raw, [station]);
      expect(parsed.trend).toBe('up');
      expect(parsed.actionLabel).toBe('今週給油推奨');
      expect(parsed.expectedDeltaYen).toBe(3); // 小数切り捨て
      expect(parsed.nationalRegularAvg).toBe(174.6);
      expect(parsed.sources).toEqual([
        { title: '経産省調査', url: 'https://www.enecho.meti.go.jp/' },
      ]);
      expect(parsed.stationPrices).toHaveLength(1);
      expect(parsed.stationPrices[0]).toMatchObject({
        stationId: station.id,
        regularPrice: 172.4,
        highOctanePrice: 183.2,
        dieselPrice: 152.9,
        regularDiff: 2,
        sourceNote: '本日投稿価格',
      });
    });

    it('壊れたJSONや不正値を受け取ってもクラッシュせず安全なデフォルト値にフォールバックする', () => {
      const db = createTestDb();
      const station = ensureDefaultGasStation(db);

      const broken = parseGeminiGasForecastPayload('not a json at all', [station]);
      expect(broken.trend).toBe('flat');
      expect(broken.actionLabel).toBe('通常どおり');
      expect(broken.expectedDeltaYen).toBe(0);
      expect(broken.nationalRegularAvg).toBeNull();
      expect(broken.stationPrices[0].regularPrice).toBeNull();

      const invalidValues = parseGeminiGasForecastPayload(
        JSON.stringify({
          forecast: {
            trend: 'skyrocket',
            actionLabel: '',
            expectedDeltaYen: 999,
            summary: '',
            nationalRegularAvg: 175,
          },
          stations: [
            {
              stationId: station.id,
              regularPrice: 99999, // 範囲外 → null
              highOctanePrice: -10, // 範囲外 → null
              dieselPrice: 155,
              regularDiff: 100, // 範囲外 → null
            },
          ],
        }),
        [station],
      );

      expect(invalidValues.trend).toBe('flat');
      expect(invalidValues.actionLabel).toBe('通常どおり');
      expect(invalidValues.expectedDeltaYen).toBe(30); // クランプ
      expect(invalidValues.stationPrices[0].regularPrice).toBeNull();
      expect(invalidValues.stationPrices[0].highOctanePrice).toBeNull();
      expect(invalidValues.stationPrices[0].dieselPrice).toBe(155);
      expect(invalidValues.stationPrices[0].regularDiff).toBeNull();
    });
  });

  describe('runGasForecastCollection', () => {
    it('GEMINI_API_KEY が未設定の場合は安全にスキップ結果を返す', async () => {
      const db = createTestDb();
      const result = await runGasForecastCollection({ db, apiKey: '' });

      expect(result.ok).toBe(false);
      expect(result.skippedReason).toBe('missing_api_key');
      expect(result.message).toContain('GEMINI_API_KEY');
    });

    it('モックAPI応答から予測・店舗価格を収集してDBへ保存できる', async () => {
      const db = createTestDb();
      const station = ensureDefaultGasStation(db);

      const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        forecast: {
                          trend: 'down',
                          actionLabel: '様子見推奨',
                          expectedDeltaYen: -2,
                          summary: '原油安を受けて来週は2円ほど値下がりする見込みです。',
                          nationalRegularAvg: 171.0,
                        },
                        stations: [
                          {
                            stationId: station.id,
                            regularPrice: 170,
                            highOctanePrice: 181,
                            dieselPrice: 150,
                            regularDiff: -1,
                            highOctaneDiff: -1,
                            dieselDiff: 0,
                            sourceNote: 'エリア目安',
                          },
                        ],
                      }),
                    },
                  ],
                },
                groundingMetadata: {
                  groundingChunks: [
                    { web: { title: '資源エネルギー庁', uri: 'https://www.enecho.meti.go.jp/' } },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const result = await runGasForecastCollection({
        db,
        apiKey: 'test-free-key',
        todayDate: '2026-12-11',
        fetchImpl: mockFetch,
      });

      expect(result.ok).toBe(true);
      expect(result.forecastDate).toBe('2026-12-11');
      expect(result.updatedStationsCount).toBe(1);

      const tile = getGasTileSummary(db);
      expect(tile.primaryPrice).toBe(170);
      expect(tile.nextWeekPrimaryPrice).toBe(168);
      expect(tile.trend).toBe('down');
      expect(tile.actionLabel).toBe('様子見推奨');

      const detail = getGasDetailViewData(db);
      expect(detail.latestForecast?.sources).toEqual([
        { title: '資源エネルギー庁', url: 'https://www.enecho.meti.go.jp/' },
      ]);
    });
  });
});
