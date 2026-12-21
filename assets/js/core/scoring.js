/* 评分引擎：参数归一化 → 33 项自动判定 → 合并手工校正 → 计分与排名。 */
(function (global) {
  "use strict";

  var CC = global.CC = global.CC || {};
  var RULES = CC.RULES;
  var SCORED_RULES = CC.SCORED_RULES;

  var FOREIGN_BRANDS = [
    "大众", "丰田", "本田", "日产", "特斯拉", "宝马", "奔驰", "奥迪", "别克", "福特",
    "现代", "起亚", "沃尔沃", "雷克萨斯", "保时捷", "马自达", "斯柯达", "雪佛兰",
    "凯迪拉克", "林肯", "捷豹", "路虎", "三菱", "铃木", "jeep", "标致", "雪铁龙",
    "菲亚特", "讴歌", "英菲尼迪", "阿尔法罗密欧", "阿尔法·罗密欧", "路特斯",
    "smart", "mini", "迈巴赫", "宾利", "劳斯莱斯", "法拉利", "兰博基尼", "玛莎拉蒂",
    "阿斯顿马丁", "布加迪", "双龙", "雷诺", "欧宝", "西雅特", "捷尼赛思", "genesis",
  ];

  var DOMESTIC_BRANDS = [
    "吉利", "银河", "领克", "极氪", "埃安", "广汽", "传祺", "零跑", "名爵", "mg",
    "上汽", "荣威", "飞凡", "智己", "长安", "启源", "深蓝", "阿维塔", "比亚迪",
    "腾势", "方程豹", "仰望", "奇瑞", "星途", "捷途", "icar", "长城", "哈弗",
    "魏牌", "坦克", "欧拉", "五菱", "宝骏", "红旗", "东风", "岚图", "风行",
    "风神", "小鹏", "蔚来", "乐道", "萤火虫", "理想", "小米", "哪吒", "高合",
    "极狐", "北汽", "极石", "问界", "智界", "享界", "尊界", "江淮", "极越",
    "远航", "合创", "创维", "东南", "海马", "汉龙", "斯威", "宝沃", "观致",
  ];

  var ADAS_CHIPS = [
    { re: /8650/i, tops: 200, name: "高通骁龙 8650" },
    { re: /8620/i, tops: 100, name: "高通骁龙 8620" },
    { re: /8797/i, tops: 300, name: "高通骁龙 8797" },
    { re: /j6p|征程\s*6p/i, tops: 560, name: "地平线征程 6P" },
    { re: /j6m|征程\s*6m/i, tops: 128, name: "地平线征程 6M" },
    { re: /j5|征程\s*5/i, tops: 128, name: "地平线征程 5" },
    { re: /j3|征程\s*3/i, tops: 40, name: "地平线征程 J3" },
    { re: /orin[-\s]?x/i, tops: 254, name: "英伟达 Orin-X" },
    { re: /orin[-\s]?n/i, tops: 84, name: "英伟达 Orin-N" },
    { re: /mdc\s*810/i, tops: 400, name: "华为 MDC 810" },
    { re: /mdc\s*610/i, tops: 200, name: "华为 MDC 610" },
    { re: /a1000/i, tops: 58, name: "黑芝麻 A1000" },
    { re: /eyeq\s*5/i, tops: 24, name: "Mobileye EyeQ5" },
    { re: /fsd/i, tops: 144, name: "特斯拉 FSD" },
  ];

  var COCKPIT_CHIPS = [
    { re: /8295/, pass: true, years: "5 年以上", name: "高通骁龙 8295/8295P" },
    { re: /8195/, pass: true, years: "5 年左右", name: "高通骁龙 8195" },
    { re: /龍鹰\s*6e|龙鹰\s*6e/i, pass: true, years: "5 年左右", name: "龍鹰 6E" },
    { re: /rk3588/i, pass: true, years: "约 4 年", name: "瑞芯微 RK3588" },
    { re: /8155/, pass: false, years: "3–4 年", name: "高通骁龙 8155/8155P" },
    { re: /820a/i, pass: false, years: "3 年左右", name: "高通 820A" },
    { re: /6125|6155|665/, pass: false, years: "3 年左右", name: "入门座舱芯片" },
  ];

  function clean(value) {
    if (value === null || value === undefined) return "";
    return String(value).replace(/\r\n/g, "\n").trim();
  }

  function norm(value) {
    return clean(value)
      .replace(/\s+/g, "")
      .replace(/[（]/g, "(")
      .replace(/[）]/g, ")")
      .replace(/[—–－]/g, "-")
      .toLowerCase();
  }

  function isBlank(value) {
    var text = clean(value);
    if (!text) return true;
    if (/^[-—–－]+$/.test(text)) return true;
    return /^(无|未标注|暂无|待查|不适用|n\/a)$/i.test(text);
  }

  function parseNumber(value) {
    var match = clean(value).match(/-?\d+(?:\.\d+)?/);
    return match ? parseFloat(match[0]) : null;
  }

  function round2(value) {
    return Math.round(value * 100) / 100;
  }

  function findParam(car, names) {
    var candidates = Array.isArray(names) ? names : [names];
    var groups = car && car.params ? car.params : {};
    var groupNames = Object.keys(groups);
    var i;
    var j;
    var key;
    var group;

    for (i = 0; i < candidates.length; i += 1) {
      for (j = 0; j < groupNames.length; j += 1) {
        group = groupNames[j];
        if (Object.prototype.hasOwnProperty.call(groups[group], candidates[i])) {
          return { group: group, name: candidates[i], value: clean(groups[group][candidates[i]]) };
        }
      }
    }

    for (i = 0; i < candidates.length; i += 1) {
      var target = norm(candidates[i]);
      for (j = 0; j < groupNames.length; j += 1) {
        group = groupNames[j];
        var keys = Object.keys(groups[group]);
        for (var k = 0; k < keys.length; k += 1) {
          key = keys[k];
          if (norm(key) === target) {
            return { group: group, name: key, value: clean(groups[group][key]) };
          }
        }
      }
    }

    for (i = 0; i < candidates.length; i += 1) {
      var needle = norm(candidates[i]);
      if (needle.length < 4) continue;
      for (j = 0; j < groupNames.length; j += 1) {
        group = groupNames[j];
        var groupKeys = Object.keys(groups[group]);
        for (var m = 0; m < groupKeys.length; m += 1) {
          key = groupKeys[m];
          var hay = norm(key);
          if (hay.indexOf(needle) !== -1 || (hay.length >= 4 && needle.indexOf(hay) !== -1)) {
            return { group: group, name: key, value: clean(groups[group][key]) };
          }
        }
      }
    }

    return null;
  }

  function getValue(car, names) {
    var found = findParam(car, names);
    return found ? found.value : "";
  }

  function getNumber(car, names) {
    return parseNumber(getValue(car, names));
  }

  function landingInfo(car) {
    var dealer = typeof car.dealerPrice === "number" && car.dealerPrice > 0 ? car.dealerPrice : null;
    var source = "经销商参考价";
    if (dealer === null) {
      var dealerValue = getNumber(car, ["经销商参考价", "经销商报价", "参考价"]);
      if (dealerValue && dealerValue > 0) {
        dealer = dealerValue;
      }
    }
    if (dealer === null) {
      var guide = typeof car.guidePrice === "number" && car.guidePrice > 0 ? car.guidePrice : null;
      if (guide === null) {
        guide = getNumber(car, ["厂商指导价(元)", "厂商指导价", "指导价"]);
      }
      if (guide && guide > 0) {
        dealer = guide;
        source = "厂商指导价（无经销商价）";
      }
    }
    if (dealer === null) {
      return { value: null, dealer: null, source: "" };
    }
    var tax = (dealer / 1.13) * 0.05;
    return { value: round2(dealer + tax + 0.45 + 0.05), dealer: dealer, source: source };
  }

  function landingPrice(car) {
    return landingInfo(car).value;
  }

  function chipTops(chipText) {
    for (var i = 0; i < ADAS_CHIPS.length; i += 1) {
      if (ADAS_CHIPS[i].re.test(chipText)) {
        return ADAS_CHIPS[i];
      }
    }
    return null;
  }

  function cockpitChip(chipText) {
    for (var i = 0; i < COCKPIT_CHIPS.length; i += 1) {
      if (COCKPIT_CHIPS[i].re.test(chipText)) {
        return COCKPIT_CHIPS[i];
      }
    }
    return null;
  }

  function result(status, note, optionalPrice) {
    var item = { status: status, note: note || "" };
    if (optionalPrice !== undefined && optionalPrice !== null && optionalPrice !== "") {
      item.optionalPrice = Number(optionalPrice);
    }
    return item;
  }

  var EVALUATORS = {
    landing: function (car) {
      var info = landingInfo(car);
      if (info.value === null) {
        return result("fail", "缺少价格信息，无法估算落地价");
      }
      var note = "落地约 " + info.value.toFixed(2) + " 万（" + info.source + " " + info.dealer.toFixed(2) + " 万）";
      if (info.value <= 15) {
        if (info.value >= 14.5) note += "，贴预算上限";
        return result("pass", note);
      }
      return result("fail", note);
    },

    width: function (car) {
      var width = getNumber(car, ["宽度(mm)", "车宽(mm)", "车宽"]);
      if (width === null) return result("fail", "未找到车宽参数");
      if (width <= 1920) {
        var note = width + "mm";
        if (width > 1900) note += "（超 1.9m 仅 " + (width - 1900) + "mm，按可接受）";
        return result("pass", note);
      }
      return result("fail", width + "mm，超过 1920mm");
    },

    compact: function (car) {
      var level = getValue(car, ["级别"]);
      if (!level) return result("fail", "未找到级别");
      if (norm(level).indexOf("紧凑型suv") !== -1) return result("pass", level);
      return result("fail", level);
    },

    bev: function (car) {
      var energy = getValue(car, ["能源类型"]);
      if (!energy) return result("fail", "未找到能源类型");
      if (norm(energy).indexOf("纯电") !== -1) return result("pass", energy);
      return result("fail", energy);
    },

    domestic: function (car) {
      var brand = getValue(car, ["厂商"]) || car.brand || "";
      var text = norm(brand);
      if (!text) return result("fail", "厂商未标注，需手工确认");
      for (var i = 0; i < FOREIGN_BRANDS.length; i += 1) {
        if (text.indexOf(norm(FOREIGN_BRANDS[i])) !== -1) {
          return result("fail", brand + "（合资/进口）");
        }
      }
      for (var j = 0; j < DOMESTIC_BRANDS.length; j += 1) {
        if (text.indexOf(norm(DOMESTIC_BRANDS[j])) !== -1) {
          return result("pass", brand);
        }
      }
      return result("fail", brand + "（未识别，按不计分，可手工校正）");
    },

    v800: function (car) {
      var found = findParam(car, ["高压平台（V）", "高压平台(V)", "高压平台"]);
      if (found) {
        var voltage = parseNumber(found.value);
        if (voltage !== null && voltage >= 800) return result("pass", voltage + "V");
        if (found.value && norm(found.value).indexOf("800v") !== -1) return result("pass", found.value);
      }
      return result("fail", found && found.value ? found.value : "400V / 未标注高压平台");
    },

    multilink: function (car) {
      var suspension = getValue(car, ["后悬架类型", "后悬架"]);
      if (!suspension) return result("fail", "未找到后悬架类型");
      if (suspension.indexOf("五连杆") !== -1) return result("pass", suspension);
      return result("fail", suspension);
    },

    frunk: function (car) {
      var volume = getNumber(car, ["前备厢容积(L)", "前备厢容积", "前备箱容积"]);
      if (volume !== null && volume > 0) return result("pass", volume + "L");
      return result("fail", "无前备厢");
    },

    powerTailgate: function (car) {
      var electric = getValue(car, ["电动后备厢", "电动尾门"]);
      var sensor = getValue(car, ["感应后备厢", "感应尾门"]);
      var hasElectric = electric.indexOf("标配") !== -1;
      var hasSensor = sensor.indexOf("标配") !== -1;
      if (hasElectric && hasSensor) return result("pass", "电动 + 感应");
      if (hasElectric) return result("fail", "仅电动，无感应");
      return result("fail", "无电动感应尾门");
    },

    chargeRear: function (car) {
      var fast = getValue(car, ["快充接口位置"]);
      var slow = getValue(car, ["慢充接口位置"]);
      var values = [fast, slow].filter(function (item) {
        return !isBlank(item);
      });
      if (!values.length) return result("fail", "接口位置未标注");
      var hasFront = values.some(function (item) {
        return norm(item).indexOf("前") !== -1;
      });
      if (hasFront) return result("fail", fast || slow);
      var allRear = values.every(function (item) {
        return norm(item).indexOf("后") !== -1;
      });
      if (allRear) return result("pass", fast || slow);
      return result("fail", fast || slow);
    },

    tpms: function (car) {
      var tpms = getValue(car, ["胎压监测功能", "胎压监测"]);
      if (!tpms) return result("fail", "未找到胎压监测");
      if (tpms.indexOf("显示") !== -1) return result("pass", tpms);
      return result("fail", tpms);
    },

    aeb: function (car) {
      var aeb = getValue(car, ["主动刹车/主动安全系统", "主动刹车", "主动安全系统"]);
      if (aeb.indexOf("标配") !== -1) return result("pass", "标配");
      return result("fail", aeb || "未标配");
    },

    aes: function (car) {
      var aeb = getValue(car, ["主动刹车/主动安全系统", "主动刹车", "主动安全系统"]);
      if (aeb.indexOf("标配") !== -1) return result("pass", "同主动刹车，标配");
      return result("fail", aeb || "无主动刹车，按不达标");
    },

    adasChip: function (car) {
      var chip = getValue(car, ["辅助驾驶芯片", "智驾芯片"]);
      if (isBlank(chip) || norm(chip) === "无") return result("fail", "无独立智驾芯片");
      return result("pass", chip);
    },

    tops: function (car) {
      var explicit = getValue(car, ["芯片总算力", "智驾算力", "总算力"]);
      var explicitTops = null;
      var explicitMatch = clean(explicit).match(/(\d+(?:\.\d+)?)\s*(?:tops|tofs)/i);
      if (explicitMatch) {
        explicitTops = parseFloat(explicitMatch[1]);
      } else {
        var bareNumber = parseNumber(explicit);
        if (bareNumber !== null) explicitTops = bareNumber;
      }
      if (explicitTops !== null) {
        if (explicitTops >= 200) return result("pass", "官方 " + explicitTops + " TOPS");
        return result("fail", explicitTops + " TOPS，未达 200");
      }
      var chip = getValue(car, ["辅助驾驶芯片", "智驾芯片"]);
      if (isBlank(chip) || norm(chip) === "无") {
        return result("fail", "未标注智驾芯片与算力");
      }
      var mapped = chipTops(chip);
      if (!mapped) {
        return result("fail", chip + "（算力未标注，按不达标）");
      }
      if (mapped.tops >= 200) {
        return result("pass", mapped.name + " → " + mapped.tops + " TOPS（推算）");
      }
      return result("fail", mapped.name + " → " + mapped.tops + " TOPS，未达 200");
    },

    lidar: function (car) {
      var count = getNumber(car, ["激光雷达数量", "激光雷达个数"]);
      if (count === null || count < 1) return result("fail", "无激光雷达");
      var lines = getValue(car, ["激光雷达线数"]);
      var note = count + " 个";
      if (!isBlank(lines)) note += " / " + lines;
      return result("pass", note);
    },

    cityNoa: function (car) {
      var roads = getValue(car, ["辅助驾驶路段"]);
      if (!roads) return result("fail", "未标注辅助驾驶路段");
      if (roads.indexOf("城市") !== -1) return result("pass", roads);
      return result("fail", roads);
    },

    acousticGlass: function (car) {
      var glass = getValue(car, ["侧窗多层隔音玻璃", "隔音玻璃"]);
      if (!glass || isBlank(glass)) return result("fail", "无隔音玻璃");
      if (/前排|全车|双层/.test(glass)) return result("pass", glass);
      return result("fail", glass);
    },

    frameless: function () {
      return result("skip", "暂不计分（已忽略）");
    },

    mirrorHeat: function (car) {
      var mirror = getValue(car, ["外后视镜功能"]);
      if (mirror.indexOf("后视镜加热") !== -1) return result("pass", "后视镜加热");
      return result("fail", mirror || "无后视镜加热");
    },

    centerScreen: function (car) {
      var size = getNumber(car, ["中控屏幕尺寸", "中控屏尺寸"]);
      if (size === null) return result("fail", "未找到中控屏尺寸");
      if (size >= 15) return result("pass", size + " 英寸");
      return result("fail", size + " 英寸（<15）");
    },

    cockpitChip: function (car) {
      var chip = getValue(car, ["车机智能芯片", "座舱芯片", "车机芯片"]);
      if (isBlank(chip) || /未公布|未标注|无/.test(chip)) return result("fail", "未公布座舱芯片");
      return result("pass", chip);
    },

    cockpitYears: function (car) {
      var chip = getValue(car, ["车机智能芯片", "座舱芯片", "车机芯片"]);
      if (isBlank(chip) || /未公布|未标注|无/.test(chip)) {
        return result("fail", "无法判断（需实测）");
      }
      var mapped = cockpitChip(chip);
      if (!mapped) return result("fail", chip + "（未知芯片，需实测）");
      if (mapped.pass) return result("pass", mapped.years);
      return result("fail", mapped.years);
    },

    steeringHeat: function (car) {
      var value = getValue(car, ["方向盘加热"]);
      if (value.indexOf("标配") !== -1) return result("pass", "标配");
      return result("fail", value || "无");
    },

    hud: function (car) {
      var ar = getValue(car, ["AR-HUD增强现实抬头显示", "AR-HUD"]);
      var hud = getValue(car, ["HUD抬头数字显示", "HUD抬头显示"]);
      if (ar.indexOf("标配") !== -1) {
        var size = getValue(car, ["HUD抬头尺寸"]);
        return result("pass", "AR-HUD" + (!isBlank(size) ? " " + size : ""));
      }
      if (hud.indexOf("标配") !== -1) return result("pass", "HUD 数字显示");
      return result("fail", "无 HUD");
    },

    wireless: function (car) {
      var power = getNumber(car, ["手机无线充电功率", "无线充电功率"]);
      if (power !== null && power >= 50) return result("pass", power + "W");
      if (power !== null) return result("fail", power + "W（<50W）");
      return result("fail", "无无线充电");
    },

    seatHeat: function (car) {
      var seats = getValue(car, ["前排座椅功能"]);
      if (seats.indexOf("加热") !== -1) return result("pass", "前排加热");
      return result("fail", seats || "无座椅加热");
    },

    seatVent: function (car) {
      var seats = getValue(car, ["前排座椅功能"]);
      if (seats.indexOf("通风") !== -1) return result("pass", "前排通风");
      return result("fail", seats || "无座椅通风");
    },

    seatMassage: function (car) {
      var seats = getValue(car, ["前排座椅功能"]);
      if (seats.indexOf("按摩") !== -1) return result("pass", "前排按摩");
      return result("fail", seats || "无座椅按摩");
    },

    speakers: function (car) {
      var raw = getValue(car, ["扬声器数量", "喇叭数量"]);
      if (!raw) return result("fail", "未找到扬声器数量");
      var counts = [];
      var re = /(\d+)\s*喇叭/g;
      var match;
      while ((match = re.exec(raw)) !== null) {
        counts.push(parseInt(match[1], 10));
      }
      if (!counts.length) {
        var single = parseNumber(raw);
        if (single !== null) counts.push(single);
      }
      if (!counts.length) return result("fail", raw);
      var base = counts[0];
      var max = Math.max.apply(null, counts);
      var priceMatch = raw.match(/[(（]\s*(\d+)\s*元\s*[)）]/) || raw.match(/(\d+)\s*元/);
      var price = priceMatch ? parseInt(priceMatch[1], 10) : null;
      if (max >= 8) {
        if (base < 8 && price) {
          return result("pass", "标配 " + base + " 喇叭，选装 " + max + " 喇叭 +" + price + " 元", price);
        }
        return result("pass", "标配 " + max + " 喇叭");
      }
      return result("fail", raw);
    },

    heatPump: function (car) {
      var value = getValue(car, ["热泵空调"]);
      if (value.indexOf("标配") !== -1) return result("pass", "标配");
      return result("fail", value || "无热泵空调");
    },

    rearVent: function (car) {
      var value = getValue(car, ["后座出风口", "后排空调出风口"]);
      if (value.indexOf("标配") !== -1) return result("pass", "标配");
      return result("fail", value || "无后排出风口");
    },

    amap: function (car) {
      var brand = getValue(car, ["地图品牌", "车机地图"]);
      if (brand.indexOf("高德") !== -1) return result("pass", "高德");
      return result("fail", brand || "未标注地图品牌");
    },

    carplay: function (car) {
      var link = getValue(car, ["手机互联/映射", "手机互联", "手机映射"]);
      if (/carplay|carlink/i.test(link)) return result("pass", link);
      return result("fail", link || "无 CarPlay / CarLink");
    },

    catl: function (car) {
      var cells = getValue(car, ["电芯品牌", "电池品牌"]);
      if (cells.indexOf("宁德时代") !== -1) return result("pass", cells);
      return result("skip", cells || "非宁德时代");
    },
  };

  RULES.forEach(function (rule) {
    if (!EVALUATORS[rule.id]) {
      EVALUATORS[rule.id] = function () {
        return result("skip", "暂无判定逻辑");
      };
    }
  });

  function evaluateCar(car) {
    var overrides = (car && car.overrides) || {};
    return RULES.map(function (rule) {
      var auto = EVALUATORS[rule.id](car);
      var override = overrides[rule.id];
      var status = auto.status;
      var note = auto.note;
      var optionalPrice = auto.optionalPrice;
      var manual = false;

      if (override && override.status && override.status !== "auto") {
        status = override.status;
        manual = true;
        if (override.note) note = override.note;
        if (override.optionalPrice !== undefined && override.optionalPrice !== null && override.optionalPrice !== "") {
          optionalPrice = Number(override.optionalPrice);
        }
      }

      return {
        id: rule.id,
        group: rule.group,
        label: rule.label,
        desc: rule.desc,
        scored: rule.scored,
        status: status,
        note: note || "",
        optionalPrice: optionalPrice,
        manual: manual,
      };
    });
  }

  function activeRules(focus) {
    return SCORED_RULES.filter(function (rule) {
      return !focus || focus[rule.id] !== false;
    });
  }

  function computeRanking(cars, focus) {
    var active = activeRules(focus);
    var activeIds = {};
    active.forEach(function (rule) {
      activeIds[rule.id] = true;
    });

    var rows = (cars || []).map(function (car) {
      var evaluated = evaluateCar(car);
      var pass = 0;
      var fail = 0;
      var skipped = 0;
      var unmet = [];
      evaluated.forEach(function (item) {
        if (!activeIds[item.id]) return;
        if (item.status === "pass") {
          pass += 1;
        } else if (item.status === "fail") {
          fail += 1;
          unmet.push({ id: item.id, label: item.label, note: item.note });
        } else {
          skipped += 1;
        }
      });
      return {
        car: car,
        rows: evaluated,
        score: pass,
        total: active.length,
        fail: fail,
        skipped: skipped,
        unmet: unmet,
        landing: landingPrice(car),
      };
    });

    rows.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      var la = a.landing === null ? Number.POSITIVE_INFINITY : a.landing;
      var lb = b.landing === null ? Number.POSITIVE_INFINITY : b.landing;
      if (la !== lb) return la - lb;
      var na = (a.car.name || "") + (a.car.trim || "");
      var nb = (b.car.name || "") + (b.car.trim || "");
      return na.localeCompare(nb, "zh-CN");
    });

    var lastScore = null;
    var lastLanding = null;
    var rank = 0;
    rows.forEach(function (row, index) {
      var same = row.score === lastScore && row.landing === lastLanding;
      if (!same) rank = index + 1;
      row.rank = rank;
      lastScore = row.score;
      lastLanding = row.landing;
    });

    return { rows: rows, total: active.length, activeRules: active };
  }

  function scoreMap(cars, focus) {
    var map = {};
    computeRanking(cars, focus).rows.forEach(function (row) {
      map[row.car.id] = { score: row.score, total: row.total, rank: row.rank };
    });
    return map;
  }

  CC.scoring = {
    clean: clean,
    norm: norm,
    isBlank: isBlank,
    parseNumber: parseNumber,
    findParam: findParam,
    getValue: getValue,
    getNumber: getNumber,
    landingInfo: landingInfo,
    landingPrice: landingPrice,
    chipTops: chipTops,
    cockpitChip: cockpitChip,
    evaluateCar: evaluateCar,
    activeRules: activeRules,
    computeRanking: computeRanking,
    scoreMap: scoreMap,
    hasPrice: function (car) {
      return landingPrice(car) !== null;
    },
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined" && module.exports) {
  module.exports = globalThis.CC.scoring;
}
