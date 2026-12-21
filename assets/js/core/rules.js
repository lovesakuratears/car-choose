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
    },
    {
      id: "width",
      group: "基础信息",
      label: "车宽 ≤1920mm",
      desc: "用户要 1.9m 左右且尽量小于，≤1920mm 视为可接受（仅超 1.9m 约 20mm），计 1 分。",
      scored: true,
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
      desc: "严格口径：≥200 TOPS 才计分。J6M 128T 不达标、J3 约 40T 不达标；高通 8650 按 200 计；未标注记 0。",
      scored: true,
    },
    {
      id: "lidar",
      group: "智驾",
      label: "激光雷达",
      desc: "激光雷达数量 ≥1 计分。",
      scored: true,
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
      desc: "8295/8295P、龍鹰 6E、RK3588 等近两年平台计分；8155P 约 3–4 年记 0；未公布记 0。",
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

  global.CC = global.CC || {};
  global.CC.RULES = RULES;
  global.CC.RULE_MAP = RULE_MAP;
  global.CC.SCORED_RULES = SCORED_RULES;
  global.CC.RULE_GROUPS = ["基础信息", "三电与续航", "车身与空间", "智驾", "座舱车机", "舒适配置"];
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    RULES: globalThis.CC.RULES,
    RULE_MAP: globalThis.CC.RULE_MAP,
    SCORED_RULES: globalThis.CC.SCORED_RULES,
    RULE_GROUPS: globalThis.CC.RULE_GROUPS,
  };
}
