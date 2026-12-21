/* 评分规则元数据：33 个计分项 + 2 个非计分标记（与 选车对比.xlsx 评分明细/评分口径一致）。
   自动判定实现见 core/scoring.js；本文件只描述规则，便于导出与渲染。 */
(function (global) {
  "use strict";

  var RULES = [
    {
      id: "landing",
      group: "基础信息",
      label: "落地 ≤15 万（预算内）",
      desc: "落地参考估算 = 经销商参考价 + 购置税（车价/1.13×5%）+ 保险约 0.45 万 + 上牌杂费 0.05 万；≤15 万计分。",
      scored: true,
      numeric: { direction: "max", value: 15, tolerance: 0, unit: "万", target: "落地参考价", step: 0.1 },
    },
    {
      id: "width",
      group: "基础信息",
      label: "车宽 ≤1920mm（1.9m 左右，超 20mm 内可接受）",
      desc: "用户要 1.9m 左右且尽量小于，≤1920mm 视为可接受（仅超 1.9m 约 20mm），计 1 分。",
      scored: true,
      numeric: { direction: "max", value: 1900, tolerance: 20, unit: "mm", target: "车宽", step: 10 },
    },
    {
      id: "compact",
      group: "基础信息",
      label: "属于紧凑型 SUV",
      desc: "取汽车之家「级别」字段：紧凑型SUV=是；小型SUV/中型SUV=否。",
      scored: true,
    },
    {
      id: "bev",
      group: "基础信息",
      label: "是否纯电",
      desc: "能源类型为纯电动计分；燃油、插混、增程不计分。",
      scored: true,
    },
    {
      id: "domestic",
      group: "基础信息",
      label: "是否国产",
      desc: "自主品牌计分；合资/进口品牌不计分；无法识别的厂商按不计分并提示手工校正。",
      scored: true,
    },
    {
      id: "v800",
      group: "三电与续航",
      label: "800V 高压平台",
      desc: "「高压平台(V)」标 800V，或参数明确标注 800V 才计分；400V 或未标注记 0。",
      scored: true,
      numeric: { direction: "min", value: 800, tolerance: 0, unit: "V", target: "高压平台", step: 50 },
    },
    {
      id: "multilink",
      group: "车身与空间",
      label: "后悬架 / 是否五连杆",
      desc: "后悬架类型为「五连杆式独立悬架」才计分；多连杆、扭力梁记 0。",
      scored: true,
    },
    {
      id: "frunk",
      group: "车身与空间",
      label: "有前备箱",
      desc: "前备厢容积 > 0 计分。",
      scored: true,
    },
    {
      id: "powerTailgate",
      group: "车身与空间",
      label: "电动感应尾门（齐全）",
      desc: "需同时具备「电动后备厢」与「感应后备厢」，仅电动不计分。",
      scored: true,
    },
    {
      id: "chargeRear",
      group: "三电与续航",
      label: "充电接口在车后侧",
      desc: "快/慢充接口位于车后侧（左后/右后）计分；车头侧记 0。",
      scored: true,
    },
    {
      id: "tpms",
      group: "车身与空间",
      label: "胎压监测是否显示",
      desc: "胎压显示计分；胎压报警记 0。",
      scored: true,
    },
    {
      id: "aeb",
      group: "智驾",
      label: "AEB 主动刹车",
      desc: "「主动刹车/主动安全系统」标配即计分。",
      scored: true,
    },
    {
      id: "aes",
      group: "智驾",
      label: "AES（按主动刹车判定）",
      desc: "按用户口径：AES 等同主动刹车/主动安全，标配主动刹车即计分。",
      scored: true,
    },
    {
      id: "adasChip",
      group: "智驾",
      label: "辅助驾驶芯片型号",
      desc: "参数表给出独立智驾芯片型号即计分；空白或「无」记 0。",
      scored: true,
    },
    {
      id: "tops",
      group: "智驾",
      label: "芯片算力 ≥200 TOPS",
      desc: "严格口径：≥200 TOPS 才计分。J6M 128T 不达标、J3 5T 不达标；高通 8650 按 200 计；双芯按单颗算力×颗数（2×Orin-X = 508）；未标注记 0。",
      scored: true,
      numeric: { direction: "min", value: 200, tolerance: 0, unit: "TOPS", target: "芯片算力", step: 50 },
    },
    {
      id: "lidar",
      group: "智驾",
      label: "激光雷达",
      desc: "激光雷达数量 ≥1 计分。",
      scored: true,
      numeric: { direction: "min", value: 1, tolerance: 0, unit: "个", target: "激光雷达数量", step: 1 },
    },
    {
      id: "cityNoa",
      group: "智驾",
      label: "支持城市路段（城市 NOA）",
      desc: "「辅助驾驶路段」含城市路段计分。",
      scored: true,
    },
    {
      id: "acousticGlass",
      group: "舒适配置",
      label: "隔音玻璃",
      desc: "「侧窗多层隔音玻璃」前排或全车计分。",
      scored: true,
    },
    {
      id: "frameless",
      group: "车身与空间",
      label: "无边框车门（暂不计分）",
      desc: "暂不处理：不参与计分、不计入缺失项，灰显「暂不计分」，日后可恢复计分。",
      scored: false,
    },
    {
      id: "mirrorHeat",
      group: "舒适配置",
      label: "后视镜加热",
      desc: "「外后视镜功能」含后视镜加热计分。",
      scored: true,
    },
    {
      id: "centerScreen",
      group: "座舱车机",
      label: "中控屏 ≥15 英寸",
      desc: "中控屏对角尺寸 ≥15 英寸计分（14.6 英寸记 0）。",
      scored: true,
      numeric: { direction: "min", value: 15, tolerance: 0, unit: "英寸", target: "中控屏尺寸", step: 0.1 },
    },
    {
      id: "cockpitChip",
      group: "座舱车机",
      label: "座舱车机芯片（有公开型号）",
      desc: "参数表公开座舱芯片型号即计分；未公布记 0。",
      scored: true,
    },
    {
      id: "cockpitYears",
      group: "座舱车机",
      label: "车机可流畅用 ≥4 年",
      desc: "按芯片性能等级、内存/系统版本支持与公开评测，估算安卓系统流畅状态下的使用年限（非官方参数）：≥4 年计分，8295/8775/8797 约 5–7 年，8155 约 3–4 年；估算依据见芯片库，未收录芯片保持未知。",
      scored: true,
    },
    {
      id: "steeringHeat",
      group: "舒适配置",
      label: "方向盘加热",
      desc: "方向盘加热标配计分。",
      scored: true,
    },
    {
      id: "hud",
      group: "舒适配置",
      label: "HUD 抬头显示",
      desc: "HUD 数字显示或 AR-HUD 标配计分。",
      scored: true,
    },
    {
      id: "wireless",
      group: "座舱车机",
      label: "无线充电 ≥50W",
      desc: "手机无线充电功率 ≥50W 计分；无此配置记 0。",
      scored: true,
      numeric: { direction: "min", value: 50, tolerance: 0, unit: "W", target: "无线充电功率", step: 10 },
    },
    {
      id: "seatHeat",
      group: "舒适配置",
      label: "座椅加热",
      desc: "前排座椅功能含加热计分。",
      scored: true,
    },
    {
      id: "seatVent",
      group: "舒适配置",
      label: "座椅通风",
      desc: "前排座椅功能含通风计分。",
      scored: true,
    },
    {
      id: "seatMassage",
      group: "舒适配置",
      label: "座椅按摩",
      desc: "前排座椅功能含按摩计分。",
      scored: true,
    },
    {
      id: "speakers",
      group: "舒适配置",
      label: "扬声器 ≥8 个",
      desc: "标配 ≥8 计分；标配不足但可选装升级到 ≥8 同样计分，并注明「选装 +X 元」。",
      scored: true,
      numeric: { direction: "min", value: 8, tolerance: 0, unit: "个", target: "扬声器数量", step: 1 },
    },
    {
      id: "heatPump",
      group: "舒适配置",
      label: "热泵空调",
      desc: "热泵空调标配计分。",
      scored: true,
    },
    {
      id: "rearVent",
      group: "舒适配置",
      label: "后排空调出风口",
      desc: "后座出风口标配计分。",
      scored: true,
    },
    {
      id: "amap",
      group: "座舱车机",
      label: "车机地图为高德",
      desc: "地图品牌为高德计分，百度记 0。",
      scored: true,
    },
    {
      id: "carplay",
      group: "座舱车机",
      label: "支持 CarPlay 或 CarLink",
      desc: "手机互联/映射含 CarPlay 或 CarLink 任一即计分。",
      scored: true,
    },
    {
      id: "catl",
      group: "三电与续航",
      label: "宁德时代电池（单独标记）",
      desc: "电芯品牌含宁德时代（含时代一汽）单独标记；不计分。",
      scored: false,
    },
  ];

  var RULE_MAP = {};
  RULES.forEach(function (rule) {
    RULE_MAP[rule.id] = rule;
  });

  var SCORED_RULES = RULES.filter(function (rule) {
    return rule.scored;
  });

  /* 带数值阈值的判定项：阈值与容差可由用户在评分页调整。 */
  var NUMERIC_RULES = RULES.filter(function (rule) {
    return Boolean(rule.numeric);
  });

  var STANDARD_DEFAULTS = {};
  NUMERIC_RULES.forEach(function (rule) {
    STANDARD_DEFAULTS[rule.id] = { value: rule.numeric.value, tolerance: rule.numeric.tolerance };
  });

  /* 与 选车对比.xlsx「我的关注」逐行对应：分组、顺序、信息行与计分行一致。 */
  var FOCUS_LAYOUT = [
    {
      group: "基础信息",
      rows: [
        { info: { id: "brand", label: "厂商品牌", kind: "brand", desc: "汽车之家厂商字段。" } },
        { info: { id: "level", label: "级别", kind: "level", desc: "汽车之家级别字段。" } },
        { rule: "compact" },
        { rule: "bev" },
        { rule: "domestic" },
        { info: { id: "guide", label: "指导价（万元）", kind: "guidePrice", desc: "厂商指导价。" } },
        { info: { id: "dealer", label: "经销商参考价（万元）", kind: "dealerPrice", desc: "经销商参考价；没有时用指导价。" } },
        { info: { id: "landing", label: "落地参考估算（万元）", kind: "landing", desc: "经销商价 + 购置税 + 保险 + 上牌杂费估算。" } },
        { rule: "landing" },
        { info: { id: "size", label: "车身尺寸 长×宽×高（mm）", kind: "size", desc: "长度×宽度×高度。" } },
        { info: { id: "width", label: "车宽（mm）", kind: "width", desc: "车身宽度。" } },
        { rule: "width" },
      ],
    },
    {
      group: "三电与续航",
      rows: [
        { info: { id: "range", label: "CLTC 纯电续航（km）", kind: "range", desc: "CLTC 纯电续航里程。" } },
        { info: { id: "battery", label: "电池容量（kWh）", kind: "battery", desc: "电池能量。" } },
        { info: { id: "cells", label: "电芯品牌", kind: "cells", desc: "电芯品牌。" } },
        { rule: "catl" },
        { rule: "v800" },
        { info: { id: "chargeTime", label: "快充时间（30→80%）", kind: "chargeTime", desc: "快充时间，小时换算为分钟。" } },
        { rule: "chargeRear" },
      ],
    },
    {
      group: "车身与空间",
      rows: [
        { info: { id: "wheelbase", label: "轴距（mm）", kind: "wheelbase", desc: "轴距。" } },
        { info: { id: "trunk", label: "后备厢容积（L）", kind: "trunk", desc: "后备厢容积。" } },
        { info: { id: "frunk", label: "前备厢容积（L）", kind: "frunkVolume", desc: "前备厢容积，无则显示「无」。" } },
        { rule: "frunk" },
        { rule: "multilink" },
        { info: { id: "powerTailgate", label: "电动后备厢", kind: "powerTailgate", desc: "电动后备厢配置。" } },
        { info: { id: "sensorTailgate", label: "感应后备厢", kind: "sensorTailgate", desc: "感应后备厢配置。" } },
        { rule: "powerTailgate" },
        { rule: "tpms" },
        { rule: "frameless" },
      ],
    },
    {
      group: "智驾",
      rows: [
        { info: { id: "adas", label: "辅助驾驶系统", kind: "adasSystem", desc: "辅助驾驶系统名称。" } },
        { info: { id: "roads", label: "辅助驾驶路段", kind: "adasRoads", desc: "辅助驾驶可用路段。" } },
        { rule: "cityNoa" },
        { rule: "adasChip" },
        { rule: "tops" },
        { rule: "lidar" },
        { rule: "aeb" },
        { rule: "aes" },
      ],
    },
    {
      group: "座舱车机",
      rows: [
        { info: { id: "cockpit", label: "车机系统", kind: "cockpitSystem", desc: "车机系统名称。" } },
        { rule: "cockpitChip" },
        { rule: "cockpitYears" },
        { info: { id: "screen", label: "中控屏尺寸", kind: "centerScreen", desc: "中控屏尺寸。" } },
        { rule: "centerScreen" },
        { rule: "amap" },
        { info: { id: "phoneLink", label: "手机互联 / 映射", kind: "phoneLink", desc: "CarPlay / CarLink / HiCar。" } },
        { rule: "carplay" },
        { info: { id: "wireless", label: "手机无线充电功率", kind: "wirelessPower", desc: "手机无线充电功率。" } },
        { rule: "wireless" },
      ],
    },
    {
      group: "舒适配置",
      rows: [
        { rule: "acousticGlass" },
        { rule: "mirrorHeat" },
        { rule: "steeringHeat" },
        { rule: "hud" },
        { rule: "seatHeat" },
        { rule: "seatVent" },
        { rule: "seatMassage" },
        { rule: "speakers" },
        { rule: "heatPump" },
        { rule: "rearVent" },
      ],
    },
  ];

  var FOCUS_ROWS = [];
  FOCUS_LAYOUT.forEach(function (section) {
    section.rows.forEach(function (entry) {
      if (entry.rule) {
        var rule = RULE_MAP[entry.rule];
        FOCUS_ROWS.push({
          id: rule.id,
          type: rule.scored ? "scored" : rule.id === "catl" ? "marker" : "skip",
          group: section.group,
          label: rule.label,
          desc: rule.desc,
          scored: rule.scored,
        });
      } else {
        var info = entry.info;
        FOCUS_ROWS.push({
          id: "info-" + info.id,
          type: "info",
          group: section.group,
          label: info.label,
          desc: info.desc || "信息项，不参与计分。",
          scored: false,
          kind: info.kind,
        });
      }
    });
  });

  var FOCUS_ROW_MAP = {};
  FOCUS_ROWS.forEach(function (row) {
    FOCUS_ROW_MAP[row.id] = row;
  });

  var FOCUS_GROUPS = FOCUS_LAYOUT.map(function (section) {
    return section.group;
  });

  global.CC = global.CC || {};
  global.CC.RULES = RULES;
  global.CC.RULE_MAP = RULE_MAP;
  global.CC.SCORED_RULES = SCORED_RULES;
  global.CC.RULE_GROUPS = ["基础信息", "三电与续航", "车身与空间", "智驾", "座舱车机", "舒适配置"];
  global.CC.FOCUS_ROWS = FOCUS_ROWS;
  global.CC.FOCUS_ROW_MAP = FOCUS_ROW_MAP;
  global.CC.FOCUS_GROUPS = FOCUS_GROUPS;
  global.CC.NUMERIC_RULES = NUMERIC_RULES;
  global.CC.STANDARD_DEFAULTS = STANDARD_DEFAULTS;
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    RULES: globalThis.CC.RULES,
    RULE_MAP: globalThis.CC.RULE_MAP,
    SCORED_RULES: globalThis.CC.SCORED_RULES,
    RULE_GROUPS: globalThis.CC.RULE_GROUPS,
    FOCUS_ROWS: globalThis.CC.FOCUS_ROWS,
    FOCUS_ROW_MAP: globalThis.CC.FOCUS_ROW_MAP,
    FOCUS_GROUPS: globalThis.CC.FOCUS_GROUPS,
    NUMERIC_RULES: globalThis.CC.NUMERIC_RULES,
    STANDARD_DEFAULTS: globalThis.CC.STANDARD_DEFAULTS,
  };
}
