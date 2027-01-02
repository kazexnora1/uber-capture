({
  VERSION: '2026-11-27-01',

  SRC_LOGIC: 'https://raw.githubusercontent.com/kazexnora1/uber-capture/main/logic.js',
  SRC_FIXTURES: 'https://raw.githubusercontent.com/kazexnora1/uber-capture/main/fixtures.json',

  FOLDER_ID: '1dGJeT9UA8BG0aCVWJd8lUxDBz1fyw0VJ',
  LOG_FILE: 'log.txt',
  LAST_FILE: 'last.json',
  HISTORY_FILE: 'history.json',
  STORES_FILE: 'stores.json',
  STOREINFO_FILE: 'storeinfo.json',
  ELEVATION_FILE: 'elevation.json',
  PLACES_FILE: 'places.json',
  DROPGEO_FILE: 'dropgeo.json',
  QUESTS_FILE: 'quests.json',
  ONLINE_FILE: 'online.json',

  /* JR中央線（東京〜立川）。駅の座標をつないだ線から、南北それぞれ halfKm 以内を「圏内」とする。
     座標は目安。地図（map.html）の駅ドットと実際の線路がずれていたら、ここを直す */
  CORRIDOR: {
    halfKm: 1,
    stations: [
      ['東京', 35.68124, 139.76712],
      ['神田', 35.69169, 139.77088],
      ['御茶ノ水', 35.69968, 139.7653],
      ['水道橋', 35.702, 139.7532],
      ['飯田橋', 35.702, 139.745],
      ['市ケ谷', 35.691, 139.7357],
      ['四ツ谷', 35.686, 139.7303],
      ['信濃町', 35.6803, 139.7202],
      ['千駄ケ谷', 35.6812, 139.7113],
      ['代々木', 35.683, 139.702],
      ['新宿', 35.68963, 139.70046],
      ['大久保', 35.7011, 139.6973],
      ['東中野', 35.7057, 139.6843],
      ['中野', 35.70536, 139.66573],
      ['高円寺', 35.7053, 139.6497],
      ['阿佐ケ谷', 35.70466, 139.63575],
      ['荻窪', 35.7044, 139.6202],
      ['西荻窪', 35.70355, 139.59966],
      ['吉祥寺', 35.703, 139.5798],
      ['三鷹', 35.70255, 139.5608],
      ['武蔵境', 35.7013, 139.5437],
      ['東小金井', 35.7001, 139.5218],
      ['武蔵小金井', 35.70063, 139.5077],
      ['国分寺', 35.7003, 139.4801],
      ['西国分寺', 35.6994, 139.4624],
      ['国立', 35.6998, 139.4455],
      ['立川', 35.6981, 139.4138]
    ]
  },

  /* サブ拠点マスター（2026-12-08生成）。places.json の店舗クラスタ＋手動追加から構築。
     立川駅を本拠点とし、圏外ドロップ時に最寄りの待機拠点と立川への戻り時間を読み上げる。
     [名称, lat, lng, 戻り分]。戻り分は道路距離（直線×1.25）×6.8分/km で事前計算した値。
     時間帯別の営業店舗数（openStores）は v1 では使わない（将来拡張）。 */
  SUBHUB_HOME: { name: '立川駅', lat: 35.6980, lng: 139.4135 },
  SUBHUB_IN_ZONE_KM: 1.2,
  SUBHUB_RANGE_KM: 1.5,
  SUBHUB_HUBS: [
    ['国分寺駅', 35.70009, 139.48035, 51],
    ['国立駅', 35.69792, 139.44661, 25],
    ['日野駅', 35.67895, 139.39443, 23],
    ['豊田駅', 35.66074, 139.38107, 43],
    ['小平駅', 35.73672, 139.48818, 68],
    ['玉川上水駅', 35.73214, 139.41807, 32],
    ['西立川駅', 35.70161, 139.39601, 14],
    ['西国立駅', 35.69356, 139.42569, 10],
    ['モリタウン昭島', 35.71372, 139.36281, 42],
    ['東中神駅', 35.70659, 139.38433, 24],
    ['立川駅', 35.69800, 139.41350, 0]
  ],

  /* 全件のマスター（スプレッドシート）。IDはスクリプトプロパティに保存される */
  SHEET_PROP: 'UBERLOG_SHEET_ID',
  SHEET_NAME: 'requests',
  SHEET_HEADERS: ['id', 'リクエスト時刻', '店名', '住所', '報酬', '分', 'km', '同時配達', '追加配達', '時給換算', '完了時刻', '実所要(分)', '無音(分)', '総額', 'チップ', 'メモ', '画像名', '実績分', '実績km', '完了(確定/推定)', 'まとめ先id', '種別', '品目数', '点数', '受信lat', '受信lng', '店lat', '店lng', '店まで直線(km)'],

  HISTORY_MAX: 20,
  GEMINI_MODEL: 'gemini-3.6-flash',

  /* ---------- 入口（ショートカットからのPOST／画面からのAPI呼び出し） ---------- */

  doPost: function (e) {
    var payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (err) {
      // ショートカット側は常にBase64形式の応答を前提にデコードするので、
      // ここでも必ず out() で同じ形式を返す（jsonOutだと形式が食い違って落ちる）。
      return this.out({ view: 'エラー: リクエストを解析できませんでした', store: '', address: '', speak: 'エラーが発生しました', ok: false });
    }

    // 受諾/見送りダイアログ（ショートカット）: {decision, id} 形式も受ける
    if (payload.decision) {
      var did = String(payload.id || '');
      // idにキャプチャ応答全体（Base64またはJSON）が入っていたら id を取り出す
      if (!/^\d{8}_\d{6}$/.test(did)) {
        var dec = did;
        try { if (dec.charAt(0) !== '{') dec = Utilities.newBlob(Utilities.base64Decode(dec.replace(/\s/g, ''))).getDataAsString('UTF-8'); } catch (bErr) {}
        var m = dec.match(/"id"\s*:\s*"([^"]+)"/);
        if (m) did = m[1];
      }
      var dres = this.api_setDecision(did, payload.decision);
      if (dres.status === 'notfound') {
        // 取り出せなければ直近の記録に付ける（回答はキャプチャ直後に来る前提）
        try {
          var hist1 = this.readJson(this.HISTORY_FILE, []);
          if (hist1.length) { did = hist1[0].id || hist1[0].imageId || did; dres = this.api_setDecision(did, payload.decision); }
        } catch (fErr) {}
      }
      try { this.appendNote('decision受信: ' + payload.decision + ' id=' + did.slice(0, 40) + ' 結果=' + dres.status); } catch (nErr) {}
      return this.jsonOut(dres);
    }

    // 画面（GitHub Pages）から呼ばれるAPI操作
    if (payload.action) {
      return this.jsonOut(this.api(payload.action, payload.args || []));
    }

    // 音声v2: 読み上げ専用の高速応答。記録は後段の通常POSTが行う（二重記録防止）。
    if (payload.speakOnly) {
      if (/クエストの進捗/.test(payload.text || '')) {
        var q0 = this.parseQuestText_(payload.text || '');
        var msg0 = q0 ? ('クエスト反映見込み。' + q0.label + '、合計' + q0.tiers.reduce(function(a,t){return a+t.amount;},0) + '円') : 'クエスト画面を読み取れませんでした。ハブから手入力してください';
        return this.out({ speak: msg0, notifyTitle: q0 ? 'クエスト反映見込み' : 'クエスト未反映', notifyBody: msg0, store: 'クエスト', minutes: null, isAdditional: false, multiplier: 1, ok: !!q0 });
      }
      try {
        var modS = eval(this.loadSrc('logic', this.SRC_LOGIC));
        var pS = modS.parse(payload.text || '') || {};
        var notifyS = modS.notifyV2 ? modS.notifyV2(pS, payload.text || '') : { title: '', body: '' };
        return this.out({
          speak: modS.speak(pS, payload.text || ''),
          notifyTitle: notifyS.title || '',
          notifyBody: notifyS.body || '',
          store: (modS._simpleStoreName ? modS._simpleStoreName(pS.store || '') : (pS.store || '')),
          minutes: (pS.minutes != null ? pS.minutes : null),
          isAdditional: !!pS.isAdditional,
          multiplier: pS.multiplier || 1,
          ok: !!(pS.store && pS.address)
        });
      } catch (sErr) {
        return this.out({ speak: '読み取りに失敗しました', store: '', minutes: null, isAdditional: false, multiplier: 1, ok: false });
      }
    }

    // 以下は従来通り、ショートカットからのキャプチャ処理
    var res = { view: '', store: '', address: '', speak: '', ok: false };
    try {
      if (payload.note) {
        res.view = this.appendNote(payload.note) ? 'メモ記録しました' : 'メモ記録失敗';
        return this.out(res);
      }

      var text = payload.text || '';
      if (/クエストの進捗/.test(text)) {
        var q1 = this.parseQuestText_(text);
        if (q1) {
          var saved = this.saveQuest_(q1);
          var msg1 = 'クエスト反映：' + saved.label + ' 合計¥' + saved.tiers.reduce(function(a,t){return a+t.amount;},0).toLocaleString();
          return this.out({ view: msg1, store: 'クエスト', address: '', speak: msg1, notifyTitle: 'クエスト反映', notifyBody: msg1, ok: true });
        }
        return this.out({ view: 'クエスト未反映：段構成を読み取れませんでした。ハブから手入力してください', store: 'クエスト', address: '', speak: 'クエストを読み取れませんでした', notifyTitle: 'クエスト未反映', notifyBody: 'ハブから手入力してください', ok: false });
      }
      var imageB64 = payload.image || '';
      var geo = this.readGeo_(payload);
      // 診断用：位置が取れたか／取れなかった理由（受け取った生の値と項目名）をログに残す
      var geoDiag = geo
        ? '位置あり'
        : ('位置なし lat=' + JSON.stringify(payload.lat) + ' lng=' + JSON.stringify(payload.lng)
          + ' keys=' + Object.keys(payload).join(','));

      var mod = eval(this.loadSrc('logic', this.SRC_LOGIC));
      var p = mod.parse(text) || {};

      res.store = p.store || '';
      res.storeSimple = (mod._simpleStoreName ? mod._simpleStoreName(p.store || '') : (p.store || ''));
      res.address = p.address || '';
      res.view = mod.view(p);
      res.speak = mod.speak(p, text);
      res.ok = !!(p.store && p.address);

      // 重複判定と書き込みは、2つのリクエストがほぼ同時に来ても
      // お互いを見落とさないよう、ロックで直列化してから行う。
      var lock = LockService.getScriptLock();
      var gotLock = false;
      try {
        lock.waitLock(10000);
        gotLock = true;
      } catch (lockErr) {
        // ロックが取れなくても捕捉なしで処理は続ける（機能停止よりはまし）
      }

      try {
        var duplicate = res.ok && this.isDuplicateOfPrevious(p);

        var img = { name: '', id: '' };
        if (imageB64 && !duplicate) {
          img = this.saveImage(imageB64, res.ok);
        }

        if (duplicate) {
          // 重複でも直前の記録idを応答に入れる（受諾ダイアログの紐付け用）
          try {
            var hist0 = this.readJson(this.HISTORY_FILE, []);
            if (hist0.length) res.id = hist0[0].id || hist0[0].imageId || '';
          } catch (dupErr) {}
          // 二重送信の2回目だけに位置が入っていることがある。先に保存した記録に位置が無ければ、ここで補う
          var filled = geo ? this.backfillGeoToLast_(geo) : false;
          this.appendNote('重複キャプチャをスキップ: ' + (p.store || '') + ' [' + geoDiag + ']' + (filled ? ' → 前の記録に位置を補完' : ''));
        } else {
          this.appendLog(res.ok, img.name || '(なし)', text, p);
          if (!geo) this.appendNote('保存した記録に位置なし: ' + (p.store || '') + ' [' + geoDiag + ']');
        }

        if (res.ok && !duplicate) {
          this.saveLast(p);
          var entry = this.appendHistory(p, img, geo);
          if (entry) { this.appendSheet(entry); res.id = entry.id || entry.imageId || ''; }
        }
      } finally {
        if (gotLock) {
          try { lock.releaseLock(); } catch (releaseErr) { /* 無視 */ }
        }
      }
    } catch (err) {
      res.view = 'エラー: ' + err;
      res.speak = 'エラーが発生しました';
    }
    return this.out(res);
  },

  /**
   * 直前の履歴と店名・住所・金額が一致し、かつ30分以内なら重複とみなす。
   * ショートカット側の自動リトライやダブル起動対策。
   */
  isDuplicateOfPrevious: function (p) {
    try {
      var history = this.readJson(this.HISTORY_FILE, []);
      if (!history.length) return false;

      var last = history[0];
      if ((last.store || '') !== (p.store || '')) return false;
      if ((last.address || '') !== (p.address || '')) return false;
      if ((last.price != null ? last.price : null) !== (p.price != null ? p.price : null)) return false;

      var lastTime = this.parseStamp(last.ts);
      if (!lastTime) return false;

      var diffMinutes = (Date.now() - lastTime.getTime()) / 60000;
      return diffMinutes >= 0 && diffMinutes <= 30;
    } catch (err) {
      return false;
    }
  },

  /**
   * 重複として捨てるリクエストが位置を持っていて、直前の記録（2分以内）に位置が無いとき、
   * 履歴とシートの直前の記録に位置を入れる。店の座標がキャッシュにあれば直線距離も出す。
   * 補完したら true。
   */
  backfillGeoToLast_: function (geo) {
    try {
      var history = this.readJson(this.HISTORY_FILE, []);
      if (!history.length) return false;
      var last = history[0];
      if (last.lat != null) return false;
      var t = this.parseStampSec_(last.reqAt || (last.ts + ':00'));
      if (!t || Date.now() - t.getTime() > 120000) return false;

      last.lat = geo.lat;
      last.lng = geo.lng;
      this.applyGeo_(last, this.geoCached_(last.store));
      this.writeJson(this.HISTORY_FILE, history);
      CacheService.getScriptCache().remove('data');

      var sh = this.getSheet_(false);
      if (sh && last.id && sh.getLastRow() >= 2) {
        var f = sh.getRange(1, 1, sh.getLastRow(), 1).createTextFinder(last.id).matchEntireCell(true).findNext();
        if (f) {
          var r = f.getRow();
          var cur = sh.getRange(r, 25, 1, 2).getValues()[0];
          if (cur[0] === '' && cur[1] === '') {
            sh.getRange(r, 25, 1, 5).setValues([[
              last.lat, last.lng,
              last.storeLat != null ? last.storeLat : '', last.storeLng != null ? last.storeLng : '',
              last.pickupKm != null ? last.pickupKm : ''
            ]]);
          }
        }
      }
      return true;
    } catch (err) {
      return false;
    }
  },

  /**
   * stamp('yyyy-MM-dd HH:mm') 形式の文字列(Asia/Tokyo)をDateに戻す。
   */
  parseStamp: function (s) {
    var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/);
    if (!m) return null;
    var iso = m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':00+09:00';
    var d = new Date(iso);
    return isNaN(d.getTime()) ? null : d;
  },

  /**
   * 'yyyy-MM-dd HH:mm:ss'（秒は省略可、Asia/Tokyo）をDateに戻す。
   */
  parseStampSec_: function (s) {
    var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})(?::(\d{2}))?$/);
    if (!m) return null;
    var d = new Date(m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':' + (m[6] || '00') + '+09:00');
    return isNaN(d.getTime()) ? null : d;
  },

  doGet: function (e) {
    if (e && e.parameter && e.parameter.pts) {
      return this.jsonOut(this.pointsData_());
    }
    if (e && e.parameter && e.parameter.cleanfar) {
      return ContentService.createTextOutput(this.cleanFarGeo_())
        .setMimeType(ContentService.MimeType.TEXT);
    }
    if (e && e.parameter && e.parameter.geo) {
      return ContentService.createTextOutput(this.geoSummary_())
        .setMimeType(ContentService.MimeType.TEXT);
    }
    if (e && e.parameter && e.parameter.reclass) {
      return ContentService.createTextOutput(this.reclassSheet())
        .setMimeType(ContentService.MimeType.TEXT);
    }
    if (e && e.parameter && e.parameter.migrate) {
      return ContentService.createTextOutput(this.migrateSheet())
        .setMimeType(ContentService.MimeType.TEXT);
    }
    if (e && e.parameter && e.parameter.done) {
      return ContentService.createTextOutput(this.doneLatest_().message)
        .setMimeType(ContentService.MimeType.TEXT);
    }
    if (e && e.parameter && e.parameter.diag) {
      return this.diag();
    }
    if (e && e.parameter && e.parameter.data) {
      return this.getData();
    }
    if (e && e.parameter && e.parameter.test) {
      var mod = eval(this.loadSrc('logic', this.SRC_LOGIC));
      mod.fixtures = JSON.parse(this.loadSrc('fixtures', this.SRC_FIXTURES));
      return ContentService.createTextOutput(mod.selfTest())
        .setMimeType(ContentService.MimeType.TEXT);
    }
    if (e && e.parameter && e.parameter.setup) {
      return ContentService.createTextOutput(this.setupSheet())
        .setMimeType(ContentService.MimeType.TEXT);
    }
    if (e && e.parameter && e.parameter.last) {
      return this.getLast();
    }
    return this.doPost(e);
  },

  /**
   * 画面からの呼び出し口。api_ で始まるメソッドだけ実行できる。
   * 新しい処理を足すときは api_xxx を書くだけでよく、GAS側の変更は要らない。
   */
  api: function (name, args) {
    var fn = this['api_' + name];
    if (typeof fn !== 'function') return { status: 'unknown', name: name };
    try {
      return fn.apply(this, args || []);
    } catch (err) {
      return { status: 'error', message: String(err) };
    }
  },

  /* ---------- 画面から呼ばれる処理 ---------- */

  /* ---------- 中央線の帯（圏内／圏外の判定） ---------- */

  /** 地図の帯の描画用。線の座標と幅を返す */
  api_corridor: function () {
    return { status: 'ok', halfKm: this.CORRIDOR.halfKm, stations: this.CORRIDOR.stations };
  },

  /** 点から中央線（駅をつないだ折れ線）までの最短距離(km)と、近い駅名 */
  corridorDist_: function (lat, lng) {
    var st = this.CORRIDOR.stations;
    var kx = Math.cos(lat * Math.PI / 180) * 111.32, ky = 110.57, best = null;
    for (var i = 0; i < st.length - 1; i++) {
      var ax = (st[i][2] - lng) * kx, ay = (st[i][1] - lat) * ky;
      var bx = (st[i + 1][2] - lng) * kx, by = (st[i + 1][1] - lat) * ky;
      var dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
      var t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
      var px = ax + t * dx, py = ay + t * dy, d = Math.sqrt(px * px + py * py);
      if (!best || d < best.km) best = { km: d, near: t < 0.5 ? st[i][0] : st[i + 1][0] };
    }
    return best;
  },

  /**
   * 配達先（ドロップの住所）が中央線の帯の中か外かを調べる。
   * 住所→座標は dropgeo.json にキャッシュする（同じ住所は2回目から通信しない）。
   */
  api_dropCheck: function (address) {
    if (!address) return { status: 'empty' };
    var key = this.normKey(address);
    var cache = this.readJson(this.DROPGEO_FILE, {});
    var g = cache[key];
    if (!g) {
      var apiKey = PropertiesService.getScriptProperties().getProperty('MAPS_API_KEY');
      if (!apiKey) return { status: 'nokey' };
      g = this.geocode(address, apiKey);
      if (!g) return { status: 'geofail', message: '配達先の場所が特定できませんでした' };
      var keys = Object.keys(cache);
      if (keys.length >= 300) delete cache[keys[0]];   // 古いものから捨てる
      cache[key] = g;
      this.writeJson(this.DROPGEO_FILE, cache);
    }
    var r = this.corridorDist_(g.lat, g.lng);
    return {
      status: 'ok', km: Math.round(r.km * 10) / 10, half: this.CORRIDOR.halfKm,
      inside: r.km <= this.CORRIDOR.halfKm, near: r.near
    };
  },

  /**
   * サブ拠点の読み上げ文を作る（キャプチャ応答の speak に足す用）。
   * ドロップ先が立川駅から SUBHUB_IN_ZONE_KM 以内なら ''（サブ不要）、
   * 圏外で SUBHUB_RANGE_KM 以内に拠点があれば「サブ、○○駅、戻り○分」、無ければ「サブなし」。
   * 住所→座標は api_dropCheck と同じく dropgeo.json にキャッシュする。
   * APIキーが無い・ジオコーディングに失敗したら ''（読み上げには何も足さない）。
   */
  subHubSpeak_: function (address) {
    if (!address) return '';
    var key = this.normKey(address);
    var cache = this.readJson(this.DROPGEO_FILE, {});
    var g = cache[key];
    if (!g) {
      var apiKey = PropertiesService.getScriptProperties().getProperty('MAPS_API_KEY');
      if (!apiKey) return '';
      g = this.geocode(address, apiKey);
      if (!g) return '';
      var keys = Object.keys(cache);
      if (keys.length >= 300) delete cache[keys[0]];   // 古いものから捨てる
      cache[key] = g;
      this.writeJson(this.DROPGEO_FILE, cache);
    }
    var home = this.SUBHUB_HOME;
    if (this.haversineKm(g.lat, g.lng, home.lat, home.lng) <= this.SUBHUB_IN_ZONE_KM) return '';
    var best = null, bestKm = Infinity;
    for (var i = 0; i < this.SUBHUB_HUBS.length; i++) {
      var h = this.SUBHUB_HUBS[i];
      var d = this.haversineKm(g.lat, g.lng, h[1], h[2]);
      if (d < bestKm) { bestKm = d; best = h; }
    }
    if (!best || bestKm > this.SUBHUB_RANGE_KM) return 'サブなし';
    return 'サブ、' + best[0] + '、戻り' + best[3] + '分';
  },

  /**
   * 追加（追い）配達の読み上げ用に、スタック合計（ベース＋追加すべて）を作る。
   * 追加の表示価格・分は増分のみ（2026-12-08 検証済み）なので、ベースと合算して初めて総量が分かる。
   * ベースが見つからない・90分を超える・完了済み・数値が欠けているときは ''（何も足さない）。
   * この時点では現在のキャプチャはまだ履歴に入っていない（appendHistory は後段）ため、
   * 履歴からはベースと先行する追加だけを読み、現在の p は引数から足す。
   */
  stackSpeak_: function (p) {
    if (!p || !p.isAdditional) return '';
    if (p.price == null || p.minutes == null) return '';
    var history = this.readJson(this.HISTORY_FILE, []);
    var totalPrice = p.price, totalMinutes = p.minutes;
    var base = null;
    for (var i = 0; i < history.length; i++) {
      var h = history[i];
      if (h.additional) {
        // リトライで同じ追加が既に記録されていたら、その分は二重に数えない
        if (i === 0 && (h.store || '') === (p.store || '') && (h.address || '') === (p.address || '') && h.price === p.price) continue;
        totalPrice += (h.price != null ? h.price : 0);
        totalMinutes += (h.minutes != null ? h.minutes : 0);
        continue;
      }
      base = h;
      break;
    }
    if (!base) return '';
    var t = this.parseStampSec_(base.reqAt || (base.ts + ':00'));
    if (!t || Date.now() - t.getTime() > 90 * 60000) return '';
    if (base.doneAt) return '';
    if (base.price == null || base.minutes == null) return '';
    totalPrice += base.price;
    totalMinutes += base.minutes;
    return '合計' + totalMinutes + '分、' + totalPrice + '円';
  },

  /**
   * ピック(店名)からドロップ(住所)までの標高差を調べる。
   * 店の座標は resolvePlace（Places API）から取り、配達先はGeocoding APIで座標化する。
   * 組み合わせ（店×配達先）ごとにキャッシュする。配達先は毎回変わるため、
   * 店メモ/店情報と違って店名だけでは照合しない。
   *
   * あわせて、店と配達先の直線距離をOCRが読み取った配達距離(km)と突き合わせる。
   * 直線距離の方が大幅に大きい場合、Places APIが同名の別店舗（違う市区町村など）を
   * 誤って掴んでいる可能性が高いので、その旨を返す。
   */
  api_elevation: function (store, address, km) {
    if (!store || !address) return { status: 'empty' };
    var key = this.normKey(store) + '||' + this.normKey(address);

    var cache = this.readJson(this.ELEVATION_FILE, {});
    if (cache[key]) {
      return this.withSuspicionCheck(cache[key], km);
    }
    return this.fetchElevation(store, address, km, key, cache);
  },

  api_refreshElevation: function (store, address, km) {
    if (!store || !address) return { status: 'empty' };
    var key = this.normKey(store) + '||' + this.normKey(address);

    var cache = this.readJson(this.ELEVATION_FILE, {});
    delete cache[key];
    return this.fetchElevation(store, address, km, key, cache);
  },

  withSuspicionCheck: function (entry, km) {
    var res = {
      status: 'found',
      diff: entry.diff,
      straightKm: entry.straightKm,
      placeName: entry.placeName,
      placeAddress: entry.placeAddress
    };
    if (km && entry.straightKm != null && entry.straightKm > km * 2.5) {
      res.suspicious = true;
    }
    return res;
  },

  fetchElevation: function (store, address, km, key, cache) {
    var apiKey = PropertiesService.getScriptProperties().getProperty('MAPS_API_KEY');
    if (!apiKey) return { status: 'nokey' };

    try {
      var place = this.resolvePlace(store);
      if (!place || place.lat == null) return { status: 'geofail', message: '店の場所が特定できませんでした' };

      var drop = this.geocode(address, apiKey);
      if (!drop) return { status: 'geofail', message: '配達先の場所が特定できませんでした' };

      var locations = place.lat + ',' + place.lng + '|' + drop.lat + ',' + drop.lng;
      var url = 'https://maps.googleapis.com/maps/api/elevation/json?locations='
        + encodeURIComponent(locations) + '&key=' + apiKey;

      var resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      var body = JSON.parse(resp.getContentText());

      if (body.status !== 'OK' || !body.results || body.results.length < 2) {
        return { status: 'error', message: body.status || 'unknown' };
      }

      var diff = Math.round(body.results[1].elevation - body.results[0].elevation);
      var straightKm = Math.round(this.haversineKm(place.lat, place.lng, drop.lat, drop.lng) * 10) / 10;

      var entry = {
        diff: diff,
        straightKm: straightKm,
        placeName: place.name || '',
        placeAddress: place.address || ''
      };
      cache[key] = entry;
      this.writeJson(this.ELEVATION_FILE, cache);

      return this.withSuspicionCheck(entry, km);
    } catch (err) {
      return { status: 'error', message: String(err) };
    }
  },

  /**
   * 2点間の直線距離(km)。ハーサイン公式。
   */
  haversineKm: function (lat1, lng1, lat2, lng2) {
    var R = 6371;
    var dLat = (lat2 - lat1) * Math.PI / 180;
    var dLng = (lng2 - lng1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
      + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180)
      * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  },

  /**
   * 店名からGoogleマップ上の正式な店舗情報（正式名称・住所・座標）を解決する。
   * Places API (New) の Text Search を使う。店名をキーにキャッシュし、
   * 高低差の計算とGemini店情報プロンプトの両方から共有して使う。
   */
  resolvePlace: function (store) {
    var key = this.normKey(store);
    var cache = this.readJson(this.PLACES_FILE, {});
    if (cache[key]) return this.isFarPlace_(cache[key].lat, cache[key].lng) ? null : cache[key];

    var apiKey = PropertiesService.getScriptProperties().getProperty('MAPS_API_KEY');
    this._placeStatus = 'ok';
    if (!apiKey) { this._placeStatus = 'nokey'; return null; }

    try {
      var resp = UrlFetchApp.fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'post',
        contentType: 'application/json',
        headers: {
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.location'
        },
        payload: JSON.stringify({
          textQuery: store,
          languageCode: 'ja',
          regionCode: 'JP',
          maxResultCount: 1,
          // 同名の別の店に当たらないよう、立川周辺（半径20km）を優先する（絞り込みではなく優先）
          locationBias: { circle: { center: { latitude: 35.70, longitude: 139.43 }, radius: 20000 } }
        }),
        muteHttpExceptions: true
      });

      var body = JSON.parse(resp.getContentText());
      if (!body.places || !body.places.length) {
        this._placeStatus = body.error ? 'error' : 'empty';
        return null;
      }

      var pl = body.places[0];
      var result = {
        name: (pl.displayName && pl.displayName.text) || store,
        address: pl.formattedAddress || '',
        lat: pl.location ? pl.location.latitude : null,
        lng: pl.location ? pl.location.longitude : null
      };

      if (this.isFarPlace_(result.lat, result.lng)) { this._placeStatus = 'far'; return null; }
      cache[key] = result;
      this.writeJson(this.PLACES_FILE, cache);
      return result;
    } catch (err) {
      this._placeStatus = 'error';
      return null;
    }
  },

  geocode: function (query, apiKey) {
    var url = 'https://maps.googleapis.com/maps/api/geocode/json?address='
      + encodeURIComponent(query) + '&region=jp&key=' + apiKey;
    var resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    var body = JSON.parse(resp.getContentText());
    if (body.status !== 'OK' || !body.results || !body.results.length) return null;
    var loc = body.results[0].geometry.location;
    return { lat: loc.lat, lng: loc.lng };
  },

  /**
   * 配達完了の時刻を記録する（履歴のdoneAtと、シートの「完了時刻」列）。
   * idは履歴のid（古い履歴はimageId）。取り消しは api_undoDone。
   */
  api_markDone: function (id) {
    return this.setDone_(id, this.stamp('yyyy-MM-dd HH:mm:ss'));
  },

  /**
   * 無効な記録（読み取りミス・テスト・キャンセルなど）を、履歴とシートから消す。
   * 元に戻せない。log.txt（生のOCRログ）とドライブの画像は残す。
   */
  api_deleteEntry: function (id) {
    if (!id) return { status: 'error', message: 'idがありません' };

    var lock = LockService.getScriptLock();
    var got = false;
    try {
      lock.waitLock(10000);
      got = true;
    } catch (lockErr) {
      // ロックが取れなくても続行する
    }

    try {
      var history = this.readJson(this.HISTORY_FILE, []);
      var at = -1;
      for (var i = 0; i < history.length; i++) {
        if (history[i].id === id || history[i].imageId === id) { at = i; break; }
      }
      if (at < 0) return { status: 'notfound' };

      var hit = history[at];
      var key = hit.id || this.stemOfImage(hit.image);
      history.splice(at, 1);
      this.writeJson(this.HISTORY_FILE, history);
      CacheService.getScriptCache().remove('data');

      return { status: 'ok', sheet: this.deleteSheetRow_(key) };
    } finally {
      if (got) {
        try { lock.releaseLock(); } catch (releaseErr) { /* 無視 */ }
      }
    }
  },

  api_markDoneLatest: function () {
    return this.doneLatest_();
  },

  /**
   * ショートカット用（?done=1）。未完了の配達のうち、直近90分以内で一番古いものを完了にする。
   * 追加配達などで2件抱えているときは、先に受けた方から完了になる。
   * 押し忘れて90分以上たったものは対象にしない（画面のボタンで個別に押せる）。
   */
  doneLatest_: function () {
    var history = this.readJson(this.HISTORY_FILE, []);
    var now = Date.now();
    var hit = null;
    for (var i = 0; i < history.length; i++) {
      var h = history[i];
      if (h.doneAt) continue;
      var t = this.parseStampSec_(h.reqAt || (h.ts + ':00'));
      if (!t) continue;
      var age = now - t.getTime();
      if (age > 90 * 60000 || age < -60000) continue;
      hit = h; // 履歴は新しい順なので、最後に当たったものが一番古い
    }
    if (!hit) {
      return { status: 'none', message: '未完了の配達が見つかりません（90分以内）' };
    }

    var r = this.setDone_(hit.id || hit.imageId, this.stamp('yyyy-MM-dd HH:mm:ss'));
    if (r.status !== 'ok') {
      return { status: 'error', message: '記録できませんでした: ' + (r.message || r.status) };
    }

    var a = this.parseStampSec_(r.reqAt);
    var b = this.parseStampSec_(r.doneAt);
    var mins = (a && b) ? Math.round((b - a) / 6000) / 10 : null;
    var msg = '完了 ' + r.doneAt.slice(11, 16)
      + (mins != null ? '（受信から' + mins + '分）' : '')
      + ' ' + String(hit.store || '').split(' ')[0];
    if (r.sheet !== 'ok') msg += '\n※シートには未記録';
    return { status: 'ok', message: msg, doneAt: r.doneAt, store: hit.store };
  },

  api_undoDone: function (id) {
    return this.setDone_(id, '');
  },

  setDone_: function (id, doneAt) {
    if (!id) return { status: 'error', message: 'idがありません' };

    var lock = LockService.getScriptLock();
    var got = false;
    try {
      lock.waitLock(10000);
      got = true;
    } catch (lockErr) {
      // ロックが取れなくても続行する
    }

    try {
      var history = this.readJson(this.HISTORY_FILE, []);
      var hit = null;
      for (var i = 0; i < history.length; i++) {
        if (history[i].id === id || history[i].imageId === id) { hit = history[i]; break; }
      }

      var key = hit ? (hit.id || this.stemOfImage(hit.image)) : id;
      if (hit) {
        hit.doneAt = doneAt;
        this.writeJson(this.HISTORY_FILE, history);
        CacheService.getScriptCache().remove('data');
      }

      var sheet = this.setSheetDone_(key, doneAt);
      if (doneAt) {
        try { this.fillGeo_(2); } catch (geoErr) { /* 距離の計算が失敗しても、完了の記録には影響させない */ }
      }
      return {
        status: (hit || sheet === 'ok') ? 'ok' : 'notfound',
        doneAt: doneAt,
        reqAt: hit ? (hit.reqAt || (hit.ts + ':00')) : '',
        sheet: sheet
      };
    } finally {
      if (got) {
        try { lock.releaseLock(); } catch (releaseErr) { /* 無視 */ }
      }
    }
  },

  api_saveMemo: function (store, memo) {
    if (!store) return { status: 'error' };
    var key = this.normKey(store);

    var stores = this.readJson(this.STORES_FILE, {});
    var body = String(memo == null ? '' : memo).trim();

    if (!body) {
      delete stores[key];
      this.writeJson(this.STORES_FILE, stores);
      return { status: 'deleted' };
    }

    var entry = {
      memo: body,
      updatedAt: this.stamp('yyyy-MM-dd HH:mm')
    };
    stores[key] = entry;
    this.writeJson(this.STORES_FILE, stores);

    return { status: 'saved', entry: entry };
  },

  /**
   * 店の情報をGemini(Web検索つき)で調べる。店名をキーにキャッシュし、
   * 一度調べた店は次回以降APIを呼ばない。
   * address(配達先＝お客様の住所)は店の特定に無関係かつ個人情報なので、
   * 検索クエリには一切含めない。
   */
  api_storeInfo: function (store) {
    if (!store) return { status: 'empty' };
    var key = this.normKey(store);

    var cache = this.readJson(this.STOREINFO_FILE, {});
    if (cache[key]) {
      return { status: 'found', text: cache[key].text, updatedAt: cache[key].updatedAt };
    }
    return this.fetchStoreInfo(store, key, cache);
  },

  /**
   * キャッシュを捨てて調べ直す。
   */
  api_refreshStoreInfo: function (store) {
    if (!store) return { status: 'empty' };
    var key = this.normKey(store);

    var cache = this.readJson(this.STOREINFO_FILE, {});
    delete cache[key];
    return this.fetchStoreInfo(store, key, cache);
  },

  fetchStoreInfo: function (store, key, cache) {
    var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
    if (!apiKey) return { status: 'nokey' };

    try {
      var place = this.resolvePlace(store);
      var placeContext = (place && (place.name || place.address))
        ? ('\nGoogleマップ上の登録情報（参考）: 店名「' + (place.name || '不明') + '」、住所「' + (place.address || '不明') + '」\n')
        : '';

      var prompt = '自転車での商品配達のため、次の店舗の「現地に着いてから迷わないための情報」を'
        + 'Web検索して分かる範囲で日本語で教えてください。\n'
        + 'この店名はUber Eats上の表示名です。最近はゴーストキッチン（バーチャルブランド）といって、'
        + '1つの実店舗が複数のUber Eats用ブランド名を掲げて営業していることがよくあります。'
        + 'そうした情報が見つかれば、実際にその場所で営業している本当の店舗名も教えてください'
        + '（現地の看板や実際の店構えの目印として重要なため）。\n'
        + '知りたいのは次の項目だけです。営業時間・定休日・電話番号・メニューなど配達と無関係な情報は書かないでください。\n'
        + '- 実際に営業している店舗名（Uber Eats上の表示名と異なる場合。ゴーストキッチンの母体）\n'
        + '- 建物名（商業施設・ビルの名前）\n'
        + '- 何階にあるか\n'
        + '- 大型施設の場合、複数棟あるならどの棟か\n'
        + '- 入口の場所（正面/裏口/搬入口など、分かれば）\n'
        + '- 駐輪場の場所（大型施設の場合、特に重要）\n'
        + '- 隣接する建物や目印になるもの\n'
        + '分からない項目は書かず省略してください。分かる項目だけ箇条書きで、6行以内、前置きなしに本文だけ書いてください。'
        + placeContext
        + '店名: ' + store;

      var url = 'https://generativelanguage.googleapis.com/v1beta/models/'
        + this.GEMINI_MODEL + ':generateContent?key=' + apiKey;

      var resp = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          tools: [{ google_search: {} }],
          generationConfig: { thinkingConfig: { thinkingBudget: 0 } }
        }),
        muteHttpExceptions: true
      });

      if (resp.getResponseCode() !== 200) {
        return { status: 'error', message: 'HTTP ' + resp.getResponseCode() + ': ' + resp.getContentText().slice(0, 200) };
      }

      var body = JSON.parse(resp.getContentText());
      var cand = body.candidates && body.candidates[0];
      var parts = cand && cand.content && cand.content.parts;
      // thought:true の部分は内部の思考メモなので、答えの本文からは除外する
      var text = parts && parts
        .filter(function (p) { return !p.thought; })
        .map(function (p) { return p.text || ''; })
        .join('').trim();

      if (!text) return { status: 'notfound' };

      var entry = { text: text, updatedAt: this.stamp('yyyy-MM-dd HH:mm') };
      cache[key] = entry;
      this.writeJson(this.STOREINFO_FILE, cache);

      return { status: 'found', text: entry.text, updatedAt: entry.updatedAt };
    } catch (err) {
      return { status: 'error', message: String(err) };
    }
  },

  /* ---------- 画面へのデータ提供（GitHub Pagesからfetchされる） ---------- */

  /**
   * 画面表示用のデータを組み立てる。直近60秒以内に呼ばれていれば、
   * Driveを読みに行かずキャッシュした結果をそのまま返す。
   * ショートカット側でキャプチャ後に一度これを裏で叩いておくと、
   * 実際に画面を開いたときはこのキャッシュがヒットして瞬時に表示できる。
   * 新しいキャプチャが来た時点でこのキャッシュは appendHistory が
   * 即座に破棄するので、古いデータが返り続けることはない。
   */
  getData: function () {
    var c = CacheService.getScriptCache();
    var cached = c.get('data');
    if (cached) {
      return ContentService.createTextOutput(cached).setMimeType(ContentService.MimeType.JSON);
    }

    var history = this.readJson(this.HISTORY_FILE, []);
    var stores = this.readJson(this.STORES_FILE, {});
    var infoCache = this.readJson(this.STOREINFO_FILE, {});
    var self = this;

    var memos = {};
    var infos = {};
    history.forEach(function (h) {
      if (!h.store) return;
      var key = self.normKey(h.store);
      if (stores[key]) memos[h.store] = stores[key];
      if (infoCache[key]) infos[h.store] = infoCache[key];
    });

    var json = JSON.stringify({ history: history, memos: memos, infos: infos, version: this.VERSION });
    c.put('data', json, 60);

    return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
  },

  /* ---------- 診断 ---------- */

  diag: function () {
    var lines = [];
    lines.push('app.js version: ' + this.VERSION);

    try {
      var folder = DriveApp.getFolderById(this.FOLDER_ID);
      lines.push('folder: OK (' + folder.getName() + ')');
    } catch (err) {
      lines.push('folder: NG ' + err);
      return ContentService.createTextOutput(lines.join('\n')).setMimeType(ContentService.MimeType.TEXT);
    }

    try {
      this.getFile('diag_test.txt').setContent('diag ' + new Date());
      lines.push('write: OK');
    } catch (err) {
      lines.push('write: NG ' + err);
    }

    try {
      var files = DriveApp.getFolderById(this.FOLDER_ID).getFilesByName('diag_test.txt');
      lines.push(files.hasNext() ? 'read: OK' : 'read: NG not found');
    } catch (err) {
      lines.push('read: NG ' + err);
    }

    try {
      var history = this.readJson(this.HISTORY_FILE, 'NOFILE');
      lines.push('history.json: ' + JSON.stringify(history));
    } catch (err) {
      lines.push('history.json: NG ' + err);
    }

    try {
      var shDiag = this.getSheet_(false);
      lines.push('sheet: ' + (shDiag ? ('OK ' + Math.max(shDiag.getLastRow() - 1, 0) + '行') : '未設定'));
    } catch (err) {
      lines.push('sheet: NG ' + err);
    }

    var geminiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
    lines.push('gemini key: ' + (geminiKey ? 'set' : 'not set'));

    var mapsKey = PropertiesService.getScriptProperties().getProperty('MAPS_API_KEY');
    lines.push('maps key: ' + (mapsKey ? 'set' : 'not set'));

    return ContentService.createTextOutput(lines.join('\n')).setMimeType(ContentService.MimeType.TEXT);
  },

  /* ---------- 保存まわり ---------- */

  saveImage: function (b64, ok) {
    try {
      var bytes = Utilities.base64Decode(b64);
      var blob = Utilities.newBlob(bytes, 'image/jpeg');
      var name = this.stamp('yyyyMMdd_HHmmss') + '_' + (ok ? 'ok' : 'fail') + '.jpg';
      blob.setName(name);
      var file = DriveApp.getFolderById(this.FOLDER_ID).createFile(blob);
      return { name: name, id: file.getId() };
    } catch (err) {
      return { name: '', id: '' };
    }
  },

  appendHistory: function (p, img, geo) {
    try {
      var history = this.readJson(this.HISTORY_FILE, []);

      var entry = {
        id: this.makeId(img),
        headId: p.isAdditional ? this.findHeadId_(history, Date.now()) : '',
        kind: p.kind || '',
        itemTypes: p.itemTypes != null ? p.itemTypes : null,
        itemCount: p.itemCount != null ? p.itemCount : null,
        ts: this.stamp('yyyy-MM-dd HH:mm'),
        reqAt: this.stamp('yyyy-MM-dd HH:mm:ss'),
        store: p.store || '',
        address: p.address || '',
        price: p.price != null ? p.price : null,
        minutes: p.minutes != null ? p.minutes : null,
        km: p.km != null ? p.km : null,
        hourlyRate: p.hourlyRate != null ? p.hourlyRate : null,
        multiplier: p.multiplier != null ? p.multiplier : 1,
        additional: !!p.isAdditional,
        image: (img && img.name) || '',
        imageId: (img && img.id) || '',
        doneAt: '',
        lat: geo ? geo.lat : null,
        lng: geo ? geo.lng : null
      };
      // 店の座標がキャッシュにあれば、その場で直線距離まで出す（ネット通信はしない）
      if (geo) this.applyGeo_(entry, this.geoCached_(entry.store));
      history.unshift(entry);

      this.writeJson(this.HISTORY_FILE, history.slice(0, this.HISTORY_MAX));
      try { this.setOnline_(true, 'capture'); } catch (onlineErr) {}
      CacheService.getScriptCache().remove('data');
      return entry;
    } catch (err) {
      // 履歴の失敗はメイン処理に影響させない
      return null;
    }
  },

  appendLog: function (ok, fileName, rawText, p) {
    try {
      var file = this.getFile(this.LOG_FILE);
      var ts = this.stamp('yyyy-MM-dd HH:mm');
      var lines = rawText.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);

      var block = [];
      block.push('----------');
      block.push(ts + ' [' + (ok ? 'OK' : 'FAIL') + '] image: ' + (fileName || '(なし)'));
      block.push('--- OCR行 ---');
      lines.forEach(function (s, i) { block.push(i + ': ' + s); });
      block.push('store: ' + (p.store || '(空)'));
      block.push('address: ' + (p.address || '(空)'));
      block.push('price: ' + (p.price != null ? p.price : '-') +
        ' minutes: ' + (p.minutes != null ? p.minutes : '-') +
        ' hourlyRate: ' + (p.hourlyRate != null ? p.hourlyRate : '-') +
        ' multiplier: ' + (p.multiplier != null ? p.multiplier : '-') +
        ' additional: ' + (p.isAdditional ? 'yes' : 'no'));

      file.setContent(file.getBlob().getDataAsString() + block.join('\n') + '\n');
    } catch (err) {
      // ログ失敗はメイン処理に影響させない
    }
  },

  appendNote: function (note) {
    try {
      var file = this.getFile(this.LOG_FILE);
      var block = '>>> NOTE ' + this.stamp('yyyy-MM-dd HH:mm') + ': ' + note + '\n';
      file.setContent(file.getBlob().getDataAsString() + block);
      return true;
    } catch (err) {
      return false;
    }
  },

  saveLast: function (p) {
    try {
      this.writeJson(this.LAST_FILE, {
        store: p.store || '',
        address: p.address || '',
        price: p.price != null ? p.price : '',
        minutes: p.minutes != null ? p.minutes : '',
        km: p.km != null ? p.km : '',
        hourlyRate: p.hourlyRate != null ? p.hourlyRate : '',
        multiplier: p.multiplier != null ? p.multiplier : 1,
        additional: !!p.isAdditional,
        ts: this.stamp('yyyy-MM-dd HH:mm')
      });
    } catch (err) {
      // 失敗してもメイン処理に影響させない
    }
  },

  getLast: function () {
    try {
      var folder = DriveApp.getFolderById(this.FOLDER_ID);
      var files = folder.getFilesByName(this.LAST_FILE);
      var content = files.hasNext() ? files.next().getBlob().getDataAsString() : '{}';
      var b64 = Utilities.base64Encode(content, Utilities.Charset.UTF_8);
      return ContentService.createTextOutput(b64).setMimeType(ContentService.MimeType.TEXT);
    } catch (err) {
      return ContentService.createTextOutput('').setMimeType(ContentService.MimeType.TEXT);
    }
  },

  /* ---------- 受信時の位置と、店までの直線距離 ---------- */

  /**
   * ショートカットから来た lat / lng を取り出す。日本の範囲外や数字でないものは捨てる。
   * 位置は小数4桁（約11m）に丸めて持つ。
   */
  readGeo_: function (payload) {
    var lat = Number(payload && payload.lat);
    var lng = Number(payload && payload.lng);
    if (!isFinite(lat) || !isFinite(lng)) return null;
    if (lat < 20 || lat > 46 || lng < 122 || lng > 154) return null;
    return { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 };
  },

  /** 2点間の直線距離（km）。ハーバーサイン */
  /**
   * 店の座標が立川から100km以上離れていたら「別の同名の店に当たった誤り」とみなす（例：沖縄）。
   */
  isFarPlace_: function (lat, lng) {
    if (lat == null || lng == null || lat === '' || lng === '') return false;
    lat = Number(lat); lng = Number(lng);
    if (isNaN(lat) || isNaN(lng)) return false;
    return this.haversineKm_(35.698, 139.414, lat, lng) > 100;
  },

  /**
   * 遠すぎる店の座標を、シート・履歴・店キャッシュからまとめて消す（?cleanfar=1 で実行）。
   * シートは店lat/店lng を空にして「店まで直線」を「不明」にする。
   */
  cleanFarGeo_: function () {
    var out = { sheet: 0, history: 0, places: 0 };
    var sh = this.getSheet_(false);
    if (sh && sh.getLastRow() >= 2) {
      var n = sh.getLastRow() - 1;
      var rng = sh.getRange(2, 27, n, 3); // 店lat, 店lng, 店まで直線(km)
      var v = rng.getValues(), t = false;
      for (var i = 0; i < n; i++) {
        if (v[i][0] !== '' && v[i][1] !== '' && this.isFarPlace_(v[i][0], v[i][1])) {
          v[i] = ['', '', '不明'];
          out.sheet++; t = true;
        }
      }
      if (t) rng.setValues(v);
    }
    var history = this.readJson(this.HISTORY_FILE, []);
    var hT = false;
    for (var j = 0; j < history.length; j++) {
      var h = history[j];
      if (h.storeLat != null && this.isFarPlace_(h.storeLat, h.storeLng)) {
        delete h.storeLat; delete h.storeLng; delete h.pickupKm;
        out.history++; hT = true;
      }
    }
    if (hT) { this.writeJson(this.HISTORY_FILE, history); CacheService.getScriptCache().remove('data'); }
    var places = this.readJson(this.PLACES_FILE, {});
    var pT = false;
    Object.keys(places).forEach(function (k) {
      var pl = places[k];
      if (k !== '__notfound' && pl && pl.lat != null && this.isFarPlace_(pl.lat, pl.lng)) {
        delete places[k]; out.places++; pT = true;
      }
    }, this);
    if (pT) this.writeJson(this.PLACES_FILE, places);
    return '遠すぎる店の座標を消しました：シート ' + out.sheet + '行 ／ 履歴 ' + out.history + '件 ／ 店キャッシュ ' + out.places + '件';
  },

  haversineKm_: function (lat1, lng1, lat2, lng2) {
    var rad = Math.PI / 180;
    var dLat = (lat2 - lat1) * rad;
    var dLng = (lng2 - lng1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
      + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 6371.0088 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  },

  /** 店の座標がキャッシュ(places.json)にあれば返す。無ければ null（ネット通信はしない） */
  geoCached_: function (store) {
    var cache = this.readJson(this.PLACES_FILE, {});
    return cache[this.normKey(store)] || null;
  },

  /** 店の座標と、受信位置からの直線距離（km、小数2桁）を entry に入れる */
  applyGeo_: function (entry, place) {
    if (!place || place.lat == null || place.lng == null) return;
    if (entry.lat == null || entry.lng == null) return;
    if (this.isFarPlace_(place.lat, place.lng)) return;
    entry.storeLat = place.lat;
    entry.storeLng = place.lng;
    entry.pickupKm = Math.round(this.haversineKm_(entry.lat, entry.lng, place.lat, place.lng) * 100) / 100;
  },

  /**
   * シートと履歴のうち、位置はあるが店までの距離が未計算の行を埋める。
   * 店の座標がキャッシュに無いときだけ Places API を呼ぶ（limit 件まで）。
   * 座標が見つからなかった店は「不明」を入れ、毎回やり直さないようにする。
   */
  fillGeo_: function (limit) {
    var out = { filled: 0, unresolved: 0, remaining: 0, history: 0 };
    var places = this.readJson(this.PLACES_FILE, {});
    var calls = 0;
    var self = this;

    var lookup = function (store) {
      var key = self.normKey(store);
      if (places[key] && !self.isFarPlace_(places[key].lat, places[key].lng)) return places[key];
      if (calls >= limit) return undefined; // 今回は見送り
      calls++;
      var pl = self.resolvePlace(store);
      if (pl) places[key] = pl;
      return pl || null;
    };

    var sh = this.getSheet_(false);
    if (sh && sh.getLastRow() >= 2) {
      var n = sh.getLastRow() - 1;
      var stores = sh.getRange(2, 3, n, 1).getValues();
      var geo = sh.getRange(2, 25, n, 5).getValues(); // lat, lng, 店lat, 店lng, 直線km
      var touched = false;
      for (var i = 0; i < n; i++) {
        var g = geo[i];
        if (g[0] === '' || g[1] === '' || g[4] !== '') continue;
        var pl = lookup(String(stores[i][0]));
        if (pl === undefined) { out.remaining++; continue; }
        if (!pl || pl.lat == null) { g[4] = '不明'; out.unresolved++; touched = true; continue; }
        g[2] = pl.lat;
        g[3] = pl.lng;
        g[4] = Math.round(this.haversineKm_(Number(g[0]), Number(g[1]), pl.lat, pl.lng) * 100) / 100;
        out.filled++;
        touched = true;
      }
      if (touched) sh.getRange(2, 25, n, 5).setValues(geo);
    }

    var history = this.readJson(this.HISTORY_FILE, []);
    var hTouched = false;
    for (var j = 0; j < history.length; j++) {
      var h = history[j];
      if (h.lat == null || h.pickupKm != null) continue;
      var pl2 = places[this.normKey(h.store)];
      if (!pl2) continue;
      this.applyGeo_(h, pl2);
      if (h.pickupKm != null) { out.history++; hTouched = true; }
    }
    if (hTouched) {
      this.writeJson(this.HISTORY_FILE, history);
      CacheService.getScriptCache().remove('data');
    }
    return out;
  },

  /**
   * 地図・集計ページ用（?pts=1）。全件の「時刻・店・種別・金額・分・km・位置」を、軽い配列で返す。
   * 自分の位置は約1mまで返す（受信時に小数5桁で保存）。店の位置は、シートに無ければ places.json（店の座標のキャッシュ）から補う。
   * 列：[時刻, 店, 買い物代行(1/0), 報酬, 提示分, km, 追加配達(1/0), 店lat, 店lng, 自分lat, 自分lng, 実績分, 配達先住所, 完了時刻]
   */
  pointsData_: function () {
    var sh = this.getSheet_(false);
    if (!sh || sh.getLastRow() < 2) return { n: 0, rows: [], stores: 0, located: 0, notFound: 0 };

    var n = sh.getLastRow() - 1;
    var v = sh.getRange(2, 1, n, 29).getValues();
    var places = this.readJson(this.PLACES_FILE, {});
    var nf = places.__notfound || {};
    var num = function (x) { return (x === '' || x == null || isNaN(Number(x))) ? null : Number(x); };
    var round3 = function (x) { var y = num(x); return y == null ? null : Math.round(y * 1e5) / 1e5; };
    var tsOf = function (t) {
      if (t instanceof Date) return Utilities.formatDate(t, 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
      var q = String(t).slice(0, 16);
      return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(q) ? q : null;
    };
    var round5 = function (x) { return x == null ? null : Math.round(x * 1e5) / 1e5; };

    var rows = [];
    var storeSet = {};
    var locSet = {};
    for (var i = 0; i < n; i++) {
      var r = v[i];
      var t = r[1];
      var ts = (t instanceof Date) ? Utilities.formatDate(t, 'Asia/Tokyo', 'yyyy-MM-dd HH:mm') : String(t).slice(0, 16);
      if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(ts)) continue;

      var store = String(r[2]);
      var key = this.normKey(store);
      var sLat = num(r[26]);
      var sLng = num(r[27]);
      if (sLat == null) {
        var pl = places[key];
        if (pl && pl.lat != null) { sLat = pl.lat; sLng = pl.lng; }
      }
      if (this.isFarPlace_(sLat, sLng)) { sLat = null; sLng = null; }
      storeSet[key] = 1;
      if (sLat != null) locSet[key] = 1;

      rows.push([
        ts, store, r[21] === '買い物代行' ? 1 : 0, num(r[4]), num(r[5]), num(r[6]),
        String(r[8]) === '追加' ? 1 : 0,
        round5(sLat), round5(sLng), round3(r[24]), round3(r[25]), num(r[17]),
        String(r[3]), tsOf(r[19])
      ]);
    }

    var stores = Object.keys(storeSet);
    var notFound = 0;
    stores.forEach(function (k) { if (!locSet[k] && nf[k]) notFound++; });
    return { n: rows.length, rows: rows, stores: stores.length, located: Object.keys(locSet).length, notFound: notFound };
  },

  /**
   * シートにある全部の店の座標を、まとめて調べて places.json に入れる（地図ページの「店の位置を取り込む」用）。
   * 1回に limit 件まで。見つからなかった店は覚えておき、やり直さない。通信やキーの問題で失敗したときは、覚えずに止める。
   */
  api_geocodeStores: function (limit) {
    limit = Math.max(1, Math.min(Number(limit) || 25, 60));
    var sh = this.getSheet_(false);
    if (!sh || sh.getLastRow() < 2) return { status: 'error', message: 'シートが未設定です' };

    var names = sh.getRange(2, 3, sh.getLastRow() - 1, 1).getValues();
    var places = this.readJson(this.PLACES_FILE, {});
    var nf = places.__notfound || {};

    var todo = [];
    var seen = {};
    for (var i = 0; i < names.length; i++) {
      var s = String(names[i][0]);
      var k = this.normKey(s);
      if (!s || seen[k]) continue;
      seen[k] = 1;
      if (places[k] || nf[k]) continue;
      todo.push(s);
    }

    var resolved = 0;
    var missed = [];
    var stopped = '';
    for (var j = 0; j < todo.length && j < limit; j++) {
      var pl = this.resolvePlace(todo[j]);
      if (pl && pl.lat != null) { resolved++; continue; }
      if (this._placeStatus === 'empty' || this._placeStatus === 'far') { missed.push(this.normKey(todo[j])); continue; } // 見つからない／遠すぎる店は、不明として次回から飛ばす
      stopped = this._placeStatus === 'nokey' ? 'Maps APIキーが設定されていません' : 'Places APIの呼び出しに失敗しました';
      break;
    }

    if (missed.length) {
      var fresh = this.readJson(this.PLACES_FILE, {}); // resolvePlace が書いた最新を読み直してから足す
      fresh.__notfound = fresh.__notfound || {};
      missed.forEach(function (k) { fresh.__notfound[k] = 1; });
      this.writeJson(this.PLACES_FILE, fresh);
    }

    if (stopped) return { status: 'error', message: stopped, resolved: resolved, notFound: missed.length };
    return {
      status: 'ok',
      resolved: resolved,
      notFound: missed.length,
      remaining: Math.max(todo.length - limit, 0),
      total: Object.keys(seen).length
    };
  },

  /** シートの該当行の「店lat・店lng・店まで直線」（AA〜AC列）を書き換える */
  setSheetGeo_: function (key, e) {
    try {
      var sh = this.getSheet_(false);
      if (!sh) return 'none';
      var last = sh.getLastRow();
      if (last < 2 || !key) return 'notfound';
      var f = sh.getRange(1, 1, last, 1).createTextFinder(key).matchEntireCell(true).findNext();
      if (!f) return 'notfound';
      sh.getRange(f.getRow(), 27, 1, 3).setValues([[e.storeLat, e.storeLng, e.pickupKm]]);
      return 'ok';
    } catch (err) {
      return 'error';
    }
  },

  /**
   * 画面の「直線距離を出す」ボタン用。この記録の、店までの直線距離をその場で計算する。
   * 店の座標がキャッシュに無ければ Places API で調べる（数秒かかることがある）。
   */
  api_geoNow: function (id) {
    if (!id) return { status: 'error', message: 'idがありません' };

    var lock = LockService.getScriptLock();
    var got = false;
    try {
      lock.waitLock(10000);
      got = true;
    } catch (lockErr) {
      // 続行
    }

    try {
      var history = this.readJson(this.HISTORY_FILE, []);
      var hit = null;
      for (var i = 0; i < history.length; i++) {
        if (history[i].id === id || history[i].imageId === id) { hit = history[i]; break; }
      }
      if (!hit) return { status: 'notfound' };
      if (hit.lat == null || hit.lng == null) {
        return { status: 'error', message: 'この記録には、受信時の位置がありません' };
      }

      var place = this.geoCached_(hit.store) || this.resolvePlace(hit.store);
      if (!place || place.lat == null) {
        // 見つからない店は「不明」と覚えて、画面を開くたびにやり直さない
        hit.geoFail = true;
        this.writeJson(this.HISTORY_FILE, history);
        CacheService.getScriptCache().remove('data');
        this.setSheetGeo_(hit.id || this.stemOfImage(hit.image), { storeLat: '', storeLng: '', pickupKm: '不明' });
        return { status: 'error', message: '店の場所が見つかりませんでした', unresolved: true };
      }

      this.applyGeo_(hit, place);
      this.writeJson(this.HISTORY_FILE, history);
      CacheService.getScriptCache().remove('data');

      var sheet = this.setSheetGeo_(hit.id || this.stemOfImage(hit.image), hit);
      return { status: 'ok', pickupKm: hit.pickupKm, sheet: sheet };
    } finally {
      if (got) {
        try { lock.releaseLock(); } catch (releaseErr) { /* 無視 */ }
      }
    }
  },

  /** ?geo=1：未計算の店までの直線距離を、まとめて埋める（1回40店まで。残りがあればもう一度開く） */
  geoSummary_: function () {
    var lock = LockService.getScriptLock();
    var got = false;
    try {
      lock.waitLock(20000);
      got = true;
    } catch (lockErr) {
      // 続行
    }
    try {
      var r = this.fillGeo_(40);
      return 'OK: ' + r.filled + '件の距離を計算しました'
        + (r.unresolved ? '\n店が見つからず「不明」にしたもの: ' + r.unresolved + '件' : '')
        + (r.remaining ? '\nまだ残り: ' + r.remaining + '件（もう一度開いてください）' : '')
        + (r.history ? '\n画面の履歴に反映: ' + r.history + '件' : '');
    } catch (err) {
      return 'NG: ' + err;
    } finally {
      if (got) {
        try { lock.releaseLock(); } catch (releaseErr) { /* 無視 */ }
      }
    }
  },

  /* ---------- スプレッドシート（全件のマスター） ---------- */

  /**
   * 追加配達の記録が「どの記録に足されたか」を返す。履歴は新しい順。
   * 直前の「追加ではない」記録が90分以内ならそのid、そうでなければ ''。
   */
  findHeadId_: function (history, nowMs) {
    for (var i = 0; i < history.length; i++) {
      var h = history[i];
      if (h.additional) continue;
      var t = this.parseStampSec_(h.reqAt || (h.ts + ':00'));
      if (t && nowMs - t.getTime() <= 90 * 60000) {
        return h.id || this.stemOfImage(h.image) || '';
      }
      return '';
    }
    return '';
  },

  stemOfImage: function (name) {
    return String(name || '').replace(/_(ok|fail)\.jpg$/, '');
  },

  /** 画像ファイル名（秒まで入る）から行のidを作る。画像が無ければ現在時刻から作る */
  makeId: function (img) {
    return this.stemOfImage(img && img.name) || this.stamp('yyyyMMdd_HHmmss');
  },

  /**
   * シートを返す。create=true のときだけ、無ければ新規作成する（作成は ?setup=1 のときだけ）。
   * 未設定なら null。
   */
  getSheet_: function (create) {
    var props = PropertiesService.getScriptProperties();
    var id = props.getProperty(this.SHEET_PROP);
    if (id) {
      return SpreadsheetApp.openById(id).getSheetByName(this.SHEET_NAME);
    }
    if (!create) return null;

    var ss = SpreadsheetApp.create('UberLog');
    ss.setSpreadsheetTimeZone('Asia/Tokyo');
    var sh = ss.getSheets()[0];
    sh.setName(this.SHEET_NAME);
    sh.getRange(1, 1, 1, this.SHEET_HEADERS.length)
      .setValues([this.SHEET_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('B:B').setNumberFormat('yyyy-mm-dd hh:mm:ss');
    sh.getRange('K:K').setNumberFormat('yyyy-mm-dd hh:mm:ss');
    sh.getRange('T:T').setNumberFormat('yyyy-mm-dd hh:mm:ss');
    props.setProperty(this.SHEET_PROP, ss.getId());
    try {
      DriveApp.getFileById(ss.getId()).moveTo(this.getFolder());
    } catch (err) {
      // 移動に失敗してもシート自体は使える
    }
    return sh;
  },

  /** 1行分のA〜K列（id〜完了時刻） */
  entryRow_: function (e) {
    return [
      e.id || '',
      e.reqAt || '',
      e.store || '',
      e.address || '',
      e.price != null ? e.price : '',
      e.minutes != null ? e.minutes : '',
      e.km != null ? e.km : '',
      e.multiplier || 1,
      e.additional ? '追加' : '',
      e.hourlyRate != null ? e.hourlyRate : '',
      e.doneAt || ''
    ];
  },

  /**
   * L列（実所要＝完了−受信）とM列（無音＝この受信−前の完了）の数式。
   * M列がマイナスなら、前の配達が終わる前に次を受けた（重なり）という意味。
   */
  rowFormulas_: function (r) {
    return [
      // [0] L 実所要(分)：Uberの実績(R)があればそれ。なければ完了ボタンの時刻(K)から
      '=IF(R' + r + '<>"",R' + r + ',IF(OR(B' + r + '="",K' + r + '=""),"",ROUND((K' + r + '-B' + r + ')*1440,1)))',
      // [1] M 無音(分)：前の行の完了(T)から、この受信までの分。マイナスなら重なっている
      r > 2 ? '=IF(OR(T' + (r - 1) + '="",B' + r + '=""),"",ROUND((B' + r + '-T' + (r - 1) + ')*1440,1))' : '',
      // [2] T 完了：ボタンの時刻(K)があればそれ。なければ 受信＋実績分(R) で推定
      '=IF(K' + r + '<>"",K' + r + ',IF(OR(R' + r + '="",B' + r + '=""),"",B' + r + '+R' + r + '/1440))'
    ];
  },

  appendSheet: function (e) {
    try {
      var sh = this.getSheet_(false);
      if (!sh) return false;
      var r = sh.getLastRow() + 1;
      sh.getRange(r, 1, 1, 11).setValues([this.entryRow_(e)]);
      var f = this.rowFormulas_(r);
      sh.getRange(r, 12, 1, 2).setFormulas([[f[0], f[1]]]);
      sh.getRange(r, 14, 1, 4).setValues([['', '', '', e.image || '']]);
      sh.getRange(r, 20).setFormula(f[2]);
      sh.getRange(r, 21).setValue(e.headId || '');
      sh.getRange(r, 22, 1, 3).setValues([[e.kind || '', e.itemTypes != null ? e.itemTypes : '', e.itemCount != null ? e.itemCount : '']]);
      sh.getRange(r, 25, 1, 5).setValues([[
        e.lat != null ? e.lat : '', e.lng != null ? e.lng : '',
        e.storeLat != null ? e.storeLat : '', e.storeLng != null ? e.storeLng : '',
        e.pickupKm != null ? e.pickupKm : ''
      ]]);
      return true;
    } catch (err) {
      return false;
    }
  },

  setSheetDone_: function (key, doneAt) {
    try {
      var sh = this.getSheet_(false);
      if (!sh) return 'none';
      var last = sh.getLastRow();
      if (last < 2 || !key) return 'notfound';
      var f = sh.getRange(1, 1, last, 1).createTextFinder(key).matchEntireCell(true).findNext();
      if (!f) return 'notfound';
      sh.getRange(f.getRow(), 11).setValue(doneAt);
      return 'ok';
    } catch (err) {
      return 'error';
    }
  },

  /**
   * シートの該当行を削除する。
   * 削除した行を参照していた次の行の「無音」数式が #REF! になるので、張り直す。
   */
  deleteSheetRow_: function (key) {
    try {
      var sh = this.getSheet_(false);
      if (!sh) return 'none';
      var last = sh.getLastRow();
      if (last < 2 || !key) return 'notfound';
      var f = sh.getRange(1, 1, last, 1).createTextFinder(key).matchEntireCell(true).findNext();
      if (!f) return 'notfound';

      var row = f.getRow();
      if (row < 2) return 'notfound';
      sh.deleteRow(row);

      if (row <= sh.getLastRow()) {
        var cell = sh.getRange(row, 13);
        if (row > 2) cell.setFormula(this.rowFormulas_(row)[1]);
        else cell.clearContent();
      }
      return 'ok';
    } catch (err) {
      return 'error';
    }
  },

  /**
   * log.txt のOCRログを今のlogic.jsで読み直し、重複（同じ店・住所・金額で30分以内）を除いた行にする。
   * 失敗(FAIL)と、店名か住所が読めなかったものは除く。
   */
  parseLogRows_: function () {
    var self = this;
    var mod = eval(this.loadSrc('logic', this.SRC_LOGIC));
    var raw = this.getFile(this.LOG_FILE).getBlob().getDataAsString();
    var blocks = raw.split(/^----------$/m);
    var rows = [];
    var usedIds = {};

    blocks.forEach(function (b) {
      var lines = b.split('\n');
      var head = null;
      var start = -1;
      for (var i = 0; i < lines.length; i++) {
        var hm = lines[i].match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}) \[(OK|FAIL)\] image: (.*)$/);
        if (hm) head = hm;
        if (lines[i] === '--- OCR行 ---') { start = i; break; }
      }
      if (!head || head[2] !== 'OK' || start < 0) return;

      var ocr = [];
      for (var j = start + 1; j < lines.length; j++) {
        var m = lines[j].match(/^(\d+): (.*)$/);
        if (m) ocr.push(m[2]);
        else if (/^store:/.test(lines[j])) break;
      }

      var p = mod.parse(ocr.join('\n'));
      if (!p.store || !p.address) return;

      var ts = head[1];
      var image = head[3] === '(なし)' ? '' : head[3];
      var t = self.parseStamp(ts);
      var tms = t ? t.getTime() : 0;

      var dup = rows.slice(-5).some(function (u) {
        return u.store === p.store && u.address === p.address && u.price === p.price
          && Math.abs(tms - u._t) <= 30 * 60000;
      });
      if (dup) return;

      var id = image
        ? self.stemOfImage(image)
        : ts.slice(0, 10).replace(/-/g, '') + '_' + ts.slice(11, 13) + ts.slice(14, 16) + '00';
      while (usedIds[id]) id += 'x';
      usedIds[id] = true;

      var headId = '';
      if (p.isAdditional) {
        for (var q = rows.length - 1; q >= 0; q--) {
          if (rows[q].additional) continue;
          if (tms - rows[q]._t >= 0 && tms - rows[q]._t <= 90 * 60000) headId = rows[q].id;
          break;
        }
      }

      rows.push({
        _t: tms,
        headId: headId,
        kind: p.kind || '',
        itemTypes: p.itemTypes != null ? p.itemTypes : null,
        itemCount: p.itemCount != null ? p.itemCount : null,
        id: id,
        reqAt: ts + ':00',
        store: p.store,
        address: p.address,
        price: p.price,
        minutes: p.minutes,
        km: p.km,
        multiplier: p.multiplier,
        additional: p.isAdditional,
        hourlyRate: p.hourlyRate,
        doneAt: '',
        image: image
      });
    });
    return rows;
  },

  /**
   * ?migrate=1 で呼ぶ。既存シートに、実績分・実績km・完了(確定/推定)の列を足し、
   * 実所要・無音の数式を新しい式に張り替える。何度呼んでも同じ結果になる。
   */
  migrateSheet: function () {
    try {
      var sh = this.getSheet_(false);
      if (!sh) return 'シートが未設定です（先に ?setup=1 を開いてください）';
      var last = sh.getLastRow();
      sh.getRange(1, 1, 1, this.SHEET_HEADERS.length)
        .setValues([this.SHEET_HEADERS]).setFontWeight('bold');
      sh.getRange('T:T').setNumberFormat('yyyy-mm-dd hh:mm:ss');
      if (last >= 2) {
        var n = last - 1;
        var lm = [];
        var t = [];
        for (var i = 0; i < n; i++) {
          var f = this.rowFormulas_(i + 2);
          lm.push([f[0], f[1]]);
          t.push([f[2]]);
        }
        sh.getRange(2, 12, n, 2).setFormulas(lm);
        sh.getRange(2, 20, n, 1).setFormulas(t);

        // 追加配達の行に「どの記録に足されたか」を入れる（A:id, B:受信時刻, I:追加配達）
        var vals = sh.getRange(2, 1, n, 9).getValues();
        var heads = [];
        var lastHead = null;
        for (var j = 0; j < n; j++) {
          var id = String(vals[j][0]);
          var b = vals[j][1];
          var bt = (b instanceof Date) ? b.getTime() : NaN;
          if (isNaN(bt)) {
            var pd = this.parseStampSec_(String(b));
            bt = pd ? pd.getTime() : NaN;
          }
          if (String(vals[j][8]) === '追加') {
            var ok = lastHead && bt >= lastHead.t && bt - lastHead.t <= 90 * 60000;
            heads.push([ok ? lastHead.id : '']);
          } else {
            heads.push(['']);
            lastHead = { id: id, t: bt };
          }
        }
        sh.getRange(2, 21, n, 1).setValues(heads);
      }
      return 'OK: ' + Math.max(last - 1, 0) + '行の数式を更新しました';
    } catch (err) {
      return 'NG: ' + err;
    }
  },

  /** idで行を探して、指定の列（1始まり）に値を入れる。結果は 'ok' / 'none' / 'notfound' / 'error' */
  /**
   * ?reclass=1 で呼ぶ。log.txt のOCRログを読み直して、過去の記録に
   * 種別（買い物代行）・品目数・点数を付ける。履歴（直近20件）にも付ける。
   * 手でチェックを入れた「買い物代行」は消さない。何度呼んでも同じ結果になる。
   */
  reclassSheet: function () {
    try {
      var rows = this.parseLogRows_();
      var byId = {};
      rows.forEach(function (r) { byId[r.id] = r; });

      var msg = [];

      var sh = this.getSheet_(false);
      if (sh && sh.getLastRow() >= 2) {
        var n = sh.getLastRow() - 1;
        var ids = sh.getRange(2, 1, n, 1).getValues();
        var cur = sh.getRange(2, 22, n, 3).getValues();
        var changed = 0;
        for (var i = 0; i < n; i++) {
          var r = byId[String(ids[i][0])];
          if (!r) continue;
          if (r.kind === '買い物代行' && cur[i][0] !== '買い物代行') {
            cur[i][0] = '買い物代行';
            changed++;
          }
          if (r.itemTypes != null) {
            cur[i][1] = r.itemTypes;
            cur[i][2] = r.itemCount;
          }
        }
        sh.getRange(2, 22, n, 3).setValues(cur);
        msg.push('シート: ' + changed + '件を買い物代行に分類しました');
      } else {
        msg.push('シート: 未設定のためスキップ');
      }

      var history = this.readJson(this.HISTORY_FILE, []);
      var hc = 0;
      for (var j = 0; j < history.length; j++) {
        var h = history[j];
        var hr = byId[h.id || this.stemOfImage(h.image)];
        if (!hr) continue;
        if (hr.kind === '買い物代行' && h.kind !== '買い物代行') { h.kind = '買い物代行'; hc++; }
        if (hr.itemTypes != null) { h.itemTypes = hr.itemTypes; h.itemCount = hr.itemCount; }
      }
      this.writeJson(this.HISTORY_FILE, history);
      CacheService.getScriptCache().remove('data');
      msg.push('履歴: ' + hc + '件');

      return 'OK\n' + msg.join('\n');
    } catch (err) {
      return 'NG: ' + err;
    }
  },

  setSheetCell_: function (key, col, value) {
    try {
      var sh = this.getSheet_(false);
      if (!sh) return 'none';
      var last = sh.getLastRow();
      if (last < 2 || !key) return 'notfound';
      var f = sh.getRange(1, 1, last, 1).createTextFinder(key).matchEntireCell(true).findNext();
      if (!f) return 'notfound';
      sh.getRange(f.getRow(), col).setValue(value);
      return 'ok';
    } catch (err) {
      return 'error';
    }
  },

  setSheetActual_: function (key, actualMin, actualKm) {
    try {
      var sh = this.getSheet_(false);
      if (!sh) return 'none';
      var last = sh.getLastRow();
      if (last < 2 || !key) return 'notfound';
      var f = sh.getRange(1, 1, last, 1).createTextFinder(key).matchEntireCell(true).findNext();
      if (!f) return 'notfound';
      sh.getRange(f.getRow(), 18, 1, 2).setValues([[actualMin, actualKm === null ? '' : actualKm]]);
      return 'ok';
    } catch (err) {
      return 'error';
    }
  },

  /**
   * Uberの売り上げ状況を見て、実際にかかった時間（分・秒）と距離を手で入れる。
   * 履歴のactualMin/actualKmと、シートの「実績分」「実績km」列に入る。
   */
  /**
   * 案件の種別を付ける。いまは「買い物代行」（店内で品物を選んで購入するタイプ）だけ。
   * 空文字で解除。履歴のkindと、シートの「種別」列（V列）に入る。
   */
  api_setKind: function (id, kind) {
    if (!id) return { status: 'error', message: 'idがありません' };
    var k = (kind === '買い物代行') ? '買い物代行' : '';

    var lock = LockService.getScriptLock();
    var got = false;
    try {
      lock.waitLock(10000);
      got = true;
    } catch (lockErr) {
      // 続行
    }

    try {
      var history = this.readJson(this.HISTORY_FILE, []);
      var hit = null;
      for (var i = 0; i < history.length; i++) {
        if (history[i].id === id || history[i].imageId === id) { hit = history[i]; break; }
      }
      var key = hit ? (hit.id || this.stemOfImage(hit.image)) : id;
      if (hit) {
        hit.kind = k;
        this.writeJson(this.HISTORY_FILE, history);
        CacheService.getScriptCache().remove('data');
      }
      var sheet = this.setSheetCell_(key, 22, k);
      return { status: (hit || sheet === 'ok') ? 'ok' : 'notfound', kind: k, sheet: sheet };
    } finally {
      if (got) {
        try { lock.releaseLock(); } catch (releaseErr) { /* 無視 */ }
      }
    }
  },


  /**
   * 配達ハブ（hub.html）案件リスト用（2026-12-27 段階1）。
   * 履歴（直近20件）から新しい順に、店舗→ドロップ簡易表記・価格・提示分・
   * 戻り目安（logic.js）・ステータスを返す。番地以降の住所は返さない。
   * ステータスは decision から変換: 受けた=accepted / 蹴った・レーダー負け=declined /
   * 済み=completed / キャンセル=cancelled / テスト=test / 空=unset。
   */
  api_cases: function (limit) {
    var n = parseInt(limit, 10);
    if (!isFinite(n) || n < 1) n = 20;
    if (n > 50) n = 50;
    var history = this.readJson(this.HISTORY_FILE, []);
    var mod = null;
    try { mod = eval(this.loadSrc('logic', this.SRC_LOGIC)); } catch (logicErr) {}
    var self = this;
    var statusOf = function (h) {
      switch (h.decision || '') {
        case '受けた': return 'accepted';
        case '蹴った': case 'レーダー負け': return 'declined';
        case '済み': return 'completed';
        case 'キャンセル': return 'cancelled';
        case 'テスト': return 'test';
        default: return h.doneAt ? 'completed' : 'unset';
      }
    };
    var cases = history.slice(0, n).map(function (h) {
      var address = String(h.address || '').replace(/\s+/g, '')
        .replace(/[０-９]/g, function (c) { return '0123456789'['０１２３４５６７８９'.indexOf(c)]; });
      var city = '', town = '', chome = '';
      var m = address.match(/^(.+?[市区町村])([^0-9]+?)([0-9]+)丁目/);
      if (m) { city = m[1]; town = m[2]; chome = m[3]; }
      else {
        m = address.match(/^(.+?[市区町村])([^0-9]+?)(?:[0-9]|$)/);
        if (m) { city = m[1]; town = m[2]; }
      }
      var drop = null, eff = null, storeSimple = h.store || '';
      if (mod) {
        try { drop = mod._simpleDrop(h.address || ''); } catch (dropErr) {}
        try { storeSimple = mod._simpleStoreName(h.store || ''); } catch (storeErr) {}
        try {
          eff = mod._effectiveHourly(
            { store: h.store || '', price: h.price, minutes: h.minutes,
              isAdditional: !!h.additional, multiplier: h.multiplier || 1 }, drop, false);
        } catch (effErr) {}
      }
      var atDate = self.parseStampSec_(h.reqAt || '') || self.parseStamp(h.ts || '');
      return {
        id: h.id || h.imageId || '',
        at: atDate ? atDate.getTime() : null,
        ts: h.ts || '',
        store: storeSimple,
        storeFull: h.store || '',
        slat: h.storeLat != null ? h.storeLat : null,
        slng: h.storeLng != null ? h.storeLng : null,
        city: city, town: town, chome: chome,
        dropLabel: drop ? drop.label : (city + town + chome),
        returnMin: drop ? drop.returnMin : null,
        price: h.price != null ? h.price : null,
        offeredMin: h.minutes != null ? h.minutes : null,
        km: h.km != null ? h.km : null,
        additional: !!h.additional,
        multiplier: h.multiplier || 1,
        effHourly: eff,
        decision: h.decision || '',
        status: statusOf(h)
      };
    });
    return { status: 'ok', cases: cases, serverTime: new Date().toISOString() };
  },

/* ============================================================
 * 戻り計測（2027-01-01）
 * app.js のオブジェクト内（api_cases の後など）に貼り込む断片。
 * 既存の this.readJson / this.writeJson / this.getSheet_ /
 * this.HISTORY_FILE / this.SHEET_PROP を使う。
 *
 * 方式:
 *  - api_returnStart(caseId, startAtMs): 「戻り計測を開始しますか？」に
 *    はい、または手動開始ボタンで呼ぶ。開始時刻は押した時刻
 *    （startAtMs、妥当な範囲内のみ採用。無ければサーバー時刻）。
 *    ドロップは町丁目までだけ保存（番地なし）。
 *  - api_returnArrive(lat,lng): 1km圏到達で呼ぶ（ハブの
 *    watchPosition / Shortcut到着オートメーション共通）。
 *    圏外なら何もしない。計測中に次案件を受諾していたら
 *    破棄（綺麗なサンプルだけ残す）。
 *    確定は冪等: ロックで直列化し、計測ID（caseId+開始時刻）
 *    で重複判定するので、複数経路から同時に来ても1行だけ書く。
 *  - api_returnStats(): 町丁目別の実測中央値・件数・表との差。
 * 保存先: Drive return-measure.json ＋ UberLogブック内
 *         シート「戻り実測」（無ければ作る）。
 * ============================================================ */

  RETURN_MEASURE_FILE: 'return-measure.json',
  STATION_LAT: 35.6980,
  STATION_LNG: 139.4135,
  RETURN_RADIUS_M: 1000,
  RETURN_MAX_MIN: 90,

  /* 計測ID: 同一計測の確定が複数経路から来ても1回だけ書くための鍵。
     旧pending（measureIdなし）は caseId+開始時刻 で代用する。 */
  returnMeasureId_: function (p) {
    if (!p) return '';
    return p.measureId || ((p.caseId || '') + '|' + (p.startAt || ''));
  },

  /* 戻り計測の読み書きを直列化する。確定が同時多発しても、
     先に確定した側がpendingを消してから次が読むので重複しない。
     ロックが取れなくても処理は続ける（重複判定側でも防ぐ）。 */
  withReturnLock_: function (fn) {
    var lock = LockService.getScriptLock();
    var got = false;
    try { lock.waitLock(30000); got = true; } catch (e) {}
    try {
      return fn.call(this);
    } finally {
      if (got) { try { lock.releaseLock(); } catch (e2) {} }
    }
  },

  returnDistM_: function (lat, lng) {
    var R = 6371000, rad = Math.PI / 180;
    var dLat = (lat - this.STATION_LAT) * rad;
    var dLng = (lng - this.STATION_LNG) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.STATION_LAT * rad) * Math.cos(lat * rad) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(a));
  },

  /* 住所から市・町・丁目だけ抜く（番地は保存しない） */
  returnTownOf_: function (address) {
    var s = String(address || '').replace(/\s+/g, '')
      .replace(/[０-９]/g, function (c) {
        return '0123456789'['０１２３４５６７８９'.indexOf(c)];
      });
    var m = s.match(/^(.+?[市区町村])([^0-9]+?)([0-9]+)丁目/);
    if (m) return { city: m[1], town: m[2], chome: m[3] };
    m = s.match(/^(.+?[市区町村])([^0-9]+?)(?:[0-9]|$)/);
    if (m) return { city: m[1], town: m[2], chome: '' };
    return { city: '', town: '', chome: '' };
  },

  api_returnStart: function (caseId, startAtMs) {
    var history = this.readJson(this.HISTORY_FILE, []);
    var hit = null;
    for (var i = 0; i < history.length; i++) {
      if (history[i].id === caseId || history[i].imageId === caseId) { hit = history[i]; break; }
    }
    if (!hit) {
      /* idが取れなければ直近の受諾案件 */
      for (var j = 0; j < history.length; j++) {
        if (history[j].decision === '受けた') { hit = history[j]; break; }
      }
    }
    if (!hit) return { status: 'notfound' };
    var t = this.returnTownOf_(hit.address || '');
    var mod = null, drop = null;
    try { mod = eval(this.loadSrc('logic', this.SRC_LOGIC)); } catch (e) {}
    if (mod) { try { drop = mod._simpleDrop(hit.address || ''); } catch (e2) {} }
    var now = new Date();
    /* 押した時刻（手動開始・はい共通）。時計ずれ・不正値対策に
       サーバー時刻の5分前〜1分後だけ採用し、それ以外はサーバー時刻。 */
    var tapMs = Number(startAtMs);
    if (isFinite(tapMs) && tapMs >= now.getTime() - 5 * 60000 &&
        tapMs <= now.getTime() + 60000) {
      now = new Date(tapMs);
    }
    var pending = {
      caseId: hit.id || hit.imageId || '',
      city: t.city, town: t.town, chome: t.chome,
      dropLabel: drop ? drop.label : (t.city + t.town + t.chome),
      returnMinEst: drop ? drop.returnMin : null,
      offeredMin: hit.minutes != null ? hit.minutes : null,
      startAt: now.toISOString()
    };
    pending.measureId = this.returnMeasureId_(pending);
    return this.withReturnLock_(function () {
      var data = this.readJson(this.RETURN_MEASURE_FILE, { pending: null, samples: [] });
      /* 同じ案件は1回だけ測る。確定済みなら再開始しない
         （確定直後に開始が遅れて届いても二重計測にならない）。 */
      if (pending.caseId) {
        var done = (data.samples || []).filter(function (s) {
          return s.caseId === pending.caseId;
        })[0];
        if (done) return { status: 'duplicate', sample: done };
      }
      /* 二重タップ等で同じ案件の開始が重なったら、最初の開始時刻を保つ */
      if (data.pending && pending.caseId &&
          data.pending.caseId === pending.caseId) {
        var ageMin = (Date.now() - new Date(data.pending.startAt).getTime()) / 60000;
        if (ageMin >= 0 && ageMin <= this.RETURN_MAX_MIN) {
          return { status: 'ok', pending: data.pending, duplicate: true };
        }
      }
      data.pending = pending; /* 同時に1件だけ。新しい開始で上書き */
      this.writeJson(this.RETURN_MEASURE_FILE, data);
      return { status: 'ok', pending: pending };
    });
  },

  api_returnCancel: function () {
    return this.withReturnLock_(function () {
      var data = this.readJson(this.RETURN_MEASURE_FILE, { pending: null, samples: [] });
      data.pending = null;
      this.writeJson(this.RETURN_MEASURE_FILE, data);
      return { status: 'ok' };
    });
  },

  api_returnArrive: function (lat, lng) {
    /* 確定全体をロックで直列化する。ハブwatchPositionと到着
       オートメーションが同時に来ても、先の1件だけが書き、
       後続はpendingなし（または確定済み判定）で無反応になる。 */
    return this.withReturnLock_(function () {
    var data = this.readJson(this.RETURN_MEASURE_FILE, { pending: null, samples: [] });
    if (!data.pending) return { status: 'none' };
    var measureId = this.returnMeasureId_(data.pending);
    /* 確定済み判定: samples内の計測ID／同一案件、または直近の
       確定フラグ（Drive読みが古い場合の保険）に当たれば書かない。 */
    var already = (data.samples || []).filter(function (s) {
      return this.returnMeasureId_(s) === measureId ||
        (data.pending.caseId && s.caseId === data.pending.caseId);
    }.bind(this))[0];
    if (!already) {
      try {
        if (CacheService.getScriptCache().get('returnDone:' + measureId)) {
          already = { measureId: measureId, caseId: data.pending.caseId };
        }
      } catch (e0) {}
    }
    if (already) {
      data.pending = null;
      this.writeJson(this.RETURN_MEASURE_FILE, data);
      return { status: 'duplicate', sample: already };
    }
    var la = Number(lat), ln = Number(lng);
    if (isFinite(la) && isFinite(ln)) {
      var dist = this.returnDistM_(la, ln);
      if (dist > this.RETURN_RADIUS_M) {
        return { status: 'outside', distM: Math.round(dist) };
      }
    }
    var start = new Date(data.pending.startAt).getTime();
    var now = Date.now();
    var minutes = (now - start) / 60000;
    if (!(minutes > 0) || minutes > this.RETURN_MAX_MIN) {
      data.pending = null;
      this.writeJson(this.RETURN_MEASURE_FILE, data);
      return { status: 'expired', minutes: Math.round(minutes * 10) / 10 };
    }
    /* 計測中に次案件を受諾していたら破棄（寄り道・数珠り混入防止） */
    var history = this.readJson(this.HISTORY_FILE, []);
    for (var i = 0; i < history.length; i++) {
      var h = history[i];
      if ((h.id || h.imageId) === data.pending.caseId) continue;
      if (h.decision === '受けた' && h.decisionAt &&
          new Date(h.decisionAt).getTime() > start) {
        data.pending = null;
        this.writeJson(this.RETURN_MEASURE_FILE, data);
        return { status: 'discarded', reason: 'next-accepted' };
      }
    }
    var sample = {
      measureId: measureId,
      caseId: data.pending.caseId,
      city: data.pending.city, town: data.pending.town, chome: data.pending.chome,
      dropLabel: data.pending.dropLabel,
      returnMinEst: data.pending.returnMinEst,
      offeredMin: data.pending.offeredMin,
      startAt: data.pending.startAt,
      arriveAt: new Date(now).toISOString(),
      minutes: Math.round(minutes * 10) / 10
    };
    data.samples.push(sample);
    data.pending = null;
    this.writeJson(this.RETURN_MEASURE_FILE, data);
    try {
      CacheService.getScriptCache().put('returnDone:' + measureId, '1', 21600);
    } catch (e3) {}
    try { this.appendReturnSheet_(sample); } catch (e) {}
    return { status: 'ok', sample: sample };
    });
  },

  appendReturnSheet_: function (s) {
    var props = PropertiesService.getScriptProperties();
    var id = props.getProperty(this.SHEET_PROP);
    if (!id) return;
    var ss = SpreadsheetApp.openById(id);
    var sh = ss.getSheetByName('戻り実測');
    if (!sh) {
      sh = ss.insertSheet('戻り実測');
      sh.getRange(1, 1, 1, 8).setValues([[
        '開始', '到達', '市', '町', '丁目', '実測分', '戻り目安', '提示分'
      ]]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
    sh.appendRow([s.startAt, s.arriveAt, s.city, s.town, s.chome,
      s.minutes, s.returnMinEst, s.offeredMin]);
  },

  api_returnStats: function () {
    var data = this.readJson(this.RETURN_MEASURE_FILE, { pending: null, samples: [] });
    /* 過去の重複行が残っていても集計では1件に数える */
    var seen = {}, samples = [];
    (data.samples || []).forEach(function (s) {
      var key = this.returnMeasureId_(s);
      if (key && seen[key]) return;
      if (key) seen[key] = true;
      samples.push(s);
    }.bind(this));
    var groups = {};
    samples.forEach(function (s) {
      var key = s.city + s.town + (s.chome ? s.chome + '丁目' : '');
      if (!groups[key]) groups[key] = { key: key, mins: [], ests: [] };
      groups[key].mins.push(s.minutes);
      if (s.returnMinEst != null) groups[key].ests.push(s.returnMinEst);
    });
    var median = function (a) {
      if (!a.length) return null;
      var b = a.slice().sort(function (x, y) { return x - y; });
      var m = Math.floor(b.length / 2);
      return b.length % 2 ? b[m] : Math.round((b[m - 1] + b[m]) / 2 * 10) / 10;
    };
    var rows = Object.keys(groups).map(function (k) {
      var g = groups[k];
      var med = median(g.mins), est = median(g.ests);
      return {
        town: k, n: g.mins.length, medianMin: med, estMin: est,
        diff: (med != null && est != null) ? Math.round((med - est) * 10) / 10 : null
      };
    }).sort(function (a, b) { return b.n - a.n; });
    return {
      status: 'ok',
      total: samples.length,
      pending: data.pending || null,
      rows: rows
    };
  },
  /**
   * 受諾/見送りラベルを付ける（2026-12-19）。
   * キャプチャ30秒後のダイアログ回答を履歴の decision に保存する。
   * 2026-12-27 ハブ案件リスト用に 済み/キャンセル/テスト を追加。
   * 「未設定」は空文字として保存する（既存の集計を汚さない）。
   * 履歴に無い古いidはシートだけ更新し、見つからなければ notfound
   * （ショートカットの直近記録フォールバックは従来通り働く）。
   */
  api_setDecision: function (id, decision) {
    if (!id) return { status: 'error', message: 'idがありません' };
    var allowed = ['受けた', '蹴った', 'レーダー負け', '済み', 'キャンセル', 'テスト'];
    var d = allowed.indexOf(decision) >= 0 ? decision : '';
    var lock = LockService.getScriptLock();
    var got = false;
    try { lock.waitLock(10000); got = true; } catch (lockErr) {}
    try {
      var history = this.readJson(this.HISTORY_FILE, []);
      var hit = null;
      for (var i = 0; i < history.length; i++) {
        if (history[i].id === id || history[i].imageId === id) { hit = history[i]; break; }
      }
      if (hit) {
        hit.decision = d;
        hit.decisionAt = new Date().toISOString();
        this.writeJson(this.HISTORY_FILE, history);
      }
      // 履歴は直近20件のみなので、シート30列目「受諾判定」にも書いて残す
      var sheet = 'none';
      try {
        var sh = this.getSheet_(false);
        if (sh) {
          if (sh.getMaxColumns() < 30) sh.insertColumnsAfter(sh.getMaxColumns(), 30 - sh.getMaxColumns());
          if (!sh.getRange(1, 30).getValue()) sh.getRange(1, 30).setValue('受諾判定');
        }
        sheet = this.setSheetCell_((hit && hit.id) || id, 30, d);
      } catch (sheetErr) {}
      if (!hit && sheet !== 'ok') return { status: 'notfound' };
      CacheService.getScriptCache().remove('data');
      return { status: 'ok', decision: d, sheet: sheet };
    } finally {
      if (got) { try { lock.releaseLock(); } catch (releaseErr) {} }
    }
  },


  /* ---------- クエスト取り込み・進捗（2026-12-27） ----------
     保存先は Drive の quests.json。進捗は履歴（直近20件）の受諾/済みから
     推定する（確定は本人の件数・リザルト）。baseCount は窓開始前や
     履歴外の既達成件数を手入力で補うためのオフセット。 */
  parseQuestText_: function (text) {
    var t = String(text || '').replace(/[０-９]/g, function (c) { return '0123456789'['０１２３４５６７８９'.indexOf(c)]; })
      .replace(/￥/g, '¥').replace(/＋/g, '+')
      .replace(/(\d)[,，](\d)/g, '$1$2').replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2');
    // 開始前画面（2026-12-28 ピーク9-3）: 進捗分子が無く「9回の乗車 ¥1,560」
    // 形式のみ。進捗は0で確定する。
    var notStarted = /開始されていません|開始前|まだ開始/.test(t);
    // 明示形「9回の乗車 ¥1,560」「3回の乗車 +¥680」（¥が￥/円/欠落でも可）。
    // 開始前・進捗分子なし画面はこの形しか無いので最優先。金額が直後に
    // 隣接する形だけ拾い、「後4回の配達を完了すると¥860」は段にしない。
    // 残り表示の除去より先に抽出する（除去で段の金額を消さないため）。
    var tiersE = [], seenE = {}, mE;
    var reE = /(\d{1,3})\s*回\s*の\s*(?:乗車|配達)\s*\+?\s*(?:¥|Y)?\s*(\d{2,6})\s*円?/g;
    while ((mE = reE.exec(t))) {
      var ce = +mE[1], ae = +mE[2];
      if (ce > 0 && ce <= 200 && ae >= 50 && !seenE[ce + ':' + ae]) { seenE[ce + ':' + ae] = 1; tiersE.push({ count: ce, amount: ae }); }
    }
    // 「あと4回で¥860」のような残り表示は段ではない。先に抜いて進捗推定に回し、
    // 段抽出の対象から外す（2026-12-27 跨ぎ4-30-10誤読の修正）。
    var remaining = null;
    t = t.replace(/(?:あと|残り|後)\s*(\d{1,3})\s*(?:回|件)[^¥\d]{0,16}¥\s*(\d{2,6})/g,
      function (s, c, a) { remaining = { count: +c, amount: +a }; return ' '; });
    t = t.replace(/¥\s*(\d{2,6})[^¥\d]{0,16}(?:あと|残り|後)\s*(\d{1,3})\s*(?:回|件)/g,
      function (s, a, c) { remaining = { count: +c, amount: +a }; return ' '; });
    // 金額が離れている「後4回」単独表記も段抽出から外す
    t = t.replace(/(?:あと|残り|後)\s*(\d{1,3})\s*(?:回|件)/g,
      function (s, c) { if (!remaining) remaining = { count: +c, amount: null }; return ' '; });
    // 段: 「3回の配達で¥320」「¥320 ... 3回」等の近接ペアを拾う
    var tiersA = [], tiersB = [], seenA = {}, seenB = {}, m;
    var re1 = /(\d{1,3})\s*回[^¥\d]{0,24}¥\s*(\d{2,6})/g;
    while ((m = re1.exec(t))) {
      var c = +m[1], a = +m[2];
      if (c > 0 && c <= 200 && a >= 50 && !seenA[c + ':' + a]) { seenA[c + ':' + a] = 1; tiersA.push({ count: c, amount: a }); }
    }
    var re2 = /¥\s*(\d{2,6})[^¥\d]{0,24}(\d{1,3})\s*回/g;
    while ((m = re2.exec(t))) {
      var c2 = +m[2], a2 = +m[1];
      if (c2 > 0 && c2 <= 200 && a2 >= 50 && !seenB[c2 + ':' + a2]) { seenB[c2 + ':' + a2] = 1; tiersB.push({ count: c2, amount: a2 }); }
    }
    var sumA = tiersA.reduce(function (x, y) { return x + y.amount; }, 0);
    var sumB = tiersB.reduce(function (x, y) { return x + y.amount; }, 0);
    var tiers = tiersE.length ? tiersE : (sumB > sumA ? tiersB : tiersA);
    if (!tiers.length) return null;
    // 累計件数表記（3,6,9,12回）なら増分に変換
    var cum = tiers.length > 1 && tiers.every(function (x, i) { return i === 0 || x.count > tiers[i - 1].count; })
      && tiers[tiers.length - 1].count <= 130;
    if (cum) {
      var prev = 0;
      tiers = tiers.map(function (x) { var d = x.count - prev; prev = x.count; return { count: d, amount: x.amount }; });
    }
    // 期間: 日付＋時刻範囲 or 時刻範囲のみ（今日）。午前/午後・曜日・スラッシュ日付に対応
    var now = new Date(), start = null, end = null;
    var tw = t.replace(/[（(][日月火水木金土][）)]/g, ' ')
      .replace(/午前\s*(\d{1,2}):(\d{2})/g, function (s, h, mi) { return (+h % 12) + ':' + mi; })
      .replace(/午後\s*(\d{1,2}):(\d{2})/g, function (s, h, mi) { return (+h % 12 + 12) + ':' + mi; });
    var dm = tw.match(/(?:\d{4}[\/年])?(\d{1,2})[\/月](\d{1,2})日?\s*(\d{1,2}):(\d{2})\s*[〜～~\-–—]\s*(?:(?:\d{4}[\/年])?(\d{1,2})[\/月](\d{1,2})日?\s*)?(\d{1,2}):(\d{2})/);
    var y = new Date(now.getTime() + 9 * 3600000).getUTCFullYear();
    if (dm) {
      start = new Date(Date.UTC(y, +dm[1] - 1, +dm[2], +dm[3] - 9, +dm[4]));
      end = new Date(Date.UTC(y, dm[5] ? +dm[5] - 1 : +dm[1] - 1, dm[6] ? +dm[6] : +dm[2], +dm[7] - 9, +dm[8]));
      // 年跨ぎ（12/28開始〜1/1終了など）: 終了日付が開始より前なら終了は翌年。
      // 終了日付が無い時刻のみ範囲は翌日扱い。
      if (end < start) {
        if (dm[5]) end = new Date(Date.UTC(y + 1, +dm[5] - 1, +dm[6], +dm[7] - 9, +dm[8]));
        else end = new Date(end.getTime() + 86400000);
      }
      // 取り込み年とクエスト年がずれる場合（1月に12月開始分を再取り込み等）
      if (end.getTime() < now.getTime() - 86400000 * 180) {
        start.setUTCFullYear(start.getUTCFullYear() + 1);
        end.setUTCFullYear(end.getUTCFullYear() + 1);
      } else if (start.getTime() > now.getTime() + 86400000 * 180) {
        start.setUTCFullYear(start.getUTCFullYear() - 1);
        end.setUTCFullYear(end.getUTCFullYear() - 1);
      }
    } else {
      var tm = tw.match(/(\d{1,2}):(\d{2})\s*[〜～~\-–—]\s*(\d{1,2}):(\d{2})/);
      if (tm) {
        var jst = new Date(now.getTime() + 9 * 3600000);
        start = new Date(Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), jst.getUTCDate(), +tm[1] - 9, +tm[2]));
        end = new Date(Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), jst.getUTCDate(), +tm[3] - 9, +tm[4]));
        if (end < start) end = new Date(end.getTime() + 86400000);
      }
    }
    var totalCount = tiers.reduce(function (a, x) { return a + x.count; }, 0);
    var type = /雨/.test(t) ? 'rain' : (totalCount >= 30 ? 'cross' : 'peak');
    var label = type === 'rain' ? '雨クエスト' : (type === 'cross' ? '跨ぎクエスト' : 'ピーククエスト');
    // 進捗: 「36/40」表記、または残り表示から逆算（残りが付く段を金額で特定）
    var capturedProgress = null;
    // 段ごとの進捗表記（例: 30/30、6/10）の分子合計が累計進捗（36/40）
    var fracs = [], fm, fre = /(\d{1,3})\s*\/\s*(\d{1,3})/g;
    while ((fm = fre.exec(t))) fracs.push({ n: +fm[1], d: +fm[2] });
    var tierCounts = tiers.map(function (x) { return x.count; });
    // 累計分母表記（3/3,6/6,9/9）なら分子の最大値が累計進捗
    var cumDenoms = [], accD = 0;
    tiers.forEach(function (x) { accD += x.count; cumDenoms.push(accD); });
    var cumFracs = fracs.filter(function (f) { return cumDenoms.indexOf(f.d) >= 0 && f.n <= f.d; });
    var fracMatch = fracs.filter(function (f) { return tierCounts.indexOf(f.d) >= 0 && f.n <= f.d; });
    if (cumFracs.length > 1 && cumFracs[cumFracs.length - 1].d === totalCount) {
      capturedProgress = Math.max.apply(null, cumFracs.map(function (f) { return f.n; }));
    } else if (fracMatch.length && fracMatch.length <= tiers.length) {
      capturedProgress = fracMatch.reduce(function (a, f) { return a + f.n; }, 0);
    }
    var pm = t.match(/(\d{1,3})\s*\/\s*(\d{1,3})\s*(?:回|件)?/);
    if (capturedProgress == null && pm && +pm[2] === totalCount && +pm[1] <= totalCount) capturedProgress = +pm[1];
    if (capturedProgress == null && remaining) {
      var acc2 = 0;
      for (var i2 = 0; i2 < tiers.length; i2++) {
        if (tiers[i2].amount === remaining.amount && remaining.count <= tiers[i2].count) {
          capturedProgress = acc2 + tiers[i2].count - remaining.count;
        }
        acc2 += tiers[i2].count;
      }
      if (capturedProgress == null && remaining.amount == null && remaining.count <= totalCount) {
        capturedProgress = totalCount - remaining.count;
      }
    }
    if (notStarted && capturedProgress == null) capturedProgress = 0;
    return { type: type, label: label + ' ' + tiers.map(function (x) { return x.count; }).join('-'),
      start: start ? start.toISOString() : null, end: end ? end.toISOString() : null,
      tiers: tiers, baseCount: 0, capturedProgress: capturedProgress, notStarted: notStarted, source: 'capture' };
  },

  saveQuest_: function (q) {
    var lock = LockService.getScriptLock(), got = false;
    try { lock.waitLock(10000); got = true; } catch (e) {}
    try {
      var data = this.readJson(this.QUESTS_FILE, { quests: [] });
      if (!data.quests) data.quests = [];
      q.id = q.id || ('q' + Date.now());
      q.enteredAt = new Date().toISOString();
      // 取り込みは同種クエストを置き換える（古いピークが残らないように）。
      // 雨は二重クエストがあり得るので同種でも残す。期限切れもここで掃除。
      var nowMs2 = Date.now();
      data.quests = data.quests.filter(function (x) {
        if (x.id === q.id) return false;
        if (x.end && Date.parse(x.end) < nowMs2) return false;
        if (q.type !== 'rain' && x.type === q.type) return false;
        return true;
      });
      data.quests.unshift(q);
      data.quests = data.quests.slice(0, 20);
      this.writeJson(this.QUESTS_FILE, data);
      return q;
    } finally { if (got) { try { lock.releaseLock(); } catch (e2) {} } }
  },

  api_setQuest: function (q) {
    if (!q || !q.tiers || !q.tiers.length) return { status: 'error', message: '段構成がありません' };
    q.tiers = q.tiers.map(function (t) { return { count: Math.max(1, parseInt(t.count, 10) || 1), amount: Math.max(0, parseInt(t.amount, 10) || 0) }; });
    q.type = q.type || 'peak';
    q.label = q.label || q.type;
    q.baseCount = Math.max(0, parseInt(q.baseCount, 10) || 0);
    q.capturedProgress = (q.capturedProgress == null || q.capturedProgress === '')
      ? null : Math.max(0, parseInt(q.capturedProgress, 10) || 0);
    q.source = q.source || 'manual';
    var saved = this.saveQuest_(q);
    return { status: 'ok', quest: saved };
  },

  api_deleteQuest: function (id) {
    var data = this.readJson(this.QUESTS_FILE, { quests: [] });
    data.quests = (data.quests || []).filter(function (x) { return x.id !== id; });
    this.writeJson(this.QUESTS_FILE, data);
    return { status: 'ok' };
  },

  api_questState: function () {
    var data = this.readJson(this.QUESTS_FILE, { quests: [] });
    var history = this.readJson(this.HISTORY_FILE, []);
    var self = this, now = Date.now();
    var quests = (data.quests || []).filter(function (q) {
      // 期限切れは返さない。期間不明のピーク/雨は取り込みから5時間で失効
      // （ピーク窓は最大4.5時間）。跨ぎは期間不明でも残す（手動削除可）。
      if (q.end) return Date.parse(q.end) > now;
      if (q.type !== 'cross' && q.enteredAt) return now - Date.parse(q.enteredAt) < 5 * 3600000;
      return true;
    }).map(function (q) {
      var startMs = q.start ? Date.parse(q.start) : null;
      var endMs = q.end ? Date.parse(q.end) : null;
      var enteredMs = q.enteredAt ? Date.parse(q.enteredAt) : null;
      var inWindow = history.filter(function (h) {
        if (['受けた', '済み'].indexOf(h.decision || '') < 0 && !h.doneAt) return false;
        var d = self.parseStampSec_(h.reqAt || '') || self.parseStamp(h.ts || '');
        if (!d) return false;
        var ms = d.getTime();
        return (startMs == null || ms >= startMs) && (endMs == null || ms <= endMs);
      }).length;
      var progress;
      // 有効条件は受諾時刻（本人確認 2026-12-28）: クエスト開始時刻を
      // 過ぎて受諾したものが有効。開始前の受諾は、開始後に完了しても数えない。
      // reqAt（依頼受信時刻）を受諾時刻の近似として使う。
      if (q.capturedProgress != null && !(q.capturedProgress === 0 && startMs != null
          && (enteredMs == null || enteredMs <= startMs))) {
        // 取り込み時点の累計（画面は完了ベース）＋取り込み後に受諾した分
        var sinceCapture = history.filter(function (h) {
          if (['受けた', '済み'].indexOf(h.decision || '') < 0 && !h.doneAt) return false;
          var d = self.parseStampSec_(h.reqAt || '') || self.parseStamp(h.ts || '');
          if (!d) return false;
          var ms = d.getTime();
          return (enteredMs == null || ms > enteredMs)
            && (startMs == null || ms >= startMs) && (endMs == null || ms <= endMs);
        }).length;
        progress = q.capturedProgress + sinceCapture;
      } else {
        // 開始前取り込み（capturedProgress=0）・手入力: 窓内受諾分がそのまま進捗。
        // 開始時刻になれば自動で有効化される（active判定も時刻ベース）。
        progress = (q.baseCount || 0) + inWindow;
      }
      var totalCount = q.tiers.reduce(function (a, t) { return a + t.count; }, 0);
      var totalAmount = q.tiers.reduce(function (a, t) { return a + t.amount; }, 0);
      var acc = 0, earned = 0, nextTier = null;
      for (var i = 0; i < q.tiers.length; i++) {
        if (progress >= acc + q.tiers[i].count) { earned += q.tiers[i].amount; acc += q.tiers[i].count; }
        else { nextTier = { index: i, remaining: acc + q.tiers[i].count - progress, amount: q.tiers[i].amount }; break; }
      }
      return { id: q.id, type: q.type, label: q.label, start: q.start, end: q.end,
        tiers: q.tiers, baseCount: q.baseCount || 0, capturedProgress: q.capturedProgress,
        source: q.source, enteredAt: q.enteredAt,
        active: (startMs == null || now >= startMs) && (endMs == null || now <= endMs),
        notStarted: startMs != null && now < startMs,
        startsInMin: startMs != null && now < startMs ? Math.ceil((startMs - now) / 60000) : 0,
        progress: progress, totalCount: totalCount, totalAmount: totalAmount,
        earned: earned, nextTier: nextTier,
        valuePerDelivery: totalCount ? Math.round(totalAmount / totalCount) : 0,
        marginalPerDelivery: nextTier && nextTier.remaining ? Math.round(nextTier.amount / nextTier.remaining) : 0 };
    });
    return { status: 'ok', quests: quests, serverTime: new Date().toISOString() };
  },


  /* ---------- オンライン状態（2026-12-28） ----------
     キャプチャ到着で自動オンライン（appendHistoryから）。手動トグルと
     20分無音確認はハブ側。区間履歴は時給分母のオフライン除外用。
     初鳴り: 手動/URLでオンライン開始した区間は、開始後最初のキャプチャ
     到着までの分数（firstRingLatencyMin）を記録する。キャプチャ開始の
     区間は開始時刻自体が初鳴りなので latency は null（不明）で、
     中央値等の集計から除外する。 */
  setOnline_: function (on, source) {
    var now = new Date();
    var data = this.readJson(this.ONLINE_FILE, { online: false, intervals: [] });
    if (!data.intervals) data.intervals = [];
    var open = data.intervals[data.intervals.length - 1];
    if (data.online === !!on && data.updatedAt) {
      /* オンライン中のキャプチャ = その区間の初鳴り候補 */
      if (on && source === 'capture' && open && !open.end && !open.firstRingAt) {
        open.firstRingAt = now.toISOString();
        open.firstRingLatencyMin = (open.source && open.source !== 'capture')
          ? Math.round((now.getTime() - Date.parse(open.start)) / 6000) / 10
          : null;
      }
      data.updatedAt = now.toISOString();
    } else {
      if (on) {
        data.intervals.push({ start: now.toISOString(), end: null,
          source: source || 'manual',
          firstRingAt: source === 'capture' ? now.toISOString() : null,
          firstRingLatencyMin: null });
      } else if (open && !open.end) {
        open.end = now.toISOString();
      }
      data.online = !!on;
      data.since = now.toISOString();
      data.updatedAt = now.toISOString();
      data.source = source || 'manual';
    }
    var cutoff = now.getTime() - 30 * 24 * 3600000;
    data.intervals = data.intervals.filter(function (iv) {
      return (iv.end ? Date.parse(iv.end) : now.getTime()) > cutoff;
    }).slice(-200);
    this.writeJson(this.ONLINE_FILE, data);
    return data;
  },

  api_setOnline: function (on, source) {
    var data = this.setOnline_(!!on, source);
    return { status: 'ok', online: data.online, since: data.since || null,
             updatedAt: data.updatedAt || null, source: data.source || null,
             intervals: data.intervals };
  },

  api_onlineState: function () {
    var data = this.readJson(this.ONLINE_FILE, { online: false, intervals: [] });
    return { status: 'ok', online: !!data.online, since: data.since || null,
             updatedAt: data.updatedAt || null, source: data.source || null,
             intervals: data.intervals || [], serverTime: new Date().toISOString() };
  },

  api_saveActual: function (id, min, sec, km) {
    if (!id) return { status: 'error', message: 'idがありません' };

    var m = Number(min);
    var s = (sec === '' || sec == null) ? 0 : Number(sec);
    var k = (km === '' || km == null) ? null : Number(km);
    if (!isFinite(m) || m < 0 || !isFinite(s) || s < 0 || s >= 60) {
      return { status: 'error', message: '分と秒を数字で入れてください（秒は0〜59）' };
    }
    if (k !== null && (!isFinite(k) || k < 0)) {
      return { status: 'error', message: 'kmを数字で入れてください' };
    }
    var actualMin = Math.round((m * 60 + s) / 0.6) / 100; // 0.01分単位（秒まで復元できる）

    var lock = LockService.getScriptLock();
    var got = false;
    try {
      lock.waitLock(10000);
      got = true;
    } catch (lockErr) {
      // 続行
    }

    try {
      var history = this.readJson(this.HISTORY_FILE, []);
      var hit = null;
      for (var i = 0; i < history.length; i++) {
        if (history[i].id === id || history[i].imageId === id) { hit = history[i]; break; }
      }
      var key = hit ? (hit.id || this.stemOfImage(hit.image)) : id;
      if (hit) {
        hit.actualMin = actualMin;
        hit.actualKm = k;
        this.writeJson(this.HISTORY_FILE, history);
        CacheService.getScriptCache().remove('data');
      }
      var sheet = this.setSheetActual_(key, actualMin, k);
      return {
        status: (hit || sheet === 'ok') ? 'ok' : 'notfound',
        actualMin: actualMin,
        actualKm: k,
        sheet: sheet
      };
    } finally {
      if (got) {
        try { lock.releaseLock(); } catch (releaseErr) { /* 無視 */ }
      }
    }
  },

  /**
   * ?setup=1 で呼ぶ。シートを作り（無ければ）、log.txtの過去分を取り込む。
   * すでにデータがある場合は何もしない（二重取り込み防止）。
   */
  setupSheet: function () {
    var lock = LockService.getScriptLock();
    var got = false;
    try {
      lock.waitLock(20000);
      got = true;
    } catch (lockErr) {
      // 続行
    }

    try {
      var sh = this.getSheet_(true);
      var url = sh.getParent().getUrl();
      if (sh.getLastRow() > 1) {
        return 'すでにデータがあります（' + (sh.getLastRow() - 1) + '行）。取り込みはスキップしました\n' + url;
      }

      var rows = this.parseLogRows_();
      if (!rows.length) return 'log.txt から取り込めるデータがありません\n' + url;

      var self = this;
      var n = rows.length;
      sh.getRange(2, 1, n, 11).setValues(rows.map(function (r) { return self.entryRow_(r); }));
      var formulas = [];
      var tFormulas = [];
      for (var i = 0; i < n; i++) {
        var ff = this.rowFormulas_(i + 2);
        formulas.push([ff[0], ff[1]]);
        tFormulas.push([ff[2]]);
      }
      sh.getRange(2, 12, n, 2).setFormulas(formulas);
      sh.getRange(2, 20, n, 1).setFormulas(tFormulas);
      sh.getRange(2, 21, n, 1).setValues(rows.map(function (r) { return [r.headId || '']; }));
      sh.getRange(2, 22, n, 3).setValues(rows.map(function (r) { return [r.kind || '', r.itemTypes != null ? r.itemTypes : '', r.itemCount != null ? r.itemCount : '']; }));
      sh.getRange(2, 14, n, 4).setValues(rows.map(function (r) { return ['', '', '', r.image || '']; }));

      return 'OK: ' + n + '件を取り込みました\n' + url;
    } catch (err) {
      return 'NG: ' + err;
    } finally {
      if (got) {
        try { lock.releaseLock(); } catch (releaseErr) { /* 無視 */ }
      }
    }
  },

  /* ---------- 汎用 ---------- */

  /**
   * 店名をキャッシュ照合用に正規化する。前後の空白除去、全角スペースの半角化、
   * 連続する空白の圧縮のみ行う。表示用の店名そのものはどこにも書き換えない。
   */
  normKey: function (s) {
    return String(s || '').trim().replace(/[\u3000\s]+/g, ' ');
  },

  stamp: function (fmt) {
    return Utilities.formatDate(new Date(), 'Asia/Tokyo', fmt);
  },

  getFolder: function () {
    if (!this._folder) {
      this._folder = DriveApp.getFolderById(this.FOLDER_ID);
    }
    return this._folder;
  },

  getFile: function (fileName) {
    var folder = this.getFolder();
    var files = folder.getFilesByName(fileName);
    return files.hasNext() ? files.next() : folder.createFile(fileName, '', MimeType.PLAIN_TEXT);
  },

  readJson: function (fileName, fallback) {
    try {
      var folder = this.getFolder();
      var files = folder.getFilesByName(fileName);
      if (!files.hasNext()) return fallback;
      var text = files.next().getBlob().getDataAsString();
      if (!text) return fallback;
      return JSON.parse(text);
    } catch (err) {
      return fallback;
    }
  },

  writeJson: function (fileName, obj) {
    this.getFile(fileName).setContent(JSON.stringify(obj));
  },

  out: function (res) {
    var b64 = Utilities.base64Encode(JSON.stringify(res), Utilities.Charset.UTF_8);
    return ContentService.createTextOutput(b64).setMimeType(ContentService.MimeType.TEXT);
  },

  jsonOut: function (obj) {
    return ContentService.createTextOutput(JSON.stringify(obj))
      .setMimeType(ContentService.MimeType.JSON);
  },

  loadSrc: function (key, url) {
    var c = CacheService.getScriptCache();
    var hit = c.get(key);
    if (hit) return hit;
    var body = UrlFetchApp.fetch(url + '?_=' + Date.now(), { muteHttpExceptions: true }).getContentText();
    c.put(key, body, 3600);
    return body;
  }
})