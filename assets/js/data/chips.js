/* 车载芯片算力库：按型号收录官方 INT8 TOPS、别名与来源，支持双芯组合（2×Orin-X = 508）。
   口径说明：
   - tops 为单颗芯片公开算力，单位和精度按来源标注；未公开的型号 tops 为 null，不臆造。
   - basis: official=厂商官方资料；industry=厂商口径/行业通行口径（产品页未给 TOPS）；third-party=第三方报告；project=本项目既定口径；unpublished=未公开。
   - 座舱芯片用 years/yearsPass 供「车机可流畅用 ≥4 年」判定，不用来参与智驾算力评分。
   - years 是「安卓系统流畅状态下」的预计使用年限估算（非官方寿命参数），判断依据见 androidYearsBasis。 */
(function (global) {
  "use strict";

  var CC = global.CC = global.CC || {};

  var SRC = {
    orin: "https://developer.download.nvidia.com/drive/docs/nvidia-drive-agx-orin-platform-for-developers.pdf",
    thor: "https://developer.download.nvidia.com/drive/docs/nvidia-drive-agx-thor-platform-for-developers.pdf",
    thorBlog: "https://developer.nvidia.com/blog/accelerate-autonomous-vehicle-development-with-the-nvidia-drive-agx-thor-developer-kit",
    orinN: "https://epaper.cena.com.cn/pc/attachment/202404/26/8a06705f-0166-4b8b-9d74-0ae3d91a69f9.pdf",
    orinN2: "https://evkx.net/models/byd/seal_06_gt/seal_06_gt_520/specifications/",
    j6: "https://www.horizon.auto/solutions/horizon-journey/horizon-journey6?tp=1",
    j6m: "https://www.horizon.auto/news/press/365",
    j5: "https://www.horizon.auto/news/product/222",
    j3: "https://www.horizon.auto/news/partnership/216",
    mbly10k: "https://www.sec.gov/Archives/edgar/data/1910139/000110465923030588/mbly-20221231x10k.htm",
    eyeq5: "https://d1io3yog0oux5.cloudfront.net/_d1f953999e1db5b167d3415a97785365/intel/news/2018-05-17_If_You_Can_Drive_in_Jerusalem_You_Can_Drive_156.pdf",
    eyeq6: "https://ir.mobileye.com/news-releases/news-release-details/meet-eyeqr6-our-most-advanced-driver-assistance-chips-yet",
    eyeq6Num: "https://pdf.dfcfw.com/pdf/H301_AP202304031585033491_1.pdf",
    mdc610: "https://new.qq.com/rain/a/20231201A01M5Q00",
    ascend: "https://www.eet-china.com/mp/a368661.html",
    ascend310: "https://m.36kr.com/p/3322025045829894",
    mdc810: "https://dxobs.obs.cn-north-1.myhuaweicloud.com/dxzk/2023/01/hua-wei-chan-ye-lian-shen-du-xi-lie-yan-jiu-hua-wei-zao-che.pdf",
    q8650: "https://www.qualcomm.com/content/dam/qcomm-martech/dm-assets/documents/Efficient-Heterogeneous-Compute-Architecture-for-ADAS-ECUs.pdf",
    q8295: "https://m.eeworld.com.cn/news_mp/aes/a417928.jspx",
    q8155: "https://www.vzkoo.com/read/4629806644371394560.html",
    q8775: "https://www.eet-china.com/mp/a439379.html",
    q8797: "https://www.researchandmarkets.com/reports/6178139/autonomous-driving-domain-controller-central",
    q8620: "https://www.qualcomm.cn/news/blogs/2025/04/blog-2025-04-22",
    a1000: "https://www.blacksesame.com/zh/huashan-a1000/",
    a1000family: "https://pdf.dfcfw.com/pdf/H3_AP202505131672327853_1.pdf",
    a2000: "https://ishare.ifeng.com/c/s/v0029-_lHhg85OjayWPo5gDTq7yUgNbRdQf-_8goyaC1cr5XI__",
    tda4vm: "https://www.ti.com/cn/lit/ds/symlink/tda4vm.pdf",
    tda4vh: "https://www.ti.com/product-category/microcontrollers-processors/microprocessors-dsp/overview.html?contentId=163181",
    fsd: "https://36kr.com/p/4084804867795591",
    fsdNum: "https://pdf.dfcfw.com/pdf/H301_AP202405141633041314_1.pdf",
    hw4: "https://www.eet-china.com/mp/a541466.html"
  };

  /* 顺序敏感：同一段文本命中多个别名时，取出现位置最靠前者；位置相同时取本表靠前的型号。
     因此更具体的型号（A1000 Pro / EyeQ6H / TDA4VH / Orin-N）必须排在其泛型号之前。 */
  var CHIPS = [
    /* ---------- NVIDIA ---------- */
    {
      id: "nvidia-orin-n",
      name: "NVIDIA Orin-N",
      vendor: "NVIDIA",
      roles: ["adas"],
      tops: 84,
      basis: "official",
      topsNote: "单颗 INT8；汽车之家常写作「英伟达 Drive Orin」，对应 Orin-N 84 TOPS",
      aliases: ["orin-n", "orinn", "driveorinn", "英伟达orinn", "driveorin", "nvidiadriveorin"],
      blockedBy: ["orin-x", "orinx"],
      sources: [
        { label: "中国电子报：NVIDIA DRIVE Orin 标注 84 TOPS（Orin-N）", url: SRC.orinN },
        { label: "EVKX 车型参数：NVIDIA DRIVE Orin N — 84 TOPS", url: SRC.orinN2 }
      ]
    },
    {
      id: "nvidia-orin-x",
      name: "NVIDIA Orin-X",
      vendor: "NVIDIA",
      roles: ["adas"],
      tops: 254,
      basis: "official",
      topsNote: "单颗 INT8；2×Orin-X = 508 TOPS",
      aliases: ["orin-x", "orinx", "driveorin-x", "英伟达orin", "orin"],
      sources: [
        { label: "NVIDIA DRIVE AGX Orin 开发者平台：Up to 254 INT8 TOPS", url: SRC.orin },
        { label: "NVIDIA DRIVE AGX Thor 文档对比：Orin SoC up to 254 INT8 TFLOPS", url: SRC.thorBlog }
      ]
    },
    {
      id: "nvidia-thor",
      name: "NVIDIA Thor",
      vendor: "NVIDIA",
      roles: ["adas", "cockpit"],
      tops: 1000,
      basis: "official",
      topsNote: "单颗 up to 1,000 INT8 TOPS（2,000 FP4 TFLOPS）",
      years: "约 6–8 年",
      yearsPass: true,
      androidYearsBasis: "2025 年旗舰舱驾一体平台，1000 TOPS 面向长期 OTA；按顶规座舱 6 年以上估算，官方未给寿命数据",
      aliases: ["thor", "driveagxthor", "drivethor", "雷神thor"],
      sources: [
        { label: "NVIDIA DRIVE AGX Thor 开发者平台：Up to 1,000 INT8 TOPS | 2,000 FP4 FLOPS", url: SRC.thor },
        { label: "NVIDIA 开发者博客：Thor SoC up to 1,000 INT8 TFLOPS", url: SRC.thorBlog }
      ]
    },
    {
      id: "nvidia-xavier",
      name: "NVIDIA Xavier",
      vendor: "NVIDIA",
      roles: ["adas"],
      tops: 30,
      basis: "industry",
      topsNote: "上一代平台，30 TOPS（INT8）",
      aliases: ["xavier", "tegraxavier"],
      sources: [
        { label: "东方财富行业报告：Tegra Xavier 30 TOPS", url: SRC.a1000family }
      ]
    },

    /* ---------- 地平线 征程 ---------- */
    {
      id: "horizon-j6p",
      name: "地平线征程 6P",
      vendor: "地平线",
      roles: ["adas"],
      tops: 560,
      basis: "official",
      topsNote: "单颗 INT8；J6P 为征程 6 旗舰",
      aliases: ["j6p", "征程6p", "journey6p"],
      sources: [
        { label: "地平线官网 征程 6 系列：560 TOPS", url: SRC.j6 },
        { label: "MarkLines：Journey 6P 560 TOPS、18 核 CPU", url: "https://www.marklines.com/en/top500/horizon" }
      ]
    },
    {
      id: "horizon-j6m",
      name: "地平线征程 6M",
      vendor: "地平线",
      roles: ["adas"],
      tops: 128,
      basis: "official",
      topsNote: "单颗 INT8；2×J6M = 256 TOPS",
      aliases: ["j6m", "征程6m", "journey6m"],
      sources: [
        { label: "地平线官网新闻：征程 6M 具备 128 TOPS", url: SRC.j6m },
        { label: "地平线官网 征程 6 系列：128 TOPS", url: SRC.j6 }
      ]
    },
    {
      id: "horizon-j6e",
      name: "地平线征程 6E",
      vendor: "地平线",
      roles: ["adas"],
      tops: 80,
      basis: "official",
      topsNote: "单颗 INT8",
      aliases: ["j6e", "征程6e", "journey6e"],
      sources: [
        { label: "地平线官网 征程 6 系列：80 TOPS", url: SRC.j6 }
      ]
    },
    {
      id: "horizon-j6b",
      name: "地平线征程 6B",
      vendor: "地平线",
      roles: ["adas"],
      tops: 10,
      basis: "official",
      topsNote: "官方写「10+ TOPS」，按 10 TOPS 保守计入",
      aliases: ["j6b", "征程6b", "journey6b"],
      sources: [
        { label: "地平线官网 征程 6 系列：10+ TOPS", url: SRC.j6 }
      ]
    },
    {
      id: "horizon-j6l",
      name: "地平线征程 6L",
      vendor: "地平线",
      roles: ["adas"],
      tops: null,
      basis: "unpublished",
      topsNote: "官方仅公布系列覆盖 10–560 TOPS，未单独公布 6L 算力",
      aliases: ["j6l", "征程6l", "journey6l"],
      sources: [
        { label: "地平线官网 征程 6 系列（未单独列 6L 算力）", url: SRC.j6 }
      ]
    },
    {
      id: "horizon-j6h",
      name: "地平线征程 6H",
      vendor: "地平线",
      roles: ["adas"],
      tops: 480,
      basis: "user",
      topsNote: "480 TOPS 由用户提供；地平线官方未公布 6H 单颗算力",
      aliases: ["j6h", "征程6h", "journey6h"],
      sources: [
        { label: "用户提供：480 TOPS（官方未公布）", url: "" },
        { label: "新浪财经：征程 6H/6P 回片点亮，官方仅公布 6P 为 560 TOPS", url: "https://cj.sina.cn/article/norm_detail?url=https%3A%2F%2Ffinance.sina.com.cn%2Ftech%2Fdigi%2F2025-04-18%2Fdoc-inetqzhk4600823.shtml" }
      ]
    },
    {
      id: "horizon-j5",
      name: "地平线征程 5",
      vendor: "地平线",
      roles: ["adas"],
      tops: 128,
      basis: "official",
      topsNote: "单颗 INT8；2×J5 = 256 TOPS",
      aliases: ["j5", "征程5", "journey5"],
      sources: [
        { label: "地平线官网：单颗征程 5 算力 128 TOPS", url: SRC.j5 }
      ]
    },
    {
      id: "horizon-j3",
      name: "地平线征程 3",
      vendor: "地平线",
      roles: ["adas"],
      tops: 5,
      basis: "official",
      topsNote: "单颗 INT8；3×J3 = 15 TOPS",
      aliases: ["j3", "征程3", "journey3"],
      sources: [
        { label: "地平线官网：单颗征程 3 提供 5 TOPS", url: SRC.j3 }
      ]
    },
    {
      id: "horizon-j2",
      name: "地平线征程 2",
      vendor: "地平线",
      roles: ["adas"],
      tops: 4,
      basis: "industry",
      topsNote: "上一代 ADAS 芯片，4 TOPS",
      aliases: ["j2", "征程2", "journey2"],
      sources: [
        { label: "东方财富行业报告：Journey 2 4 TOPS", url: SRC.a1000family }
      ]
    },

    /* ---------- Mobileye ---------- */
    {
      id: "mobileye-eyeq6h",
      name: "Mobileye EyeQ6H",
      vendor: "Mobileye",
      roles: ["adas"],
      tops: 34,
      basis: "industry",
      topsNote: "官方称约 3×EyeQ5H；34 TOPS 为行业报告口径",
      aliases: ["eyeq6h", "eq6h"],
      sources: [
        { label: "Mobileye：EyeQ6H 算力约为 EyeQ5H 的三倍", url: SRC.eyeq6 },
        { label: "东方财富行业报告：EyeQ6H 34 TOPS", url: SRC.eyeq6Num }
      ]
    },
    {
      id: "mobileye-eyeq6l",
      name: "Mobileye EyeQ6L",
      vendor: "Mobileye",
      roles: ["adas"],
      tops: 5,
      basis: "industry",
      topsNote: "5 TOPS 为行业报告口径，官方未给绝对值",
      aliases: ["eyeq6l", "eq6l"],
      sources: [
        { label: "东方财富行业报告：EyeQ6L 5 TOPS", url: SRC.eyeq6Num },
        { label: "Mobileye CES 2025：EyeQ6L 面向基础 ADAS", url: "https://www.mobileyechina.com/press-kit/mobileye-at-ces-2025/" }
      ]
    },
    {
      id: "mobileye-eyeq6",
      name: "Mobileye EyeQ6",
      vendor: "Mobileye",
      roles: ["adas"],
      tops: null,
      basis: "unpublished",
      topsNote: "未标 L/H 时无法确定档位，按未公开处理",
      aliases: ["eyeq6", "eq6"],
      sources: [
        { label: "Mobileye EyeQ6 产品页（区分 6L/6H，未给合计算力）", url: SRC.eyeq6 }
      ]
    },
    {
      id: "mobileye-eyeq5",
      name: "Mobileye EyeQ5",
      vendor: "Mobileye",
      roles: ["adas"],
      tops: 24,
      basis: "official",
      topsNote: "Intel 2018 口径 24 TOPS；Mobileye 2022 年报写 EyeQ5 High 约 15 TOPS，口径不同",
      aliases: ["eyeq5h", "eyeq5", "eq5"],
      sources: [
        { label: "Intel 2018：An EyeQ5 has 24 TOP/s", url: SRC.eyeq5 },
        { label: "Mobileye 2022 10-K：EyeQ5 High around 15 TOPS", url: SRC.mbly10k }
      ]
    },
    {
      id: "mobileye-eyeq4",
      name: "Mobileye EyeQ4",
      vendor: "Mobileye",
      roles: ["adas"],
      tops: 2.5,
      basis: "industry",
      topsNote: "行业通行 2.5 TOPS；Mobileye 10-K 口径 EyeQ4 High 2 TOPS",
      aliases: ["eyeq4", "eq4"],
      sources: [
        { label: "Mobileye 2022 10-K：EyeQ4 High 2 TOPS / Mid 约 1.1 TOPS", url: SRC.mbly10k },
        { label: "行业报告：EyeQ4 2.5 TOPS", url: SRC.eyeq6Num }
      ]
    },
    {
      id: "mobileye-eyeq-ultra",
      name: "Mobileye EyeQ Ultra",
      vendor: "Mobileye",
      roles: ["adas"],
      tops: 176,
      basis: "official",
      topsNote: "面向 L4 的单封装平台，176 TOPS",
      aliases: ["eyequltra", "eyeq-ultra"],
      sources: [
        { label: "东方财富行业报告：EyeQ Ultra 176 TOPS", url: SRC.eyeq6Num }
      ]
    },

    /* ---------- 华为 ---------- */
    {
      id: "huawei-mdc810",
      name: "华为 MDC 810",
      vendor: "华为",
      roles: ["adas"],
      tops: 400,
      basis: "industry",
      topsNote: "平台算力 400+ TOPS（昇腾 610 双芯方案）",
      aliases: ["mdc810"],
      sources: [
        { label: "华为产业链研究：MDC810 平台 400+ TOPS", url: SRC.mdc810 }
      ]
    },
    {
      id: "huawei-mdc610",
      name: "华为 MDC 610",
      vendor: "华为",
      roles: ["adas"],
      tops: 200,
      basis: "industry",
      topsNote: "平台 AI 算力 200 TOPS（INT8）",
      aliases: ["mdc610"],
      sources: [
        { label: "腾讯新闻：MDC 610 AI 算力 200 TOPS(INT8)", url: SRC.mdc610 },
        { label: "华金证券行业报告：华为车侧算力 200 TOPS", url: "https://www.eet-china.com/mp/a355922.html" }
      ]
    },
    {
      id: "huawei-ascend610",
      name: "华为昇腾 610",
      vendor: "华为",
      roles: ["adas"],
      tops: 160,
      basis: "industry",
      topsNote: "芯片口径 160 TOPS；MDC 610 平台口径 200 TOPS",
      aliases: ["昇腾610", "ascend610"],
      sources: [
        { label: "电子工程专辑：昇腾 610 算力 160 TOPS", url: SRC.ascend }
      ]
    },
    {
      id: "huawei-ascend310",
      name: "华为昇腾 310",
      vendor: "华为",
      roles: ["adas"],
      tops: 16,
      basis: "official",
      topsNote: "INT8 16 TOPS（FP16 8 TOPS）",
      aliases: ["昇腾310", "ascend310"],
      sources: [
        { label: "36氪：海思官网口径，昇腾 310 INT8 16 TOPS", url: SRC.ascend310 },
        { label: "电子工程专辑：昇腾 310 16 TOPS", url: SRC.ascend }
      ]
    },

    /* ---------- 高通 ---------- */
    {
      id: "qualcomm-8775",
      name: "高通骁龙 8775",
      vendor: "高通",
      roles: ["adas", "cockpit"],
      tops: 144,
      basis: "industry",
      topsNote: "SA8775P 舱驾一体，官方调整后口径 144 TOPS；高配 8775A 报道 192 TOPS",
      years: "约 5–7 年",
      yearsPass: true,
      androidYearsBasis: "2025 年 4nm 舱驾一体旗舰，官方 144 TOPS，新车型普遍配 16GB+ 内存与 Android 13+；按新一代旗舰座舱 5 年以上估算",
      aliases: ["8775", "sa8775p", "sa8775", "骁龙8775"],
      sources: [
        { label: "电子工程专辑：SA8775P 提供高达 144 TOPS AI 性能", url: SRC.q8775 },
        { label: "易车：8775A 官方口径 192 TOPS", url: "https://dealer.m.yiche.com/d100237403/news_1496486688.html" }
      ]
    },
    {
      id: "qualcomm-8797",
      name: "高通骁龙 8797",
      vendor: "高通",
      roles: ["adas", "cockpit"],
      tops: 640,
      basis: "third-party",
      topsNote: "第三方口径单芯约 640（双芯 1280，4bit 稀疏）；另有 700 TOPS 报道，官方未公开",
      years: "约 6–8 年",
      yearsPass: true,
      androidYearsBasis: "2025–2026 顶规舱驾一体平台，640 TOPS 与更高内存带宽，按顶规座舱 6 年以上估算；官方未公开寿命",
      aliases: ["8797", "sa8797p", "sa8797", "骁龙8797"],
      sources: [
        { label: "Research and Markets：双 8797 综合算力 1280 TOPS（4bit 稀疏）", url: SRC.q8797 },
        { label: "虎嗅：SA8797 700 TOPS / SA8397 640 TOPS", url: "https://m.huxiu.com/article/4527725.html" }
      ]
    },
    {
      id: "qualcomm-8650",
      name: "高通骁龙 8650",
      vendor: "高通",
      roles: ["adas"],
      tops: 200,
      basis: "project",
      topsNote: "本项目/汽车之家口径 200 TOPS；高通官方按稠密约 100 TOPS（稀疏口径约 200）",
      aliases: ["8650", "sa8650p", "sa8650", "骁龙8650"],
      sources: [
        { label: "高通 ADAS 架构资料：SA8650P ~100 Dense TOPs", url: SRC.q8650 },
        { label: "汽车之家 AION i60 参数：高通骁龙 8650 / 芯片总算力 200 TOPS（项目口径）", url: "https://car.autohome.com.cn/config/series/7391.html" }
      ]
    },
    {
      id: "qualcomm-8620",
      name: "高通骁龙 8620",
      vendor: "高通",
      roles: ["adas"],
      tops: null,
      basis: "unpublished",
      topsNote: "官方未公开明确 TOPS，仅说明定位低于 8650P",
      aliases: ["8620", "sa8620p", "sa8620", "骁龙8620"],
      sources: [
        { label: "高通中国：SA8620P 为 SA8650P 的补充，未列 TOPS", url: SRC.q8620 }
      ]
    },
    {
      id: "qualcomm-8295",
      name: "高通骁龙 8295/8295P",
      vendor: "高通",
      roles: ["cockpit"],
      tops: 30,
      basis: "industry",
      topsNote: "NPU 单 AI 核 30 TOPS，双核全开报道 60 TOPS；高通产品页未列 TOPS",
      years: "约 5–7 年",
      yearsPass: true,
      androidYearsBasis: "5nm 旗舰座舱、NPU 30 TOPS，主流车型配 12–16GB 内存并支持 Android 12+ 与长期 OTA；按高端座舱 5 年以上估算",
      aliases: ["8295", "sa8295p", "sa8295", "骁龙8295"],
      sources: [
        { label: "EEWorld：骁龙 8295（座舱）30 TOPS(NPU)", url: SRC.q8295 },
        { label: "未来智库：8155 8 TOPS / 8295 30 TOPS", url: SRC.q8155 }
      ]
    },
    {
      id: "qualcomm-8195",
      name: "高通骁龙 8195",
      vendor: "高通",
      roles: ["cockpit"],
      tops: null,
      basis: "unpublished",
      topsNote: "官方未单独公布 NPU TOPS",
      years: "约 4–5 年",
      yearsPass: true,
      androidYearsBasis: "7nm 8155 同代增强版，CPU/NPU 同档、GPU 与多屏能力更强，常见 8–12GB 内存；按中高端座舱 4–5 年估算",
      aliases: ["8195", "sa8195p", "sa8195", "骁龙8195"],
      sources: [
        { label: "高通 SA8195P 产品资料（未列 TOPS）", url: "https://www.qualcomm.com/products/automotive" }
      ]
    },
    {
      id: "qualcomm-8155",
      name: "高通骁龙 8155/8155P",
      vendor: "高通",
      roles: ["cockpit"],
      tops: 8,
      basis: "industry",
      topsNote: "行业通行 8 TOPS；高通 SA8155P 产品简介未列 TOPS",
      years: "约 3–4 年",
      yearsPass: false,
      androidYearsBasis: "2019 年 7nm 平台、NPU 8 TOPS，主流配 6–8GB 内存，Android 车机已进入生命周期后段；车企逐步切 8295/8775",
      aliases: ["8155", "sa8155p", "sa8155", "骁龙8155"],
      sources: [
        { label: "未来智库：8155 8 TOPS / 7nm", url: SRC.q8155 },
        { label: "高通 SA8155P 产品简介（未列 TOPS）", url: "https://www.qualcomm.com/content/dam/qcomm-martech/dm-assets/documents/qul7413_sa8155_productbrief_r4.pdf" }
      ]
    },
    {
      id: "qualcomm-820a",
      name: "高通 820A",
      vendor: "高通",
      roles: ["cockpit"],
      tops: null,
      basis: "unpublished",
      topsNote: "官方未公布 TOPS",
      years: "约 2–3 年",
      yearsPass: false,
      androidYearsBasis: "2016–2018 年平台、四核 CPU，内存普遍 4GB，安卓版本停留在旧版；长期流畅度风险高",
      aliases: ["820a", "sa820a"],
      sources: [
        { label: "高通汽车平台产品资料（820A 未列 TOPS）", url: "https://www.qualcomm.com/products/automotive" }
      ]
    },
    {
      id: "cockpit-entry",
      name: "入门座舱芯片",
      vendor: "其他",
      roles: ["cockpit"],
      tops: null,
      basis: "unpublished",
      topsNote: "6125/6155/665 等入门平台未公布统一 TOPS",
      years: "约 2–3 年",
      yearsPass: false,
      androidYearsBasis: "入门座舱平台，CPU/GPU 与内存规格低，安卓大版本升级有限；按入门车机 2–3 年估算",
      aliases: ["6125", "6155", "665"],
      sources: [
        { label: "现有座舱芯片判定表（项目口径）", url: "docs/technical.md" }
      ]
    },
    {
      id: "rockchip-rk3588",
      name: "瑞芯微 RK3588",
      vendor: "瑞芯微",
      roles: ["cockpit"],
      tops: 6,
      basis: "official",
      topsNote: "NPU 6 TOPS（INT8）",
      years: "约 4–5 年",
      yearsPass: true,
      androidYearsBasis: "8nm 中端车机平台、NPU 6 TOPS，常见 8GB 内存与 Android 12+；公开评测可满足多屏与主流应用，按 4–5 年估算",
      aliases: ["rk3588", "瑞芯微rk3588"],
      sources: [
        { label: "瑞芯微 RK3588 产品页：NPU 6 TOPS", url: "https://www.rock-chips.com/a/en/products/RK35_Series/2022/0926/RK3588.html" }
      ]
    },
    {
      id: "longying-6e",
      name: "龍鹰 6E",
      vendor: "吉利",
      roles: ["cockpit"],
      tops: null,
      basis: "unpublished",
      topsNote: "吉利自研座舱芯片，未公开 TOPS",
      years: "约 5 年",
      yearsPass: true,
      androidYearsBasis: "吉利自研 7nm 座舱芯片，与 Flyme Auto 深度适配，公开评测流畅；长期年限取决于车企 OTA 与内存配置，按 5 年估算",
      aliases: ["龍鹰6e", "龙鹰6e", "龍鷹6e", "longying6e"],
      sources: [
        { label: "现有座舱芯片判定表（项目口径）", url: "docs/technical.md" }
      ]
    },

    /* ---------- 黑芝麻 ---------- */
    {
      id: "blacksesame-a2000",
      name: "黑芝麻华山 A2000",
      vendor: "黑芝麻智能",
      roles: ["adas"],
      tops: 250,
      basis: "third-party",
      topsNote: "早期报告按 250+ TOPS；2026 官方家族口径为 200–1000 TOPS（按档位）",
      aliases: ["a2000pro", "a2000", "华山a2000"],
      sources: [
        { label: "东方财富：A2000 250+ TOPS", url: SRC.a1000family },
        { label: "凤凰网：A2000 家族单颗最高 1000 TOPS、最低 200 TOPS", url: SRC.a2000 }
      ]
    },
    {
      id: "blacksesame-a1000pro",
      name: "黑芝麻华山 A1000 Pro",
      vendor: "黑芝麻智能",
      roles: ["adas"],
      tops: 106,
      basis: "official",
      topsNote: "单颗 INT8 106+ TOPS",
      aliases: ["a1000pro", "华山a1000pro"],
      sources: [
        { label: "东方财富：A1000 Pro 106 TOPS", url: SRC.a1000family }
      ]
    },
    {
      id: "blacksesame-a1000l",
      name: "黑芝麻华山 A1000L",
      vendor: "黑芝麻智能",
      roles: ["adas"],
      tops: 16,
      basis: "official",
      topsNote: "单颗 INT8 16 TOPS",
      aliases: ["a1000l"],
      sources: [
        { label: "东方财富：A1000L 16 TOPS", url: SRC.a1000family }
      ]
    },
    {
      id: "blacksesame-a1000",
      name: "黑芝麻华山 A1000",
      vendor: "黑芝麻智能",
      roles: ["adas"],
      tops: 58,
      basis: "official",
      topsNote: "单颗 INT8 58 TOPS",
      aliases: ["a1000", "华山a1000"],
      sources: [
        { label: "黑芝麻智能官网：华山 A1000 算力 58 TOPS（INT8）", url: SRC.a1000 },
        { label: "东方财富：A1000 58 TOPS", url: SRC.a1000family }
      ]
    },

    /* ---------- TI ---------- */
    {
      id: "ti-tda4vh",
      name: "TI TDA4VH",
      vendor: "德州仪器",
      roles: ["adas"],
      tops: 32,
      basis: "official",
      topsNote: "32 TOPS AI（8-bit）",
      aliases: ["tda4vh", "tda4vh-q1"],
      sources: [
        { label: "TI 产品概览：TDA4VH-Q1 32 TOPS of AI", url: SRC.tda4vh }
      ]
    },
    {
      id: "ti-tda4vm",
      name: "TI TDA4VM",
      vendor: "德州仪器",
      roles: ["adas"],
      tops: 8,
      basis: "official",
      topsNote: "MMA 8 TOPS（8b）",
      aliases: ["tda4vm", "tda4vm-q1"],
      sources: [
        { label: "TI TDA4VM 数据手册：MMA up to 8 TOPS (8b)", url: SRC.tda4vm }
      ]
    },
    {
      id: "ti-tda4ve",
      name: "TI TDA4VE",
      vendor: "德州仪器",
      roles: ["adas"],
      tops: 8,
      basis: "official",
      topsNote: "8 TOPS AI",
      aliases: ["tda4ve", "tda4ve-q1"],
      sources: [
        { label: "TI 产品概览：TDA4VE-Q1 8 TOPS of AI", url: SRC.tda4vh }
      ]
    },
    {
      id: "ti-tda4",
      name: "TI TDA4",
      vendor: "德州仪器",
      roles: ["adas"],
      tops: null,
      basis: "unpublished",
      topsNote: "未写具体型号（VM/VH/VE），无法确定算力",
      aliases: ["tda4"],
      sources: [
        { label: "TI Jacinto TDA4 系列产品概览（分型号给算力）", url: SRC.tda4vh }
      ]
    },

    /* ---------- 特斯拉 ---------- */
    {
      id: "tesla-hw4",
      name: "特斯拉 FSD（HW4/AI4）",
      vendor: "特斯拉",
      roles: ["adas"],
      tops: null,
      basis: "unpublished",
      topsNote: "特斯拉未公布 HW4 TOPS，第三方估计 100–500 TOPS 不等",
      aliases: ["hw4", "ai4", "fsdhw4", "fsd(hw4)"],
      sources: [
        { label: "电子工程专辑：HW4 官方未公布，第三方估算 100–150 TOPS", url: SRC.hw4 }
      ]
    },
    {
      id: "tesla-fsd",
      name: "特斯拉 FSD（HW3）",
      vendor: "特斯拉",
      roles: ["adas"],
      tops: 144,
      basis: "industry",
      topsNote: "HW3 双 FSD 芯片合计 144 TOPS（单颗 72 TOPS）",
      aliases: ["fsd", "hw3", "ai3", "fsdcomputer"],
      blockedBy: ["hw4", "ai4", "fsdhw4"],
      sources: [
        { label: "36氪：HW3 两颗 FSD 芯片，单颗约 72 TOPS、整套约 144 TOPS", url: SRC.fsd },
        { label: "东方财富：FSD 芯片 144 TOPS", url: SRC.fsdNum }
      ]
    }
  ];

  function clean(value) {
    if (value === null || value === undefined) return "";
    return String(value).replace(/\u00a0/g, " ").trim();
  }

  function norm(value) {
    return clean(value)
      .replace(/[（]/g, "(")
      .replace(/[）]/g, ")")
      .replace(/[×✕✖]/g, "x")
      .replace(/[—–－]/g, "-")
      .replace(/\s+/g, "")
      .toLowerCase();
  }

  function clampCount(value) {
    if (!value || Number.isNaN(value)) return 1;
    return Math.max(1, Math.min(4, Math.round(value)));
  }

  /* 从命中位置前后文推颗数：2×Orin-X / 2颗Orin-X / 双Orin-X / Orin-X×2 / Orin-X（2颗） */
  function countNear(text, index, aliasLength) {
    var before = text.slice(Math.max(0, index - 12), index);
    var after = text.slice(index + aliasLength, index + aliasLength + 12);
    var match = before.match(/(\d+)\s*[x*]\s*$/);
    if (match) return clampCount(parseInt(match[1], 10));
    match = before.match(/(\d+)\s*(?:颗|片|个)/);
    if (match) return clampCount(parseInt(match[1], 10));
    if (/三/.test(before) && /(?:颗|片|个|芯)/.test(before)) return 3;
    if (/双/.test(before)) return 2;
    match = after.match(/^[x*]\s*(\d+)/);
    if (match) return clampCount(parseInt(match[1], 10));
    match = after.match(/^[^a-z0-9]{0,2}(\d+)\s*(?:颗|片|个)/);
    if (match) return clampCount(parseInt(match[1], 10));
    return 1;
  }

  function analyze(text, role) {
    var wanted = role || "adas";
    var raw = clean(text);
    var haystack = norm(raw);
    var result = { text: raw, role: wanted, chip: null, count: 0, tops: null, known: false, label: "" };
    if (!haystack) return result;

    var best = null;
    CHIPS.forEach(function (chip) {
      if (chip.roles.indexOf(wanted) === -1) return;
      if (chip.blockedBy && chip.blockedBy.some(function (item) { return haystack.indexOf(item) !== -1; })) return;
      chip.aliases.forEach(function (alias) {
        var index = haystack.indexOf(alias);
        if (index === -1) return;
        if (!best || index < best.index) {
          best = { chip: chip, alias: alias, index: index };
        }
      });
    });
    if (!best) return result;

    var count = countNear(haystack, best.index, best.alias.length);
    var chip = best.chip;
    result.chip = chip;
    result.count = count;
    result.known = true;
    result.label = count > 1 ? count + "×" + chip.name : chip.name;
    if (typeof chip.tops === "number" && chip.tops > 0) {
      result.tops = Math.round(chip.tops * count * 100) / 100;
    }
    return result;
  }

  function find(text, role) {
    var result = analyze(text, role);
    return result.known ? { chip: result.chip, count: result.count, tops: result.tops, label: result.label } : null;
  }

  function topsOf(text, role) {
    return analyze(text, role).tops;
  }

  function isBlankLike(value) {
    var text = clean(value);
    if (!text) return true;
    return /^(?:[-—–－/\\]+|无|未标注|未公布|暂无|待查|不适用|n\/a)$/i.test(text);
  }

  function hasExplicitTops(value) {
    var text = clean(value);
    if (!text) return false;
    if (/(?:tops|tofs)/i.test(text)) return true;
    var number = text.match(/-?\d+(?:\.\d+)?/);
    return Boolean(number && parseFloat(number[0]) > 0);
  }

  function findParamEntry(car, names) {
    var groups = (car && car.params) || {};
    var groupNames = Object.keys(groups);
    var i;
    var j;
    var target;
    for (i = 0; i < names.length; i += 1) {
      for (j = 0; j < groupNames.length; j += 1) {
        if (Object.prototype.hasOwnProperty.call(groups[groupNames[j]], names[i])) {
          return { group: groupNames[j], name: names[i], value: clean(groups[groupNames[j]][names[i]]) };
        }
      }
    }
    for (i = 0; i < names.length; i += 1) {
      target = norm(names[i]);
      for (j = 0; j < groupNames.length; j += 1) {
        var keys = Object.keys(groups[groupNames[j]]);
        for (var k = 0; k < keys.length; k += 1) {
          if (norm(keys[k]) === target) {
            return { group: groupNames[j], name: keys[k], value: clean(groups[groupNames[j]][keys[k]]) };
          }
        }
      }
    }
    return null;
  }

  /* 导入/加载时补算力：仅当「芯片总算力」缺失且智驾芯片可识别时写入，保留推导来源说明。
     识别不出来或官方未公开算力时不动参数，评分侧保持 unknown。 */
  function enrichCar(car) {
    if (!car || !car.params || typeof car.params !== "object") return car;
    var adas = findParamEntry(car, ["辅助驾驶芯片", "智驾芯片", "驾驶芯片"]);
    if (!adas || isBlankLike(adas.value) || norm(adas.value) === "无") return car;
    var analysis = analyze(adas.value, "adas");
    if (!analysis.known || analysis.tops === null) return car;

    var topsParam = findParamEntry(car, ["芯片总算力", "智驾算力", "总算力"]);
    if (topsParam && !isBlankLike(topsParam.value) && hasExplicitTops(topsParam.value)) return car;

    var text = analysis.tops + " TOPS（" + analysis.label + " 推算）";
    var group = topsParam ? topsParam.group : adas.group;
    var name = topsParam ? topsParam.name : "芯片总算力";
    if (!car.params[group]) car.params[group] = {};
    car.params[group][name] = text;
    return car;
  }

  CC.CHIPS = CHIPS;
  CC.chips = {
    list: CHIPS,
    analyze: analyze,
    find: find,
    topsOf: topsOf,
    enrichCar: enrichCar,
    norm: norm,
    isBlankLike: isBlankLike
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined" && module.exports) {
  module.exports = globalThis.CC.chips;
}
