import { describe, expect, it } from 'vitest';
import {
  decodeCsvBuffer,
  detectCardType,
  inferCategoryByKeyword,
  inferExpenseCategory,
  normalizeAmexDate,
  normalizeMerchantNote,
  parseAmexAmount,
  parseAmexCsv,
  parseCardCsv,
  parseCsv,
} from '@/lib/cardCsvParser';

const AMEX_HEADER =
  'ご利用日,データ処理日,ご利用内容,カード会員様名,会員番号 #,金額,海外通貨利用金額,換算レート';

const RAKUTEN_HEADER =
  '"利用日","利用店名・商品名","利用者","支払方法","利用金額","手数料/利息","支払総額","11月支払金額","当月請求額","12月繰越残高","新規サイン"';

describe('amexCsvParser', () => {
  describe('decodeCsvBuffer', () => {
    it('UTF-8（BOM あり/なし）を文字化けなくデコードし BOM を除去する', () => {
      const text = `${AMEX_HEADER}\n2026/11/20,2026/11/21,セブンイレブン,TARO YAMADA,XXXX-12345,"1,308",,`;
      const encoder = new TextEncoder();
      const utf8Bytes = encoder.encode(text);
      expect(decodeCsvBuffer(utf8Bytes)).toBe(text);

      const bomBytes = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8Bytes]);
      expect(decodeCsvBuffer(bomBytes)).toBe(text);
    });

    it('Shift_JIS のバイト列を自動判別してデコードできる', () => {
      // Shift_JIS での「ご利用日」: 82 B2 97 98 97 70 93 FA
      const sjisBytes = new Uint8Array([0x82, 0xb2, 0x97, 0x98, 0x97, 0x70, 0x93, 0xfa]);
      expect(decodeCsvBuffer(sjisBytes)).toBe('ご利用日');
    });
  });

  describe('parseCsv & parseAmexCsv（RFC 4180 準拠）', () => {
    it('クォート・カンマ付き金額（"1,308"）や全角英数字・全角スペースを正しくパース・正規化する', () => {
      const csv = [
        AMEX_HEADER,
        '2026/11/20,2026/11/21,Ａｐｐｌｅ　ｉＴｕｎｅｓ　Ｓｔｏｒｅ ,TARO YAMADA,XXXX-12345,"1,308",,',
        '2026/11/19,2026/11/20,"セブンイレブン　渋谷店",TARO YAMADA,XXXX-12345,540,,',
        '2026/11/10,2026/11/10,口座振替によるお支払い,TARO YAMADA,XXXX-12345,"-45,000",,',
      ].join('\r\n');

      const { rows, skippedCount } = parseAmexCsv(csv);
      expect(skippedCount).toBe(0);
      expect(rows).toHaveLength(3);

      expect(rows[0]).toMatchObject({
        date: '2026-11-20',
        note: 'Apple iTunes Store',
        amount: 1308,
        isNegativeOrZero: false,
      });

      expect(rows[1]).toMatchObject({
        date: '2026-11-19',
        note: 'セブンイレブン 渋谷店',
        amount: 540,
        isNegativeOrZero: false,
      });

      expect(rows[2]).toMatchObject({
        date: '2026-11-10',
        note: '口座振替によるお支払い',
        amount: -45000,
        isNegativeOrZero: true,
      });
    });

    it('クォート内のエスケープ "" を復元できる', () => {
      const rows = parseCsv('a,"b""c",d');
      expect(rows).toEqual([['a', 'b"c', 'd']]);
    });

    it('必須ヘッダーが存在しない場合はエラーを投げる', () => {
      expect(() => parseAmexCsv('date,description,price\n2026/11/20,test,100')).toThrow(
        'AMEX 利用明細のヘッダー',
      );
    });
  });

  describe('normalizeMerchantNote / normalizeAmexDate / parseAmexAmount', () => {
    it('全角英数字・連続空白を NFKC 正規化して 100 文字上限で切り詰める', () => {
      expect(normalizeMerchantNote('　Ａｐｐｌｅ　　ｉＴｕｎｅｓ   Ｓｔｏｒｅ　')).toBe(
        'Apple iTunes Store',
      );
      const longText = 'あ'.repeat(120);
      expect(normalizeMerchantNote(longText)).toHaveLength(100);
    });

    it('YYYY/MM/DD を YYYY-MM-DD に変換し、不正日付は null を返す', () => {
      expect(normalizeAmexDate('2026/11/20')).toBe('2026-11-20');
      expect(normalizeAmexDate('2026/1/5')).toBe('2026-01-05');
      expect(normalizeAmexDate('2026/02/30')).toBeNull();
      expect(normalizeAmexDate('invalid')).toBeNull();
    });

    it('カンマ付き整数や負の整数を正しくパースし、不正値は null を返す', () => {
      expect(parseAmexAmount('1,308')).toBe(1308);
      expect(parseAmexAmount('-12,345')).toBe(-12345);
      expect(parseAmexAmount('0')).toBe(0);
      expect(parseAmexAmount('')).toBeNull();
      expect(parseAmexAmount('abc')).toBeNull();
    });
  });

  describe('カテゴリ推測（履歴優先 → キーワード辞書 → その他）', () => {
    it('代表的な加盟店名キーワードから適切なカテゴリを推測する', () => {
      expect(inferCategoryByKeyword('セブンイレブン 渋谷店')).toBe('食費');
      expect(inferCategoryByKeyword('Amazon.co.jp')).toBe('日用品');
      expect(inferCategoryByKeyword('JR東日本 モバイルSuica')).toBe('交通費');
      expect(inferCategoryByKeyword('Apple iTunes Store')).toBe('趣味・娯楽');
      expect(inferCategoryByKeyword('ユザワヤ 蒲田店')).toBe('趣味・娯楽');
      expect(inferCategoryByKeyword('未知の商店')).toBeNull();
    });

    it('過去履歴マップに一致する場合はキーワード辞書より優先する', () => {
      const history = new Map<string, string>([['Amazon.co.jp', '趣味・娯楽']]);
      expect(inferExpenseCategory('Amazon.co.jp', history)).toEqual({
        category: '趣味・娯楽',
        source: 'history',
      });
      expect(inferExpenseCategory('ローソン 新宿店', history)).toEqual({
        category: '食費',
        source: 'keyword',
      });
      expect(inferExpenseCategory('未知の加盟店', history)).toEqual({
        category: 'その他',
        source: 'default',
      });
    });
  });

  describe('detectCardType & parseCardCsv（カード形式自動判別・楽天カード対応）', () => {
    it('ヘッダー行から AMEX 形式と楽天カード形式を自動判別し、未対応は null を返す', () => {
      expect(detectCardType(AMEX_HEADER.split(','))).toBe('amex');
      expect(
        detectCardType([
          '利用日',
          '利用店名・商品名',
          '利用者',
          '支払方法',
          '利用金額',
        ]),
      ).toBe('rakuten');
      expect(detectCardType(['date', 'description', 'price'])).toBeNull();
    });

    it('AMEX CSV を parseCardCsv でパースすると cardType: amex として正常に処理される', () => {
      const csv = [
        AMEX_HEADER,
        '2026/11/20,2026/11/21,セブンイレブン,TARO YAMADA,XXXX-12345,"1,308",,',
      ].join('\n');

      const result = parseCardCsv(csv);
      expect(result.cardType).toBe('amex');
      expect(result.skippedCount).toBe(0);
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0]).toMatchObject({
        date: '2026-11-20',
        note: 'セブンイレブン',
        amount: 1308,
        isNegativeOrZero: false,
      });
    });

    it('楽天カード CSV を正常パースし、日付変換・NFKC正規化・カンマ付き金額変換ができる', () => {
      const csv = [
        RAKUTEN_HEADER,
        '"2026/10/22","プレミアムドッグフード　ＰＯＣ","本人","1回払い","29,990","0","29990","29990","29990","0","*"',
        '"2026/10/16","GOOGLE GOOGLE ON","本人","1回払い","2900","0","2900","2900","2900","0","*"',
      ].join('\r\n');

      const result = parseCardCsv(csv);
      expect(result.cardType).toBe('rakuten');
      expect(result.skippedCount).toBe(0);
      expect(result.rows).toHaveLength(2);

      expect(result.rows[0]).toMatchObject({
        date: '2026-10-22',
        note: 'プレミアムドッグフード POC',
        amount: 29990,
        isNegativeOrZero: false,
      });

      expect(result.rows[1]).toMatchObject({
        date: '2026-10-16',
        note: 'GOOGLE GOOGLE ON',
        amount: 2900,
        isNegativeOrZero: false,
      });
    });

    it('楽天カード CSV の末尾集計行（利用日が空欄または日付形式外）をエラーにせず自動スキップする', () => {
      const csv = [
        RAKUTEN_HEADER,
        '"2026/10/22","プレミアムドッグフード　ＰＯＣ","本人","1回払い","29990","0","29990","29990","29990","0","*"',
        '"","合計","","","29990","0","29990","29990","29990","0",""',
        '"合計","","","","29990","0","29990","29990","29990","0",""',
      ].join('\n');

      const result = parseCardCsv(csv);
      expect(result.cardType).toBe('rakuten');
      expect(result.rows).toHaveLength(1);
      expect(result.skippedCount).toBe(2);
    });

    it('楽天カード CSV のマイナス金額・0円行（ポイント相殺・返金等）を isNegativeOrZero: true と判定する', () => {
      const csv = [
        RAKUTEN_HEADER,
        '"2026/10/25","楽天ポイント利用","本人","1回払い","-1500","0","-1500","-1500","-1500","0","*"',
        '"2026/10/24","テストキャンセル","本人","1回払い","0","0","0","0","0","0","*"',
        '"2026/10/22","通常決済","本人","1回払い","1200","0","1200","1200","1200","0","*"',
      ].join('\n');

      const result = parseCardCsv(csv);
      expect(result.cardType).toBe('rakuten');
      expect(result.rows).toHaveLength(3);
      expect(result.rows[0]).toMatchObject({ amount: -1500, isNegativeOrZero: true });
      expect(result.rows[1]).toMatchObject({ amount: 0, isNegativeOrZero: true });
      expect(result.rows[2]).toMatchObject({ amount: 1200, isNegativeOrZero: false });
    });

    it('未対応フォーマットの CSV は分かりやすい日本語エラーを投げる', () => {
      expect(() => parseCardCsv('date,description,price\n2026/11/20,test,100')).toThrow(
        '対応していないCSV形式です（AMEX または 楽天カードの利用明細CSVを選択してください）',
      );
    });
  });
});
