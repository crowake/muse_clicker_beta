"use strict";
  /* ================= BigNumber: one-level mantissa + exponent ====
     Economy values are plain objects { m, e } meaning m x 10^e, with
     the mantissa normalised to [1, 10) (zero is { m:0, e:0 }). The
     mantissa is a double (~15 significant digits; display rounds to
     the top 2-3 digits), the exponent is a plain integer, so values
     sail far past the old double ceiling of ~1.8e308. There is
     deliberately NO second-level exponent (no "ee" notation): one
     level is the design's ceiling. Old saves stored plain doubles;
     toBN() converts them losslessly, so currencies carry over at
     equal value. */
  /* beta.54: count of non-finite inputs dropped at the numeric
     core's boundaries (see bn / bnFromLog10 / bnMulNum below).
     A non-finite value is not "a very large quantity" — it is
     an input that failed to be a quantity at all, and it must
     never be converted into a plausible-looking real amount
     (the old bnFromLog10 Infinity -> 1e12 clamp manufactured
     exactly such an amount). Drops land on zero, the same
     landing as other invalid input, but are counted here so
     the event stays diagnosable. */
  var bnNonFiniteDrops = 0;
  function bn(m, e){
    if(COST_ON) COST.bnGen++;
    if(m == null || isNaN(m) || !isFinite(m) || m === 0) return { m:0, e:0 };
    e = Math.floor(e || 0);
    if(!isFinite(e)){ bnNonFiniteDrops++; return { m:0, e:0 }; }
    var shift = Math.floor(Math.log10(Math.abs(m)));
    var mm = m / Math.pow(10, shift);
    mm = Math.round(mm * 1e12) / 1e12; /* shake off log-space dust (14.999999 -> 15) */
    if(mm >= 10){ mm /= 10; shift += 1; }
    return { m: mm, e: e + shift };
  }
  function bnFromNumber(n){
    if(COST_ON) COST.bnOps++;
    if(n == null || isNaN(n) || !isFinite(n) || n === 0) return { m:0, e:0 };
    return bn(n, 0);
  }
  function bnFromLog10(L){
    if(COST_ON) COST.bnOps++;
    if(L == null || L === -Infinity) return { m:0, e:0 };
    /* beta.54: a non-finite log is NOT clamped to a finite one
       any more (the old L = 1e12 for +Infinity turned a failed
       computation into a real { m:1, e:1e12 } amount, which
       then grew through ordinary additions into corrupt
       balances). NaN and +Infinity are dropped to zero and
       counted; -Infinity above stays the plain log-of-zero
       and lands on zero without counting. */
    if(!isFinite(L)){ bnNonFiniteDrops++; return { m:0, e:0 }; }
    var e = Math.floor(L);
    return bn(Math.pow(10, L - e), e);
  }
  function toBN(x){
    if(COST_ON) COST.bnOps++;
    if(x && typeof x === 'object' && typeof x.m === 'number') return bn(x.m, x.e);
    return bnFromNumber(x);
  }
  function bnLog10(b){
    if(COST_ON) COST.bnOps++;
    b = toBN(b);
    if(!b.m) return -Infinity;
    return b.e + Math.log10(b.m);
  }
  function bnAdd(a, b){
    if(COST_ON) COST.bnOps++;
    a = toBN(a); b = toBN(b);
    if(!a.m) return b;
    if(!b.m) return a;
    var d = a.e - b.e;
    if(d > 16) return a;
    if(d < -16) return b;
    if(d >= 0) return bn(a.m + b.m / Math.pow(10, d), a.e);
    return bn(b.m + a.m / Math.pow(10, -d), b.e);
  }
  function bnSub(a, b){
    if(COST_ON) COST.bnOps++;
    a = toBN(a); b = toBN(b);
    if(bnCmp(a, b) <= 0) return { m:0, e:0 };
    var d = a.e - b.e;
    if(d > 16) return a;
    return bn(a.m - b.m / Math.pow(10, d), a.e);
  }
  function bnMulNum(a, k){
    if(COST_ON) COST.bnOps++;
    a = toBN(a);
    if(!a.m || k == null || isNaN(k) || k <= 0) return { m:0, e:0 };
    /* beta.54: a non-finite scalar is not a multiplier. Drop
       to zero (and count it) instead of letting log10(k) =
       Infinity flow into bnFromLog10. Finite positive scalars
       — seconds, counts, bounded Mult values — are unaffected. */
    if(!isFinite(k)){ bnNonFiniteDrops++; return { m:0, e:0 }; }
    return bnFromLog10(bnLog10(a) + Math.log10(k));
  }
  /* beta.54: multiply a BN by 10^deltaLog, adding in log space
     without ever materialising the factor as a double. This is
     the boundary for factors that ARE logs by definition (the
     harvest passives' effective logs, the specialized passive
     logs, vine2 layer logs): a factor past the double ceiling
     (~10^308) stays an ordinary finite log here, where
     bnMulNum(a, Math.pow(10, log)) would have produced
     Infinity. A non-finite deltaLog is dropped to zero and
     counted, exactly like the other boundaries. */
  function bnMulLog(a, deltaLog){
    if(COST_ON) COST.bnOps++;
    a = toBN(a);
    if(!a.m) return { m:0, e:0 };
    if(deltaLog == null || !isFinite(deltaLog)){ bnNonFiniteDrops++; return { m:0, e:0 }; }
    if(deltaLog === 0) return a;
    return bnFromLog10(bnLog10(a) + deltaLog);
  }
  /* alpha.77: the double-domain boundary. beta.54 closed the
     BN-side boundaries (bnMulNum / bnMulLog / bnFromLog10 drop
     non-finite values instead of fabricating amounts), but a
     second family of paths stayed open: factors that ARE logs by
     definition (the harvest / specialized passives' effective
     logs — soft-capped by softCapLogTail, whose tail is
     deliberately unbounded) were still materialised as doubles
     by Math.pow(10, L) in the channel factors, and the
     double-domain stocks those factors feed (bird song, the
     unpollinated pool, honey / pollinated, the vine web, vine2
     growth, the bee auto-tap accumulator) accumulated with no
     brake at all. Past the double ceiling (~10^308.2547) the
     factor came back Infinity, the stock followed within a
     tick, and the stock's log readers (birdBoostLog /
     vineBoostLog / beeBoostLog / vinePoints) carried Infinity
     into finishProd, whose non-finite guard then zeroed ALL
     production (ツグミ, 2026-12-02: bird bank pt 1,811,249 ->
     effective log 314.8 -> passiveMult('bird') = Infinity ->
     song = Infinity -> per-second / tap / flower bonus all 0;
     six stock fields exported as null).
     The three helpers below are the structural close, in the
     same spirit as beta.54 — saturate at the ceiling, never
     fabricate, never zero a live value:
       pow10Sat(L)      10^L as a double factor: bit-identical
         to Math.pow(10, L) for every L whose power is a finite
         double, DBL_MAX instead of Infinity past the ceiling.
       dblSat(v)        a double stock / capacity value clamped
         to [0, DBL_MAX]; NaN and non-positive read as 0 (the
         sanitize landing for a broken stock).
       dblAddSat(cur, add)  saturating accumulation: identical
         while the sum is a finite double; a non-finite current
         value restarts from 0, exactly as sanitize reads it.
     Saturation is NOT a balance cap: every consumer of these
     stocks reads them through log10(1 + x) (whose value at
     DBL_MAX is ~308.2547, the natural continuation of the
     finite range) or through demand-limited consumption, and
     below the ceiling every result is bit-identical to the
     pre-fix game — the soft cap's shape, the banked pt and
     all finite production / growth values are untouched. */
  var DBL_MAX = 1.7976931348623157e308; /* === Number.MAX_VALUE */
  function pow10Sat(L){
    var v = Math.pow(10, L);
    return v > DBL_MAX ? DBL_MAX : v;
  }
  function dblSat(v){
    if(!(v > 0)) return 0;
    return v > DBL_MAX ? DBL_MAX : v;
  }
  function dblAddSat(cur, add){
    var base = (typeof cur === 'number' && isFinite(cur)) ? cur : 0;
    return dblSat(base + add);
  }
  function bnCmp(a, b){
    if(COST_ON) COST.bnOps++;
    a = toBN(a); b = toBN(b);
    if(!a.m && !b.m) return 0;
    if(!a.m) return -1;
    if(!b.m) return 1;
    if(a.e !== b.e) return a.e < b.e ? -1 : 1;
    if(a.m === b.m) return 0;
    return a.m < b.m ? -1 : 1;
  }
  var BN_ZERO = { m:0, e:0 };
  /* alpha.79 (numeric-core Phase 2, bee flight): BN readers for
     the log10(1 + x) family that the bee stocks used to feed as
     plain doubles. bnLog10p1(b) is log10(1 + value): below 1e15
     it is the literal double computation on the converted value;
     at or above it, 1 + value === value at double precision, so
     bnLog10 is the same number the old code produced. bnFloor
     drops a BN to its integer part (exact under bn()'s 1e12
     mantissa-rounding contract: at e >= 12 the value is already
     an integer multiple of 10^(e-12); below that the mantissa's
     own digits are truncated). bnFloorNumCapped reads that
     integer part back as a double for bounded consumers
     (achievement metrics, offline-report deltas), saturating
     at the caller's cap instead of overflowing. */
  function bnLog10p1(b){
    if(COST_ON) COST.bnOps++;
    b = toBN(b);
    if(!b.m) return 0;
    if(b.e < 15) return Math.log10(1 + b.m * Math.pow(10, b.e));
    return bnLog10(b);
  }
  function bnFloor(b){
    if(COST_ON) COST.bnOps++;
    b = toBN(b);
    if(!b.m) return { m:0, e:0 };
    if(b.e < 0){
      var n0 = Math.floor(b.m * Math.pow(10, b.e));
      return n0 > 0 ? bnFromNumber(n0) : { m:0, e:0 };
    }
    if(b.e >= 12) return { m: b.m, e: b.e };
    var digits = String(Math.round(b.m * 1e12));
    var ee = b.e;
    if(digits.length > 13){ digits = '1000000000000'; ee += 1; if(ee >= 12) return bn(1, ee); }
    var keep = digits.length - (12 - ee);
    if(keep <= 0) return { m:0, e:0 };
    return bnFromNumber(Number(digits.slice(0, keep)));
  }
  function bnFloorNumCapped(b, cap){
    if(COST_ON) COST.bnOps++;
    if(bnCmp(b, bnFromNumber(cap)) >= 0) return cap;
    var f = bnFloor(b);
    if(!f.m) return 0;
    return f.m * Math.pow(10, f.e);
  }
  /* alpha.82 (numeric-core Phase 2, vine2 flight): the UNfloored
     sibling of bnFloorNumCapped — read a BN back as a plain double
     for bounded consumers that need the fractional value (display
     strings, progress bars), saturating at the caller's cap
     instead of overflowing. Below the cap the readback is the
     BN's own value at double precision, so finite-range consumers
     see the same number the old double stock held (within bn()'s
     mantissa-rounding contract). */
  function bnNumCapped(b, cap){
    if(COST_ON) COST.bnOps++;
    if(bnCmp(b, bnFromNumber(cap)) >= 0) return cap;
    b = toBN(b);
    if(!b.m) return 0;
    return b.m * Math.pow(10, b.e);
  }
  /* The old double ceiling, kept as a named place in the world: while
     the forest is uncontrolled, a run whose production reaches this
     value is swallowed by disordered nature (forced ascension). */
  var CAP_BN = bnFromNumber(1.7976931348623157e308);
  var CAP_LOG = bnLog10(CAP_BN); /* ~308.2547 */
  var CRIT_LOG = 250; /* critical zone starts at e250 of run production */
  var ASC_REQ_BN = { m:1, e:8 }; /* ascension requirement: fixed 100,000,000 every run */

  /* ================= number formatting =================
     Accepts BigNumber objects (and plain numbers, converted). Beyond
     the named 和風 units it falls back to exponent form, so display
     survives any magnitude the one-level BigNumber can hold.

     Formatter family (beta.44 inventory — pick from these; do not
     grow a new one without a display reason):
       fmt(n)         quantities: the notation setting's form —
                      和風 units ('ja'), exponent ('sci'), TRION
                      suffixes ('trion'), alphabet suffixes ('abc');
                      the suffix forms fall back to the exponent
                      form when their suffixes run out (alpha.101).
       fmtTime(sec)   durations, coarse: top two units only.
       fmtMult(m)     multipliers with × (30-stats.js), built on
                      fmtMultCore below.
       fmtMultCore(m) / fmtMultCoreBN(b)
                      the multiplier VALUE form: the plain range
                      (below 10^4) prints comma-grouped, past it
                      the value follows the notation setting via
                      fmt (alpha.229 — the card-4 independent 10^N
                      axis of alpha.101 is retired).
       fmtPassiveMult(id)  harvest passive factors (21-fruit-harvest.js)
                      — deliberate 3-decimal rule so young passives do
                      not read as ×1; do NOT fold into fmt. Its large
                      branch uses fmtMultCoreBN (alpha.101).
       fmtPt(v)       orchard pt, 1 decimal below 10^4 — at and
                      past it the value follows fmt (alpha.101).
       fmtPlain(n)    bare decimals for upgrade descriptions (14-shop.js).
       v2Num(x)       vine-2 quantities: sub-1万 truncated to 1 decimal
                      (28-vine2-events.js).
     fmtDur(sec) in 37-debug-snapshot.js is the debug panel's detailed
     duration (all units, 未発見 for null) — intentionally NOT the
     same as fmtTime. fmtInt was a bare alias of fmt and was removed
     in beta.44; call fmt directly. */
  var JA_UNITS = ['','万','億','兆','京','垓','秭','穣','溝','澗','正','載','極','恒河沙','阿僧祇','那由他','不可思議','無量大数'];
  /* alpha.101: the two suffix notations behind fmt's 'trion' and
     'abc' settings. Both scale by thousands (one suffix step per
     3 exponent digits), share the ja branch's mantissa style —
     adaptive decimals on the scaled value (0 decimals at >= 100,
     1 at >= 10, 2 below: three significant digits) — and give up
     to the exponent form when their suffixes run out (Ake's
     fallback rule, 2026-12-03). TRION_SUFFIXES is the static
     -illion table from the clicker/idle wiki's 数詞 page
     (entry k covers 10^3k, k = 1..102, ending at Uct = 10^306);
     it is data, not a generation rule, so it is spelled out. */
  var TRION_SUFFIXES = ['K','M','B','T','Qa','Qi','Sx','Sp','Oc','No','De','Ud','Dd','Td','Qad','Qid','Sxd','Spd','Ocd','Nod','Vg','Uvg','Dvg','Tvg','Qavg','Qivg','Sxvg','Spvg','Ocvg','Novg','Tg','Utg','Dtg','Ttg','Qatg','Qitg','Sxtg','Sptg','Octg','Notg','Qag','Uqag','Dqag','Tqag','Qaqag','Qiqag','Sxqag','Spqag','Ocqag','Noqag','Qig','Uqig','Dqig','Tqig','Qaqig','Qiqig','Sxqig','Spqig','Ocqig','Noqig','Sxg','Usxg','Dsxg','Tsxg','Qasxg','Qisxg','Sxsxg','Spsxg','Ocsxg','Nosxg','Spg','Uspg','Dspg','Tspg','Qaspg','Qispg','Sxspg','Spspg','Ocspg','Nospg','Ocg','Uocg','Docg','Tocg','Qaocg','Qiocg','Sxocg','Spocg','Ococg','Noocg','Nog','Unog','Dnog','Tnog','Qanog','Qinog','Sxnog','Spnog','Ocnog','Nonog','Ct','Uct'];
  function trionSuffixAt(k){ return (k >= 1 && k <= TRION_SUFFIXES.length) ? TRION_SUFFIXES[k - 1] : null; }
  /* 'abc' (Ake's from-the-start school, 2026-12-03): a = 10^3,
     b = 10^6, ..., z = 10^78, then aa = 10^81, ab = 10^84, ... —
     bijective base-26 over the step index, capped at 3 letters. */
  function abcSuffixAt(k){
    if(k < 1) return null;
    var s = '', j = k;
    while(j > 0){ j -= 1; s = String.fromCharCode(97 + (j % 26)) + s; j = Math.floor(j / 26); }
    return s.length <= 3 ? s : null;
  }
  /* Scaled-suffix rendering shared by both notations; returns
     null when the step index is outside the suffix table (the
     caller then falls back to the exponent form). A scaled value
     that rounds up to 1000 carries into the next suffix, so the
     printed mantissa never reads 1000.x. */
  function fmtSuffixForm(b, suffixAt){
    var k = Math.floor(b.e / 3);
    var sfx = suffixAt(k);
    if(sfx === null) return null;
    var v = b.m * Math.pow(10, b.e - 3 * k);
    var txt = v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
    if(parseFloat(txt) >= 1000){
      sfx = suffixAt(k + 1);
      if(sfx === null) return null;
      txt = '1.00';
    }
    return txt + sfx;
  }
  /* Print an exponent as plain integer digits (beta.53). String(x)
     switches to exponent form at |x| >= 1e21, so a naive 'e' + e
     doubles the exponent (7.25e1e+21) once a value's exponent
     itself reaches 1e21; expand that form back to full digits
     here. Non-finite exponents print as ∞ / -∞ so a corrupt
     magnitude can never leak 'eInfinity' into the UI. Only
     integer-valued input is expanded; anything else keeps
     String(x). Used by fmt, sciOfLog (32-wiki.js) and the
     hand-built reach displays. */
  function expStr(x){
    if(isNaN(x)) return '0';
    if(!isFinite(x)) return x > 0 ? '∞' : '-∞';
    var s = String(x);
    if(s.indexOf('e') < 0 || x !== Math.floor(x)) return s;
    var neg = s.charAt(0) === '-';
    if(neg) s = s.slice(1);
    var parts = s.split('e');
    var digits = parts[0].replace('.', '');
    var zeros = parseInt(parts[1], 10) - (digits.length - 1), out = digits;
    while(zeros-- > 0) out += '0';
    return (neg ? '-' : '') + out;
  }
  function fmt(n){
    var b = toBN(n);
    if(!b.m) return '0';
    if(b.e < 4 && b.e > -5){
      var small = b.m * Math.pow(10, b.e);
      return Math.floor(small).toLocaleString('ja-JP');
    }
    /* beta.53: a mantissa that rounds to 10.00 is renormalised to
       1.00 with the exponent bumped (display only — the value is
       untouched), and the exponent prints through expStr so huge
       exponents stay plain digits. */
    var mVal = Math.round(b.m * 100) / 100, eVal = b.e;
    if(mVal >= 10){ mVal /= 10; eVal += 1; }
    var mTxt = mVal.toFixed(2);
    var notation = state && state.settings.notation;
    if(notation === 'sci') return mTxt + 'e' + expStr(eVal);
    if(notation === 'trion' || notation === 'abc'){
      var sfxTxt = fmtSuffixForm(b, notation === 'trion' ? trionSuffixAt : abcSuffixAt);
      if(sfxTxt !== null) return sfxTxt;
      return mTxt + 'e' + expStr(eVal);
    }
    var idx = Math.floor(b.e / 4);
    if(idx >= JA_UNITS.length || idx < 0) return mTxt + 'e' + expStr(eVal);
    var v = b.m * Math.pow(10, b.e - idx * 4);
    return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + JA_UNITS[idx];
  }
  /* alpha.101: the multiplier value form (ヒトマチBOX card 4,
     decided 2026-12-02): at or below 10^9 the value prints
     comma-grouped (the ×1,000,000 style), above 10^9 it prints
     as a power of ten (10^N, N = floor of log10 — the floor
     convention the reach displays already use). This axis is
     deliberately INDEPENDENT of the notation setting: a
     multiplier reads the same in every notation. fmtMult
     (30-stats.js) adds the ×; the BN form serves the log-space
     boosts (soil / bee / bird / vine, harvest passives), whose
     factors live past the double range. Decimals follow the old
     fmtMult rule: rounded to 2 places, trailing zeros trimmed.
     alpha.229 （あけ決定 2026-12-12): the independence is
     RETIRED. Every player-facing multiplier now follows the
     notation setting, under exactly the rule the stats table
     adopted in alpha.192 (statMultBN, 30-stats.js): the plain
     range — below 10^4, sub-1 factors included — keeps the
     bare comma form (fmtMultPlain below), which reads the same
     in every notation (fmt's own small branch prints plain
     numbers too, and fmt floors its small branch, which a
     factor like a 0.02 discount must never lose); past the
     plain range the value goes through fmt(), the setting's
     own form, so the same multiplier reads the same way on
     every screen. A 10^N reading now appears only when the
     player's chosen notation itself produces one (the suffix
     forms' fallback past their range). */
  function fmtMultPlain(m){
    var a = Math.abs(m);
    var s = (Math.round(a * 100) / 100).toFixed(2);
    var dot = s.indexOf('.');
    var fp = s.slice(dot + 1).replace(/0+$/, '');
    return (m < 0 ? '-' : '') + Number(s.slice(0, dot)).toLocaleString('ja-JP') + (fp ? '.' + fp : '');
  }
  function fmtMultCore(m){
    if(typeof m !== 'number' || isNaN(m)) return String(m);
    if(!isFinite(m)) return m > 0 ? '∞' : '-∞';
    return fmtMultCoreBN(bnFromNumber(m));
  }
  function fmtMultCoreBN(b){
    b = toBN(b);
    if(!b.m) return '0';
    if(b.m < 0) return '-' + fmtMultCoreBN({ m: -b.m, e: b.e });
    if(b.e < 4) return fmtMultPlain(bnNumCapped(b, 1e9));
    return fmt(b);
  }
  function fmtTime(sec){
    sec = Math.floor(sec);
    var d = Math.floor(sec/86400), h = Math.floor(sec%86400/3600), m = Math.floor(sec%3600/60), s = sec%60;
    if(d > 0) return d + '日 ' + h + '時間';
    if(h > 0) return h + '時間 ' + m + '分';
    if(m > 0) return m + '分 ' + s + '秒';
    return s + '秒';
  }

