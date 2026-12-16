/* MarginCraft calculator engine
   Every model here mirrors tools/formulas.py — tools/verify.py checks the two
   against each other on four scenarios per page. No dependencies, no network. */
(function () {
  'use strict';

  var form = document.getElementById('calc-form');
  if (!form) return;

  var slug = form.getAttribute('data-calc');
  var mainEl = document.getElementById('out-main');
  var subEl = document.getElementById('out-sub');
  var metricsEl = document.getElementById('out-metrics');
  var barEl = document.getElementById('out-bar');
  var legendEl = document.getElementById('out-legend');
  var linesEl = document.getElementById('out-lines');
  var tableEl = document.getElementById('out-table');
  var verdictEl = document.getElementById('out-verdict');
  var live = null;

  /* ── input helpers ─────────────────────────────────────────────────── */
  function el(name) { return form.querySelector('[data-f="' + name + '"]'); }
  function num(name, d) {
    var e = el(name);
    if (!e) return d || 0;
    var v = parseFloat(e.value);
    return isFinite(v) ? v : (d || 0);
  }
  function str(name, d) { var e = el(name); return e ? e.value : (d || ''); }
  function has(name) { var e = el(name); return !!(e && e.checked); }

  /* ── formatting ────────────────────────────────────────────────────── */
  function money(v, digits) {
    if (!isFinite(v)) return '—';
    var d = digits === undefined ? 2 : digits;
    var s = v < 0 ? '-' : '';
    return s + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function pct(v, digits) {
    if (!isFinite(v)) return '—';
    var d = digits === undefined ? 1 : digits;
    return v.toFixed(d) + '%';
  }
  function numf(v, digits) {
    if (!isFinite(v)) return '—';
    var d = digits === undefined ? 0 : digits;
    return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function times(v) { return isFinite(v) ? v.toFixed(2) + '×' : '—'; }

  var GOLD = '#D9B672', SLATE = '#64748B', LIGHT = '#94A3B8', BLUE = '#60A5FA',
      PURPLE = '#A78BFA', GREEN = '#34D399', RED = '#F87171';

  /* ── Amazon fee table (2026, non-apparel, non-peak) ────────────────── */
  var FBA = {
    small: {
      '2oz': [2.43, 3.32, 3.58], '4oz': [2.49, 3.42, 3.68], '6oz': [2.56, 3.45, 3.71],
      '8oz': [2.66, 3.54, 3.80], '10oz': [2.77, 3.68, 3.94], '12oz': [2.82, 3.78, 4.04],
      '14oz': [2.92, 3.91, 4.17], '16oz': [2.95, 3.96, 4.22]
    },
    large: {
      '4oz': [2.91, 3.73, 3.99], '8oz': [3.13, 3.95, 4.21], '12oz': [3.38, 4.20, 4.46],
      '16oz': [3.78, 4.60, 4.86], '1_25': [4.22, 5.04, 5.30], '1_5': [4.60, 5.42, 5.68],
      '1_75': [4.75, 5.57, 5.83], '2lb': [5.00, 5.82, 6.08], '2_25': [5.10, 5.92, 6.18],
      '2_5': [5.28, 6.10, 6.36], '2_75': [5.44, 6.26, 6.52], '3lb': [5.85, 6.67, 6.93],
      '20lb': [6.15, 6.97, 7.23]
    }
  };
  var BANDS = {
    small: [['2oz', '2 oz or less'], ['4oz', '2–4 oz'], ['6oz', '4–6 oz'], ['8oz', '6–8 oz'],
            ['10oz', '8–10 oz'], ['12oz', '10–12 oz'], ['14oz', '12–14 oz'], ['16oz', '14–16 oz']],
    large: [['4oz', '4 oz or less'], ['8oz', '4–8 oz'], ['12oz', '8–12 oz'], ['16oz', '12–16 oz'],
            ['1_25', '1–1.25 lb'], ['1_5', '1.25–1.5 lb'], ['1_75', '1.5–1.75 lb'], ['2lb', '1.75–2 lb'],
            ['2_25', '2–2.25 lb'], ['2_5', '2.25–2.5 lb'], ['2_75', '2.5–2.75 lb'], ['3lb', '2.75–3 lb'],
            ['20lb', '3–20 lb (base 3 lb)']]
  };
  function fbaFee(tier, band, price) {
    var row = (FBA[tier] || FBA.large)[band] || (tier === 'small' ? FBA.small['8oz'] : FBA.large['12oz']);
    if (price < 10) return row[0];
    if (price <= 50) return row[1];
    return row[2];
  }

  /* ── the models ────────────────────────────────────────────────────── */
  var MODELS = {

    etsy: function () {
      var price = num('price'), ship = num('shipping'), gift = num('gift'), tax = num('tax'),
          cogs = num('cogs'), pack = num('packaging'), ads = num('ads'), offsite = num('offsite'),
          tx = num('tx'), proc = num('proc'), pf = num('procFixed'), listing = num('listing');
      var gross = price + ship + gift;
      var txFee = gross * tx / 100;
      var procFee = (gross + tax) * proc / 100 + pf;
      var offsiteFee = Math.min(gross * offsite / 100, 100);
      var fees = txFee + procFee + offsiteFee + listing;
      var net = gross - fees - cogs - pack - ads;
      var margin = gross ? net / gross * 100 : 0;
      var denom = 1 - (tx + proc + offsite) / 100;
      var bePrice = Math.max(0, (denom > 0 ? (pf + listing + cogs + pack + ads) / denom : 0) - ship - gift);
      var perDollar = 1 - (tx + proc + offsite) / 100;
      return {
        main: { text: money(net), tone: net >= 0 ? 'pos' : 'neg' },
        sub: [
          { text: pct(margin) + ' margin', cls: net >= 0 ? '' : 'neg' },
          { text: money(fees) + ' in Etsy fees', cls: 'plain' }
        ],
        metrics: [
          ['Order total', money(gross)],
          ['Etsy fees', money(fees), 'neg'],
          ['Net payout', money(gross + tax - fees)],
          ['Break-even item price', money(bePrice)],
          ['Effective fee rate', pct(gross ? fees / gross * 100 : 0)],
          ['Profit per $1 of price', money(perDollar)]
        ],
        bar: [
          { label: 'Etsy fees', value: fees, color: GOLD },
          { label: 'Product', value: cogs, color: SLATE },
          { label: 'Packaging', value: pack, color: LIGHT },
          { label: 'Ads', value: ads, color: PURPLE },
          { label: net >= 0 ? 'Profit' : 'Loss', value: Math.abs(net), color: net >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Item price + shipping + gift', money(gross)],
          ['Transaction fee (' + pct(tx, 1) + ')', '−' + money(txFee), 'minus'],
          ['Payment processing (' + pct(proc, 1) + ' + ' + money(pf) + ')', '−' + money(procFee), 'minus'],
          offsiteFee ? ['Offsite Ads (' + pct(offsite, 0) + ')', '−' + money(offsiteFee), 'minus'] : null,
          ['Listing fee', '−' + money(listing), 'minus'],
          ['Product + packaging', '−' + money(cogs + pack), 'minus'],
          ads ? ['Ad spend', '−' + money(ads), 'minus'] : null,
          ['Net profit', money(net), 'total']
        ].filter(Boolean),
        verdict: net >= 0
          ? 'You keep <b>' + pct(margin) + '</b> of the order total. Every $1 you add to the price is worth <b>' + money(perDollar) + '</b> of profit after fees' + (offsite ? ', and the Offsite Ad already takes ' + money(offsiteFee) + ' of this order.' : '.')
          : 'This order loses <b>' + money(Math.abs(net)) + '</b>. You need at least <b>' + money(bePrice) + '</b> for the item, or about ' + money(Math.abs(net)) + ' less in product and ad cost, to break even.'
      };
    },

    etsyOffsite: function () {
      var price = num('price'), ship = num('shipping'), cogs = num('cogs'), pack = num('packaging'),
          rate = num('rate'), attributed = num('attributed'), orders = num('orders'),
          tx = num('tx'), proc = num('proc'), pf = num('procFixed'), listing = num('listing');
      var gross = price + ship;
      var baseFees = gross * tx / 100 + gross * proc / 100 + pf + listing;
      var offsiteFee = Math.min(gross * rate / 100, 100);
      var feesWith = baseFees + offsiteFee;
      var netBase = gross - baseFees - cogs - pack;
      var netWith = gross - feesWith - cogs - pack;
      var erosion = netBase - netWith;
      var priceUp = offsiteFee / (1 - (tx + proc) / 100);
      var attributedOrders = orders * attributed / 100;
      var monthly = attributedOrders * offsiteFee;
      return {
        main: { text: money(netWith), tone: netWith >= 0 ? 'pos' : 'neg' },
        sub: [
          { text: '−' + money(erosion) + ' vs a normal order', cls: 'neg' },
          { text: pct(netBase ? erosion / netBase * 100 : 0) + ' of profit gone', cls: 'plain' }
        ],
        metrics: [
          ['Profit without the ad', money(netBase)],
          ['Offsite Ads fee', money(offsiteFee), 'neg'],
          ['Price needed to match', money(price + priceUp)],
          ['Monthly ad cost', money(monthly)],
          ['Attributed orders / month', numf(attributedOrders, 1)],
          ['Annual ad cost', money(monthly * 12)]
        ],
        bar: [
          { label: 'Etsy fees', value: baseFees, color: GOLD },
          { label: 'Offsite Ads', value: offsiteFee, color: '#F59E0B' },
          { label: 'Product + packaging', value: cogs + pack, color: SLATE },
          { label: netWith >= 0 ? 'Profit' : 'Loss', value: Math.abs(netWith), color: netWith >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Order total', money(gross)],
          ['Transaction + processing + listing', '−' + money(baseFees), 'minus'],
          ['Offsite Ads (' + pct(rate, 0) + ')', '−' + money(offsiteFee), 'minus'],
          ['Product + packaging', '−' + money(cogs + pack), 'minus'],
          ['Profit with the ad', money(netWith), 'total']
        ],
        verdict: 'To keep the same profit you would need to charge <b>' + money(price + priceUp) + '</b> (+' + pct(priceUp / price * 100) + '), because the 6.5% and 3% fees also apply to the increase. If that price is not sellable, the ad is buying revenue rather than profit.'
      };
    },

    shopify: function () {
      var price = num('price'), ship = num('shipping'), cogs = num('cogs'), pack = num('packaging'),
          shipCost = num('shipCost'), refund = num('refund'), ad = num('ad'), plan = num('plan'),
          orders = num('orders'), apps = num('apps'), proc = num('proc'), pf = num('procFixed');
      var revenue = price + ship;
      var procFee = revenue * proc / 100 + pf;
      var refundLoss = revenue * refund / 100;
      var perOrder = revenue - procFee - cogs - pack - shipCost - ad - refundLoss;
      var fixed = plan + apps;
      var monthly = perOrder * orders - fixed;
      var beOrders = perOrder > 0 ? fixed / perOrder : Infinity;
      return {
        main: { text: money(perOrder), tone: perOrder >= 0 ? 'pos' : 'neg' },
        sub: [
          { text: pct(revenue ? perOrder / revenue * 100 : 0) + ' margin', cls: perOrder >= 0 ? '' : 'neg' },
          { text: money(monthly) + ' per month', cls: monthly >= 0 ? 'plain' : 'neg' }
        ],
        metrics: [
          ['Revenue per order', money(revenue)],
          ['Payment fee', money(procFee), 'neg'],
          ['Monthly profit', money(monthly), monthly >= 0 ? 'pos' : 'neg'],
          ['Break-even orders', isFinite(beOrders) ? Math.ceil(beOrders) + ' / month' : '—'],
          ['Monthly revenue', money(revenue * orders)],
          ['Fixed monthly cost', money(fixed), 'neg']
        ],
        bar: [
          { label: 'Payment fee', value: procFee, color: GOLD },
          { label: 'Product', value: cogs, color: SLATE },
          { label: 'Shipping', value: shipCost, color: BLUE },
          { label: 'Packaging', value: pack, color: LIGHT },
          { label: 'Ads', value: ad, color: PURPLE },
          { label: 'Refunds', value: refundLoss, color: '#FB7185' },
          { label: perOrder >= 0 ? 'Profit' : 'Loss', value: Math.abs(perOrder), color: perOrder >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Revenue per order', money(revenue)],
          ['Shopify Payments (' + pct(proc, 1) + ' + ' + money(pf) + ')', '−' + money(procFee), 'minus'],
          ['Product + packaging', '−' + money(cogs + pack), 'minus'],
          ['Shipping label', '−' + money(shipCost), 'minus'],
          ['Ad spend', '−' + money(ad), 'minus'],
          ['Expected refunds (' + pct(refund, 1) + ')', '−' + money(refundLoss), 'minus'],
          ['Profit per order', money(perOrder), 'total']
        ],
        verdict: perOrder > 0
          ? 'The plan and apps cost <b>' + money(fixed) + '</b> a month, so you need <b>' + Math.ceil(beOrders) + ' orders</b> just to cover them. Every order after that adds the full ' + money(perOrder) + '.'
          : 'At this price the store loses ' + money(Math.abs(perOrder)) + ' on every order, so more sales only make the monthly loss bigger. Raise the price, cut the ad cost, or change the product.'
      };
    },

    roas: function () {
      var rev = num('revenue'), cogs = num('cogs'), ship = num('shipCost'), pack = num('packaging'),
          feePct = num('feePct'), feeFixed = num('feeFixed'), refund = num('refund'),
          roas = num('roas'), cvr = num('cvr');
      var fees = rev * feePct / 100 + feeFixed;
      var refundLoss = (rev - fees) * refund / 100;
      var contribution = rev - cogs - ship - pack - fees - refundLoss;
      var beRoas = contribution > 0 ? rev / contribution : Infinity;
      var ad = roas > 0 ? rev / roas : 0;
      var profit = contribution - ad;
      var maxCpc = contribution * cvr / 100;
      return {
        main: { text: times(beRoas), tone: 'warn' },
        sub: [
          { text: 'floor for a ' + money(rev) + ' order', cls: 'plain' },
          { text: 'you run ' + times(roas), cls: profit >= 0 ? '' : 'neg' }
        ],
        metrics: [
          ['Contribution before ads', money(contribution)],
          ['Contribution margin', pct(rev ? contribution / rev * 100 : 0)],
          ['Break-even CPA', money(contribution)],
          ['Ad spend at ' + times(roas), money(ad), 'neg'],
          ['Profit per order', money(profit), profit >= 0 ? 'pos' : 'neg'],
          ['Max cost per click', money(maxCpc, 2)]
        ],
        bar: [
          { label: 'Product', value: cogs, color: SLATE },
          { label: 'Shipping', value: ship, color: BLUE },
          { label: 'Fees + refunds', value: fees + refundLoss, color: GOLD },
          { label: 'Ad spend', value: ad, color: PURPLE },
          { label: profit >= 0 ? 'Profit' : 'Loss', value: Math.abs(profit), color: profit >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Revenue per order', money(rev)],
          ['Product + shipping + packaging', '−' + money(cogs + ship + pack), 'minus'],
          ['Fees and refunds', '−' + money(fees + refundLoss), 'minus'],
          ['Contribution before ads', money(contribution), 'total'],
          ['Ad spend at ' + times(roas), '−' + money(ad), 'minus'],
          ['Profit per order', money(profit), 'total']
        ],
        verdict: profit >= 0
          ? 'At ' + times(roas) + ' you are <b>' + (isFinite(beRoas) ? times(roas - beRoas) : '—') + ' above the break-even ROAS</b>, and the order keeps ' + pct(rev ? profit / rev * 100 : 0) + ' of revenue. Ad spend can rise to <b>' + money(contribution) + '</b> per order before the profit disappears.'
          : 'At ' + times(roas) + ' you are below break-even: every order loses <b>' + money(Math.abs(profit)) + '</b>. You need <b>' + times(beRoas) + '</b> or better, or ' + money(Math.abs(profit)) + ' less cost per order.'
      };
    },

    tiktok: function () {
      var price = num('price'), ship = num('shipping'), discount = num('discount'), referral = num('referral'),
          cogs = num('cogs'), shipCost = num('shipCost'), ads = num('ads'),
          affiliate = num('affiliate'), affShare = num('affShare'), refund = num('refund');
      var revenue = price + ship - discount;
      var referralFee = revenue * referral / 100;
      var affFee = revenue * affiliate / 100 * affShare / 100;
      var refundLoss = (revenue - referralFee) * refund / 100;
      var net = revenue - referralFee - affFee - cogs - shipCost - ads - refundLoss;
      var costs = cogs + shipCost + ads;
      var denom = (1 - referral / 100 - affiliate * affShare / 10000) - refund / 100 * (1 - referral / 100);
      var bePrice = Math.max(0, (denom > 0 ? costs / denom : 0) + discount - ship);
      var margin = revenue ? net / revenue * 100 : 0;
      return {
        main: { text: money(net), tone: net >= 0 ? 'pos' : 'neg' },
        sub: [
          { text: pct(margin) + ' margin', cls: net >= 0 ? '' : 'neg' },
          { text: money(referralFee + affFee) + ' platform + affiliate', cls: 'plain' }
        ],
        metrics: [
          ['Order revenue', money(revenue)],
          ['Referral fee', money(referralFee), 'neg'],
          ['Affiliate commission', money(affFee), 'neg'],
          ['Total take rate', pct(revenue ? (referralFee + affFee) / revenue * 100 : 0)],
          ['Break-even price', money(bePrice)],
          ['Profit per unit', money(net), net >= 0 ? 'pos' : 'neg']
        ],
        bar: [
          { label: 'Referral', value: referralFee, color: GOLD },
          { label: 'Affiliate', value: affFee, color: PURPLE },
          { label: 'Product', value: cogs, color: SLATE },
          { label: 'Shipping', value: shipCost, color: BLUE },
          { label: 'Returns', value: refundLoss, color: '#FB7185' },
          { label: net >= 0 ? 'Profit' : 'Loss', value: Math.abs(net), color: net >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Item + shipping − discount', money(revenue)],
          ['Referral fee (' + pct(referral, 0) + ')', '−' + money(referralFee), 'minus'],
          ['Affiliate (' + pct(affiliate, 1) + ' on ' + pct(affShare, 0) + ' of orders)', '−' + money(affFee), 'minus'],
          ['Product + shipping', '−' + money(cogs + shipCost), 'minus'],
          ['Returns (' + pct(refund, 1) + ')', '−' + money(refundLoss), 'minus'],
          ads ? ['Ad spend', '−' + money(ads), 'minus'] : null,
          ['Net profit', money(net), 'total']
        ].filter(Boolean),
        verdict: net >= 0
          ? 'TikTok takes <b>' + pct(revenue ? (referralFee + affFee) / revenue * 100 : 0) + '</b> of this order once the affiliate is paid. To grow the affiliate programme, your ceiling is a commission of about <b>' + pct(revenue ? (net / revenue + affiliate * affShare / 10000) * 100 : 0) + '</b> before profit hits zero.'
          : 'Every order loses <b>' + money(Math.abs(net)) + '</b>. The price needs to be at least <b>' + money(bePrice) + '</b>, or the affiliate commission has to fall.'
      };
    },

    amazon: function () {
      var price = num('price'), cogs = num('cogs'), referral = num('referral'),
          tier = str('tier', 'large'), band = str('band', '12oz'),
          inbound = num('inbound'), storage = num('storage'), custom = num('customFee'),
          ppc = num('ppc'), refund = num('refund'), surcharge = has('surcharge');
      var fbaBase = custom > 0 ? custom : fbaFee(tier, band, price);
      var fba = fbaBase * (surcharge ? 1.035 : 1);
      var referralFee = Math.max(price * referral / 100, 0.30);
      var refundLoss = (price - referralFee) * refund / 100;
      var net = price - referralFee - fba - inbound - storage - cogs - ppc - refundLoss;
      var cost = fba + inbound + storage + cogs + ppc;
      var bePrice = cost / ((1 - referral / 100) * (1 - refund / 100));
      return {
        main: { text: money(net), tone: net >= 0 ? 'pos' : 'neg' },
        sub: [
          { text: pct(price ? net / price * 100 : 0) + ' margin', cls: net >= 0 ? '' : 'neg' },
          { text: pct(cogs ? net / cogs * 100 : 0) + ' ROI on cost', cls: 'plain' }
        ],
        metrics: [
          ['Referral fee', money(referralFee), 'neg'],
          ['FBA fulfillment', money(fba), 'neg'],
          ['Total Amazon fees', money(referralFee + fba), 'neg'],
          ['Net profit per unit', money(net), net >= 0 ? 'pos' : 'neg'],
          ['Break-even price', money(bePrice)],
          ['ROI on landed cost', pct(cogs ? net / cogs * 100 : 0)]
        ],
        bar: [
          { label: 'Referral', value: referralFee, color: GOLD },
          { label: 'FBA fee', value: fba, color: '#F59E0B' },
          { label: 'Product', value: cogs, color: SLATE },
          { label: 'Freight', value: inbound, color: BLUE },
          { label: 'Storage', value: storage, color: LIGHT },
          { label: 'PPC', value: ppc, color: PURPLE },
          { label: 'Returns', value: refundLoss, color: '#FB7185' },
          { label: net >= 0 ? 'Profit' : 'Loss', value: Math.abs(net), color: net >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Selling price', money(price)],
          ['Referral fee (' + pct(referral, 0) + ', min $0.30)', '−' + money(referralFee), 'minus'],
          ['FBA fulfillment' + (surcharge ? ' incl. 3.5% surcharge' : ''), '−' + money(fba), 'minus'],
          ['Inbound freight + storage', '−' + money(inbound + storage), 'minus'],
          ['Product cost', '−' + money(cogs), 'minus'],
          ['PPC per sold unit', '−' + money(ppc), 'minus'],
          ['Returns (' + pct(refund, 1) + ')', '−' + money(refundLoss), 'minus'],
          ['Net profit per unit', money(net), 'total']
        ],
        verdict: net >= 0
          ? 'Amazon takes <b>' + money(referralFee + fba) + '</b> of the ' + money(price) + ' price — ' + pct(price ? (referralFee + fba) / price * 100 : 0) + '. Each unit returns ' + pct(cogs ? net / cogs * 100 : 0) + ' on the ' + money(cogs) + ' you have tied up in stock.'
          : 'This unit loses <b>' + money(Math.abs(net)) + '</b> before you add the cost of the cash sitting in inventory. You need <b>' + money(bePrice) + '</b> or a cheaper size tier to make it work.'
      };
    },

    pod: function () {
      var price = num('price'), discount = num('discount'), shipCharged = num('shipCharged'),
          base = num('base'), shipCost = num('shipCost'), tx = num('tx'), proc = num('proc'),
          pf = num('procFixed'), designMin = num('designMin'), hourly = num('hourly'),
          ads = num('ads'), refund = num('refund'), target = num('target');
      var revenue = price * (1 - discount / 100) + shipCharged;
      var fees = revenue * tx / 100 + revenue * proc / 100 + pf;
      var labor = designMin / 60 * hourly;
      var refundLoss = revenue * refund / 100;
      var net = revenue - fees - base - shipCost - labor - ads - refundLoss;
      var k = pf + base + shipCost + labor + ads;
      var d = 1 - (tx + proc + refund) / 100 - target / 100;
      var targetPrice = d > 0 ? Math.max(0, (k / d - shipCharged) / (1 - discount / 100)) : 0;
      var beRev = k / (1 - (tx + proc + refund) / 100);
      var bePrice = Math.max(0, (beRev - shipCharged) / (1 - discount / 100));
      return {
        main: { text: money(net), tone: net >= 0 ? 'pos' : 'neg' },
        sub: [
          { text: pct(revenue ? net / revenue * 100 : 0) + ' margin', cls: net >= 0 ? '' : 'neg' },
          { text: money(labor) + ' of design time', cls: 'plain' }
        ],
        metrics: [
          ['Revenue after discount', money(revenue)],
          ['Platform + payment fees', money(fees), 'neg'],
          ['Base + shipping cost', money(base + shipCost), 'neg'],
          ['Price for ' + pct(target, 0) + ' margin', money(targetPrice)],
          ['Break-even price', money(bePrice)],
          ['Profit per order', money(net), net >= 0 ? 'pos' : 'neg']
        ],
        bar: [
          { label: 'Fees', value: fees, color: GOLD },
          { label: 'Base cost', value: base + shipCost, color: SLATE },
          { label: 'Design time', value: labor, color: PURPLE },
          { label: 'Ads', value: ads, color: BLUE },
          { label: 'Refunds', value: refundLoss, color: '#FB7185' },
          { label: net >= 0 ? 'Profit' : 'Loss', value: Math.abs(net), color: net >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Price after ' + pct(discount, 0) + ' discount + shipping', money(revenue)],
          ['Marketplace + processing fees', '−' + money(fees), 'minus'],
          ['Print provider base cost', '−' + money(base + shipCost), 'minus'],
          ['Design time (' + numf(designMin, 0) + ' min at ' + money(hourly, 0) + '/h)', '−' + money(labor), 'minus'],
          ['Ad spend', '−' + money(ads), 'minus'],
          ['Expected refunds', '−' + money(refundLoss), 'minus'],
          ['Profit per order', money(net), 'total']
        ],
        verdict: net >= 0
          ? 'You keep <b>' + pct(revenue ? net / revenue * 100 : 0) + '</b> per order. To hit a ' + pct(target, 0) + ' margin the price has to be <b>' + money(targetPrice) + '</b> — ' + money(Math.max(0, targetPrice - price)) + ' more than now.'
          : 'At this price the order loses <b>' + money(Math.abs(net)) + '</b>. The base cost alone is ' + pct(revenue ? base / revenue * 100 : 0) + ' of revenue; raise the price to <b>' + money(bePrice) + '</b> just to break even.'
      };
    },

    handmade: function () {
      var materials = num('materials'), hours = num('hours'), hourly = num('hourly'),
          oh = num('overhead'), pack = num('packaging'), fee = num('fee'),
          margin = num('margin'), wsDisc = num('wholesale');
      var labor = hours * hourly;
      var overhead = (materials + labor) * oh / 100;
      var cost = materials + labor + pack + overhead;
      var d = 1 - (fee + margin) / 100;
      var retail = d > 0 ? cost / d : 0;
      var fees = retail * fee / 100;
      var profit = retail - fees - cost;
      var wholesale = retail * (1 - wsDisc / 100);
      var wsProfit = wholesale - wholesale * fee / 100 - cost;
      var hourlyEarned = hours ? (labor + profit) / hours : 0;
      return {
        main: { text: money(retail), tone: 'warn' },
        sub: [
          { text: money(profit, 0) + ' profit per piece', cls: profit >= 0 ? '' : 'neg' },
          { text: pct(retail ? profit / retail * 100 : 0) + ' margin', cls: 'plain' }
        ],
        metrics: [
          ['Full cost per piece', money(cost)],
          ['Materials', money(materials)],
          ['Labour (' + numf(hours, 1) + ' h)', money(labor)],
          ['Overhead', money(overhead)],
          ['Effective hourly', money(hourlyEarned) + '/h'],
          ['Wholesale price', money(wholesale, 0)]
        ],
        bar: [
          { label: 'Materials', value: materials, color: SLATE },
          { label: 'Labour', value: labor, color: BLUE },
          { label: 'Overhead', value: overhead, color: LIGHT },
          { label: 'Packaging', value: pack, color: LIGHT },
          { label: 'Fees', value: fees, color: GOLD },
          { label: 'Profit', value: Math.max(0, profit), color: GREEN }
        ],
        lines: [
          ['Materials', money(materials)],
          ['Labour (' + numf(hours, 1) + ' h × ' + money(hourly, 0) + ')', money(labor)],
          ['Overhead (' + pct(oh, 0) + ')', money(overhead)],
          ['Packaging', money(pack)],
          ['Full cost', money(cost), 'total'],
          ['Retail at ' + pct(fee, 1) + ' fees + ' + pct(margin, 0) + ' margin', money(retail), 'total'],
          ['Wholesale at −' + pct(wsDisc, 0), money(wholesale) + ' → ' + money(wsProfit) + ' profit', wsProfit < 0 ? 'minus' : '']
        ],
        verdict: wsProfit >= 0
          ? 'The piece pays you <b>' + money(hourlyEarned) + ' an hour</b> once profit is counted, and still makes ' + money(wsProfit) + ' at wholesale. That is a price you can defend.'
          : 'Retail works, but at a ' + pct(wsDisc, 0) + ' wholesale discount you lose <b>' + money(Math.abs(wsProfit)) + '</b> a piece. Either price retail for a higher margin or set the wholesale discount at about <b>' + pct(Math.max(0, (1 - (cost * (1 + fee / 100)) / retail) * 100), 0) + '</b> or less.'
      };
    },

    reorder: function () {
      var daily = num('daily'), sd = num('sd'), lead = num('lead'), service = str('service', '95'),
          z = { '90': 1.282, '95': 1.645, '99': 2.326 }[service] || 1.645,
          moq = num('moq'), stock = num('stock'), incoming = num('incoming'), cover = num('cover');
      var safety = z * sd * Math.sqrt(Math.max(lead, 0));
      var rop = daily * lead + safety;
      var position = stock + incoming;
      var daysCover = daily > 0 ? position / daily : 0;
      var orderUpTo = daily * (lead + cover) + safety;
      var raw = orderUpTo - position;
      var qty = 0;
      if (raw > 0 && moq > 0) qty = Math.ceil(raw / moq) * moq;
      else if (raw > 0) qty = raw;
      var daysToRop = daily > 0 ? (position - rop) / daily : 0;
      return {
        main: { text: numf(Math.ceil(rop)) + ' units', tone: position <= rop ? 'neg' : 'pos' },
        sub: [
          { text: numf(Math.ceil(position)) + ' on hand' + (incoming ? ' + ' + numf(incoming) + ' on order' : ''), cls: 'plain' },
          { text: Math.ceil(daysCover) + ' days of cover', cls: daysCover < lead ? 'neg' : '' }
        ],
        metrics: [
          ['Safety stock', Math.ceil(safety) + ' units'],
          ['Lead-time demand', numf(daily * lead) + ' units'],
          ['Days until reorder point', numf(daysToRop, 1)],
          ['Suggested order', numf(qty) + ' units'],
          ['Cover after order', numf((position + qty) / daily, 1) + ' days'],
          ['Stockout date (no order)', Math.ceil(daysCover) + ' days']
        ],
        bar: [
          { label: 'Safety stock', value: safety, color: GOLD },
          { label: 'Lead-time demand', value: daily * lead, color: SLATE },
          { label: 'Cover after order', value: Math.max(0, position + qty - rop), color: GREEN }
        ],
        lines: [
          ['Daily sales × lead time', numf(daily * lead) + ' units'],
          ['Safety stock (' + service + '% service)', Math.ceil(safety) + ' units'],
          ['Reorder point', Math.ceil(rop) + ' units', 'total'],
          ['Stock position today', numf(position) + ' units'],
          ['Order to reach ' + numf(cover) + ' days of cover', numf(qty) + ' units', 'total']
        ],
        verdict: position <= rop
          ? '<b>Reorder now.</b> Your position of ' + numf(position) + ' units is below the reorder point of ' + numf(Math.ceil(rop)) + ', and a normal lead time would leave you with ' + numf(Math.max(0, position - daily * lead)) + ' units at delivery.'
          : 'You have about <b>' + numf(daysToRop, 1) + ' days</b> before the position reaches the reorder point. Place the order then, and expect it around day ' + numf(lead + Math.max(0, daysToRop), 0) + '.'
      };
    },

    cashflow: function () {
      var start = num('start'), revenue = num('revenue'), fixed = num('fixed'), ads = num('ads'),
          restock = num('restock'), every = Math.max(1, Math.round(num('every'))),
          terms = num('terms'), first = Math.min(13, Math.max(1, Math.round(num('first')))),
          cogsPct = num('cogsPct');
      var weeks = 13;
      var lag = Math.ceil(terms / 7);
      var orders = [], i;
      for (i = 0; i < 40; i++) { var ow = first + i * every; if (ow > weeks) break; orders.push(ow); }
      var pays = {};
      orders.forEach(function (ow) { var pw = ow + lag; pays[pw] = (pays[pw] || 0) + restock; });
      var cash = start, rows = [], low = start, lowWeek = 0, firstNeg = 0, totalRestock = 0;
      for (var w = 1; w <= weeks; w++) {
        var pay = pays[w] || 0;
        cash = cash + revenue - fixed - ads - pay;
        rows.push({ w: w, in: revenue, out: fixed + ads, pay: pay, cash: cash });
        if (cash < low) { low = cash; lowWeek = w; }
        if (cash < 0 && !firstNeg) firstNeg = w;
        totalRestock += pay;
      }
      var weeklyNet = revenue - fixed - ads;
      var weeksOfCogs = revenue && cogsPct ? restock / (revenue * cogsPct / 100) : 0;
      var affordable = Math.max(0, start + weeklyNet - 500);
      return {
        main: { text: money(low), tone: low < 0 ? 'neg' : (low < 1000 ? 'warn' : 'pos') },
        sub: [
          { text: 'low point in week ' + lowWeek, cls: 'plain' },
          { text: 'ends at ' + money(cash), cls: cash >= 0 ? '' : 'neg' }
        ],
        metrics: [
          ['Ending cash, week 13', money(cash), cash >= 0 ? 'pos' : 'neg'],
          ['Weekly net before restock', money(weeklyNet)],
          ['Restock spend in 90 days', money(totalRestock), 'neg'],
          ['Affordable restock now', money(affordable)],
          ['Restock covers', numf(weeksOfCogs, 1) + ' weeks of product cost'],
          ['Payment lands', lag ? lag + ' weeks after ordering' : 'same week']
        ],
        table: {
          head: ['Week', 'Cash in', 'Fixed + ads', 'Restock', 'Balance'],
          rows: rows.map(function (r) {
            return { cells: [numf(r.w), money(r.in), money(r.out), r.pay ? money(r.pay) : '—', money(r.cash)], low: r.cash < 0 };
          })
        },
        verdict: firstNeg
          ? '<b>Cash goes negative in week ' + firstNeg + '.</b> Move that payment later with supplier terms, cut the restock by ' + money(Math.min(restock, Math.abs(low) + 500)) + ', or start with ' + money(Math.abs(low) + 500) + ' more.'
          : 'You never go below <b>' + money(low) + '</b> in week ' + lowWeek + ', which leaves ' + money(Math.max(0, low)) + ' of headroom. A restock beyond about ' + money(affordable) + ' this week would break that.'
      };
    },

    ebay: function () {
      var price = num('price'), ship = num('shipping'), tax = num('tax'), rate = num('rate'),
          promoted = num('promoted'), cogs = num('cogs'), shipCost = num('shipCost'),
          pack = num('packaging'), store = num('store'), orders = num('orders'), insertion = num('insertion');
      var total = price + ship + tax;
      var fvf = Math.min(total, 7500) * rate / 100 + Math.max(0, total - 7500) * 2.35 / 100;
      var perOrder = total <= 10 ? 0.30 : 0.40;
      var promo = total * promoted / 100;
      var storePer = orders > 0 ? store / orders : 0;
      var fees = fvf + perOrder + promo + storePer + insertion;
      var net = total - tax - fees - cogs - shipCost - pack;
      var d = 1 - (rate + promoted) / 100;
      var beTotal = d > 0 ? (perOrder + storePer + insertion + cogs + shipCost + pack) / d : 0;
      return {
        main: { text: money(net), tone: net >= 0 ? 'pos' : 'neg' },
        sub: [
          { text: pct(total ? net / total * 100 : 0) + ' margin', cls: net >= 0 ? '' : 'neg' },
          { text: pct(total ? fees / total * 100 : 0) + ' effective take', cls: 'plain' }
        ],
        metrics: [
          ['Total sale', money(total)],
          ['Final value fee', money(fvf), 'neg'],
          ['Promoted + per order', money(promo + perOrder), 'neg'],
          ['Net payout', money(total - tax - fees)],
          ['Break-even price', money(bePriceCalc(total, beTotal, ship, tax))],
          ['Profit per sale', money(net), net >= 0 ? 'pos' : 'neg']
        ],
        bar: [
          { label: 'Final value fee', value: fvf, color: GOLD },
          { label: 'Promoted', value: promo, color: PURPLE },
          { label: 'Item cost', value: cogs, color: SLATE },
          { label: 'Shipping', value: shipCost, color: BLUE },
          { label: 'Packaging', value: pack, color: LIGHT },
          { label: net >= 0 ? 'Profit' : 'Loss', value: Math.abs(net), color: net >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Total sale (item + shipping + tax)', money(total)],
          ['Final value fee (' + pct(rate) + ')', '−' + money(fvf), 'minus'],
          ['Per-order fee', '−' + money(perOrder), 'minus'],
          promo ? ['Promoted listings (' + pct(promoted) + ')', '−' + money(promo), 'minus'] : null,
          storePer ? ['Store subscription share', '−' + money(storePer), 'minus'] : null,
          ['Sales tax (passes through)', '−' + money(tax), 'minus'],
          ['Item + label + packaging', '−' + money(cogs + shipCost + pack), 'minus'],
          ['Net profit', money(net), 'total']
        ].filter(Boolean),
        verdict: net >= 0
          ? 'eBay takes <b>' + money(fees) + '</b> — ' + pct(total ? fees / total * 100 : 0) + ' of the sale. Every extra $10 on the price adds about <b>' + money(10 * (1 - (rate + promoted) / 100)) + '</b> of profit after fees.'
          : 'This sale loses <b>' + money(Math.abs(net)) + '</b>. You need <b>' + money(bePriceCalc(total, beTotal, ship, tax)) + '</b> for the item, or a cheaper item cost, to make it worth listing.'
      };
    },

    digital: function () {
      var price = num('price'), platform = num('platform'), pf = num('platformFixed'),
          proc = num('proc'), prf = num('procFixed'), refund = num('refund'),
          affiliate = num('affiliate'), ads = num('ads'), fixed = num('fixed'), sales = num('sales');
      var platformFee = price * platform / 100 + pf + price * proc / 100 + prf;
      var affFee = price * affiliate / 100;
      var refundLoss = (price - platformFee) * refund / 100;
      var net = price - platformFee - affFee - ads - refundLoss;
      var monthly = net * sales - fixed;
      var beSales = net > 0 ? fixed / net : Infinity;
      return {
        main: { text: money(net), tone: net >= 0 ? 'pos' : 'neg' },
        sub: [
          { text: pct(price ? net / price * 100 : 0) + ' margin', cls: net >= 0 ? '' : 'neg' },
          { text: money(monthly) + ' per month', cls: monthly >= 0 ? 'plain' : 'neg' }
        ],
        metrics: [
          ['Platform + processing', money(platformFee), 'neg'],
          ['Effective take rate', pct(price ? (platformFee + affFee) / price * 100 : 0)],
          ['Monthly profit', money(monthly), monthly >= 0 ? 'pos' : 'neg'],
          ['Break-even sales', isFinite(beSales) ? Math.ceil(beSales) + ' / month' : '—'],
          ['Monthly revenue', money(price * sales)],
          ['Profit per sale', money(net), net >= 0 ? 'pos' : 'neg']
        ],
        bar: [
          { label: 'Platform', value: platformFee, color: GOLD },
          { label: 'Affiliate', value: affFee, color: PURPLE },
          { label: 'Ads', value: ads, color: BLUE },
          { label: 'Refunds', value: refundLoss, color: '#FB7185' },
          { label: net >= 0 ? 'Profit' : 'Loss', value: Math.abs(net), color: net >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Price', money(price)],
          ['Platform fee (' + pct(platform) + ' + ' + money(pf) + ')', '−' + money(price * platform / 100 + pf), 'minus'],
          ['Card processing (' + pct(proc) + ' + ' + money(prf) + ')', '−' + money(price * proc / 100 + prf), 'minus'],
          affiliate ? ['Affiliate (' + pct(affiliate) + ')', '−' + money(affFee), 'minus'] : null,
          ['Ad spend per sale', '−' + money(ads), 'minus'],
          ['Expected refunds', '−' + money(refundLoss), 'minus'],
          ['Net profit per sale', money(net), 'total']
        ].filter(Boolean),
        verdict: net >= 0
          ? 'The fixed fees cost <b>' + pct(price ? (pf + prf) / price * 100 : 0) + '</b> of a ' + money(price) + ' sale — that share falls as the price rises. The shop covers its ' + money(fixed) + ' of tools after <b>' + (isFinite(beSales) ? Math.ceil(beSales) : '—') + ' sales</b>.'
          : 'Each sale loses <b>' + money(Math.abs(net)) + '</b>. Raise the price, cut the ' + money(ads) + ' ad spend per sale, or move to a lower-fee checkout.'
      };
    },

    ownerOperator: function () {
      var truckPay = num('truckPay'), insurance = num('insurance'), permits = num('permits'),
          otherFixed = num('otherFixed');
      var diesel = num('diesel'), mpg = num('mpg'), maint = num('maint'), tires = num('tires'),
          tolls = num('tolls');
      var paidWeek = num('paidMiles'), weeks = num('weeks'), deadhead = num('deadhead');
      var rate = num('rate'), loadMiles = num('loadMiles'), dhMiles = num('dhMiles');

      var fixedMonth = truckPay + insurance + permits + otherFixed;
      var fixedYear = fixedMonth * 12;
      var annualPaid = paidWeek * weeks;
      var emptyShare = Math.min(Math.max(deadhead, 0), 95) / 100;
      var annualTotal = annualPaid > 0 ? annualPaid / (1 - emptyShare) : 0;
      var fuelPm = mpg > 0 ? diesel / mpg : 0;
      var fixedPm = annualTotal > 0 ? fixedYear / annualTotal : 0;
      var varPm = fuelPm + maint + tires + tolls;
      var cpm = fixedPm + varPm;

      var loadTotal = loadMiles + dhMiles;
      var loadRevenue = rate * loadMiles;
      var loadCost = loadTotal * cpm;
      var loadProfit = loadRevenue - loadCost;
      var beRate = loadMiles > 0 ? cpm * (loadTotal / loadMiles) : 0;
      var annualRevenue = annualPaid * rate;
      var annualProfit = annualRevenue - annualTotal * cpm;
      var perLoaded = loadMiles > 0 ? loadProfit / loadMiles : 0;

      return {
        main: { text: money(cpm), tone: loadProfit >= 0 ? 'pos' : 'neg' },
        sub: [
          { text: money(beRate) + ' break-even per loaded mile', cls: '' },
          { text: money(annualProfit / 12) + ' profit a month', cls: annualProfit >= 0 ? 'plain' : 'neg' }
        ],
        metrics: [
          ['Fixed cost per mile', money(fixedPm)],
          ['Running cost per mile', money(varPm)],
          ['Diesel per mile', money(fuelPm)],
          ['Break-even / loaded mi', money(beRate)],
          ['This load profit', money(loadProfit), loadProfit >= 0 ? 'pos' : 'neg'],
          ['Profit / loaded mile', money(perLoaded), perLoaded >= 0 ? 'pos' : 'neg'],
          ['Profit a year', money(annualProfit), annualProfit >= 0 ? 'pos' : 'neg'],
          ['Miles a year', numf(annualTotal)]
        ],
        bar: [
          { label: 'Fixed cost', value: fixedPm * loadTotal, color: GOLD },
          { label: 'Diesel', value: fuelPm * loadTotal, color: SLATE },
          { label: 'Maintenance & tires', value: (maint + tires) * loadTotal, color: LIGHT },
          { label: 'Tolls & other', value: tolls * loadTotal, color: BLUE },
          { label: loadProfit >= 0 ? 'Profit' : 'Loss', value: Math.abs(loadProfit), color: loadProfit >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Revenue (' + numf(loadMiles) + ' mi × ' + money(rate) + ')', money(loadRevenue)],
          ['Fixed cost (' + numf(loadTotal) + ' mi at ' + money(fixedPm) + ')', '−' + money(fixedPm * loadTotal), 'minus'],
          ['Diesel (' + money(fuelPm) + '/mi at ' + numf(mpg, 1) + ' mpg)', '−' + money(fuelPm * loadTotal), 'minus'],
          ['Maintenance & tires', '−' + money((maint + tires) * loadTotal), 'minus'],
          ['Tolls, scales & lumpers', '−' + money(tolls * loadTotal), 'minus'],
          ['Profit on this load', money(loadProfit), 'total']
        ],
        verdict: loadProfit >= 0
          ? 'This load clears your <b>' + money(cpm) + '</b> cost per mile and leaves <b>' + money(loadProfit) + '</b> — <b>' + money(perLoaded) + '</b> for every loaded mile. The lowest rate that still pays is <b>' + money(beRate) + '</b> a loaded mile at this deadhead; below that the empty miles eat the difference.'
          : 'At <b>' + money(rate) + '</b> a loaded mile this load loses <b>' + money(Math.abs(loadProfit)) + '</b>. You need <b>' + money(beRate) + '</b> a loaded mile to break even with ' + numf(dhMiles) + ' deadhead miles, or a shorter run to the pickup.'
      };
    },

    hoaDues: function () {
      var units = num('units'), dues = num('dues'), delinquent = num('delinquency');
      var opBudget = num('opBudget'), otherIncome = num('otherIncome');
      var balance = num('balance'), replaceCost = num('replaceCost');
      var useful = num('usefulLife'), remaining = num('remainingLife');

      var collect = 1 - Math.min(Math.max(delinquent, 0), 100) / 100;
      var billed = units * dues * 12;
      var collected = billed * collect;
      var totalIncome = collected + otherIncome;
      var toReserve = totalIncome - opBudget;
      var reserveNeed = useful > 0 ? replaceCost / useful : 0;
      var fullyFunded = useful > 0 ? replaceCost * (remaining / useful) : 0;
      var pctFunded = fullyFunded ? balance / fullyFunded * 100 : 0;
      var gap = fullyFunded - balance;
      var denom = units * 12 * collect;
      var duesNeeded = denom > 0 ? (opBudget - otherIncome + reserveNeed) / denom : 0;
      var years = toReserve > 0 ? gap / toReserve : Infinity;
      var perUnit = units ? gap / units : 0;

      return {
        main: { text: pct(pctFunded), tone: pctFunded >= 70 ? 'pos' : (pctFunded >= 30 ? 'warn' : 'neg') },
        sub: [
          { text: money(duesNeeded) + ' dues needed / unit', cls: duesNeeded > dues ? 'neg' : 'plain' },
          { text: 'of a fully funded reserve', cls: 'plain' }
        ],
        metrics: [
          ['Dues collected a year', money(collected)],
          ['Added to reserves', money(toReserve), toReserve >= 0 ? 'pos' : 'neg'],
          ['Reserve need a year', money(reserveNeed)],
          ['Fully funded balance', money(fullyFunded)],
          ['Gap to fully funded', money(gap), 'neg'],
          ['Per unit if it lands', money(perUnit), 'neg'],
          ['Dues needed / unit / mo', money(duesNeeded), duesNeeded > dues ? 'neg' : 'pos'],
          ['Years to full funding', isFinite(years) ? numf(years, 1) + ' yrs' : '—']
        ],
        bar: [
          { label: 'Reserve balance', value: Math.max(0, balance), color: GREEN },
          { label: 'Gap to fully funded', value: Math.max(0, gap), color: RED }
        ],
        lines: [
          ['Dues billed (' + numf(units) + ' × ' + money(dues) + ' × 12)', money(billed)],
          ['Collected after ' + pct(delinquent, 1) + ' delinquency', money(collected)],
          ['Other income', money(otherIncome)],
          ['Operating budget', '−' + money(opBudget), 'minus'],
          ['Added to reserves this year', money(toReserve), 'total'],
          ['Reserve balance today', money(balance)],
          ['Fully funded balance', money(fullyFunded)],
          ['Percent funded', pct(pctFunded), 'total']
        ],
        verdict: 'A reserve at <b>' + pct(pctFunded) + '</b> of fully funded is <b>' + money(gap) + '</b> short — about <b>' + money(perUnit) + '</b> a unit if the work arrives before the money does. '
          + (duesNeeded > dues
            ? 'Dues would need to rise <b>' + money(duesNeeded - dues) + '</b> a month per unit to fund operations and the reserve without borrowing.'
            : 'Dues already cover the year with <b>' + money(dues - duesNeeded) + '</b> a unit to spare; kept in the reserve, that closes the gap in about <b>' + (isFinite(years) ? numf(years, 1) + ' years' : '—') + '</b>.')
      };
    },

    cafeFood: function () {
      var price = num('price'), ingredients = num('ingredients'), packaging = num('packaging');
      var plates = num('plates'), hours = num('hours'), wage = num('wage'), burden = num('burden');
      var fixed = num('fixed'), waste = num('waste'), target = num('target');

      var ingWaste = ingredients * (1 + waste / 100);
      var plateCost = ingWaste + packaging;
      var foodPct = price ? plateCost / price * 100 : 0;
      var labourWeek = hours * wage * (1 + burden / 100);
      var labourPlate = plates ? labourWeek / plates : 0;
      var fixedWeek = fixed * 12 / 52;
      var fixedPlate = plates ? fixedWeek / plates : 0;
      var contribution = price - plateCost;
      var prime = plateCost + labourPlate;
      var primePct = price ? prime / price * 100 : 0;
      var profitPlate = price - prime - fixedPlate;
      var monthlyProfit = contribution * plates * 52 / 12 - labourWeek * 52 / 12 - fixed;
      var marginLeft = price - plateCost - labourPlate;
      var bePlates = marginLeft > 0 ? fixedWeek / marginLeft : Infinity;
      var priceTarget = target > 0 ? plateCost / (target / 100) : 0;
      var wasteCost = ingredients * plates * 52 * waste / 100 / 12;

      return {
        main: { text: pct(primePct), tone: primePct <= 65 ? 'pos' : (primePct <= 70 ? 'warn' : 'neg') },
        sub: [
          { text: pct(foodPct) + ' food cost', cls: foodPct <= 32 ? '' : (foodPct <= 36 ? 'warn' : 'neg') },
          { text: money(profitPlate) + ' left per plate', cls: profitPlate >= 0 ? 'plain' : 'neg' }
        ],
        metrics: [
          ['Plate cost (with waste)', money(plateCost)],
          ['Food cost', pct(foodPct)],
          ['Labour per plate', money(labourPlate)],
          ['Rent & fixed per plate', money(fixedPlate)],
          ['Profit per plate', money(profitPlate), profitPlate >= 0 ? 'pos' : 'neg'],
          ['Break-even plates / week', isFinite(bePlates) ? numf(Math.ceil(bePlates)) : '—'],
          ['Profit a month', money(monthlyProfit), monthlyProfit >= 0 ? 'pos' : 'neg'],
          ['Price for ' + pct(target, 0) + ' food cost', money(priceTarget)],
          ['Waste a month', money(wasteCost), 'neg']
        ],
        bar: [
          { label: 'Ingredients', value: ingWaste, color: GOLD },
          { label: 'Packaging', value: packaging, color: LIGHT },
          { label: 'Labour', value: labourPlate, color: SLATE },
          { label: 'Rent & fixed', value: fixedPlate, color: BLUE },
          { label: profitPlate >= 0 ? 'Profit' : 'Loss', value: Math.abs(profitPlate), color: profitPlate >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Menu price', money(price)],
          ['Ingredients + ' + pct(waste, 0) + ' waste', '−' + money(ingWaste), 'minus'],
          ['Packaging', '−' + money(packaging), 'minus'],
          ['Labour (' + numf(hours) + ' h × ' + money(wage) + ' + ' + pct(burden, 0) + ')', '−' + money(labourPlate), 'minus'],
          ['Rent & fixed per plate', '−' + money(fixedPlate), 'minus'],
          ['Profit per plate', money(profitPlate), 'total'],
          ['Break-even plates a week', isFinite(bePlates) ? numf(Math.ceil(bePlates)) : '—']
        ],
        verdict: 'Food cost is <b>' + pct(foodPct) + '</b> and prime cost <b>' + pct(primePct) + '</b>, leaving <b>' + money(profitPlate) + '</b> a plate after rent. '
          + (primePct <= 65
            ? 'That is inside the 60–65% line: the rent is covered from <b>' + (isFinite(bePlates) ? numf(Math.ceil(bePlates)) : '—') + ' plates</b> a week.'
            : 'That is above the 60–65% line. A plate at <b>' + money(priceTarget) + '</b> would hold a ' + pct(target, 0) + ' food cost, or about ' + money(Math.max(0, primePct - 65) / 100 * price) + ' of cost has to come out of the recipe or the roster.')
      };
    },

    salonBooth: function () {
      var rent = num('rent'), days = num('days'), clients = num('clients'), ticket = num('ticket');
      var hoursDay = num('hoursDay');
      var product = num('product'), cardPct = num('cardPct'), cardFixed = num('cardFixed');
      var insMonth = num('insMonthly'), suppMonth = num('suppMonthly');
      var commission = num('commission'), wageHour = num('wageHour');

      var revWeek = days * clients * ticket;
      var services = days * clients;
      var productCost = revWeek * product / 100;
      var cardFee = revWeek * cardPct / 100 + services * cardFixed;
      var insWeek = insMonth * 12 / 52;
      var suppWeek = suppMonth * 12 / 52;
      var chairCosts = rent + productCost + cardFee + insWeek + suppWeek;
      var boothWeek = revWeek - chairCosts;
      var hoursWeek = days * hoursDay;
      var boothHourly = hoursWeek ? boothWeek / hoursWeek : 0;
      var commWeek = revWeek * (1 - commission / 100) - insWeek;
      var hourlyWeek = wageHour * hoursWeek;
      var bestWeek = Math.max(boothWeek, commWeek, hourlyWeek);
      var denom = commission / 100 - product / 100 - cardPct / 100 - (ticket > 0 ? cardFixed / ticket : 0);
      var beRev = denom > 0 ? (rent + suppWeek) / denom : Infinity;
      var beClients = (days && ticket) ? beRev / (days * ticket) : Infinity;

      return {
        main: { text: money(boothWeek), tone: boothWeek >= 0 ? 'pos' : 'neg' },
        sub: [
          { text: money(boothWeek * 52 / 12) + ' a month', cls: boothWeek >= 0 ? '' : 'neg' },
          { text: money(boothHourly) + ' an hour', cls: boothHourly >= 0 ? 'plain' : 'neg' }
        ],
        metrics: [
          ['Revenue a week', money(revWeek)],
          ['Chair costs a week', money(chairCosts), 'neg'],
          ['Commission take-home', money(commWeek)],
          ['Hourly take-home', money(hourlyWeek)],
          ['Effective hourly (booth)', money(boothHourly)],
          ['Rent share of revenue', pct(revWeek ? rent / revWeek * 100 : 0)],
          ['Break-even clients / day', isFinite(beClients) ? numf(beClients, 1) : '—'],
          ['Best option a week', money(bestWeek), 'pos']
        ],
        bar: [
          { label: 'Booth rent', value: rent, color: GOLD },
          { label: 'Backbar', value: productCost, color: SLATE },
          { label: 'Card fees', value: cardFee, color: LIGHT },
          { label: 'Insurance & supplies', value: insWeek + suppWeek, color: BLUE },
          { label: boothWeek >= 0 ? 'Take-home' : 'Loss', value: Math.abs(boothWeek), color: boothWeek >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Services (' + numf(services) + ' × ' + money(ticket) + ')', money(revWeek)],
          ['Booth rent', '−' + money(rent), 'minus'],
          ['Backbar & product (' + pct(product, 1) + ')', '−' + money(productCost), 'minus'],
          ['Card fees (' + pct(cardPct, 2) + ' + ' + money(cardFixed) + ')', '−' + money(cardFee), 'minus'],
          ['Insurance & supplies', '−' + money(insWeek + suppWeek), 'minus'],
          ['Take-home a week', money(boothWeek), 'total'],
          ['Commission at ' + pct(commission, 0) + ' a week', money(commWeek)],
          ['Hourly at ' + money(wageHour) + ' × ' + numf(hoursWeek, 1) + ' h', money(hourlyWeek)]
        ],
        verdict: boothWeek >= commWeek
          ? 'The rented chair pays <b>' + money(boothWeek) + '</b> a week — <b>' + money(boothHourly) + ' an hour</b> — about <b>' + money(boothWeek - commWeek) + '</b> more than the ' + pct(commission, 0) + ' commission chair. The two cross at <b>' + (isFinite(beClients) ? numf(beClients, 1) : '—') + ' clients a day</b>; below that the commission offer pays more, and rent keeps coming either way.'
          : 'On this book the commission chair pays <b>' + money(commWeek - boothWeek) + '</b> a week more than renting: <b>' + money(boothHourly) + ' an hour</b> against the split. Booth rent wins above <b>' + (isFinite(beClients) ? numf(beClients, 1) : '—') + ' clients a day</b> at this ticket — fill the chair first, or negotiate the rent.'
      };
    },

    autoshop: function () {
      var partsCost = num('partsCost'), markup = num('markup'), disc = num('partsDiscount');
      var flat = num('flatHours'), door = num('doorRate'), clock = num('clockHours'), techCost = num('techCost');
      var suppPct = num('suppliesPct'), sublet = num('sublet'), taxPct = num('taxPct');
      var fixed = num('fixedMonthly'), days = num('openDays'), bays = num('bays'), target = num('targetGP');

      var partsPrice = partsCost * (1 + markup / 100);
      var partsSold = partsPrice * (1 - disc / 100);
      var partsGP = partsSold - partsCost;
      var partsMargin = partsSold ? partsGP / partsSold * 100 : 0;
      var laborRev = flat * door;
      var laborCost = clock * techCost;
      var laborGP = laborRev - laborCost;
      var supplies = laborRev * suppPct / 100;
      var revenue = partsSold + laborRev + supplies + sublet;
      var gp = partsGP + laborGP + supplies;
      var gpPct = revenue ? gp / revenue * 100 : 0;
      var tax = revenue * taxPct / 100;
      var invoice = revenue + tax;
      var elr = clock ? laborRev / clock : 0;
      var efficiency = clock ? flat / clock * 100 : 0;
      var elrGap = door - elr;
      var fixedDay = days ? fixed / days : 0;
      var carsDay = gp > 0 ? fixedDay / gp : Infinity;
      var perBay = bays ? carsDay / bays : Infinity;
      var laborHoursDay = carsDay * clock;
      var hoursPerBay = bays ? laborHoursDay / bays : Infinity;
      var targetGP = revenue * target / 100;

      return {
        main: { text: money(elr), tone: elr >= door * 0.95 ? 'pos' : (elr >= door * 0.85 ? 'warn' : 'neg') },
        sub: [
          { text: pct(efficiency) + ' labor efficiency', cls: efficiency >= 95 ? '' : (efficiency >= 85 ? 'warn' : 'neg') },
          { text: pct(gpPct) + ' gross profit on the order', cls: 'plain' }
        ],
        metrics: [
          ['Parts sold', money(partsSold)],
          ['Parts gross profit', money(partsGP)],
          ['Parts margin', pct(partsMargin), partsMargin >= 40 ? 'pos' : 'warn'],
          ['Labor revenue', money(laborRev)],
          ['Technician cost', money(laborCost), 'neg'],
          ['ELR vs posted rate', money(elrGap), elrGap > 0 ? 'neg' : 'pos'],
          ['Break-even cars / day', isFinite(carsDay) ? numf(carsDay, 1) : '—'],
          ['Break-even per lift', isFinite(perBay) ? numf(perBay, 2) : '—'],
          ['Labor hours / day', isFinite(laborHoursDay) ? numf(laborHoursDay, 1) + ' h' : '—'],
          ['Hours per lift', isFinite(hoursPerBay) ? numf(hoursPerBay, 1) + ' h' : '—'],
          ['GP against target', money(gp - targetGP), gp >= targetGP ? 'pos' : 'neg'],
          ['Invoice with tax', money(invoice)]
        ],
        bar: [
          { label: 'Parts cost', value: partsCost, color: SLATE },
          { label: 'Labor cost', value: laborCost, color: LIGHT },
          { label: 'Sublet', value: sublet, color: BLUE },
          { label: gp >= 0 ? 'Gross profit' : 'Loss', value: Math.abs(gp), color: gp >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Parts at ' + pct(markup, 0) + ' markup' + (disc ? ' less ' + pct(disc, 0) + ' discount' : ''), money(partsSold)],
          ['Labor ' + numf(flat, 1) + ' h × ' + money(door, 0), money(laborRev)],
          ['Shop supplies (' + pct(suppPct, 0) + ' of labor)', money(supplies)],
          sublet ? ['Sublet at cost', money(sublet)] : null,
          ['Revenue before tax', money(revenue), 'total'],
          ['Parts cost', '−' + money(partsCost), 'minus'],
          ['Tech ' + numf(clock, 2) + ' h × ' + money(techCost, 0) + '/h', '−' + money(laborCost), 'minus'],
          ['Gross profit', money(gp), 'total'],
          ['Gross margin', pct(gpPct)],
          ['Sales tax (passes through)', money(tax)],
          ['Invoice total', money(invoice), 'total']
        ].filter(Boolean),
        verdict: elr < door
          ? 'The rate on the wall is <b>' + money(door, 0) + '</b>, but each clock hour earns <b>' + money(elr) + '</b> — a <b>' + money(elrGap) + '</b> gap, ' + pct(door ? elrGap / door * 100 : 0) + ' of the rate, on every hour the tech is on a car. At ' + numf(laborHoursDay, 1) + ' labor hours a day that is ' + money(elrGap * laborHoursDay) + ' a day, before a part is sold.'
          : 'Each clock hour earns <b>' + money(elr) + '</b>, at or above the ' + money(door, 0) + ' on the wall — the guide time is holding. The shop needs <b>' + (isFinite(carsDay) ? numf(carsDay, 1) : '—') + ' cars a day</b> to carry ' + money(fixed, 0) + ' of fixed cost, ' + (isFinite(perBay) ? numf(perBay, 2) : '—') + ' per lift.'
      };
    },

    processor: function () {
      var revenue = num('revenue'), tickets = num('tickets'), inPerson = num('inPerson'), intl = num('intl'),
          refunds = num('refunds'), cbs = num('chargebacks'), dispute = num('disputeFee'), intlPct = num('intlPct');
      var current = str('current', 'stripe') || 'stripe';
      var inRev = revenue * inPerson / 100;
      var onRev = revenue - inRev;
      var inTx = tickets * inPerson / 100;
      var onTx = tickets - inTx;
      var intlFee = revenue * intl / 100 * intlPct / 100;

      function cardFee(onPct, onFix, inPct, inFix) {
        return onRev * onPct / 100 + onTx * onFix + inRev * inPct / 100 + inTx * inFix + intlFee;
      }
      var stripeFee = cardFee(num('strOnPct'), num('strOnFixed'), num('strInPct'), num('strInFixed'));
      var squareFee = cardFee(num('sqOnPct'), num('sqOnFixed'), num('sqInPct'), num('sqInFixed'));
      var paypalFee = cardFee(num('ppOnPct'), num('ppOnFixed'), num('ppInPct'), num('ppInFixed'));
      var avgTicket = tickets ? revenue / tickets : 0;
      var cbCost = cbs * (avgTicket + dispute);
      var netSales = revenue * (1 - refunds / 100);
      var refunded = revenue * refunds / 100;
      var fees = { stripe: stripeFee, square: squareFee, paypal: paypalFee };
      var names = { stripe: 'Stripe', square: 'Square', paypal: 'PayPal' };
      if (current !== 'stripe' && current !== 'square' && current !== 'paypal') current = 'stripe';
      var best = 'stripe';
      ['square', 'paypal'].forEach(function (n) { if (fees[n] < fees[best]) best = n; });
      var feeSel = fees[current];
      var rateSel = revenue ? feeSel / revenue * 100 : 0;
      var eff = revenue ? (feeSel + cbCost) / revenue * 100 : 0;
      var rateOf = function (n) { return revenue ? fees[n] / revenue * 100 : 0; };
      var bestRate = rateOf(best);
      var savingMonth = feeSel - fees[best];

      return {
        main: { text: pct(eff, 2), tone: current === best ? 'pos' : 'warn' },
        sub: [
          { text: money(feeSel) + ' of fees a month', cls: 'neg' },
          { text: current === best ? 'cheapest of the three on card fees' : money(savingMonth) + ' a month cheaper on ' + names[best], cls: current === best ? 'plain' : 'warn' }
        ],
        metrics: [
          ['List-rate fee', pct(rateSel, 2)],
          ['Stripe', pct(rateOf('stripe'), 2) + ' · ' + money(stripeFee)],
          ['Square', pct(rateOf('square'), 2) + ' · ' + money(squareFee)],
          ['PayPal', pct(rateOf('paypal'), 2) + ' · ' + money(paypalFee)],
          ['Cheapest', names[best] + ' at ' + pct(bestRate, 2), 'pos'],
          ['Annual fees', money(feeSel * 12), 'neg'],
          ['Net payout', money(netSales - feeSel - cbCost)],
          ['Average ticket', money(avgTicket)],
          ['International surcharge', money(intlFee), 'neg'],
          ['Chargebacks', money(cbCost), 'neg']
        ],
        bar: [
          { label: 'Processor fees', value: feeSel, color: GOLD },
          { label: 'Chargebacks', value: cbCost, color: '#FB7185' },
          { label: 'Refunded sales', value: refunded, color: SLATE },
          { label: 'Net payout', value: Math.max(0, netSales - feeSel - cbCost), color: GREEN }
        ],
        lines: [
          ['Card sales', money(revenue)],
          ['In person (' + pct(inPerson, 0) + ' of volume)', money(inRev)],
          ['Stripe on this volume', '−' + money(stripeFee), 'minus'],
          ['Square on this volume', '−' + money(squareFee), 'minus'],
          ['PayPal on this volume', '−' + money(paypalFee), 'minus'],
          ['Chargebacks (' + numf(cbs, 0) + ' × ' + money(avgTicket) + ' + ' + money(dispute) + ')', '−' + money(cbCost), 'minus'],
          ['Refunded sales, fee kept', '−' + money(refunded), 'minus'],
          ['Net payout on ' + names[current], money(netSales - feeSel - cbCost), 'total']
        ],
        verdict: current === best
          ? 'On this mix <b>' + names[current] + '</b> is already the cheapest of the three: <b>' + pct(eff, 2) + '</b> effective against ' + pct(rateSel, 2) + ' of list-rate fees, the rest being chargebacks and international cards. A lower rate would have to come from a paid plan, a different ticket size or a negotiation, not another vendor.'
          : 'You pay <b>' + pct(eff, 2) + '</b> effective on ' + names[current] + ' — ' + pct(rateSel, 2) + ' on the rate card, plus ' + money(cbCost) + ' of chargebacks. The same volume on <b>' + names[best] + '</b> costs ' + money(fees[best]) + ' a month, <b>' + money(savingMonth * 12) + ' a year</b> on card fees alone. Check what the switch does to hardware, plans and payout timing before moving the account.'
      };
    },

    grant: function () {
      var award = num('award'), spent = num('spent'), committed = num('committed'),
          period = num('periodMonths'), elapsed = num('monthsElapsed'),
          adminCap = num('adminCap'), adminRate = num('adminRate'), orgBudget = num('orgBudget');
      var balance = award - spent;
      var available = balance - committed;
      var elapsedSafe = Math.max(elapsed, 1);
      var burn = spent / elapsedSafe;
      var calendarLeft = Math.max(period - elapsed, 0);
      var runway = burn > 0 ? available / burn : Infinity;
      var pace = calendarLeft > 0 ? runway / calendarLeft : Infinity;
      var required = calendarLeft > 0 ? available / calendarLeft : available;
      var projected = burn * period;
      var overrun = projected - award;
      var pctSpent = award ? spent / award * 100 : 0;
      var pctTime = period ? elapsed / period * 100 : 0;
      var shortfall = Math.max(0, burn * calendarLeft - available);
      var surplus = Math.max(0, available - burn * calendarLeft);
      var adminAllowed = award * adminCap / 100;
      var adminCharged = spent * adminRate / 100;
      var adminHead = adminAllowed - adminCharged;
      var grantMonth = period ? award / period : 0;
      var share = orgBudget ? grantMonth / (orgBudget / 12) * 100 : 0;
      var risk = pctSpent > 100 ? 'over' : (pace < 0.9 ? 'fast' : (pace > 1.1 ? 'slow' : 'on'));

      return {
        main: { text: pct(pctSpent), tone: risk === 'on' ? 'pos' : (risk === 'over' ? 'neg' : 'warn') },
        sub: [
          { text: (isFinite(runway) ? numf(runway, 1) : '—') + ' months of runway', cls: risk === 'fast' ? 'neg' : (risk === 'slow' ? 'warn' : '') },
          { text: numf(calendarLeft, 0) + ' months left in the period', cls: 'plain' }
        ],
        metrics: [
          ['Award', money(award)],
          ['Balance', money(balance)],
          ['Committed, not paid', money(committed), 'neg'],
          ['Available', money(available)],
          ['Monthly burn', money(burn)],
          ['Runway', isFinite(runway) ? numf(runway, 2) + ' months' : '—'],
          ['Pace the calendar needs', money(required)],
          ['Projected spend', money(projected)],
          ['Over the award', money(overrun), overrun > 0 ? 'neg' : 'pos'],
          ['Indirect headroom', money(adminHead), adminHead >= 0 ? 'pos' : 'neg'],
          ['Share of the budget', pct(share)]
        ],
        bar: [
          { label: 'Spent', value: spent, color: SLATE },
          { label: 'Committed', value: committed, color: GOLD },
          { label: 'Available', value: Math.max(0, available), color: GREEN }
        ],
        lines: [
          ['Award', money(award)],
          ['Spent to date', '−' + money(spent), 'minus'],
          ['Committed, not yet paid', '−' + money(committed), 'minus'],
          ['Available', money(available), 'total'],
          ['Months used / period', numf(elapsed, 0) + ' of ' + numf(period, 0) + ' (' + pct(pctTime, 0) + ')'],
          ['Burn rate', money(burn) + ' a month'],
          ['Runway at this burn', isFinite(runway) ? numf(runway, 2) + ' months' : '—'],
          ['Pace the calendar needs', money(required) + ' a month'],
          ['Projected to period end', money(projected)],
          ['Indirect allowed / charged', money(adminAllowed) + ' / ' + money(adminCharged)]
        ],
        verdict: risk === 'fast'
          ? '<b>Early-exhaustion risk.</b> ' + pct(pctSpent) + ' of the award is gone with ' + pct(pctTime, 0) + ' of the period used, and ' + money(available) + ' free lasts <b>' + (isFinite(runway) ? numf(runway, 1) : '—') + ' months</b> against ' + numf(calendarLeft, 0) + ' months of program left. At this pace the grant spends ' + money(projected) + ', <b>' + money(overrun) + ' over the award</b>; holding to the end needs the pace to fall to ' + money(required) + ' a month.'
          : risk === 'slow'
            ? '<b>Underspend risk.</b> ' + money(available) + ' free at ' + money(burn) + ' a month lasts <b>' + (isFinite(runway) ? numf(runway, 1) : '—') + ' months</b> against ' + numf(calendarLeft, 0) + ' left, so about ' + money(surplus) + ' would still be unspent when the period closes. Either commit the plan now or ask the funder for a no-cost extension in writing, before the end date.'
            : risk === 'over'
              ? '<b>Over the award.</b> ' + pct(pctSpent) + ' of the award is already spent — ' + money(Math.max(0, -balance)) + ' past it once commitments clear. The funder needs to know before the next report, not after it.'
              : '<b>On pace.</b> ' + pct(pctSpent) + ' of the award against ' + pct(pctTime, 0) + ' of the period, with ' + money(available) + ' free and ' + numf(calendarLeft, 0) + ' months to spend it — about ' + money(required) + ' a month. Indirect has ' + money(adminHead) + ' of headroom under the cap.'
      };
    },

    law: function () {
      var workDays = num('workDays'), hoursDay = num('hoursDay'), recorded = num('recordedHours'),
          billed = num('billedHours'), rate = num('stdRate'), uncollected = num('uncollected'),
          target = num('incomeTarget'), retainer = num('retainer'), drawn = num('drawn'),
          costs = num('costsAdvanced'), trustTarget = num('trustTarget');
      var capacity = workDays * hoursDay;
      var utilization = capacity ? recorded / capacity * 100 : 0;
      var recordedValue = recorded * rate;
      var billedValue = billed * rate;
      var writeDown = recordedValue - billedValue;
      var writeDownPct = recordedValue ? writeDown / recordedValue * 100 : 0;
      var collected = billedValue - uncollected;
      var billingReal = recordedValue ? billedValue / recordedValue * 100 : 0;
      var collectionReal = recordedValue ? collected / recordedValue * 100 : 0;
      var effective = recorded ? collected / recorded : 0;
      var rateGap = rate - effective;
      var trustBalance = retainer - drawn - costs;
      var replenish = Math.max(0, trustTarget - trustBalance);
      var hoursNeeded = effective > 0 ? target / effective : Infinity;
      var writtenHours = recorded - billed;

      return {
        main: { text: money(effective), tone: collectionReal >= 85 ? 'pos' : (collectionReal >= 75 ? 'warn' : 'neg') },
        sub: [
          { text: pct(collectionReal) + ' of recorded value collected', cls: collectionReal >= 85 ? '' : 'warn' },
          { text: pct(utilization) + ' of capacity recorded', cls: 'plain' }
        ],
        metrics: [
          ['Time recorded', numf(recorded, 0) + ' h'],
          ['Time billed', numf(billed, 0) + ' h'],
          ['Time written down', numf(writtenHours, 0) + ' h', 'neg'],
          ['Billed value', money(billedValue)],
          ['Uncollected fees', money(uncollected), 'neg'],
          ['Billing realization', pct(billingReal)],
          ['Collection realization', pct(collectionReal)],
          ['Effective vs standard rate', money(rateGap), 'neg'],
          ['Hours for the target', isFinite(hoursNeeded) ? numf(hoursNeeded, 0) + ' h' : '—'],
          ['Trust balance', money(trustBalance), trustBalance >= trustTarget ? 'pos' : 'neg'],
          ['Replenishment to ask', money(replenish), replenish > 0 ? 'neg' : 'pos']
        ],
        bar: [
          { label: 'Collected', value: collected, color: GREEN },
          { label: 'Written down', value: writeDown, color: GOLD },
          { label: 'Uncollected', value: uncollected, color: RED }
        ],
        lines: [
          ['Recorded ' + numf(recorded, 0) + ' h × ' + money(rate, 0), money(recordedValue)],
          ['Written down before invoice', '−' + money(writeDown), 'minus'],
          ['Billed value', money(billedValue), 'total'],
          ['Uncollected', '−' + money(uncollected), 'minus'],
          ['Collected', money(collected), 'total'],
          ['Effective rate per recorded hour', money(effective)],
          ['Retainer, fees drawn, costs', money(retainer) + ' / ' + money(drawn) + ' / ' + money(costs)],
          ['Trust balance', money(trustBalance)],
          ['Below the floor you keep', money(replenish), replenish > 0 ? 'minus' : '']
        ],
        verdict: 'The hour earns <b>' + money(effective) + '</b> against a ' + money(rate, 0) + ' rate — ' + money(rateGap) + ' gone to write-downs and uncollected fees, ' + pct(rate ? rateGap / rate * 100 : 0) + ' of the rate sheet. '
          + (replenish > 0
            ? 'The trust account holds <b>' + money(trustBalance) + '</b>, ' + money(replenish) + ' below the ' + money(trustTarget, 0) + ' floor: request the top-up now, before the next invoice.'
            : 'The trust account holds <b>' + money(trustBalance) + '</b>, above the ' + money(trustTarget, 0) + ' floor, so no replenishment is due yet.')
      };
    },

    wholesaleVsDtc: function () {
      var retail = num('retail'), cogs = num('cogs'), dtcFulfil = num('dtcFulfil');
      var disc = num('disc'), fee = num('fee'), wship = num('wship'), moq = num('moq');

      var wprice = retail * (1 - disc / 100);
      var feeAmt = wprice * fee / 100;
      var wholesaleNet = wprice - cogs - feeAmt - wship;
      var wholesaleMarginPct = wprice ? wholesaleNet / wprice * 100 : 0;
      var dtcNet = retail - cogs - dtcFulfil;
      var dtcMarginPct = retail ? dtcNet / retail * 100 : 0;
      var moqRevenue = wprice * moq;
      var moqProfit = wholesaleNet * moq;
      var equivDtc = dtcNet > 0 ? moqProfit / dtcNet : (moqProfit > 0 ? Infinity : 0);
      var beWprice, beDiscPct, matchWprice, matchDiscPct;
      if (fee < 100) {
        beWprice = (cogs + wship) / (1 - fee / 100);
        beDiscPct = retail ? (1 - beWprice / retail) * 100 : 0;
        matchWprice = (dtcNet + cogs + wship) / (1 - fee / 100);
        matchDiscPct = retail ? (1 - matchWprice / retail) * 100 : 0;
      } else {
        beWprice = Infinity; beDiscPct = Infinity; matchWprice = Infinity; matchDiscPct = Infinity;
      }
      var unitsPerDtc = wholesaleNet > 0 ? dtcNet / wholesaleNet : Infinity;

      return {
        main: { text: money(wholesaleNet), tone: wholesaleNet >= 0 ? 'pos' : 'neg' },
        sub: [
          { text: pct(wholesaleMarginPct) + ' wholesale margin', cls: wholesaleNet >= 0 ? '' : 'neg' },
          { text: money(dtcNet) + ' DTC net / unit', cls: 'plain' },
          { text: money(moqProfit) + ' per MOQ order', cls: moqProfit >= 0 ? 'plain' : 'neg' }
        ],
        metrics: [
          ['DTC net / unit', money(dtcNet), dtcNet >= 0 ? 'pos' : 'neg'],
          ['DTC margin', pct(dtcMarginPct)],
          ['Wholesale price / unit', money(wprice)],
          ['Faire / platform fee / unit', money(feeAmt), 'neg'],
          ['Wholesale net / unit', money(wholesaleNet), wholesaleNet >= 0 ? 'pos' : 'neg'],
          ['Wholesale margin', pct(wholesaleMarginPct)],
          ['One MOQ order (' + numf(moq) + ' units)', money(moqProfit), moqProfit >= 0 ? 'pos' : 'neg'],
          ['Equals DTC units', numf(equivDtc, 1)],
          ['Break-even discount', isFinite(beDiscPct) ? pct(beDiscPct) : '—']
        ],
        bar: [
          { label: 'Cost to make', value: cogs, color: SLATE },
          { label: 'Faire / platform fee', value: feeAmt, color: GOLD },
          { label: 'Shipping & packaging', value: wship, color: LIGHT },
          { label: wholesaleNet >= 0 ? 'Wholesale profit' : 'Loss', value: Math.abs(wholesaleNet), color: wholesaleNet >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Retail price (DTC)', money(retail)],
          ['Wholesale price (retail − ' + pct(disc, 0) + ')', money(wprice)],
          ['Cost to make (COGS)', '−' + money(cogs), 'minus'],
          ['Faire / platform fee (' + pct(fee, 0) + ')', '−' + money(feeAmt), 'minus'],
          ['Wholesale shipping, packaging, chargebacks', '−' + money(wship), 'minus'],
          ['Wholesale net per unit', money(wholesaleNet), 'total'],
          ['DTC net per unit (after ' + money(dtcFulfil) + ' fees + shipping)', money(dtcNet)],
          ['One MOQ order of ' + numf(moq) + ' units', money(moqProfit)],
          ['Same profit needs this many DTC orders', numf(equivDtc, 1)]
        ],
        verdict: wholesaleNet < 0
          ? 'Every wholesale unit loses <b>' + money(Math.abs(wholesaleNet)) + '</b> — at a ' + numf(moq) + '-unit MOQ that is <b>' + money(Math.abs(moqProfit)) + '</b> a order. A boutique order you lose money on is a paid sample, not a sale. The lowest wholesale price that breaks even is <b>' + (isFinite(beWprice) ? money(beWprice) : '—') + '</b> (a ' + (isFinite(beDiscPct) ? pct(Math.max(0, beDiscPct)) : '—') + ' discount, not ' + pct(disc, 0) + '), or take <b>' + money(Math.abs(wholesaleNet)) + '</b> out of COGS and shipping per unit.'
          : 'At ' + pct(disc, 0) + ' off retail and a ' + pct(fee, 0) + ' Faire fee you keep <b>' + money(wholesaleNet) + '</b> a wholesale unit (<b>' + pct(wholesaleMarginPct) + '</b>), against <b>' + money(dtcNet) + '</b> (' + pct(dtcMarginPct) + ') on your own site. One ' + numf(moq) + '-unit MOQ order earns <b>' + money(moqProfit) + '</b> — the same as <b>' + numf(equivDtc, 1) + ' DTC orders</b>. The discount cannot pass <b>' + (isFinite(beDiscPct) ? pct(beDiscPct) : '—') + '</b> before every wholesale unit loses money.'
      };
    },

    returnsShip: function () {
      var aov = num('aov'), gm = num('gm'), ship = num('ship');
      var retRate = num('retRate'), retCost = num('retCost'), threshold = num('threshold'), target = num('target');

      var grossProfit = aov * gm / 100;
      var retLoss = retRate / 100 * retCost;
      var contrib = grossProfit - ship - retLoss;
      var contribPct = aov ? contrib / aov * 100 : 0;
      var thContrib = threshold * gm / 100 - ship - retLoss;
      var thContribPct = threshold ? thContrib / threshold * 100 : 0;
      var beHurdle = gm > 0 ? (ship + retLoss) / (gm / 100) : Infinity;
      var denom = gm / 100 - target / 100;
      var targetHurdle = denom > 0 ? (ship + retLoss) / denom : Infinity;
      var recommended = isFinite(targetHurdle) ? Math.ceil(targetHurdle / 5 - 1e-9) * 5 : Infinity;
      var maxRetRate = (retCost > 0 && threshold > 0) ? (threshold * gm / 100 - ship) / retCost * 100 : Infinity;
      var recContrib = isFinite(recommended) ? recommended * gm / 100 - ship - retLoss : -Infinity;

      var verdict;
      if (thContrib < 0) {
        verdict = 'At your <b>' + money(threshold, 0) + '</b> threshold, an order right at the line loses <b>' + money(Math.abs(thContrib)) + '</b> after shipping and returns (' + pct(thContribPct) + '). Free shipping only breaks even from <b>' + money(beHurdle) + '</b>; to hold your ' + pct(target, 0) + ' target margin the threshold needs to be at least <b>' + (isFinite(targetHurdle) ? money(targetHurdle) : '—') + '</b> — set it to <b>' + (isFinite(recommended) ? money(recommended, 0) : '—') + '</b>.';
      } else if (thContribPct < target) {
        verdict = 'At your <b>' + money(threshold, 0) + '</b> threshold, an order right at the line still leaves <b>' + money(thContrib) + '</b> (' + pct(thContribPct) + ') — under your ' + pct(target, 0) + ' target. Raising the threshold to <b>' + (isFinite(recommended) ? money(recommended, 0) : '—') + '</b> restores it; a threshold order then leaves <b>' + money(recContrib) + '</b>.';
      } else if (threshold > recommended) {
        verdict = 'Your <b>' + money(threshold, 0) + '</b> threshold is above what the margin needs: an order right at the line leaves <b>' + money(thContrib) + '</b> (' + pct(thContribPct) + '), and free shipping breaks even at <b>' + money(beHurdle) + '</b>. The lowest clean threshold that still holds your ' + pct(target, 0) + ' target is <b>' + (isFinite(recommended) ? money(recommended, 0) : '—') + '</b> — dropping to it pulls more carts over the line without giving up the margin on a threshold order.';
      } else {
        verdict = 'Your <b>' + money(threshold, 0) + '</b> threshold holds: an order right at the line leaves <b>' + money(thContrib) + '</b> (' + pct(thContribPct) + ') against your ' + pct(target, 0) + ' target. Free shipping breaks even at <b>' + money(beHurdle) + '</b>, and an average <b>' + money(aov) + '</b> order leaves <b>' + money(contrib) + '</b> (' + pct(contribPct) + ') after returns.';
      }

      return {
        main: { text: money(contrib), tone: contrib >= 0 ? 'pos' : 'neg' },
        sub: [
          { text: pct(contribPct) + ' contribution margin', cls: contrib >= 0 ? '' : 'neg' },
          { text: money(retLoss) + ' return cost / order', cls: 'plain' },
          { text: 'Threshold ' + money(beHurdle) + ' → ' + (isFinite(recommended) ? money(recommended, 0) : '—'), cls: 'plain' }
        ],
        metrics: [
          ['Contribution after returns', money(contrib), contrib >= 0 ? 'pos' : 'neg'],
          ['Contribution margin', pct(contribPct)],
          ['Return cost / order', money(retLoss), 'neg'],
          ['Break-even free-ship hurdle', money(beHurdle)],
          ['Hurdle for a ' + pct(target, 0) + ' margin', money(targetHurdle)],
          ['Recommended free-ship threshold', isFinite(recommended) ? money(recommended, 0) : '—', 'pos'],
          ['Contribution at your threshold', money(thContrib), thContrib >= 0 ? 'pos' : 'neg'],
          ['Margin at your threshold', pct(thContribPct)],
          ['Max return rate at the threshold', isFinite(maxRetRate) ? pct(maxRetRate) : '—']
        ],
        bar: [
          { label: 'Return cost', value: retLoss, color: PURPLE },
          { label: 'Outbound shipping', value: ship, color: SLATE },
          { label: contrib >= 0 ? 'Contribution' : 'Loss', value: Math.abs(contrib), color: contrib >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Average order value', money(aov)],
          ['Gross profit (' + pct(gm, 0) + ')', money(grossProfit)],
          ['Outbound shipping you absorb', '−' + money(ship), 'minus'],
          ['Returns (' + pct(retRate, 0) + ' × ' + money(retCost) + ')', '−' + money(retLoss), 'minus'],
          ['Contribution after returns', money(contrib), 'total'],
          ['Break-even free-shipping hurdle', money(beHurdle)],
          ['Hurdle for ' + pct(target, 0) + ' margin', money(targetHurdle)],
          ['Recommended threshold', isFinite(recommended) ? money(recommended, 0) : '—'],
          ['Contribution on a threshold order (' + money(threshold, 0) + ')', money(thContrib) + ' · ' + pct(thContribPct)]
        ],
        verdict: verdict
      };
    },

    popupBreakeven: function () {
      var booth = num('booth'), travel = num('travel'), display = num('display');
      var days = num('days'), people = num('staff'), hoursDay = num('hoursDay'), rate = num('staffRate');
      var price = num('avgSale'), cogs = num('cogs'), cardPct = num('cardPct'), cardFixed = num('cardFixed');
      var disc = num('discount'), target = num('target'), stock = num('stock'), sellThru = num('sellThrough');

      var labor = days * people * hoursDay * rate;
      var fixed = booth + travel + display + labor;
      var netPrice = price * (1 - disc / 100);
      var cardFee = netPrice * cardPct / 100 + cardFixed;
      var gp = netPrice - cogs - cardFee;
      var marginPct = netPrice ? gp / netPrice * 100 : 0;
      var beUnits = gp > 0 ? Math.ceil(fixed / gp - 1e-9) : Infinity;
      var targetUnits = gp > 0 ? Math.ceil((fixed + target) / gp - 1e-9) : Infinity;
      var stockNeeded = (gp > 0 && sellThru > 0) ? Math.ceil(targetUnits / (sellThru / 100) - 1e-9) : Infinity;
      var beRevenue = beUnits * netPrice;
      var targetRevenue = targetUnits * netPrice;
      var boothHours = days * hoursDay;
      var salesPerHour = boothHours > 0 ? beUnits / boothHours : Infinity;
      var sold = stock * sellThru / 100;
      var stockProfit = sold * gp - fixed;
      var deadStock = Math.max(0, stock - sold) * cogs;
      var discAmt = price - netPrice;
      var overhead = booth + travel + display;

      var verdict;
      if (gp <= 0) {
        verdict = 'At these numbers a sale does not cover its own card fee and materials, so no volume makes the show pay: <b>' + money(netPrice) + '</b> less <b>' + money(cogs) + '</b> of stock and <b>' + money(cardFee) + '</b> of card fee leaves <b>' + money(gp) + '</b>. Raise the average sale (bundles, a higher-priced hero piece) or cut the material cost before you book the booth.';
      } else if (stockProfit < 0) {
        verdict = 'The show costs <b>' + money(fixed) + '</b> before the first sale, and each <b>' + money(netPrice) + '</b> sale keeps <b>' + money(gp) + '</b> (' + pct(marginPct) + '), so break-even is <b>' + numf(beUnits) + ' sales</b> (' + money(beRevenue) + ') — ' + numf(salesPerHour, 1) + ' sales an hour over ' + numf(boothHours) + ' booth hours. At ' + pct(sellThru, 0) + ' of <b>' + numf(stock) + ' units</b> the table sells ' + numf(sold) + ' pieces and the show still ends <b>' + money(Math.abs(stockProfit)) + ' short</b>: bring at least <b>' + numf(stockNeeded) + ' units</b> for the ' + money(target, 0) + ' target, or cut the fixed cost instead.';
      } else {
        verdict = 'The show costs <b>' + money(fixed) + '</b> before the first sale, and each <b>' + money(netPrice) + '</b> sale keeps <b>' + money(gp) + '</b> (' + pct(marginPct) + '), so break-even is <b>' + numf(beUnits) + ' sales</b> (' + money(beRevenue) + ') — ' + numf(salesPerHour, 1) + ' sales an hour over ' + numf(boothHours) + ' booth hours. <b>' + money(target, 0) + '</b> of profit needs <b>' + numf(targetUnits) + '</b>, and bringing <b>' + numf(stock) + ' units</b> at ' + pct(sellThru, 0) + ' sell-through leaves <b>' + money(stockProfit) + '</b> after the fixed cost; the <b>' + numf(stock - sold) + '</b> units still in the box are <b>' + money(deadStock) + '</b> of stock travelling to the next show.';
      }

      return {
        main: { text: numf(beUnits) + ' units', tone: stockProfit >= 0 ? 'pos' : 'neg' },
        sub: [
          { text: money(gp) + ' net per sale · ' + pct(marginPct), cls: gp >= 0 ? '' : 'neg' },
          { text: money(beRevenue) + ' break-even revenue', cls: 'plain' },
          { text: numf(targetUnits) + ' sales for ' + money(target, 0), cls: 'plain' }
        ],
        metrics: [
          ['Net per sale', money(gp), gp >= 0 ? 'pos' : 'neg'],
          ['Net margin', pct(marginPct)],
          ['Fixed cost of the show', money(fixed)],
          ['Staff hours (' + numf(days * people * hoursDay) + ' h)', money(labor)],
          ['Break-even units', numf(beUnits) + ' units'],
          ['Break-even revenue', money(beRevenue)],
          ['Units for ' + money(target, 0) + ' profit', numf(targetUnits) + ' units'],
          ['Sales per booth hour', numf(salesPerHour, 1)],
          ['Stock to bring at ' + pct(sellThru, 0) + ' sell-through', numf(stockNeeded) + ' units'],
          ['Profit if the stock sells', money(stockProfit), stockProfit >= 0 ? 'pos' : 'neg'],
          ['Capital in unsold stock', money(deadStock)]
        ],
        bar: [
          { label: 'Materials', value: cogs, color: SLATE },
          { label: 'Card fee', value: cardFee, color: LIGHT },
          { label: 'Show discount', value: discAmt, color: PURPLE },
          { label: gp >= 0 ? 'Net per sale' : 'Loss', value: Math.abs(gp), color: gp >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Average sale at the booth', money(price)],
          ['Show-only discount (' + pct(disc, 0) + ')', '−' + money(discAmt), 'minus'],
          ['Materials / COGS', '−' + money(cogs), 'minus'],
          ['Card fee (' + pct(cardPct, 1) + ' + ' + money(cardFixed) + ')', '−' + money(cardFee), 'minus'],
          ['Net per sale', money(gp) + ' · ' + pct(marginPct), 'total'],
          ['Booth, travel & display', money(overhead)],
          ['Staff: ' + numf(days * people * hoursDay) + ' hours at ' + money(rate) + '/h', money(labor)],
          ['Fixed cost of the show', money(fixed), 'total'],
          ['Break-even sales', numf(beUnits) + ' · ' + money(beRevenue)],
          ['Sales for a ' + money(target, 0) + ' profit', numf(targetUnits) + ' · ' + money(targetRevenue)],
          ['Stock to bring at ' + pct(sellThru, 0) + ' sell-through', numf(stockNeeded) + ' units'],
          ['Profit if ' + numf(stock) + ' units sell ' + pct(sellThru, 0), money(stockProfit)],
          ['Capital left in unsold stock', money(deadStock)]
        ],
        verdict: verdict
      };
    },

    handmadeLabor: function () {
      var materials = num('materials'), makeMin = num('makeMin'), designMin = num('designMin'), wage = num('wage');
      var box = num('box'), ribbon = num('ribbon'), cardIn = num('card');
      var bufferPct = num('buffer'), feePct = num('fee'), price = num('price'), targetMargin = num('targetMargin');

      var hours = (makeMin + designMin) / 60;
      var labor = hours * wage;
      var packaging = box + ribbon + cardIn;
      var bufferAmt = (materials + labor) * bufferPct / 100;
      var trueCost = materials + labor + packaging + bufferAmt;
      var floor = feePct < 100 ? trueCost / (1 - feePct / 100) : Infinity;
      var feeAmt = price * feePct / 100;
      var net = price - feeAmt - trueCost;
      var den = 1 - (feePct + targetMargin) / 100;
      var targetPrice = den > 0 ? trueCost / den : Infinity;
      var earned = price - feeAmt - materials - packaging - bufferAmt;
      var actualHourly = hours ? earned / hours : 0;
      var wageGap = hours ? (earned / hours - wage) : 0;
      var marginPct = price ? net / price * 100 : 0;
      var raise = targetPrice - price;
      var timeValue = price ? labor / price * 100 : 0;

      var verdict;
      if (actualHourly < wage) {
        verdict = 'At <b>' + money(price, 0) + '</b> this order pays you <b>' + money(actualHourly) + ' an hour</b> — <b>' + money(Math.abs(wageGap)) + '</b> below the ' + money(wage, 0) + ' you set — and leaves <b>' + money(net) + '</b> after everything. The floor that pays your wage and nothing else is <b>' + money(floor) + '</b>; a ' + pct(targetMargin, 0) + ' margin needs <b>' + money(targetPrice) + '</b> (' + money(Math.abs(raise)) + ' more than you charge). Raise the price to the floor first, then decide whether the ' + pct(targetMargin, 0) + ' is realistic for this piece.';
      } else {
        verdict = 'At <b>' + money(price, 0) + '</b> this order pays you <b>' + money(actualHourly) + ' an hour</b> — ' + money(wageGap) + ' above the ' + money(wage, 0) + ' you set — and leaves <b>' + money(net) + '</b> (' + pct(marginPct) + ') in the business. The floor is <b>' + money(floor) + '</b>, so everything above it is yours; a ' + pct(targetMargin, 0) + ' margin would need <b>' + money(targetPrice) + '</b>, ' + money(raise) + ' more than you charge now.';
      }

      return {
        main: { text: money(actualHourly), tone: actualHourly >= wage ? 'pos' : 'neg' },
        sub: [
          { text: money(wageGap) + ' vs your ' + money(wage, 0) + ' wage', cls: wageGap >= 0 ? '' : 'neg' },
          { text: money(net) + ' net · ' + pct(marginPct), cls: net >= 0 ? 'plain' : 'neg' },
          { text: 'Floor ' + money(floor), cls: 'plain' }
        ],
        metrics: [
          ['True cost per order', money(trueCost)],
          ['Your time (' + numf(hours, 2) + ' h × ' + money(wage, 0) + ')', money(labor)],
          ['Gift box, ribbon & card', money(packaging)],
          ['Rework buffer (' + pct(bufferPct, 0) + ')', money(bufferAmt)],
          ['Floor price (wage only)', money(floor)],
          ['Net profit at ' + money(price, 0), money(net), net >= 0 ? 'pos' : 'neg'],
          ['Net margin', pct(marginPct)],
          ['Actual hourly wage', money(actualHourly), wageGap >= 0 ? 'pos' : 'neg'],
          ['Price for a ' + pct(targetMargin, 0) + ' margin', money(targetPrice)],
          ['Price increase needed', money(raise), raise > 0 ? 'neg' : 'pos']
        ],
        bar: [
          { label: 'Your time', value: labor, color: SLATE },
          { label: 'Materials', value: materials, color: GOLD },
          { label: 'Packaging', value: packaging, color: LIGHT },
          { label: 'Rework buffer', value: bufferAmt, color: PURPLE },
          { label: net >= 0 ? 'Profit' : 'Loss', value: Math.abs(net), color: net >= 0 ? GREEN : RED }
        ],
        lines: [
          ['Materials', money(materials)],
          ['Making ' + numf(makeMin) + ' min + ' + numf(designMin) + ' min messages at ' + money(wage, 0) + '/h', money(labor)],
          ['Gift box, ribbon & card', money(packaging)],
          ['Rework & defect buffer (' + pct(bufferPct, 0) + ' of materials + labour)', money(bufferAmt)],
          ['True cost per order', money(trueCost), 'total'],
          ['Floor price (fee ' + pct(feePct, 1) + ')', money(floor)],
          ['Your price', money(price)],
          ['Fee (' + pct(feePct, 1) + ')', '−' + money(feeAmt), 'minus'],
          ['Net profit', money(net) + ' · ' + pct(marginPct), 'total'],
          ['Actual hourly wage', money(actualHourly) + ' vs ' + money(wage, 0)],
          ['Share of the price that is your time', pct(timeValue)],
          ['Price for a ' + pct(targetMargin, 0) + ' margin', money(targetPrice) + ' (+' + money(raise) + ')']
        ],
        verdict: verdict
      };
    }
  };

  function bePriceCalc(total, beTotal, ship, tax) { return Math.max(0, beTotal - ship - tax); }

  /* ── render ────────────────────────────────────────────────────────── */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function render(res) {
    live = res;
    mainEl.textContent = res.main.text;
    mainEl.className = 'res-value ' + (res.main.tone || '');

    subEl.innerHTML = (res.sub || []).map(function (s) {
      return '<span class="pill ' + (s.cls || '') + '">' + esc(s.text) + '</span>';
    }).join('');

    metricsEl.innerHTML = (res.metrics || []).map(function (m) {
      return '<div class="m"><span>' + esc(m[0]) + '</span><b class="' + (m[2] || '') + '">' + esc(m[1]) + '</b></div>';
    }).join('');

    var bar = res.bar || [];
    if (bar.length) {
      var sum = bar.reduce(function (a, b) { return a + Math.max(0, b.value); }, 0);
      barEl.hidden = false;
      legendEl.hidden = false;
      barEl.innerHTML = bar.filter(function (b) { return b.value > 0; }).map(function (b) {
        var w = sum > 0 ? (Math.max(0, b.value) / sum * 100) : 0;
        return '<i style="width:' + w.toFixed(2) + '%;background:' + b.color + '" title="' + esc(b.label) + '"></i>';
      }).join('');
      legendEl.innerHTML = bar.filter(function (b) { return b.value > 0; }).map(function (b) {
        return '<span><i style="background:' + b.color + '"></i>' + esc(b.label) + '</span>';
      }).join('');
    } else {
      barEl.hidden = true;
      legendEl.hidden = true;
      barEl.innerHTML = '';
      legendEl.innerHTML = '';
    }

    linesEl.innerHTML = (res.lines || []).map(function (l) {
      return '<div class="ln ' + (l[2] || '') + '"><span>' + l[0] + '</span><b>' + esc(l[1]) + '</b></div>';
    }).join('');

    if (res.table) {
      var head = res.table.head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('');
      var rows = res.table.rows.map(function (r) {
        return '<tr' + (r.low ? ' class="low"' : '') + '>' + r.cells.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>';
      }).join('');
      tableEl.innerHTML = '<div class="res-table"><table><thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
    } else {
      tableEl.innerHTML = '';
    }

    if (res.verdict) {
      verdictEl.hidden = false;
      verdictEl.className = 'verdict ' + (res.main.tone === 'neg' ? 'neg' : (res.main.tone === 'warn' ? 'warn' : ''));
      verdictEl.innerHTML = res.verdict;
    } else {
      verdictEl.hidden = true;
      verdictEl.innerHTML = '';
    }
  }

  /* ── amazon weight-band options follow the size tier ───────────────── */
  function syncBands() {
    var tierEl = el('tier'), bandEl = el('band');
    if (!tierEl || !bandEl) return;
    var tier = tierEl.value;
    var keep = bandEl.value;
    var opts = BANDS[tier] || BANDS.large;
    var valid = opts.some(function (o) { return o[0] === keep; });
    var next = valid ? keep : (tier === 'small' ? '8oz' : '12oz');
    bandEl.innerHTML = opts.map(function (o) {
      return '<option value="' + o[0] + '"' + (o[0] === next ? ' selected' : '') + '>' + o[1] + '</option>';
    }).join('');
  }

  /* ── wiring ────────────────────────────────────────────────────────── */
  var KEY = {
    'etsy-fee': 'etsy', 'etsy-offsite-ads': 'etsyOffsite', 'shopify-profit': 'shopify',
    'break-even-roas': 'roas', 'tiktok-shop-fee': 'tiktok', 'amazon-fba-margin': 'amazon',
    'print-on-demand-margin': 'pod', 'handmade-pricing': 'handmade', 'reorder-point': 'reorder',
    '90-day-inventory-cashflow': 'cashflow', 'ebay-fee': 'ebay', 'digital-product-profit': 'digital',
    'owner-operator-cpm': 'ownerOperator', 'hoa-dues-reserve': 'hoaDues',
    'cafe-food-cost': 'cafeFood', 'salon-booth-rent': 'salonBooth',
    'autoshop-labor-markup': 'autoshop', 'payment-processor-fee': 'processor',
    'nonprofit-grant-burn': 'grant', 'law-firm-billable-iolta': 'law',
    'wholesale-vs-dtc-margin': 'wholesaleVsDtc', 'returns-free-shipping': 'returnsShip',
    'popup-craft-fair-breakeven': 'popupBreakeven', 'handmade-labor-packaging': 'handmadeLabor'
  };

  function update() {
    var model = MODELS[KEY[slug]];
    if (!model) return;
    try { render(model()); }
    catch (e) { if (window.console) console.error('calc error', e); }
  }

  var initial = {};
  Array.prototype.forEach.call(form.querySelectorAll('[data-f]'), function (input) {
    initial[input.getAttribute('data-f')] = input.type === 'checkbox' ? input.checked : input.value;
  });

  form.addEventListener('input', update);
  form.addEventListener('change', function (e) {
    if (e.target && e.target.getAttribute('data-f') === 'tier') syncBands();
    update();
  });

  var reset = document.getElementById('reset-btn');
  if (reset) reset.addEventListener('click', function () {
    Object.keys(initial).forEach(function (k) {
      var input = el(k);
      if (!input) return;
      if (input.type === 'checkbox') input.checked = initial[k];
      else input.value = initial[k];
    });
    update();
  });

  var share = document.querySelector('.res-share');
  if (share) share.addEventListener('click', function (e) {
    var act = e.target.getAttribute('data-act');
    if (!act) return;
    if (act === 'print') { window.print(); return; }
    if (act === 'copy' && live) {
      var text = document.querySelector('.res-label').textContent + ': ' + live.main.text;
      if (live.metrics) text += ' — ' + live.metrics.map(function (m) { return m[0] + ' ' + m[1]; }).join(', ');
      text += ' · MarginCraft ' + location.pathname.split('/').pop();
      var done = function () { e.target.textContent = 'Copied'; setTimeout(function () { e.target.textContent = 'Copy result'; }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {});
      } else {
        var ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (err) {}
        document.body.removeChild(ta);
      }
    }
  });

  if (el('tier')) syncBands();
  update();
})();
