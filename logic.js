({
  VERSION: '2026-12-22-voice2.1',

  _TOKYO_MUNICIPALITIES: [
    '千代田区','中央区','港区','新宿区','文京区','台東区','墨田区','江東区','品川区','目黒区',
    '大田区','世田谷区','渋谷区','中野区','杉並区','豊島区','北区','荒川区','板橋区','練馬区',
    '足立区','葛飾区','江戸川区',
    '八王子市','立川市','武蔵野市','三鷹市','青梅市','府中市','昭島市','調布市','町田市',
    '小金井市','小平市','日野市','東村山市','国分寺市','国立市','福生市','狛江市','東大和市',
    '清瀬市','東久留米市','武蔵村山市','多摩市','稲城市','羽村市','あきる野市','西東京市',
    '瑞穂町','日の出町','檜原村','奥多摩町','大島町','利島村','新島村','神津島村','三宅村',
    '御蔵島村','八丈町','青ヶ島村','小笠原村'
  ],

  /**
   * 市区町村名が実際の住所の始まりとして妥当かどうかの判定に使う、
   * マッチ直後の探索窓（この文字数以内に丁目/番地の数字が来るはず）。
   */
  _ADDRESS_DIGIT_WINDOW: 10,

  /**
   * 「東大和市駅前店」のように支店名自体に市区町村名が含まれるケースを
   * 誤って住所開始と判定しないよう、市区町村名の直後すぐ（_ADDRESS_DIGIT_WINDOW文字以内）に
   * 数字か「丁目」が続く場合だけを本物の住所開始として扱う。
   * 文字列中に複数の出現があれば、条件を満たす最初のものを採用する。
   */
  /**
   * 文字列中の市区町村名の出現位置を、出現順に全て返す。
   */
  _municipalityCandidates: function (s) {
    var candidates = [];
    for (var i = 0; i < this._TOKYO_MUNICIPALITIES.length; i++) {
      var name = this._TOKYO_MUNICIPALITIES[i];
      var idx = s.indexOf(name);
      while (idx !== -1) {
        candidates.push({ idx: idx, len: name.length });
        idx = s.indexOf(name, idx + 1);
      }
    }
    candidates.sort(function (a, b) { return a.idx - b.idx; });
    return candidates;
  },

  /**
   * 市区町村名の直後すぐ（_ADDRESS_DIGIT_WINDOW文字以内）に数字か「丁目」「番地」が
   * 続く出現だけを対象にした、厳しめの住所開始判定。
   * 「東大和市駅前店」のように支店名自体に市区町村名が含まれるケースを弾くために使う。
   */
  _strictAddressIndex: function (s) {
    var candidates = this._municipalityCandidates(s);
    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i];
      var after = s.slice(c.idx + c.len, c.idx + c.len + this._ADDRESS_DIGIT_WINDOW);
      if (/[0-9０-９]|丁目|番地/.test(after)) return c.idx;
    }
    return -1;
  },

  /**
   * 数字の有無を問わない、最初に見つかった市区町村名の出現位置。
   * 「日野市日野」「小平市仲町」のように丁目番地が付かない住所もあるため、
   * 厳しい判定で見つからない場合のフォールバックとして使う。
   */
  _looseAddressIndex: function (s) {
    var candidates = this._municipalityCandidates(s);
    return candidates.length ? candidates[0].idx : -1;
  },

  /**
   * L[from]以降・境界行が来るまでの範囲で、実際に住所が始まる行と位置を1つ選ぶ。
   * まず全行を厳しい判定（数字が続くもの）でスキャンし、見つかればそれを採用する
   * （支店名に市区町村名が紛れているだけの行を誤検知しないため）。
   * どの行にも数字が続く出現が無ければ、緩い判定（最初の出現）で選び直す
   * （丁目番地の無い住所を持つ店を拾えなくならないようにするため）。
   */
  _findAddressStart: function (L, from) {
    for (var i = from; i < L.length; i++) {
      var s = L[i];
      if (this._isBoundary(s)) break;
      var strict = this._strictAddressIndex(s);
      if (strict !== -1) return { line: i, idx: strict };
    }
    for (var j = from; j < L.length; j++) {
      var t = L[j];
      if (this._isBoundary(t)) break;
      var loose = this._looseAddressIndex(t);
      if (loose !== -1) return { line: j, idx: loose };
    }
    return null;
  },

  _isBoundary: function (s) {
    if (/(承諾|キャンセル|完了|返却配送対象|申込み|注文の品の受け渡し場所|マッチする)/.test(s)) return true;
    if (/^→/.test(s)) return true;
    // クエストの帯（「1回の乗車後に ¥320 以上」「あと2回の乗車完了後に…」）。住所に混ざらないようにここで切る
    if (/(回の乗車|乗車後|[¥￥]\s*[\d,]+\s*以上)/.test(s)) return true;
    return false;
  },

  _isNoise: function (s) {
    return /^[◎●○\s]*$/.test(s);
  },

  /**
   * 店名を組み立てる際に読み飛ばす行。
   * - ◎●○や空白だけの行
   * - カタカナ1文字だけの行
   * - 1〜2桁の数字だけの行
   * - 英数字・かな・漢字を一切含まない短い記号だけの行
   *   （地図上の小さいアイコンなどをOCRが誤読した "*#/" "#" のようなゴミ文字。
   *   これが店名に紛れ込むと、同じ店でも毎回違う店名になり、
   *   店メモ/店情報キャッシュが同じ店として認識できなくなる）
   */
  _isNoiseInStore: function (s) {
    if (this._isNoise(s)) return true;
    if (s.length === 1 && /[A-Za-z0-9ぁ-んァ-ヶ一-龠]/.test(s)) return true;
    if (/^[0-9０-９]{1,2}$/.test(s)) return true;
    if (s.length <= 4 && !/[A-Za-z0-9ぁ-んァ-ヶ一-龠]/.test(s)) return true;
    return false;
  },

  _extractPrice: function (L) {
    for (var i = 0; i < L.length; i++) {
      var m = L[i].match(/^(\+)?\s*[·¥￥]\s*([\d,]{2,7})$/);
      if (m) return { value: parseInt(m[2].replace(/,/g, ''), 10), isAdditional: !!m[1] };
    }
    return null;
  },

  _extractMinutes: function (kmLine) {
    if (!kmLine) return null;
    var m = kmLine.match(/(\d+)\s*分/);
    return m ? parseInt(m[1], 10) : null;
  },

  _extractKm: function (kmLine) {
    if (!kmLine) return null;
    var m = kmLine.match(/([\d.]+)\s*km/);
    return m ? parseFloat(m[1]) : null;
  },

  _extractMultiplier: function (L) {
    for (var i = 0; i < L.length; i++) {
      var m = L[i].match(/配達\s*[（(]\s*([0-9])\s*[）)]/);
      if (m) return parseInt(m[1], 10);
    }
    return 1;
  },

  _speakableStoreName: function (store) {
    var parts = store.split(' ').filter(function (w) {
      return /[ぁ-んァ-ヶ一-龠]/.test(w);
    });
    return parts.length ? parts.join(' ') : store;
  },

  /**
   * 「ピック・パック・ペイ」（買い物代行）かどうかと、品物の数（N種の商品（計M点））。
   * OCRが「1. ピック・パック・ペイ」「T. ピック…」のように崩れても拾えるよう、前後は見ない。
   */
  _extractShopping: function (L) {
    var isShopping = false;
    var types = null;
    var count = null;
    for (var i = 0; i < L.length; i++) {
      if (/ピック[・･.\s]*パック[・･.\s]*ペイ/.test(L[i])) isShopping = true;
      var m = L[i].match(/(\d+)\s*種の商品[（(]\s*計\s*(\d+)\s*点/);
      if (m && types === null) {
        types = parseInt(m[1], 10);
        count = parseInt(m[2], 10);
        isShopping = true;
      }
    }
    return { isShopping: isShopping, itemTypes: types, itemCount: count };
  },

  parse: function (text) {
    var L = text.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    return this._parseLines(L);
  },

  _parseLines: function (L) {
    var self = this;
    var idx = -1;
    for (var i = 0; i < L.length; i++) {
      if (/km[)）]/.test(L[i])) { idx = i; break; }
    }

    var priceInfo = self._extractPrice(L);
    var minutes = idx >= 0 ? self._extractMinutes(L[idx]) : null;
    var km = idx >= 0 ? self._extractKm(L[idx]) : null;
    var multiplier = self._extractMultiplier(L);
    var hourlyRate = (priceInfo && minutes) ? Math.round(priceInfo.value / minutes * 60) : null;
    var shop = self._extractShopping(L);

    var base = {
      lines: L,
      price: priceInfo ? priceInfo.value : null,
      isAdditional: priceInfo ? priceInfo.isAdditional : false,
      minutes: minutes,
      km: km,
      multiplier: multiplier,
      hourlyRate: hourlyRate,
      kind: shop.isShopping ? '買い物代行' : '',
      itemTypes: shop.itemTypes,
      itemCount: shop.itemCount
    };
    // 返却型タグ（own-channel）。OCR全文から検出。speakV2 の先頭で読む。
    base.isReturn = /返却配[送達]対象/.test(L.join('\n'));

    if (idx < 0) {
      return Object.assign(base, { store: '', address: '' });
    }

    var i = idx + 1;
    var split = self._findAddressStart(L, i);

    var storeParts = [];
    while (i < L.length) {
      var s = L[i];
      if (self._isNoiseInStore(s)) { i++; continue; }
      if (self._isBoundary(s)) break;
      if (split && i === split.line) {
        if (split.idx === 0) break;
        var storePart = s.slice(0, split.idx).trim();
        if (storePart) storeParts.push(storePart);
        L[i] = s.slice(split.idx);
        break;
      }
      storeParts.push(s);
      i++;
    }
    var addrParts = [];
    while (i < L.length) {
      var t = L[i];
      if (self._isBoundary(t) || self._isNoise(t)) break;
      addrParts.push(t);
      i++;
    }

    return Object.assign(base, {
      store: storeParts.join(' ').trim(),
      address: addrParts.join('').trim().replace(/[■□◆◇○●]+$/, '')
    });
  },

  view: function (p) {
    if (!p.store || !p.address) {
      return '⚠️ 解析失敗 (v' + this.VERSION + ')\n' + p.lines.map(function (s, i) { return i + ': ' + s; }).join('\n');
    }
    var extra = (p.hourlyRate ? ' 時給約' + p.hourlyRate + '円' : '') + (p.multiplier > 1 ? ' x' + p.multiplier : '') + (p.isAdditional ? ' [追加]' : '')
      + (p.kind === '買い物代行' ? ' [買い物代行' + (p.itemTypes ? ' ' + p.itemTypes + '種' + p.itemCount + '点' : '') + ']' : '');
    return '🏪 ' + p.store + '\n📍 ' + p.address + extra + '\n(v' + this.VERSION + ')';
  },

  speak: function (p, rawText) { return this.speakV2(p, rawText || (p.lines || []).join('\n')); },

  _TOWN_RETURN_MIN: {"国分寺市並木町": 35, "国分寺市光町": 25, "国分寺市北町": 30, "国分寺市南町": 50, "国分寺市戸倉": 40, "国分寺市日吉町": 35, "国分寺市本町": 50, "国分寺市東恋ヶ窪": 50, "国分寺市泉町": 40, "国分寺市西元町": 45, "国分寺市西恋ケ窪": 40, "国分寺市西町": 20, "国立市中": 25, "国立市北": 25, "国立市富士見台": 25, "国立市東": 25, "国立市泉": 25, "国立市矢川": 25, "国立市石田": 20, "国立市西": 15, "国立市谷保": 30, "国立市青柳": 15, "多摩市一ノ宮": 50, "多摩市関戸": 50, "小平市上水新町": 35, "小平市上水本町": 45, "小平市中島町": 35, "小平市喜平町": 60, "小平市天神町": 70, "小平市学園東町": 60, "小平市学園西町": 55, "小平市小川東町": 55, "小平市小川町": 50, "小平市小川西町": 50, "小平市美園町": 70, "小平市花小金井": 80, "小平市鈴木町": 70, "小金井市本町": 70, "小金井市東町": 85, "小金井市梶野町": 85, "小金井市貫井南町": 65, "府中市住吉町": 45, "府中市宮町": 55, "府中市府中町": 55, "府中市日新町": 40, "府中市本宿町": 40, "府中市清水が丘": 70, "府中市片町": 50, "府中市緑町": 60, "府中市西府町": 35, "日野市万願寺": 25, "日野市上田": 25, "日野市多摩平": 45, "日野市大坂上": 25, "日野市日野": 20, "日野市日野本町": 25, "日野市栄町": 25, "日野市神明": 30, "日野市高幡": 35, "昭島市中神町": 30, "昭島市代官山": 40, "昭島市代官山町": 40, "昭島市宮沢町": 35, "昭島市昭和町": 40, "昭島市朝日町": 30, "昭島市武蔵野": 40, "昭島市田中町": 45, "昭島市福島町": 25, "昭島市美堀町": 55, "昭島市郷地町": 25, "東大和市上北台": 40, "東大和市中央": 45, "東大和市仲原": 50, "東大和市南街": 40, "東大和市桜が丘": 35, "東大和市清水": 50, "東大和市芋窪": 50, "東大和市蔵敷": 50, "東村山市久米川町": 75, "東村山市秋津町": 100, "武蔵村山市伊奈平": 45, "武蔵村山市大南": 45, "武蔵村山市学園": 45, "武蔵村山市榎": 50, "武蔵村山市残堀": 60, "武蔵野市中町": 115, "武蔵野市吉祥寺北町": 130, "武蔵野市吉祥寺本町": 125, "武蔵野市境": 100, "武蔵野市西久保": 115, "立川市一番町": 30, "立川市上砂町": 25, "立川市二番町": 35, "立川市富士見町": 15, "立川市幸町": 25, "立川市曙町": 0, "立川市柏町": 20, "立川市柴崎町": 0, "立川市栄町": 15, "立川市泉町": 15, "立川市砂川町": 25, "立川市緑町": 0, "立川市羽衣町": 10, "立川市若葉町": 30, "立川市西砂町": 45, "立川市錦町": 0, "立川市高松町": 0},
  _CITY_RETURN_MIN: {"あきる野市": 75, "三鷹市": 90, "八王子市": 60, "国分寺市": 40, "国立市": 25, "多摩市": 50, "小平市": 55, "小金井市": 75, "府中市": 50, "日野市": 25, "昭島市": 40, "東大和市": 45, "東村山市": 85, "武蔵村山市": 45, "武蔵野市": 115, "福生市": 55, "立川市": 15, "羽村市": 65, "西東京市": 80, "調布市": 70},
  _IN_AREA_TOWNS: ['立川市曙町','立川市柴崎町','立川市錦町','立川市緑町','立川市高松町'],

  /* 店舗簡易表記。辞書は上から順に部分一致。増やすときはここに1行足すだけ。 */
  _STORE_ALIASES: [
    [/マクドナルド.*(立川駅南口|南口)/, '南口マック'],
    [/マクドナルド.*伊勢丹前/, '伊勢丹前マック'],
    [/マクドナルド.*立飛/, '立飛マック'],
    [/マクドナルド.*玉川上水/, '玉川上水マック'],
    [/マクドナルド.*五日市街道北町/, '北町マック'],
    [/マクドナルド.*小川町/, '小川町マック'],
    [/マクドナルド.*国立/, '国立マック'],
    [/スターバックス(コーヒー)?/, 'スタバ'],
    [/セブン[-ー]イレブン/, 'セブン'],
    [/ファミリーマート/, 'ファミマ'],
    [/ケンタッキーフライドチキン/, 'ケンタッキー']
  ],

  _simpleStoreName: function (store) {
    if (!store) return '';
    var s = String(store);
    for (var i = 0; i < this._STORE_ALIASES.length; i++) {
      if (this._STORE_ALIASES[i][0].test(s)) {
        // エイリアス置換後も支店名の残り（例: スタバ立川北口店）を活かす
        s = s.replace(this._STORE_ALIASES[i][0], this._STORE_ALIASES[i][1]);
        break;
      }
    }
    var wasMc = /マクドナルド/.test(s) && !/マック/.test(s);
    s = s.replace(/\([^)]*\)/g, ' ')          // 括弧内（英語等）を落とす
         .replace(/[A-Za-z][A-Za-z0-9'&.-]*/g, ' ') // 英語表記を落とす
         .replace(/株式会社|有限会社/g, '')
         .replace(/マクドナルド/g, '')
         .replace(/\s+/g, '');
    if (wasMc) s = s.replace(/店$/, '') + 'マック';
    s = s.replace(/マック店$/, 'マック'); // 汎用: 日野駅前店->日野駅前マック
    // 冗長な「立川」を落とす（立川北口店->北口店）。ただし店名そのものが立川だけなら残す
    var stripped = s.replace(/^立川市?/, '').replace(/立川(駅)?(?=[^店]|$)/, '');
    if (stripped.length >= 2) s = stripped;
    return s || String(store);
  },

  /* 住所 -> {label:'国立市青柳1', inArea:false, returnMin:15}
     番地以降は言わない。市+町名+丁目数字まで。 */
  _simpleDrop: function (address) {
    if (!address) return null;
    var a = String(address).replace(/\s+/g, '')
      .replace(/[０-９]/g, function (c) { return '0123456789'['０１２３４５６７８９'.indexOf(c)]; });
    var m = a.match(/^(.+?[市区町村])([^0-9]+?)([0-9]+)丁目/);
    var city, town, chome = '';
    if (m) { city = m[1]; town = m[2]; chome = m[3]; }
    else {
      m = a.match(/^(.+?[市区町村])([^0-9]+?)(?:[0-9]|$)/);
      if (!m) return { label: a.slice(0, 12), inArea: false, returnMin: null };
      city = m[1]; town = m[2];
    }
    var key = city + town;
    if (this._IN_AREA_TOWNS.indexOf(key) >= 0) {
      return { label: '立川エリア内', inArea: true, returnMin: 0 };
    }
    var ret = this._TOWN_RETURN_MIN[key];
    if (ret == null) ret = this._CITY_RETURN_MIN[city];
    if (ret === 0) return { label: '立川エリア内', inArea: true, returnMin: 0 };
    return { label: city + town + chome, inArea: false, returnMin: (ret == null ? null : ret) };
  },

  /* p: logic.parse() の結果。rawText: OCR全文（返却タグ検出用）。
     順番: 返却型 -> 追加 -> ピック簡易店名 -> ドロップ簡易案内 -> 時間/戻り目安 */
  speakV2: function (p, rawText) {
    if (!p || !p.store || !p.address) return '読み取りに失敗しました';
    var isReturn = /返却配[送達]対象/.test(rawText || '');
    var drop = this._simpleDrop(p.address);
    var head = [];
    if (isReturn) head.push('返却型');
    if (p.kind === '買い物代行') head.push('買い物代行');
    var sentences = [];
    if (p.isAdditional) {
      head.push('追加の配達です');
      sentences.push(head.join('、') + '。');
    } else if (head.length) {
      sentences.push(head.join('、') + 'の配達です。');
    }
    var body = ['ピック、、' + this._simpleStoreName(p.store) + '、、ドロップ' + drop.label];
    if (p.multiplier === 2) body.push('ダブル');
    else if (p.multiplier === 3) body.push('トリプル');
    else if (p.multiplier >= 4) body.push(p.multiplier + '連続');
    if (p.minutes != null) {
      if (p.isAdditional) {
        body.push('追加' + p.minutes + '分');
        if (!drop.inArea && drop.returnMin != null) body.push('戻り目安' + drop.returnMin + '分');
        sentences.push(body.join('、'));
      } else if (drop.inArea) {
        sentences.push(body.join('、') + '、' + p.minutes + '分の配達です');
      } else {
        body.push('配達時間' + p.minutes + '分');
        if (drop.returnMin != null) body.push('戻り目安' + drop.returnMin + '分');
        sentences.push(body.join('、'));
      }
    } else {
      sentences.push(body.join('、'));
    }
    return sentences.join('');
  },

  selfTest: function () {
    var self = this;
    var results = (this.fixtures || []).map(function (fx) {
      var p = self._parseLines(fx.lines);
      var ok = p.store === fx.expected.store && p.address === fx.expected.address;
      return { name: fx.name, ok: ok, got: p, expected: fx.expected };
    });
    var pass = results.filter(function (r) { return r.ok; }).length;
    var lines = results.map(function (r) {
      return (r.ok ? '✅ ' : '❌ ') + r.name + (r.ok ? '' :
        '\n   期待store: ' + r.expected.store +
        '\n   結果store: ' + r.got.store +
        '\n   期待addr : ' + r.expected.address +
        '\n   結果addr : ' + r.got.address);
    });
    return 'version: ' + this.VERSION + '\n' + pass + '/' + results.length + ' 件成功\n' + lines.join('\n');
  }
})