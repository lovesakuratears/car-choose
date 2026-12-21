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

  /* 芯片型号与算力统一来自 data/chips.js（含官方来源、别名与双芯组合）。 */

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

  /* 数值标准的生效边界：max 取「阈值 + 容差」，min 取「阈值 - 容差」（不低于 0）。 */
  function numericLimit(ruleId, standards) {
    var rule = CC.RULE_MAP && CC.RULE_MAP[ruleId];
    var def = rule && rule.numeric;
    if (!def) return null;
    var current = standards && standards[ruleId];
    var value = current && typeof current.value === "number" && !Number.isNaN(current.value) ? current.value : def.value;
    var tolerance = current && typeof current.tolerance === "number" && !Number.isNaN(current.tolerance) ? current.tolerance : def.tolerance;
    var limit = def.direction === "max" ? value + tolerance : Math.max(0, value - tolerance);
    return {
      direction: def.direction,
      unit: def.unit,
      target: def.target,
      value: value,
      tolerance: tolerance,
      limit: round2(limit),
      custom: value !== def.value || tolerance !== def.tolerance,
    };
  }

  function standardSuffix(std) {
    if (!std || !std.custom) return "";
    return (
      "，自定义 " +
      (std.direction === "max" ? "≤" : "≥") +
      std.limit +
      std.unit +
      "（阈值 " +
      std.value +
      " ± " +
      std.tolerance +
      "）"
    );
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
    var lib = CC.chips;
    if (!lib) return null;
    var hit = lib.find(chipText, "adas");
    if (!hit) return null;
    return { name: hit.label, tops: hit.tops, chip: hit.chip, count: hit.count };
  }

  function cockpitChip(chipText) {
    var lib = CC.chips;
    if (!lib) return null;
    var hit = lib.find(chipText, "cockpit");
    if (!hit || !hit.chip) return null;
    return {
      pass: Boolean(hit.chip.yearsPass),
      years: hit.chip.years || "",
      basis: hit.chip.androidYearsBasis || "",
      estimated: Boolean(hit.chip.androidYearsBasis),
      name: hit.chip.name,
    };
  }

  /* 「芯片总算力」显式值：支持 508 TOPS、2×254 TOPS、200 三种写法 */
  function explicitTops(value) {
    var text = clean(value);
    if (!text) return null;
    var multi = text.match(/(\d+)\s*[×x*]\s*(\d+(?:\.\d+)?)\s*(?:tops|tofs)/i);
    if (multi) return parseFloat(multi[1]) * parseFloat(multi[2]);
    var match = text.match(/(\d+(?:\.\d+)?)\s*(?:tops|tofs)/i);
    if (match) return parseFloat(match[1]);
    return parseNumber(text);
  }

  function result(status, note, optionalPrice) {
    var item = { status: status, note: note || "" };
    if (optionalPrice !== undefined && optionalPrice !== null && optionalPrice !== "") {
      item.optionalPrice = Number(optionalPrice);
    }
    return item;
  }

  var EVALUATORS = {
    landing: function (car, standards) {
      var info = landingInfo(car);
      if (info.value === null) {
        return result("unknown", "未标注价格，无法估算落地价");
      }
      var std = numericLimit("landing", standards);
      var note = "落地约 " + info.value.toFixed(2) + " 万（" + info.source + " " + info.dealer.toFixed(2) + " 万）";
      if (info.value <= std.limit) {
        if (info.value >= 14.5 && !std.custom) note += "，贴预算上限";
        return result("pass", note + standardSuffix(std));
      }
      return result("fail", note + standardSuffix(std));
    },

    width: function (car, standards) {
      var width = getNumber(car, ["宽度(mm)", "车宽(mm)", "车宽"]);
      if (width === null) return result("unknown", "未标注车宽");
      var std = numericLimit("width", standards);
      if (width <= std.limit) {
        var note = width + "mm";
        if (std.custom) {
          note += "，自定义 ≤" + std.limit + "mm（阈值 " + std.value + " ± " + std.tolerance + "）";
        } else if (width > 1900) {
          note += "（超 1.9m 仅 " + (width - 1900) + "mm，按可接受）";
        }
        return result("pass", note);
      }
      return result("fail", width + "mm，超过 " + std.limit + "mm" + standardSuffix(std));
    },

    compact: function (car) {
      var level = getValue(car, ["级别"]);
      if (!level) return result("unknown", "未标注级别");
      if (norm(level).indexOf("紧凑型suv") !== -1) return result("pass", level);
      return result("fail", level);
    },

    bev: function (car) {
      var energy = getValue(car, ["能源类型"]);
      if (!energy) return result("unknown", "未标注能源类型");
      if (norm(energy).indexOf("纯电") !== -1) return result("pass", energy);
      return result("fail", energy);
    },

    domestic: function (car) {
      var brand = getValue(car, ["厂商"]) || car.brand || "";
      var text = norm(brand);
      if (!text) return result("unknown", "未标注厂商，需手工确认");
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
      return result("unknown", brand + "（未识别厂商，可手工校正）");
    },

    v800: function (car, standards) {
      var found = findParam(car, ["高压平台（V）", "高压平台(V)", "高压平台"]);
      if (!found) return result("unknown", "未标注高压平台");
      var std = numericLimit("v800", standards);
      var voltage = parseNumber(found.value);
      if (voltage === null && norm(found.value).indexOf("800v") !== -1) voltage = 800;
      if (voltage !== null && voltage >= std.limit) return result("pass", voltage + "V" + standardSuffix(std));
      return result("fail", (found.value || "400V") + standardSuffix(std));
    },

    multilink: function (car) {
      var found = findParam(car, ["后悬架类型", "后悬架"]);
      if (!found || isBlank(found.value)) return result("unknown", "未标注后悬架类型");
      if (found.value.indexOf("五连杆") !== -1) return result("pass", found.value);
      return result("fail", found.value);
    },

    frunk: function (car) {
      var found = findParam(car, ["前备厢容积(L)", "前备厢容积", "前备箱容积"]);
      if (!found) return result("unknown", "未标注前备厢");
      var volume = parseNumber(found.value);
      if (volume !== null && volume > 0) return result("pass", volume + "L");
      return result("fail", "无前备厢");
    },

    powerTailgate: function (car) {
      var electricFound = findParam(car, ["电动后备厢", "电动尾门"]);
      var sensorFound = findParam(car, ["感应后备厢", "感应尾门"]);
      if (!electricFound && !sensorFound) return result("unknown", "未标注尾门配置");
      var hasElectric = electricFound && electricFound.value.indexOf("标配") !== -1;
      var hasSensor = sensorFound && sensorFound.value.indexOf("标配") !== -1;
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
      if (!values.length) return result("unknown", "未标注接口位置");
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
      var found = findParam(car, ["胎压监测功能", "胎压监测"]);
      if (!found || isBlank(found.value)) return result("unknown", "未标注胎压监测");
      if (found.value.indexOf("显示") !== -1) return result("pass", found.value);
      return result("fail", found.value);
    },

    aeb: function (car) {
      var found = findParam(car, ["主动刹车/主动安全系统", "主动刹车", "主动安全系统"]);
      if (!found || isBlank(found.value)) return result("unknown", "未标注主动刹车");
      if (found.value.indexOf("标配") !== -1) return result("pass", "标配");
      return result("fail", found.value);
    },

    aes: function (car) {
      var found = findParam(car, ["主动刹车/主动安全系统", "主动刹车", "主动安全系统"]);
      if (!found || isBlank(found.value)) return result("unknown", "未标注主动刹车，无法判定 AES");
      if (found.value.indexOf("标配") !== -1) return result("pass", "同主动刹车，标配");
      return result("fail", "无主动刹车，按不达标");
    },

    adasChip: function (car) {
      var found = findParam(car, ["辅助驾驶芯片", "智驾芯片"]);
      if (!found || isBlank(found.value)) return result("unknown", "未标注智驾芯片");
      if (norm(found.value) === "无") return result("fail", "无独立智驾芯片");
      return result("pass", found.value);
    },

    tops: function (car, standards) {
      var explicit = getValue(car, ["芯片总算力", "智驾算力", "总算力"]);
      var explicitValue = explicitTops(explicit);
      var std = numericLimit("tops", standards);
      if (explicitValue !== null && explicitValue > 0) {
        var label = /推算/.test(explicit) ? "参数标注" : "官方";
        if (explicitValue >= std.limit) {
          return result("pass", label + " " + explicitValue + " TOPS" + standardSuffix(std));
        }
        return result("fail", label + " " + explicitValue + " TOPS，未达 " + std.limit + standardSuffix(std));
      }
      var chip = getValue(car, ["辅助驾驶芯片", "智驾芯片"]);
      if (isBlank(chip) || norm(chip) === "无") {
        return result("unknown", "未标注智驾芯片与算力");
      }
      var mapped = chipTops(chip);
      if (!mapped) {
        return result("unknown", chip + "（算力未标注）");
      }
      if (mapped.tops === null || mapped.tops === undefined) {
        return result("unknown", mapped.name + "（官方未公开算力）");
      }
      if (mapped.tops >= std.limit) {
        return result("pass", mapped.name + " → " + mapped.tops + " TOPS（推算）" + standardSuffix(std));
      }
      return result("fail", mapped.name + " → " + mapped.tops + " TOPS，未达 " + std.limit + standardSuffix(std));
    },

    lidar: function (car, standards) {
      var found = findParam(car, ["激光雷达数量", "激光雷达个数"]);
      if (!found) return result("unknown", "未标注激光雷达");
      var std = numericLimit("lidar", standards);
      var count = parseNumber(found.value);
      if (count === null) return result("fail", "无激光雷达");
      if (count < std.limit) {
        return result("fail", count + " 个，少于标准 ≥" + std.limit + standardSuffix(std));
      }
      var lines = getValue(car, ["激光雷达线数"]);
      var note = count + " 个";
      if (!isBlank(lines)) note += " / " + lines;
      return result("pass", note + standardSuffix(std));
    },

    cityNoa: function (car) {
      var found = findParam(car, ["辅助驾驶路段"]);
      if (!found || isBlank(found.value)) return result("unknown", "未标注辅助驾驶路段");
      if (found.value.indexOf("城市") !== -1) return result("pass", found.value);
      return result("fail", found.value);
    },

    acousticGlass: function (car) {
      var found = findParam(car, ["侧窗多层隔音玻璃", "隔音玻璃"]);
      if (!found || isBlank(found.value)) return result("unknown", "未标注隔音玻璃");
      if (/前排|全车|双层/.test(found.value)) return result("pass", found.value);
      return result("fail", found.value);
    },

    frameless: function () {
      return result("skip", "暂不计分（已忽略）");
    },

    mirrorHeat: function (car) {
      var found = findParam(car, ["外后视镜功能"]);
      if (!found || isBlank(found.value)) return result("unknown", "未标注外后视镜功能");
      if (found.value.indexOf("后视镜加热") !== -1) return result("pass", "后视镜加热");
      return result("fail", found.value);
    },

    centerScreen: function (car, standards) {
      var size = getNumber(car, ["中控屏幕尺寸", "中控屏尺寸"]);
      if (size === null) return result("unknown", "未标注中控屏尺寸");
      var std = numericLimit("centerScreen", standards);
      if (size >= std.limit) return result("pass", size + " 英寸" + standardSuffix(std));
      return result("fail", size + " 英寸（<" + std.limit + "）" + standardSuffix(std));
    },

    cockpitChip: function (car) {
      var found = findParam(car, ["车机智能芯片", "座舱芯片", "车机芯片"]);
      if (!found || isBlank(found.value) || /未公布|未标注|无/.test(found.value)) {
        return result("unknown", "未公布座舱芯片");
      }
      return result("pass", found.value);
    },

    cockpitYears: function (car) {
      var found = findParam(car, ["车机智能芯片", "座舱芯片", "车机芯片"]);
      if (!found || isBlank(found.value) || /未公布|未标注|无/.test(found.value)) {
        return result("unknown", "未公布芯片，无法判断（需实测）");
      }
      var mapped = cockpitChip(found.value);
      if (!mapped) return result("unknown", found.value + "（未知芯片，需实测）");
      if (!mapped.years) return result("unknown", mapped.name + "（暂无流畅年限估算）");
      var note = mapped.years + (mapped.estimated ? "（估算）" : "");
      var evaluated = result(mapped.pass ? "pass" : "fail", note);
      if (mapped.basis) evaluated.basis = mapped.basis;
      return evaluated;
    },

    steeringHeat: function (car) {
      var found = findParam(car, ["方向盘加热"]);
      if (!found || isBlank(found.value)) return result("unknown", "未标注方向盘加热");
      if (found.value.indexOf("标配") !== -1) return result("pass", "标配");
      return result("fail", found.value);
    },

    hud: function (car) {
      var arFound = findParam(car, ["AR-HUD增强现实抬头显示", "AR-HUD"]);
      var hudFound = findParam(car, ["HUD抬头数字显示", "HUD抬头显示"]);
      if (!arFound && !hudFound) return result("unknown", "未标注 HUD");
      if (arFound && arFound.value.indexOf("标配") !== -1) {
        var size = getValue(car, ["HUD抬头尺寸"]);
        return result("pass", "AR-HUD" + (!isBlank(size) ? " " + size : ""));
      }
      if (hudFound && hudFound.value.indexOf("标配") !== -1) return result("pass", "HUD 数字显示");
      return result("fail", "无 HUD");
    },

    wireless: function (car, standards) {
      var found = findParam(car, ["手机无线充电功率", "无线充电功率"]);
      if (!found) return result("unknown", "未标注无线充电");
      var std = numericLimit("wireless", standards);
      var power = parseNumber(found.value);
      if (power !== null && power >= std.limit) return result("pass", power + "W" + standardSuffix(std));
      if (power !== null) return result("fail", power + "W（<" + std.limit + "W）" + standardSuffix(std));
      return result("fail", "无无线充电");
    },

    seatHeat: function (car) {
      var found = findParam(car, ["前排座椅功能"]);
      if (!found) return result("unknown", "未标注座椅功能");
      if (found.value.indexOf("加热") !== -1) return result("pass", "前排加热");
      return result("fail", found.value);
    },

    seatVent: function (car) {
      var found = findParam(car, ["前排座椅功能"]);
      if (!found) return result("unknown", "未标注座椅功能");
      if (found.value.indexOf("通风") !== -1) return result("pass", "前排通风");
      return result("fail", found.value);
    },

    seatMassage: function (car) {
      var found = findParam(car, ["前排座椅功能"]);
      if (!found) return result("unknown", "未标注座椅功能");
      if (found.value.indexOf("按摩") !== -1) return result("pass", "前排按摩");
      return result("fail", found.value);
    },

    speakers: function (car, standards) {
      var raw = getValue(car, ["扬声器数量", "喇叭数量"]);
      if (!raw) return result("unknown", "未标注扬声器数量");
      var std = numericLimit("speakers", standards);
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
      if (!counts.length) return result("unknown", raw);
      var base = counts[0];
      var max = Math.max.apply(null, counts);
      var priceMatch = raw.match(/[(（]\s*(\d+)\s*元\s*[)）]/) || raw.match(/(\d+)\s*元/);
      var price = priceMatch ? parseInt(priceMatch[1], 10) : null;
      if (max >= std.limit) {
        if (base < std.limit && price) {
          return result("pass", "标配 " + base + " 喇叭，选装 " + max + " 喇叭 +" + price + " 元" + standardSuffix(std), price);
        }
        return result("pass", "标配 " + max + " 喇叭" + standardSuffix(std));
      }
      return result("fail", raw + standardSuffix(std));
    },

    heatPump: function (car) {
      var found = findParam(car, ["热泵空调"]);
      if (!found || isBlank(found.value)) return result("unknown", "未标注热泵空调");
      if (found.value.indexOf("标配") !== -1) return result("pass", "标配");
      return result("fail", found.value);
    },

    rearVent: function (car) {
      var found = findParam(car, ["后座出风口", "后排空调出风口"]);
      if (!found || isBlank(found.value)) return result("unknown", "未标注后排出风口");
      if (found.value.indexOf("标配") !== -1) return result("pass", "标配");
      return result("fail", found.value);
    },

    amap: function (car) {
      var found = findParam(car, ["地图品牌", "车机地图"]);
      if (!found || isBlank(found.value)) return result("unknown", "未标注地图品牌");
      if (found.value.indexOf("高德") !== -1) return result("pass", "高德");
      return result("fail", found.value);
    },

    carplay: function (car) {
      var found = findParam(car, ["手机互联/映射", "手机互联", "手机映射"]);
      if (!found || isBlank(found.value)) return result("unknown", "未标注手机互联");
      if (/carplay|carlink/i.test(found.value)) return result("pass", found.value);
      return result("fail", found.value);
    },

    catl: function (car) {
      var found = findParam(car, ["电芯品牌", "电池品牌"]);
      if (!found || isBlank(found.value)) return result("skip", "未标注电芯品牌");
      if (found.value.indexOf("宁德时代") !== -1) return result("pass", found.value);
      return result("skip", found.value);
    },
  };

  RULES.forEach(function (rule) {
    if (!EVALUATORS[rule.id]) {
      EVALUATORS[rule.id] = function () {
        return result("skip", "暂无判定逻辑");
      };
    }
  });

  function infoValue(car, row) {
    var kind = row.kind;
    var found;
    var text = "";
    var missing = false;

    function explicitAbsent(names, absentText) {
      found = findParam(car, names);
      if (!found) {
        missing = true;
        return "未标注";
      }
      if (isBlank(found.value)) return absentText;
      return found.value;
    }

    switch (kind) {
      case "brand":
        text = getValue(car, ["厂商"]) || car.brand || "";
        break;
      case "level":
        text = getValue(car, ["级别"]) || car.level || "";
        break;
      case "guidePrice": {
        var guide = typeof car.guidePrice === "number" ? car.guidePrice : getNumber(car, ["厂商指导价(元)", "厂商指导价"]);
        text = guide === null ? "" : guide.toFixed(2);
        break;
      }
      case "dealerPrice": {
        var dealer = typeof car.dealerPrice === "number" ? car.dealerPrice : getNumber(car, ["经销商参考价", "经销商报价"]);
        text = dealer === null ? "" : dealer.toFixed(2);
        break;
      }
      case "landing": {
        var landing = landingPrice(car);
        text = landing === null ? "" : landing.toFixed(2);
        break;
      }
      case "size": {
        var length = getNumber(car, ["长度(mm)"]);
        var width = getNumber(car, ["宽度(mm)"]);
        var height = getNumber(car, ["高度(mm)"]);
        if (length !== null && width !== null && height !== null) {
          text = length + "×" + width + "×" + height;
        }
        break;
      }
      case "width": {
        var bodyWidth = getNumber(car, ["宽度(mm)"]);
        text = bodyWidth === null ? "" : String(bodyWidth);
        break;
      }
      case "range":
        text = getValue(car, ["CLTC纯电续航里程(km)", "CLTC纯电续航里程"]);
        break;
      case "battery":
        text = getValue(car, ["电池能量(kWh)", "电池容量(kWh)"]);
        break;
      case "cells":
        text = getValue(car, ["电芯品牌", "电池品牌"]);
        break;
      case "chargeTime": {
        var hours = getNumber(car, ["快充时间(小时)", "快充时间"]);
        var rawTime = getValue(car, ["快充时间(小时)", "快充时间"]);
        if (hours !== null && hours > 0 && !/分钟|小时/.test(rawTime)) {
          text = Math.round(hours * 60) + " 分钟（30→80%）";
        } else {
          text = rawTime;
        }
        break;
      }
      case "wheelbase":
        text = getValue(car, ["轴距(mm)"]);
        break;
      case "trunk":
        text = getValue(car, ["后备厢容积(L)"]);
        break;
      case "frunkVolume":
        text = explicitAbsent(["前备厢容积(L)", "前备厢容积"], "无");
        break;
      case "powerTailgate":
        text = explicitAbsent(["电动后备厢", "电动尾门"], "无");
        break;
      case "sensorTailgate":
        text = explicitAbsent(["感应后备厢", "感应尾门"], "无");
        break;
      case "adasSystem":
        text = explicitAbsent(["辅助驾驶系统"], "无");
        break;
      case "adasRoads":
        text = explicitAbsent(["辅助驾驶路段"], "未标注");
        break;
      case "cockpitSystem": {
        found = findParam(car, ["车机系统"]);
        if (!found) {
          missing = true;
          text = "未标注";
        } else if (isBlank(found.value) || /^\d+$/.test(found.value)) {
          missing = true;
          text = "未标注";
        } else {
          text = found.value;
        }
        break;
      }
      case "centerScreen": {
        found = findParam(car, ["中控屏幕尺寸", "中控屏尺寸"]);
        text = found ? found.value : "";
        break;
      }
      case "phoneLink":
        text = explicitAbsent(["手机互联/映射", "手机互联", "手机映射"], "无");
        break;
      case "wirelessPower":
        text = explicitAbsent(["手机无线充电功率", "无线充电功率"], "无");
        break;
      default:
        text = "";
        break;
    }

    text = clean(text);
    if (!text || isBlank(text) || /未标注|未公布|无法判断|待查|暂无/.test(text)) {
      missing = true;
    }
    return { text: text || "未标注", missing: missing };
  }

  function evaluateCar(car, standards) {
    var overrides = (car && car.overrides) || {};
    return RULES.map(function (rule) {
      var auto = EVALUATORS[rule.id](car, standards);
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
        basis: manual ? "" : auto.basis || "",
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

  function computeRanking(cars, focus, standards) {
    var active = activeRules(focus);
    var activeIds = {};
    active.forEach(function (rule) {
      activeIds[rule.id] = true;
    });

    var rows = (cars || []).map(function (car) {
      var evaluated = evaluateCar(car, standards);
      var pass = 0;
      var fail = 0;
      var skipped = 0;
      var unmet = [];
      evaluated.forEach(function (item) {
        if (!activeIds[item.id]) return;
        if (item.status === "pass") {
          pass += 1;
        } else if (item.status === "fail" || item.status === "unknown") {
          fail += 1;
          unmet.push({ id: item.id, label: item.label, note: item.note, basis: item.basis || "", status: item.status });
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

  function scoreMap(cars, focus, standards) {
    var map = {};
    computeRanking(cars, focus, standards).rows.forEach(function (row) {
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
    numericLimit: numericLimit,
    standardSuffix: standardSuffix,
    evaluateCar: evaluateCar,
    infoValue: infoValue,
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
