/* 界面层：Hash 路由、三个页面渲染、事件委托、导入/导出/校正交互。 */
(function (global) {
  "use strict";

  var CC = global.CC;
  if (!CC || !CC.store) return;

  var store = CC.store.create();
  var els = {};
  var ui = {
    route: "score",
    mode: "auto",
    parseInput: "",
    parseError: "",
    parsed: null,
    linkValue: "",
    linkResult: null,
    linkLoading: false,
    compareOnlyStar: false,
    compareQuery: "",
    compareSelected: null,
    comparePicker: false,
    analysisOn: false,
    collapsed: {},
    confirmResolver: null,
  };

  function esc(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function carLabel(car) {
    return car.trim ? car.name + " " + car.trim : car.name;
  }

  function formatWan(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
    return Number(value).toFixed(2).replace(/\.?0+$/, "") + " 万";
  }

  function statusText(status) {
    if (status === "pass") return "满足";
    if (status === "fail") return "不满足";
    if (status === "unknown") return "未标注";
    if (status === "skip") return "不计分";
    return "自动";
  }

  function statusMark(status) {
    if (status === "pass") return "✓";
    if (status === "fail") return "✗";
    if (status === "unknown") return "?";
    return "—";
  }

  function toast(message, type, timeout) {
    if (!els.toastStack) return;
    var node = document.createElement("div");
    node.className = "toast" + (type ? " toast--" + type : "");
    node.textContent = message;
    els.toastStack.appendChild(node);
    while (els.toastStack.children.length > 3) {
      els.toastStack.removeChild(els.toastStack.firstChild);
    }
    global.setTimeout(function () {
      if (node.parentNode) node.parentNode.removeChild(node);
    }, timeout || 3800);
  }

  function openModal(innerHtml, size) {
    els.modalRoot.innerHTML =
      '<div class="modal-backdrop" data-action="modal-backdrop">' +
      '<div class="modal' + (size === "sm" ? " modal--sm" : "") + '" role="dialog" aria-modal="true">' +
      innerHtml +
      "</div></div>";
    document.body.classList.add("modal-open");
    var focusable = els.modalRoot.querySelector("input, select, textarea, button");
    if (focusable) {
      global.setTimeout(function () {
        try {
          focusable.focus();
        } catch (error) {
          /* 忽略聚焦失败 */
        }
      }, 30);
    }
  }

  function closeModal() {
    if (ui.confirmResolver) {
      var resolver = ui.confirmResolver;
      ui.confirmResolver = null;
      els.modalRoot.innerHTML = "";
      document.body.classList.remove("modal-open");
      resolver(false);
      return;
    }
    els.modalRoot.innerHTML = "";
    document.body.classList.remove("modal-open");
  }

  function askConfirm(options) {
    var opts = options || {};
    return new Promise(function (resolve) {
      ui.confirmResolver = resolve;
      openModal(
        '<div class="modal__head"><div><div class="modal__title">' + esc(opts.title || "请确认") + "</div>" +
          (opts.sub ? '<div class="modal__sub">' + esc(opts.sub) + "</div>" : "") +
          '</div><button class="modal__close" type="button" data-action="close-modal" aria-label="关闭">×</button></div>' +
          '<div class="modal__body"><p>' + esc(opts.message || "") + "</p></div>" +
          '<div class="modal__foot"><button class="btn" type="button" data-action="confirm-no">取消</button>' +
          '<button class="btn ' + (opts.danger ? "btn--danger" : "btn--primary") + '" type="button" data-action="confirm-yes">' +
          esc(opts.confirmText || "确定") +
          "</button></div>",
        "sm"
      );
    });
  }

  function resolveConfirm(value) {
    var resolver = ui.confirmResolver;
    ui.confirmResolver = null;
    els.modalRoot.innerHTML = "";
    document.body.classList.remove("modal-open");
    if (resolver) resolver(value);
  }

  function currentRoute() {
    var hash = (global.location.hash || "").replace(/^#\/?/, "").split("?")[0];
    if (hash === "compare" || hash === "score" || hash === "import") return hash;
    return "score";
  }

  function navigate(route) {
    ui.route = route;
    if (currentRoute() === route && global.location.hash) {
      render();
    } else {
      global.location.hash = "#/" + route;
    }
  }

  function pageHead(eyebrow, title, sub, actions) {
    return (
      '<div class="page-head"><div><span class="eyebrow">' + esc(eyebrow) + "</span>" +
      '<h1 class="page-title">' + esc(title) + "</h1>" +
      '<p class="page-sub">' + esc(sub) + "</p></div>" +
      '<div class="page-actions">' + (actions || "") + "</div></div>"
    );
  }

  function allGroups(cars) {
    var groups = (CC.PARAM_GROUPS || []).slice();
    var known = {};
    groups.forEach(function (group) {
      known[group.title] = true;
    });
    var extras = {};
    cars.forEach(function (car) {
      Object.keys(car.params || {}).forEach(function (groupName) {
        if (known[groupName]) return;
        if (!extras[groupName]) extras[groupName] = [];
        Object.keys(car.params[groupName]).forEach(function (name) {
          if (extras[groupName].indexOf(name) === -1) extras[groupName].push(name);
        });
      });
    });
    Object.keys(extras).forEach(function (groupName) {
      groups.push({
        title: groupName,
        items: extras[groupName].map(function (name) {
          return { name: name, star: false };
        }),
      });
    });
    return groups;
  }

  /* 全部参数页的对比项选择：ui.compareSelected 为 null 时视为全选。 */
  function compareKey(group, name) {
    return group + "::" + name;
  }

  function isCompareSelected(group, name) {
    if (!ui.compareSelected) return true;
    return ui.compareSelected[compareKey(group, name)] !== false;
  }

  function compareSelectionCount(groups) {
    var total = 0;
    var selected = 0;
    groups.forEach(function (group) {
      group.items.forEach(function (item) {
        total += 1;
        if (isCompareSelected(group.title, item.name)) selected += 1;
      });
    });
    return { selected: selected, total: total };
  }

  function setCompareAll(groups, enabled) {
    if (!ui.compareSelected) ui.compareSelected = {};
    groups.forEach(function (group) {
      group.items.forEach(function (item) {
        ui.compareSelected[compareKey(group.title, item.name)] = Boolean(enabled);
      });
    });
  }

  function setCompareGroup(groups, groupName, enabled) {
    var group = groups.find(function (entry) {
      return entry.title === groupName;
    });
    if (!group) return;
    if (!ui.compareSelected) ui.compareSelected = {};
    group.items.forEach(function (item) {
      ui.compareSelected[compareKey(group.title, item.name)] = Boolean(enabled);
    });
  }

  function setCompareFocusOnly(groups) {
    if (!ui.compareSelected) ui.compareSelected = {};
    groups.forEach(function (group) {
      group.items.forEach(function (item) {
        ui.compareSelected[compareKey(group.title, item.name)] = Boolean(item.star);
      });
    });
  }

  function renderHeaderMeta() {
    if (!els.headerMeta) return;
    var state = store.getState();
    var counts = store.focusSummary();
    if (!state.cars.length) {
      els.headerMeta.innerHTML = '<span>尚未添加车型</span><span>·</span><span><strong>' + counts.scored + "</strong> 个计分项</span>";
      return;
    }
    els.headerMeta.innerHTML =
      "<span><strong>" + state.cars.length + "</strong> 台车型</span><span>·</span>" +
      "<span><strong>" + counts.enabled + "</strong> 关注项</span><span>·</span>" +
      "<span><strong>" + counts.scored + "</strong> 计分项</span>";
  }

  function captureScroll() {
    var result = {};
    ["focus-list", "matrix-wrap", "table-wrap"].forEach(function (name) {
      var node = document.querySelector("." + name);
      if (node) {
        result[name] = { top: node.scrollTop, left: node.scrollLeft };
      }
    });
    return result;
  }

  function restoreScroll(snapshot) {
    ["focus-list", "matrix-wrap", "table-wrap"].forEach(function (name) {
      var saved = snapshot[name];
      var node = document.querySelector("." + name);
      if (saved && node) {
        node.scrollTop = saved.top;
        node.scrollLeft = saved.left;
      }
    });
  }

  function render() {
    if (!els.view) return;
    var previousRoute = ui.route;
    var snapshot = captureScroll();
    ui.route = currentRoute();
    var tabs = document.querySelectorAll(".tab[data-route]");
    for (var i = 0; i < tabs.length; i += 1) {
      tabs[i].classList.toggle("is-active", tabs[i].getAttribute("data-route") === ui.route);
      if (tabs[i].getAttribute("data-route") === ui.route) {
        tabs[i].setAttribute("aria-current", "page");
      } else {
        tabs[i].removeAttribute("aria-current");
      }
    }
    renderHeaderMeta();
    if (ui.route === "compare") {
      renderCompare();
    } else if (ui.route === "score") {
      renderScore();
    } else {
      renderImport();
    }
    if (previousRoute === ui.route) restoreScroll(snapshot);
  }

  /* ================= 输入解析页 ================= */

  function renderImport() {
    var state = store.getState();
    var counts = store.focusSummary();
    var proxy = state.settings.proxyUrl;
    var html = "";

    html +=
      '<section class="hero"><span class="eyebrow">纯静态 · 本地保存</span>' +
      "<h1>粘贴汽车之家参数，生成自己的选车对比表</h1>" +
      "<p>链接解析、网页内容 / 参数文本粘贴、纵向全参数对比、按关注项计分排名。所有数据只存在浏览器里，刷新不丢，可导出 Excel / CSV。</p>" +
      '<div class="hero__stats">' +
      '<div class="hero__stat"><strong>' + state.cars.length + "</strong><span>已添加车型</span></div>" +
      '<div class="hero__stat"><strong>33</strong><span>计分项满分</span></div>' +
      '<div class="hero__stat"><strong>' + counts.enabled + "</strong><span>当前关注项</span></div>" +
      "</div>" +
      '<div class="hero__note"><span>跨域提示</span><span>链接解析通过汽车之家车型接口（JSONP）直接取参数，无需后端与代理；接口变更或网络受限时，用复制粘贴兜底。</span></div>' +
      "</section>";

    html += '<div class="import-grid">';

    /* 链接解析 */
    html +=
      '<section class="card"><div class="card__head"><div>' +
      '<h2 class="card__title"><span class="step-no">1</span>解析汽车之家链接</h2>' +
      '<p class="card__sub">支持车型对比页、车型页、车系页；先提取车型 ID 与对比列数。</p></div>' +
      '<span class="badge badge--muted">跨域受限</span></div>' +
      '<form data-form="link" autocomplete="off"><div class="field">' +
      '<label for="linkInput">汽车之家链接</label>' +
      '<div class="input-row">' +
      '<input class="input" id="linkInput" name="link" type="text" inputmode="url" placeholder="https://car.autohome.com.cn/duibi/chexing/#column=4&carids=..." value="' + esc(ui.linkValue) + '">' +
      '<button class="btn btn--primary" type="submit">解析链接</button>' +
      "</div></div></form>";

    if (ui.linkResult) {
      html += renderLinkResult(ui.linkResult, proxy);
    }

    if (ui.linkLoading) {
      html +=
        '<div class="callout"><div class="callout__icon">i</div><div class="callout__body">' +
        '<div class="callout__title">正在从汽车之家拉取参数</div>' +
        "<p>通过汽车之家车型接口（JSONP）直接读取，通常 1-3 秒；超时或接口变更时请改用下方粘贴导入。</p></div></div>";
    }

    html +=
      '<details class="proxy-box"' + (proxy ? " open" : "") + ">" +
      "<summary>可选：配置自建 CORS 代理（不内置公共代理）</summary>" +
      '<div class="proxy-fields">' +
      '<input class="input" id="proxyUrl" type="url" placeholder="https://your-worker.example.com/?url={url}" value="' + esc(proxy) + '">' +
      '<button class="btn" type="button" data-action="save-proxy">保存代理</button>' +
      '<button class="btn" type="button" data-action="proxy-fetch"' + (proxy ? "" : " disabled") + ">通过代理抓取</button>" +
      "</div>" +
      '<p class="hint">支持 <code>{url}</code> 占位符；无占位符时按「代理地址 + encodeURIComponent(目标URL)」拼接。请求超时 15 秒，不会反复重试。代理方可见目标 URL 与返回内容，建议自建并加访问控制。</p>' +
      "</details>";

    html +=
      '<div class="callout callout--warn"><div class="callout__icon">!</div><div class="callout__body">' +
      '<div class="callout__title">链接解析依赖哪些接口？</div>' +
      "<p>新版对比页的 <code>carids</code> 是不透明令牌（形如 <code>9LiW2T67xplN3T1IctnwHA==</code>），不能当车型 ID 直接用。对比页的参数区由多组接口拼成，解析时逐个取回：</p>" +
      "<ul>" +
      "<li><code>Verify/PD.ashx</code> 把令牌换成数字 specid；</li>" +
      "<li><code>Param_ListBySpecIdList.ashx</code> 回参数 7 组（基本参数/车身/电动机/变速箱/底盘转向/车轮制动/电池充电）；</li>" +
      "<li><code>Config_ListBySpecIdList.ashx</code> 回配置 15 组（安全/驾驶/内外饰/座椅/空调等），缺了它就只剩 77 行；</li>" +
      "<li><code>Config_BagBySpecIdListV2.ashx</code> 选装包、<code>GetSpecScore.ashx</code> 口碑分、<code>LoadDealerPrice.ashx</code> 经销商报价；</li>" +
      "<li>均为 JSONP 回调，天然跨域，不需要后端或代理。</li>" +
      "<li><strong>兜底</strong>：接口改版、限流或链接过期时，在汽车之家对比页全选复制，粘贴到「粘贴网页内容」，或只复制参数表格文本用「参数文本」解析。</li>" +
      "</ul></div></div>";

    html += "</section>";

    /* 粘贴解析 */
    html +=
      '<section class="card"><div class="card__head"><div>' +
      '<h2 class="card__title"><span class="step-no">2</span>粘贴网页内容或参数文本</h2>' +
      '<p class="card__sub">这是纯静态条件下真正可用的导入方式，解析后先预览，再决定是否入库。</p></div>' +
      '<span class="badge badge--primary">推荐</span></div>' +
      '<div class="segmented" role="group" aria-label="解析模式">' +
      '<button type="button" class="' + (ui.mode === "auto" ? "is-active" : "") + '" data-action="set-mode" data-mode="auto">自动识别</button>' +
      '<button type="button" class="' + (ui.mode === "html" ? "is-active" : "") + '" data-action="set-mode" data-mode="html">网页 HTML</button>' +
      '<button type="button" class="' + (ui.mode === "text" ? "is-active" : "") + '" data-action="set-mode" data-mode="text">参数文本</button>' +
      "</div>" +
      '<div class="field" style="margin-top:10px"><label for="pasteInput">粘贴内容</label>' +
      '<textarea class="textarea" id="pasteInput" data-role="paste" spellcheck="false" placeholder="' +
      esc("示例（Tab 分隔，可多车）：\n参数\t银河E5\tAION i60\n厂商指导价(元)\t14.78万\t13.98万\n基本参数\n级别\t紧凑型SUV\t紧凑型SUV\n\n或单车文本：\n银河E5 2027款 635 智充激光版\n厂商指导价(元)：14.78万\n级别：紧凑型SUV") +
      '">' + esc(ui.parseInput) + "</textarea></div>" +
      '<div class="paste-tools"><span class="hint">支持 Tab 分隔的多车对比表、多空格分隔、单车主「参数名：值」清单；未识别参数会保留不丢。</span>' +
      '<div class="paste-tools__right">' +
      '<button class="btn" type="button" data-action="fill-sample">填入格式样例</button>' +
      '<button class="btn" type="button" data-action="clear-paste">清空</button>' +
      '<button class="btn btn--primary" type="button" data-action="parse-paste">解析内容</button>' +
      "</div></div>";

    if (ui.parseError) {
      html +=
        '<div class="callout callout--danger"><div class="callout__icon">!</div><div class="callout__body">' +
        '<div class="callout__title">解析失败</div><p>' + esc(ui.parseError) + "</p></div></div>";
    }

    html += "</section>";
    html += "</div>";

    if (ui.parsed && ui.parsed.ok) {
      html += renderPreview();
    }

    html +=
      '<section class="card" style="margin-top:18px"><div class="sample-card"><div class="sample-card__text">' +
      "<strong>已内置 6 台车 · 270 项参数 · 33 项评分</strong>" +
      "<p>首次打开即按 <code>选车对比.xlsx</code> 载入银河E5、AION i60、零跑B10、MG 4X、启源Q05、零跑A10 的完整参数、关注项与评分。清空后可随时恢复初始数据；恢复会重置关注项和手工校正，代理设置保留。</p>" +
      "</div><div class=\"sample-card__actions\">" +
      '<button class="btn btn--dark" type="button" data-action="restore-initial">恢复初始数据</button>' +
      '<a class="btn" href="#/score">查看评分</a>' +
      (state.cars.length ? '<button class="btn btn--danger" type="button" data-action="clear-cars">清空数据</button>' : "") +
      "</div></div></section>";

    els.view.innerHTML = html;
  }

  function renderLinkResult(result, proxy) {
    if (!result.ok) {
      return (
        '<div class="callout callout--danger"><div class="callout__icon">!</div><div class="callout__body">' +
        '<div class="callout__title">链接无法识别</div><p>' + esc(result.message) + "</p></div></div>"
      );
    }
    var kindText = { compare: "车型对比页", spec: "车型页", series: "车系页", other: "其他页面" }[result.kind] || "汽车之家页面";
    var idText = result.carIds.length
      ? result.carIds.slice(0, 2).join(" / ") + (result.carIds.length > 2 ? " 等 " + result.carIds.length + " 个" : "")
      : "未在链接中提供";
    return (
      '<div class="link-result"><div class="link-result__head"><span>链接已解析 · ' + esc(kindText) + "</span>" +
      '<span class="badge badge--primary">' + (result.carCount || 0) + " 台车型</span></div>" +
      '<div class="link-result__body">' +
      '<div class="kv"><span>车型对比列</span><strong>' + (result.column ? esc(result.column) : "—") + "</strong></div>" +
      '<div class="kv"><span>域名</span><strong>' + esc(result.host) + "</strong></div>" +
      '<div class="kv"><span>车型 ID</span><strong class="mono" title="' + esc(result.carIds.join(", ")) + '">' + esc(idText) + "</strong></div>" +
      '<div class="kv"><span>广告参数</span><strong>' + esc(result.adids || "—") + "</strong></div>" +
      "</div></div>" +
      '<div class="callout"><div class="callout__icon">i</div><div class="callout__body">' +
      '<div class="callout__title">下一步：把参数拿进来</div>' +
      "<p>" + esc(result.message) + "</p></div></div>" +
      '<div class="paste-tools"><span class="hint">' + (proxy ? "已配置代理，可尝试抓取" : "未配置代理：可先在下方填写自建代理") + "</span>" +
      '<button class="btn btn--primary" type="button" data-action="proxy-fetch"' + (proxy ? "" : " disabled") + ">通过代理抓取参数</button></div>"
    );
  }

  function renderPreview() {
    var parsed = ui.parsed;
    var cars = parsed.cars || [];
    if (!cars.length) return "";
    var described = CC.parser.describeParams(cars);
    var meta = parsed.meta || {};
    var table = CC.export.buildCompareRows(cars);
    var identified = table.rows.filter(function (row) {
      return row.slice(2).some(function (value) {
        return value !== "" && value !== "—";
      });
    });
    var previewRows = identified.slice(0, 30);

    var html =
      '<section class="card preview" style="margin-top:18px"><div class="preview__head">' +
      '<div class="preview__title">解析结果预览 <span class="badge badge--pass">' + cars.length + " 台车型</span></div>" +
      '<div class="preview__stats">' +
      '<span class="badge">' + described.rows + " 行参数</span>" +
      '<span class="badge">' + described.groups + " 个分组</span>" +
      '<span class="badge badge--primary">' + (meta.matched || 0) + " 行匹配目录</span>" +
      (meta.unknown ? '<span class="badge badge--star">' + meta.unknown + " 行未识别</span>" : "") +
      (meta.skippedRows ? '<span class="badge badge--fail">' + meta.skippedRows + " 行未对齐</span>" : "") +
      "</div></div>";

    html += '<div class="preview__names">';
    cars.forEach(function (car, index) {
      html +=
        '<div class="name-field"><label for="previewName' + index + '">车型 ' + (index + 1) + " 名称</label>" +
        '<input class="input" id="previewName' + index + '" data-role="preview-name" data-index="' + index + '" value="' + esc(car.name) + '" aria-label="车型 ' + (index + 1) + ' 名称">' +
        '<input class="input" data-role="preview-trim" data-index="' + index + '" value="' + esc(car.trim) + '" placeholder="版本（可选）" aria-label="车型 ' + (index + 1) + ' 版本">' +
        "</div>";
    });
    html += "</div>";

    html +=
      '<div class="preview__table-wrap"><table class="data-table preview-table"><thead><tr><th class="th-param">参数项</th>';
    cars.forEach(function (car) {
      html += "<th>" + esc(carLabel(car)) + "</th>";
    });
    html += "</tr></thead><tbody>";
    previewRows.forEach(function (row) {
      var group = row[0];
      var name = row[1];
      var values = row.slice(2);
      html +=
        '<tr><th><span class="param-name">' + esc(name) + '</span><span class="hint">' + esc(group) + "</span></th>";
      values.forEach(function (value) {
        var empty = value === "—" || value === "";
        html += '<td><div class="cell-value' + (empty ? " is-empty" : "") + '">' + esc(value || "—") + "</div></td>";
      });
      html += "</tr>";
    });
    html += "</tbody></table></div>";

    if (identified.length > previewRows.length) {
      html += '<div class="preview__foot"><span class="hint">仅预览前 ' + previewRows.length + " 行，共识别 " + identified.length + " 行；加入后可查看全部。</span>";
    } else {
      html += '<div class="preview__foot"><span class="hint">已显示全部 ' + identified.length + " 行已识别参数。</span>";
    }
    html +=
      '<div class="paste-tools__right">' +
      '<button class="btn" type="button" data-action="discard-parse">放弃</button>' +
      '<button class="btn btn--primary" type="button" data-action="import-parsed">加入车型库</button>' +
      "</div></div></section>";
    return html;
  }

  /* ================= 全部参数页 ================= */

  function renderCompare() {
    var state = store.getState();
    var cars = state.cars;
    var head =
      pageHead(
        "全部参数",
        "全部参数对比",
        "纵向布局：每一行一个参数，每一列一台车。增删车型与评分页实时联动。",
        '<button class="btn btn--dark" type="button" data-action="analyze-compare">一键分析</button>' +
          '<a class="btn btn--primary" href="#/import">+ 添加车型</a>' +
          '<button class="btn" type="button" data-action="export-compare" data-format="csv">导出 CSV</button>' +
          '<button class="btn" type="button" data-action="export-compare" data-format="xls">导出 Excel</button>'
      );

    if (!cars.length) {
      els.view.innerHTML =
        head +
        '<div class="empty-state"><div class="empty-state__icon">◫</div><h2>车型库为空</h2>' +
        "<p>当前没有车型。可恢复 6 台内置车型，或到「输入解析」粘贴汽车之家参数。车型只是本机数据，随时可以删除。</p>" +
        '<div class="empty-actions"><button class="btn btn--dark" type="button" data-action="restore-initial">恢复初始数据</button>' +
        '<a class="btn" href="#/import">去输入解析</a></div></div>';
      return;
    }

    var groups = allGroups(cars);
    var totalRows = groups.reduce(function (sum, group) {
      return sum + group.items.length;
    }, 0);
    var selection = compareSelectionCount(groups);
    var scores = CC.scoring.scoreMap(cars, state.focus, state.standards);

    var html = head;
    html +=
      '<div class="toolbar"><span class="count-pill"><strong>' + cars.length + "</strong> 台车型 · 已选 <strong>" + selection.selected + "/" + selection.total + "</strong> 行 · <span id=\"compareResultCount\"></span></span>" +
      '<button class="btn btn--sm' + (ui.comparePicker ? " is-on" : "") + '" type="button" data-action="toggle-picker" aria-expanded="' + (ui.comparePicker ? "true" : "false") + '">选择对比项 ▾</button>' +
      '<label class="switch"><input type="checkbox" data-role="compare-star"' + (ui.compareOnlyStar ? " checked" : "") + ">只看关注项 ★</label>" +
      '<div class="toolbar__spacer"></div>' +
      '<div class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg>' +
      '<input class="input" type="search" data-role="compare-search" placeholder="搜索参数或参数值…" value="' + esc(ui.compareQuery) + '" aria-label="搜索参数"></div>' +
      '<span class="divider" aria-hidden="true"></span>' +
      '<button class="btn btn--sm" type="button" data-action="expand-all">全部展开</button>' +
      '<button class="btn btn--sm" type="button" data-action="collapse-all">全部收起</button>' +
      "</div>";

    html += renderComparePicker(groups);
    html += renderCompareAnalysis(cars, state);

    html += '<div class="table-wrap"><table class="data-table" id="compareTable"><thead><tr><th class="th-param">参数项</th>';
    cars.forEach(function (car) {
      var score = scores[car.id] || { score: 0, total: 0, rank: 0 };
      var landing = CC.scoring.landingPrice(car);
      html +=
        '<th class="car-head" scope="col"><div class="car-head__top"><div>' +
        '<div class="car-head__name">' + esc(car.name) + "</div>" +
        '<div class="car-head__trim">' + esc(car.trim || "未填写版本") + "</div></div>" +
        '<button class="btn btn--icon btn--danger" type="button" data-action="delete-car" data-id="' + esc(car.id) + '" title="删除 ' + esc(carLabel(car)) + '" aria-label="删除 ' + esc(carLabel(car)) + '">×</button>' +
        "</div>" +
        '<div class="car-head__meta"><a class="score-badge" href="#/score" title="查看关注评分">评分 <strong>' + score.score + "/" + score.total + "</strong><small>第 " + score.rank + " 名</small></a></div>" +
        '<div class="car-head__meta">' +
        (car.guidePrice !== null && car.guidePrice !== undefined ? '<span class="car-head__price">指导 ' + formatWan(car.guidePrice) + "</span>" : "") +
        '<span class="car-head__price">落地 ≈ ' + formatWan(landing) + "</span>" +
        "</div></th>";
    });
    html += "</tr></thead><tbody>";

    groups.forEach(function (group) {
      var collapsed = Boolean(ui.collapsed[group.title]);
      html +=
        '<tr class="group-row" data-group-row="' + esc(group.title) + '"><th colspan="' + (cars.length + 1) + '">' +
        '<button class="group-row__btn' + (collapsed ? " is-collapsed" : "") + '" type="button" data-action="toggle-group" data-group="' + esc(group.title) + '" aria-expanded="' + (!collapsed) + '">' +
        '<span class="chev" aria-hidden="true">▾</span>' + esc(group.title) +
        '<span class="group-row__meta">' + group.items.length + " 项</span></button></th></tr>";

      group.items.forEach(function (item) {
        var values = cars.map(function (car) {
          var groupParams = car.params && car.params[group.title];
          var value = groupParams ? groupParams[item.name] : "";
          return value === undefined || value === null || value === "" ? "—" : value;
        });
        var searchText = (item.name + " " + group.title + " " + values.join(" ")).toLowerCase();
        html +=
          '<tr class="param-row' + (item.star ? " is-star" : "") + '" data-group="' + esc(group.title) + '" data-name="' + esc(item.name) + '" data-star="' + (item.star ? "1" : "0") + '" data-search="' + esc(searchText) + '">' +
          '<th scope="row"><span class="param-name">' + (item.star ? '<span class="star-mark" title="关注项">★</span>' : "") + esc(item.name) + "</span></th>";
        values.forEach(function (value) {
          var empty = value === "—" || value === "";
          html +=
            '<td><div class="cell-value' + (empty ? " is-empty" : "") + '" title="' + esc(value) + '">' + esc(value || "—") + "</div></td>";
        });
        html += "</tr>";
      });
    });

    html += "</tbody></table></div>";
    html +=
      '<p class="hint" style="margin-top:10px">★ = 我的关注项。删除车型会同时从「关注评分」移除；新增车型请到「输入解析」。参数值中的括号价格表示选装加价，例如「11喇叭 (3800元)」。</p>';

    els.view.innerHTML = html;
    applyCompareFilter();
  }

  function renderComparePicker(groups) {
    if (!ui.comparePicker) return "";
    var counts = compareSelectionCount(groups);
    var html =
      '<section class="picker-card" aria-label="选择对比项"><div class="picker-card__head"><div>' +
      '<div class="picker-card__title">选择对比项</div>' +
      '<div class="picker-card__sub">只显示并对比勾选的参数行，已选 ' + counts.selected + " / " + counts.total + " 项。</div></div>" +
      '<div class="picker-actions">' +
      '<button class="btn btn--sm" type="button" data-action="picker-all">全选</button>' +
      '<button class="btn btn--sm" type="button" data-action="picker-none">清空</button>' +
      '<button class="btn btn--sm" type="button" data-action="picker-focus">只选关注项 ★</button>' +
      '<button class="btn btn--sm" type="button" data-action="picker-close">收起</button>' +
      "</div></div>" +
      '<div class="picker-groups">';

    groups.forEach(function (group) {
      var selected = group.items.filter(function (item) {
        return isCompareSelected(group.title, item.name);
      }).length;
      html +=
        '<div class="picker-group"><label class="picker-group__title"><input type="checkbox" data-picker-group="' + esc(group.title) + '"' + (selected ? " checked" : "") + ">" +
        "<span>" + esc(group.title) + '</span><span class="picker-group__count">' + selected + "/" + group.items.length + "</span></label>" +
        '<div class="picker-items">';
      group.items.forEach(function (item) {
        html +=
          '<label class="picker-item"' + (item.star ? ' title="关注项"' : "") + '><input type="checkbox" data-picker-key="' + esc(compareKey(group.title, item.name)) + '"' + (isCompareSelected(group.title, item.name) ? " checked" : "") + ">" +
          "<span>" + (item.star ? "★ " : "") + esc(item.name) + "</span></label>";
      });
      html += "</div></div>";
    });

    html +=
      '</div><div class="picker-card__foot"><span class="hint">勾选状态在本次浏览内保留；搜索与「只看关注项」会在所选范围内继续筛选。</span></div></section>';
    return html;
  }

  function renderCompareAnalysis(cars, state) {
    if (!ui.analysisOn) return "";
    var result = CC.scoring.computeRanking(cars, state.focus, state.standards);
    var numericRules = CC.NUMERIC_RULES || [];
    var customCount = numericRules.filter(function (rule) {
      var std = CC.scoring.numericLimit(rule.id, state.standards);
      return std && std.custom;
    }).length;
    var criteria = numericRules
      .map(function (rule) {
        var std = CC.scoring.numericLimit(rule.id, state.standards);
        return std.target + (std.direction === "max" ? " ≤ " : " ≥ ") + std.limit + std.unit;
      })
      .join(" · ");

    var html =
      '<section class="analysis-card"><div class="card__head card__head--pad"><div>' +
      '<h2 class="card__title">一键分析结果</h2>' +
      '<p class="card__sub">按「关注评分」当前标准对每台车打分：' + result.total + " 个计分项，" +
      (customCount ? customCount + " 项使用自定义数值标准" : "全部使用默认数值标准") +
      "。数值口径：" + esc(criteria) + "。</p></div>" +
      '<div class="analysis-actions"><span class="badge badge--primary">' + result.rows.length + " 台参与</span>" +
      '<button class="btn btn--sm" type="button" data-action="close-analysis">收起</button></div></div>' +
      '<div class="analysis-list">';

    result.rows.forEach(function (row) {
      var rankClass = row.rank === 1 ? " is-first" : row.rank === 2 ? " is-second" : row.rank === 3 ? " is-third" : "";
      var pct = row.total ? Math.round((row.score / row.total) * 100) : 0;
      var shown = row.unmet.slice(0, 5);
      html +=
        '<div class="analysis-row"><span class="rank-badge' + rankClass + '">' + row.rank + "</span>" +
        '<div class="analysis-row__car"><div class="car-cell__name">' + esc(row.car.name) + "</div>" +
        '<div class="car-cell__trim">' + esc(row.car.trim || "未填写版本") + "</div>" +
        '<div class="car-cell__tags"><span class="badge">落地 ' + (row.landing === null ? "—" : formatWan(row.landing)) + "</span></div></div>" +
        '<div class="analysis-row__score"><div class="score-cell__num">' + row.score + '<span>/ ' + row.total + "</span></div>" +
        '<div class="score-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></div>' +
        '<div class="hint">' + (row.total ? (row.fail ? "未达标 " + row.fail + " 项 · " + pct + "%" : "全部满足 · 100%") : "未选择计分项") + "</div></div>" +
        '<div class="analysis-row__unmet chip-list">' +
        (shown.length
          ? shown
              .map(function (item) {
                var chipClass = item.status === "unknown" ? "chip chip--unknown" : "chip chip--fail";
                var chipTitle = item.note + (item.basis ? "（依据：" + item.basis + "）" : "");
                return '<span class="' + chipClass + '" title="' + esc(chipTitle) + '">' + esc(item.label) + "</span>";
              })
              .join("")
          : '<span class="badge badge--pass">全部满足</span>') +
        (row.unmet.length > shown.length ? '<span class="unmet-more">+' + (row.unmet.length - shown.length) + " 项</span>" : "") +
        "</div></div>";
    });

    html +=
      "</div><div class=\"picker-card__foot\"><span class=\"hint\">分析口径与「关注评分」一致；如要调整数值阈值，请到关注评分页的「数值筛选标准」。</span></div></section>";
    return html;
  }

  function applyCompareFilter() {
    var table = document.getElementById("compareTable");
    if (!table) return;
    var query = (ui.compareQuery || "").trim().toLowerCase();
    var onlyStar = ui.compareOnlyStar;
    var visibleCount = 0;
    var groupVisible = {};
    var groupSelected = {};
    var rows = table.querySelectorAll("tr.param-row");
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i];
      var group = row.getAttribute("data-group");
      var star = row.getAttribute("data-star") === "1";
      var selected = isCompareSelected(group, row.getAttribute("data-name"));
      var haystack = row.getAttribute("data-search") || "";
      var matches = selected && (!query || haystack.indexOf(query) !== -1) && (!onlyStar || star);
      var visible = matches && (query ? true : onlyStar ? true : !ui.collapsed[group]);
      if (selected) groupSelected[group] = (groupSelected[group] || 0) + 1;
      row.hidden = !visible;
      if (visible) {
        visibleCount += 1;
        groupVisible[group] = true;
      }
    }
    var groupRows = table.querySelectorAll("tr.group-row");
    for (var j = 0; j < groupRows.length; j += 1) {
      var groupRow = groupRows[j];
      var groupName = groupRow.getAttribute("data-group-row");
      var show = !query && !onlyStar ? Boolean(groupSelected[groupName]) : Boolean(groupVisible[groupName]);
      groupRow.hidden = !show;
    }
    var groupBoxes = document.querySelectorAll("[data-picker-group]");
    for (var k = 0; k < groupBoxes.length; k += 1) {
      var box = groupBoxes[k];
      var container = box.closest(".picker-group");
      var itemBoxes = container ? container.querySelectorAll("[data-picker-key]") : [];
      var checkedCount = 0;
      for (var m = 0; m < itemBoxes.length; m += 1) {
        if (itemBoxes[m].checked) checkedCount += 1;
      }
      box.checked = itemBoxes.length > 0 && checkedCount === itemBoxes.length;
      box.indeterminate = checkedCount > 0 && checkedCount < itemBoxes.length;
    }
    var countEl = document.getElementById("compareResultCount");
    if (countEl) {
      countEl.textContent = query || onlyStar ? "筛选出 " + visibleCount + " 行" : "当前显示 " + visibleCount + " 行";
    }
  }

  /* ================= 关注评分页 ================= */

  function renderFocusPanel(state) {
    var counts = store.focusSummary();
    var html =
      '<aside class="focus-panel" aria-label="关注项设置"><div class="focus-panel__head"><div>' +
      '<div class="focus-panel__title">关注项</div>' +
      '<div class="focus-panel__sub">已选 ' + counts.enabled + " / " + counts.total + " 项 · 计分 " + counts.scored + " 项</div></div>" +
      "</div>" +
      '<div class="focus-actions"><button class="btn" type="button" data-action="focus-all">全选</button>' +
      '<button class="btn" type="button" data-action="focus-none">清空</button>' +
      '<button class="btn" type="button" data-action="focus-reset">恢复默认</button></div>' +
      '<div class="focus-list">';

    (CC.FOCUS_GROUPS || CC.RULE_GROUPS).forEach(function (groupName) {
      var rows = (CC.FOCUS_ROWS || []).filter(function (row) {
        return row.group === groupName;
      });
      if (!rows.length) return;
      var enabled = rows.filter(function (row) {
        return state.focus[row.id] !== false;
      }).length;
      html +=
        '<div class="focus-group"><div class="focus-group__title"><span>' + esc(groupName) + "</span><span>" + enabled + "/" + rows.length + "</span></div>";
      rows.forEach(function (row) {
        var checked = state.focus[row.id] !== false;
        var tag = row.type === "scored" ? "计分" : row.type === "info" ? "信息" : row.type === "marker" ? "标记" : "灰显";
        html +=
          '<label class="focus-item" title="' + esc(row.desc) + '"><input type="checkbox" data-focus-id="' + row.id + '"' + (checked ? " checked" : "") + ">" +
          '<span class="focus-item__label">' + esc(row.label) + "</span>" +
          '<span class="focus-item__tag' + (row.type === "scored" ? " is-scored" : "") + '">' + tag + "</span></label>";
      });
      html += "</div>";
    });

    html +=
      '</div><div class="focus-note">取消勾选后，该项不显示也不计分；满分分母只统计勾选的计分项。信息行与「不计分」标记不参与得分。手工校正优先于自动判定。</div></aside>';
    return html;
  }

  function renderStandardsCard(state) {
    var rules = CC.NUMERIC_RULES || [];
    if (!rules.length) return "";
    var customCount = rules.filter(function (rule) {
      var std = CC.scoring.numericLimit(rule.id, state.standards);
      return std && std.custom;
    }).length;

    var html =
      '<section class="standards-card"><div class="card__head card__head--pad"><div>' +
      '<h2 class="card__title">数值筛选标准</h2>' +
      '<p class="card__sub">带数值的判定项可自行设定阈值与容差：车宽示例「阈值 1900 + 容差 20」即 ≤1920mm 视为满足；算力、屏尺寸、无线充电等按 ≥阈值 − 容差。改完立即重算分数与一键分析。</p>' +
      '</div><div class="standards-card__actions">' +
      (customCount ? '<span class="badge badge--primary">' + customCount + " 项已自定义</span>" : '<span class="badge">默认口径</span>') +
      '<button class="btn btn--sm" type="button" data-action="standards-reset">恢复默认</button></div></div>' +
      '<div class="standards-table-wrap"><table class="standards-table"><thead><tr><th>判定项</th><th>阈值</th><th>容差</th><th>当前口径</th></tr></thead><tbody>';

    rules.forEach(function (rule) {
      var std = CC.scoring.numericLimit(rule.id, state.standards);
      var current = state.standards[rule.id] || {};
      var value = typeof current.value === "number" ? current.value : rule.numeric.value;
      var tolerance = typeof current.tolerance === "number" ? current.tolerance : rule.numeric.tolerance;
      html +=
        "<tr" + (std.custom ? ' class="is-custom"' : "") + '><th scope="row">' + esc(rule.label) + "</th>" +
        '<td><span class="std-input"><input type="number" min="0" step="' + rule.numeric.step + '" inputmode="decimal" data-standard-rule="' + rule.id + '" data-standard-field="value" value="' + value + '" aria-label="' + esc(rule.label + " 阈值") + '"><span class="std-unit">' + esc(rule.numeric.unit) + "</span></span></td>" +
        '<td><span class="std-input"><input type="number" min="0" step="' + rule.numeric.step + '" inputmode="decimal" data-standard-rule="' + rule.id + '" data-standard-field="tolerance" value="' + tolerance + '" aria-label="' + esc(rule.label + " 容差") + '"><span class="std-unit">' + esc(rule.numeric.unit) + "</span></span></td>" +
        '<td class="nowrap">' + esc(std.target + (std.direction === "max" ? " ≤ " : " ≥ ") + std.limit + std.unit) +
        (std.custom ? ' <span class="group-tag is-custom">自定义</span>' : "") + "</td></tr>";
    });

    html += "</tbody></table></div></section>";
    return html;
  }

  function renderScore() {
    var state = store.getState();
    var cars = state.cars;
    var counts = store.focusSummary();
    var head = pageHead(
      "关注评分",
      "关注项评分与排名",
      "只显示你关注的项；分组、字段顺序与 选车对比.xlsx「我的关注」一致，默认满分 33 分，同分按落地价从低到高。",
      '<button class="btn" type="button" data-action="export-score" data-format="csv">导出 CSV</button>' +
        '<button class="btn" type="button" data-action="export-score" data-format="xls">导出 Excel</button>' +
        '<a class="btn btn--primary" href="#/import">+ 添加车型</a>'
    );

    if (!cars.length) {
      els.view.innerHTML =
        head +
        '<div class="empty-state"><div class="empty-state__icon">◎</div><h2>还没有可评分的车型</h2>' +
        "<p>可恢复 6 台内置车型，或从「输入解析」添加车型；评分页与全部参数页共用同一份车型集合。</p>" +
        '<div class="empty-actions"><button class="btn btn--dark" type="button" data-action="restore-initial">恢复初始数据</button>' +
        '<a class="btn" href="#/import">去输入解析</a></div></div>';
      return;
    }

    var result = CC.scoring.computeRanking(cars, state.focus, state.standards);
    var best = result.rows[0];

    var html = head + '<div class="score-layout">' + renderFocusPanel(state) + '<div class="score-main">';
    html +=
      '<div class="score-summary">' +
      '<div class="stat-card"><span>车型</span><strong>' + cars.length + " <small>台</small></strong></div>" +
      '<div class="stat-card"><span>关注项</span><strong>' + counts.enabled + " <small>/ " + counts.total + "</small></strong></div>" +
      '<div class="stat-card"><span>计分项</span><strong>' + result.total + " <small>/ 33 默认</small></strong></div>" +
      '<div class="stat-card"><span>最高分</span><strong>' + (best ? best.score : "—") + " <small>/ " + result.total + "</small></strong></div>" +
      "</div>";

    html += renderStandardsCard(state);

    if (!result.total) {
      html +=
        '<div class="callout callout--warn"><div class="callout__icon">!</div><div class="callout__body">' +
        '<div class="callout__title">还没有计分项</div><p>请在左侧「关注项」中勾选至少一个计分项，或点击「恢复默认」回到 33 项口径。</p></div></div>';
    }

    html += '<section class="ranking-card"><div class="card__head card__head--pad"><div>' +
      '<h2 class="card__title">排名</h2><p class="card__sub">得分 = 关注且满足的计分项数量；未满足项与选装加价单独标出，黄底表示未标注、按 0 分计。</p>' +
      '</div><span class="badge badge--primary">' + result.rows.length + " 台参与排名</span></div>";

    html +=
      '<table class="rank-table"><thead><tr><th>排名</th><th>车型</th><th>得分</th><th>未满足项</th><th>落地参考</th><th>操作</th></tr></thead><tbody>';
    result.rows.forEach(function (row) {
      var rankClass = row.rank === 1 ? " is-first" : row.rank === 2 ? " is-second" : row.rank === 3 ? " is-third" : "";
      var pct = row.total ? Math.round((row.score / row.total) * 100) : 0;
      var catl = row.rows.find(function (item) {
        return item.id === "catl" && item.status === "pass";
      });
      var optional = row.rows.filter(function (item) {
        return item.status === "pass" && item.optionalPrice;
      });
      var unmet = row.unmet || [];
      var shown = unmet.slice(0, 6);

      html +=
        "<tr><td><span class=\"rank-badge" + rankClass + '">' + row.rank + "</span></td>" +
        '<td><div class="car-cell__name">' + esc(row.car.name) + "</div>" +
        '<div class="car-cell__trim">' + esc(row.car.trim || "未填写版本") + "</div>" +
        '<div class="car-cell__tags">' +
        (row.car.level ? '<span class="badge badge--muted">' + esc(row.car.level) + "</span>" : "") +
        (catl ? '<span class="chip chip--marker" title="' + esc(catl.note) + '">◆ 宁德时代</span>' : "") +
        optional
          .slice(0, 2)
          .map(function (item) {
            return '<span class="chip chip--marker" title="' + esc(item.label + "：" + item.note) + '">选装 +' + item.optionalPrice + " 元</span>";
          })
          .join("") +
        (optional.length > 2 ? '<span class="chip">+' + (optional.length - 2) + " 项选装</span>" : "") +
        "</div></td>" +
        '<td><div class="score-cell"><div class="score-cell__num">' + row.score + "<span>/ " + row.total + '</span></div><div class="score-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></div>' +
        '<div class="hint">' + (row.total ? (row.fail ? "未达标 " + row.fail + " 项" : "全部满足") : "未选择计分项") + "</div></div></td>" +
        '<td><div class="chip-list">' +
        (shown.length
          ? shown
              .map(function (item) {
                var chipClass = item.status === "unknown" ? "chip chip--unknown" : "chip chip--fail";
                return '<span class="' + chipClass + '" title="' + esc(item.note) + '">' + esc(item.label) + "</span>";
              })
              .join("")
          : '<span class="badge badge--pass">全部满足</span>') +
        (unmet.length > shown.length ? '<span class="unmet-more" title="' + esc(unmet.map(function (item) { return item.label; }).join("、")) + '">+' + (unmet.length - shown.length) + " 项</span>" : "") +
        "</div></td>" +
        "<td class=\"nowrap\">" + (row.landing === null ? "—" : formatWan(row.landing)) + "</td>" +
        '<td><div class="rank-actions"><button class="btn btn--sm" type="button" data-action="open-correction" data-car="' + esc(row.car.id) + '">校正</button></div></td></tr>';
    });
    html += "</tbody></table></section>";

    html += renderFocusTable(result, state);
    html += "</div></div>";
    els.view.innerHTML = html;
  }

  function stripMarks(text) {
    return String(text || "").replace(/[✓✗?]/g, "").replace(/\s{2,}/g, " ").trim();
  }

  function focusCellText(car, row, item) {
    if (row.type === "info") {
      var info = CC.scoring.infoValue(car, row);
      var stored = car.focusCells && car.focusCells[row.id];
      var text = stored || info.text;
      var missing = /未标注|未公布|无法判断|待查|暂无/.test(text) || (!stored && info.missing);
      return { text: text || "未标注", missing: missing };
    }
    var cached = car.focusCells && car.focusCells[row.id];
    var note = item && item.note ? item.note : "";
    if (item && item.manual) {
      return { text: note || stripMarks(cached) || "—", missing: false };
    }
    /* 座舱流畅年限是动态估算，优先展示芯片库的「约 X 年（估算）」，不被旧展示缓存覆盖。 */
    var text = row.id === "cockpitYears" ? note || stripMarks(cached) : stripMarks(cached) || note;
    return { text: text || "—", missing: false };
  }

  function renderFocusCell(car, row, item) {
    if (row.type === "info") {
      var info = focusCellText(car, row, item);
      var infoTitle = carLabel(car) + " · " + row.label + "：" + info.text + (info.missing ? "（未标注）" : "");
      return '<div class="cell-info' + (info.missing ? " is-unknown" : "") + '" title="' + esc(infoTitle) + '">' + esc(info.text) + "</div>";
    }

    var status = item ? item.status : "skip";
    var cls = "cell-status";
    var mark = "—";
    if (row.type === "marker") {
      cls += status === "pass" ? " is-marker" : " is-skip";
      mark = status === "pass" ? "◆" : "—";
    } else if (row.type === "skip") {
      cls += " is-skip";
    } else if (status === "pass") {
      cls += " is-pass";
      mark = "✓";
    } else if (status === "fail") {
      cls += " is-fail";
      mark = "✗";
    } else if (status === "unknown") {
      cls += " is-unknown";
      mark = "?";
    } else {
      cls += " is-skip";
    }

    var content = focusCellText(car, row, item);
    var shownText = content.text === "是" || content.text === "否" ? "" : content.text;
    var title =
      carLabel(car) + " · " + row.label + "：" + statusText(status) +
      (content.text ? " · " + content.text : "") +
      (item && item.basis ? " · 依据：" + item.basis : "") +
      (item && item.optionalPrice ? " · 选装 +" + item.optionalPrice + " 元" : "");
    var inner =
      '<span class="cell-status__main">' + mark +
      (item && item.manual ? '<span class="manual-dot">手工</span>' : "") +
      "</span>" +
      (shownText && shownText !== "—" ? '<span class="cell-status__note">' + esc(shownText) + "</span>" : "") +
      (item && item.optionalPrice ? '<span class="optional-price">选装 +' + item.optionalPrice + " 元</span>" : "");

    if (row.type !== "scored") {
      return '<div class="' + cls + '" title="' + esc(title) + '">' + inner + "</div>";
    }
    return (
      '<button class="' + cls + '" type="button" data-action="cycle-rule" data-car="' + esc(car.id) + '" data-rule="' + row.id + '" title="' + esc(title + "（点击切换）") + '" aria-label="' + esc(title + "，点击切换") + '">' + inner + "</button>"
    );
  }

  function renderFocusTable(result, state) {
    var focusRows = (CC.FOCUS_ROWS || []).filter(function (row) {
      return state.focus[row.id] !== false;
    });
    var cars = state.cars;
    var byCar = {};
    result.rows.forEach(function (row) {
      var map = {};
      row.rows.forEach(function (item) {
        map[item.id] = item;
      });
      byCar[row.car.id] = { result: row, items: map };
    });

    var html =
      '<section class="matrix-card"><div class="card__head card__head--pad"><div>' +
      '<h2 class="card__title">我的关注总表</h2>' +
      '<p class="card__sub">车型顺序、字段顺序与分组均对齐 <code>选车对比.xlsx</code>「我的关注」；点击计分单元格循环切换「自动 → 满足 → 不满足 → 未标注 → 不计分」。</p>' +
      '</div><span class="badge">' + focusRows.length + " 项关注 · " + result.total + " 项计分</span></div>";

    if (!focusRows.length) {
      html +=
        '<div class="callout callout--warn" style="margin:0 18px 18px"><div class="callout__icon">!</div><div class="callout__body">' +
        '<div class="callout__title">关注项已全部关闭</div><p>勾选左侧关注项后，这里会显示与 Excel 一致的总表。</p></div></div></div>';
      return html;
    }

    html += '<div class="matrix-wrap"><table class="matrix focus-table"><thead><tr><th class="rule-col">参数项</th>';
    cars.forEach(function (car) {
      var entry = byCar[car.id];
      html +=
        "<th>" + esc(car.name) + '<div class="hint">' + (entry ? entry.result.score + "/" + entry.result.total + " · 第 " + entry.result.rank + " 名" : "") + "</div></th>";
    });
    html += "</tr></thead><tbody>";

    function summaryRow(label, cells) {
      return (
        '<tr class="matrix-top"><th class="rule-col">' + esc(label) + "</th>" +
        cells.map(function (cell) { return "<td>" + cell + "</td>"; }).join("") +
        "</tr>"
      );
    }

    html += summaryRow(
      "总分（满分 " + result.total + "）",
      cars.map(function (car) { return "<strong>" + (byCar[car.id] ? byCar[car.id].result.score : "—") + "</strong>"; })
    );
    html += summaryRow(
      "排名",
      cars.map(function (car) { return byCar[car.id] ? String(byCar[car.id].result.rank) : "—"; })
    );
    html += summaryRow(
      "未满足项数",
      cars.map(function (car) { return byCar[car.id] ? String(byCar[car.id].result.fail) : "—"; })
    );

    (CC.FOCUS_GROUPS || CC.RULE_GROUPS).forEach(function (groupName) {
      var rows = focusRows.filter(function (row) {
        return row.group === groupName;
      });
      if (!rows.length) return;
      html += '<tr class="matrix-group"><th class="rule-col" colspan="' + (cars.length + 1) + '">' + esc(groupName) + "</th></tr>";
      rows.forEach(function (row) {
        var std = CC.scoring.numericLimit(row.id, state.standards);
        var customTag = std && std.custom
          ? '<span class="group-tag is-custom" title="自定义口径：' + esc(std.target + (std.direction === "max" ? " ≤ " : " ≥ ") + std.limit + std.unit) + '">自定义标准</span>'
          : "";
        html +=
          '<tr><th class="rule-col"><div class="rule-cell__label">' + esc(row.label) + "</div>" +
          '<div class="rule-cell__meta">' +
          (row.type === "info" ? '<span class="group-tag">信息</span>' : row.type === "scored" ? '<span class="group-tag is-scored-tag">计分</span>' : row.type === "marker" ? '<span class="group-tag">单独标记</span>' : '<span class="group-tag">不计分</span>') +
          customTag +
          '<button class="rule-desc-btn" type="button" data-action="show-rule-desc" data-rule="' + row.id + '" title="查看口径说明">?</button></div></th>';
        cars.forEach(function (car) {
          var entry = byCar[car.id];
          var item = row.type === "info" ? null : entry && entry.items[row.id];
          html += "<td>" + renderFocusCell(car, row, item) + "</td>";
        });
        html += "</tr>";
      });
    });

    function summaryText(car, entry) {
      if (!entry) return "—";
      var overrides = car.overrides || {};
      if (!Object.keys(overrides).length && result.total === 33 && car.focusCells && car.focusCells["summary-unmet"]) {
        return car.focusCells["summary-unmet"] || "无";
      }
      if (!entry.result.unmet.length) return "无";
      return entry.result.unmet
        .map(function (item) {
          return item.label + (item.status === "unknown" ? "（未标注）" : "");
        })
        .join("、");
    }

    html += '<tr class="matrix-summary"><th class="rule-col">未满足 / 缺失项</th>' +
      cars.map(function (car) { return "<td>" + esc(summaryText(car, byCar[car.id])) + "</td>"; }).join("") + "</tr>";
    html += '<tr class="matrix-summary"><th class="rule-col">备注</th>' +
      cars.map(function (car) { return "<td>" + esc(car.remark || "—") + "</td>"; }).join("") + "</tr>";
    html += '<tr class="matrix-summary"><th class="rule-col">数据来源</th>' +
      cars.map(function (car) { return "<td>" + esc(car.source || "—") + "</td>"; }).join("") + "</tr>";

    html +=
      "</tbody></table></div>" +
      '<div class="matrix-legend"><span class="legend-item"><span class="legend-dot pass"></span>✓ 满足（绿）</span>' +
      '<span class="legend-item"><span class="legend-dot fail"></span>✗ 不满足（红）</span>' +
      '<span class="legend-item"><span class="legend-dot unknown"></span>? 未标注（黄，按 0 分）</span>' +
      '<span class="legend-item"><span class="legend-dot skip"></span>— 不计分（灰）</span>' +
      '<span class="legend-item"><span class="legend-dot marker"></span>◆ 宁德时代标记（黄）</span>' +
      '<span class="legend-item">信息行不参与计分；手工校正会标「手工」</span></div></section>';
    return html;
  }

  /* ================= 手工校正 ================= */

  function openCorrection(carId) {
    var state = store.getState();
    var car = state.cars.find(function (item) {
      return item.id === carId;
    });
    if (!car) return;
    var evaluated = CC.scoring.evaluateCar(car, state.standards);
    var byId = {};
    evaluated.forEach(function (item) {
      byId[item.id] = item;
    });
    var autoById = {};
    CC.scoring
      .evaluateCar(Object.assign({}, car, { overrides: {} }), state.standards)
      .forEach(function (item) {
        autoById[item.id] = item;
      });
    var overrides = car.overrides || {};

    var rows = "";
    CC.RULES.forEach(function (rule) {
      var item = byId[rule.id];
      var autoItem = autoById[rule.id] || item;
      var override = overrides[rule.id];
      var status = override ? override.status : "auto";
      var autoText = rule.scored
        ? statusMark(autoItem.status) + " " + statusText(autoItem.status) + (autoItem.note ? " · " + autoItem.note : "") +
          (autoItem.basis ? "（依据：" + autoItem.basis + "）" : "")
        : "不计分标记";
      rows +=
        '<tr data-rule-row data-rule="' + rule.id + '"><td class="correction-rule"><strong>' + esc(rule.label) + "</strong><span>" + esc(rule.group) + (rule.scored ? " · 计分" : " · 不计分") + "</span></td>" +
        '<td class="auto-hint">' + esc(autoText) + "</td>" +
        '<td><select class="select" data-role="ov-status"' + (rule.scored ? "" : " disabled") + ">" +
        '<option value="auto"' + (status === "auto" ? " selected" : "") + ">自动</option>" +
        '<option value="pass"' + (status === "pass" ? " selected" : "") + ">满足</option>" +
        '<option value="fail"' + (status === "fail" ? " selected" : "") + ">不满足</option>" +
        '<option value="unknown"' + (status === "unknown" ? " selected" : "") + ">未标注</option>" +
        '<option value="skip"' + (status === "skip" ? " selected" : "") + ">不计分</option></select></td>" +
        '<td><input class="input" data-role="ov-note" type="text" value="' + esc(override && override.note ? override.note : "") + '" placeholder="可选备注"' + (rule.scored ? "" : " disabled") + "></td>" +
        '<td><input class="input" data-role="ov-price" type="number" min="0" step="100" value="' + esc(override && override.optionalPrice ? override.optionalPrice : "") + '" placeholder="元"' + (rule.scored ? "" : " disabled") + "></td></tr>";
    });

    openModal(
      '<div class="modal__head"><div><div class="modal__title">手工校正 · ' + esc(car.name) + "</div>" +
        '<div class="modal__sub">自动结果可被覆盖；选装项目请填写加价金额。非计分项不可修改。</div></div>' +
        '<button class="modal__close" type="button" data-action="close-modal" aria-label="关闭">×</button></div>' +
        '<div class="modal__body"><div class="form-grid" style="margin-bottom:14px">' +
        '<div class="field"><label for="correctionName">车型名称</label><input class="input" id="correctionName" data-role="correction-name" value="' + esc(car.name) + '"></div>' +
        '<div class="field"><label for="correctionTrim">版本</label><input class="input" id="correctionTrim" data-role="correction-trim" value="' + esc(car.trim) + '"></div>' +
        "</div>" +
        '<table class="correction-table"><thead><tr><th>判定项</th><th>自动结果</th><th>手工状态</th><th>备注</th><th>选装加价</th></tr></thead><tbody>' +
        rows +
        "</tbody></table></div>" +
        '<div class="modal__foot"><button class="btn" type="button" data-action="close-modal">取消</button>' +
        '<button class="btn btn--primary" type="button" data-action="save-correction" data-car="' + esc(car.id) + '">保存校正</button></div>'
    );
  }

  function saveCorrection(carId) {
    var nameInput = els.modalRoot.querySelector('[data-role="correction-name"]');
    var trimInput = els.modalRoot.querySelector('[data-role="correction-trim"]');
    var map = {};
    var rows = els.modalRoot.querySelectorAll("[data-rule-row]");
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i];
      var statusSelect = row.querySelector('[data-role="ov-status"]');
      if (!statusSelect || statusSelect.disabled) continue;
      var noteInput = row.querySelector('[data-role="ov-note"]');
      var priceInput = row.querySelector('[data-role="ov-price"]');
      map[row.getAttribute("data-rule")] = {
        status: statusSelect.value,
        note: noteInput ? noteInput.value : "",
        optionalPrice: priceInput ? priceInput.value : "",
      };
    }
    store.renameCar(carId, {
      name: nameInput ? nameInput.value : undefined,
      trim: trimInput ? trimInput.value : undefined,
    });
    store.applyOverrides(carId, map);
    closeModal();
    toast("已保存手工校正", "success");
  }

  /* ================= 导入动作 ================= */

  function buildSampleText() {
    var cars = (CC.SEED_CARS || []).slice(0, 3);
    if (!cars.length) return "";
    var params = [
      ["基本参数", "级别"], ["基本参数", "能源类型"], ["基本参数", "厂商"],
      ["车型信息", "厂商指导价(元)"], ["车型信息", "经销商参考价"],
      ["车身", "宽度(mm)"], ["车身", "轴距(mm)"], ["车身", "前备厢容积(L)"],
      ["底盘转向", "后悬架类型"],
      ["电池/充电", "高压平台（V）"], ["电池/充电", "快充接口位置"], ["电池/充电", "慢充接口位置"], ["电池/充电", "电芯品牌"],
      ["外观/防盗", "电动后备厢"], ["外观/防盗", "感应后备厢"],
      ["主动安全", "胎压监测功能"], ["主动安全", "主动刹车/主动安全系统"],
      ["驾驶硬件", "辅助驾驶芯片"], ["驾驶硬件", "芯片总算力"], ["驾驶硬件", "激光雷达数量"], ["驾驶硬件", "激光雷达线数"],
      ["驾驶功能", "辅助驾驶路段"], ["驾驶功能", "地图品牌"],
      ["天窗/玻璃", "侧窗多层隔音玻璃"], ["外后视镜", "外后视镜功能"],
      ["互联/智能化", "中控屏幕尺寸"], ["互联/智能化", "车机智能芯片"], ["互联/智能化", "手机互联/映射"],
      ["方向盘/内后视镜", "方向盘加热"], ["方向盘/内后视镜", "AR-HUD增强现实抬头显示"], ["方向盘/内后视镜", "HUD抬头数字显示"],
      ["车内充电", "手机无线充电功率"], ["座椅配置", "前排座椅功能"],
      ["音响/车内灯光", "扬声器数量"], ["空调/冰箱", "热泵空调"], ["空调/冰箱", "后座出风口"],
    ];
    var lines = ["参数\t" + cars.map(carLabel).join("\t")];
    var currentGroup = "";
    params.forEach(function (pair) {
      var group = pair[0];
      var name = pair[1];
      if (group !== currentGroup) {
        lines.push(group);
        currentGroup = group;
      }
      var values = cars.map(function (car) {
        var groupParams = car.params && car.params[group];
        var value = groupParams ? groupParams[name] : "";
        return value === undefined || value === null || value === "" ? "—" : value;
      });
      lines.push(name + "\t" + values.join("\t"));
    });
    return lines.join("\n");
  }

  function handleParseLink() {
    var input = document.getElementById("linkInput");
    var value = input ? input.value : "";
    ui.linkValue = value;
    var result = CC.parser.parseCompareUrl(value);
    ui.linkResult = result;
    if (!result.ok) {
      ui.linkLoading = false;
      render();
      toast(result.message, "warn");
      return;
    }
    ui.linkLoading = true;
    render();
    CC.parser
      .fetchCompare(result)
      .then(function (parsed) {
        ui.linkLoading = false;
        if (!parsed.ok) {
          render();
          toast(parsed.message, "warn", 6000);
          return;
        }
        ui.parsed = parsed;
        ui.parseError = "";
        ui.parseInput = "";
        if (parsed.meta && parsed.meta.specIds && parsed.meta.specIds.length) {
          ui.linkResult = CC.parser.parseCompareUrl(value);
          ui.linkResult.carIds = parsed.meta.specIds;
          ui.linkResult.carCount = parsed.meta.specIds.length;
        }
        render();
        toast("已从汽车之家拉取 " + parsed.cars.length + " 台车型参数，请核对预览后加入车型库", "success");
        var preview = document.querySelector(".preview");
        if (preview) preview.scrollIntoView({ behavior: "smooth", block: "start" });
      })
      .catch(function (error) {
        ui.linkLoading = false;
        render();
        toast("链接解析失败：" + (error && error.message ? error.message : "未知错误") + "，请改用下方粘贴导入。", "error", 6000);
      });
  }

  function saveProxy() {
    var input = document.getElementById("proxyUrl");
    store.setProxy(input ? input.value : "");
    toast(input && input.value.trim() ? "代理地址已保存" : "已清空代理地址", "success");
  }

  function buildProxyUrl(base, target) {
    if (!base) return "";
    if (base.indexOf("{url}") !== -1) {
      return base.replace(/\{url\}/g, encodeURIComponent(target));
    }
    return base + encodeURIComponent(target);
  }

  function proxyFetch() {
    var state = store.getState();
    var base = state.settings.proxyUrl;
    if (!base) {
      toast("请先填写并保存代理地址", "warn");
      return;
    }
    if (!ui.linkResult || !ui.linkResult.ok) {
      toast("请先解析一个汽车之家链接", "warn");
      return;
    }
    var target = buildProxyUrl(base, ui.linkResult.url);
    toast("正在通过代理抓取，超时 15 秒…");
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = controller
      ? global.setTimeout(function () {
          controller.abort();
        }, 15000)
      : null;
    global
      .fetch(target, controller ? { signal: controller.signal } : undefined)
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.text();
      })
      .then(function (html) {
        if (timer) global.clearTimeout(timer);
        var parsed = CC.parser.parseHtml(html);
        if (!parsed.ok) throw new Error(parsed.message || "HTML 中没有参数表格");
        ui.parsed = parsed;
        ui.parseInput = html;
        ui.parseError = "";
        ui.mode = "html";
        render();
        toast("代理抓取成功，请核对预览后加入车型库", "success");
        var preview = document.querySelector(".preview");
        if (preview) preview.scrollIntoView({ behavior: "smooth", block: "start" });
      })
      .catch(function (error) {
        if (timer) global.clearTimeout(timer);
        toast("代理抓取失败：" + (error && error.message ? error.message : "未知错误") + "。请改用复制粘贴。", "error", 6000);
      });
  }

  function parsePaste() {
    var input = document.getElementById("pasteInput");
    var text = input ? input.value : ui.parseInput;
    ui.parseInput = text;
    if (!text.trim()) {
      toast("请先粘贴内容", "warn");
      return;
    }
    var result = CC.parser.parsePasted(text, ui.mode);
    if (result.ok) {
      ui.parsed = result;
      ui.parseError = "";
      render();
      toast("解析成功：" + result.cars.length + " 台车型，请核对预览", "success");
      var preview = document.querySelector(".preview");
      if (preview) preview.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      ui.parsed = null;
      ui.parseError = result.message || "无法解析粘贴内容";
      render();
    }
  }

  function importParsed() {
    if (!ui.parsed || !ui.parsed.ok) return;
    var cars = ui.parsed.cars.map(function (car, index) {
      var nameInput = document.querySelector('[data-role="preview-name"][data-index="' + index + '"]');
      var trimInput = document.querySelector('[data-role="preview-trim"][data-index="' + index + '"]');
      var name = nameInput && nameInput.value.trim() ? nameInput.value.trim() : car.name;
      var trim = trimInput ? trimInput.value.trim() : car.trim;
      return {
        name: name,
        trim: trim,
        brand: car.brand,
        level: car.level,
        params: car.params,
        source: "粘贴导入",
      };
    });
    var result = store.addCars(cars);
    ui.parsed = null;
    ui.parseInput = "";
    ui.parseError = "";
    toast("已加入 " + (result.added + result.updated) + " 台车型（新增 " + result.added + "，更新 " + result.updated + "）", "success");
    navigate("compare");
  }

  function handleDeleteCar(carId) {
    var state = store.getState();
    var car = state.cars.find(function (item) {
      return item.id === carId;
    });
    if (!car) return;
    askConfirm({
      title: "删除车型",
      sub: carLabel(car),
      message: "删除后该车会同时从「关注评分」移除，排名立即重算。此操作只影响本机数据。",
      confirmText: "确认删除",
      danger: true,
    }).then(function (confirmed) {
      if (!confirmed) return;
      var removed = store.removeCar(carId);
      if (removed) toast("已删除 " + carLabel(car), "success");
    });
  }

  function handleClearCars() {
    askConfirm({
      title: "清空全部车型",
      message: "会删除所有车型及其手工校正，关注项设置保留。建议先导出表格备份。",
      confirmText: "清空",
      danger: true,
    }).then(function (confirmed) {
      if (!confirmed) return;
      store.clearCars();
      toast("已清空车型", "success");
    });
  }

  function handleRestoreInitial() {
    askConfirm({
      title: "恢复初始数据",
      message: "会用 选车对比.xlsx 的 6 台车覆盖当前车型，关注项与手工校正一并重置，代理设置保留。建议先导出表格备份。",
      confirmText: "恢复",
    }).then(function (confirmed) {
      if (!confirmed) return;
      store.restoreInitial();
      ui.parsed = null;
      ui.parseError = "";
      toast("已恢复初始数据：6 台车型、33 项计分口径", "success");
      navigate("score");
    });
  }

  function cycleRule(carId, ruleId) {
    var state = store.getState();
    var car = state.cars.find(function (item) {
      return item.id === carId;
    });
    if (!car) return;
    var override = car.overrides && car.overrides[ruleId];
    var current = override ? override.status : "auto";
    var sequence = ["auto", "pass", "fail", "unknown", "skip"];
    var next = sequence[(sequence.indexOf(current) + 1) % sequence.length];
    store.setOverride(carId, ruleId, { status: next });
  }

  function showExportFallback(file) {
    openModal(
      '<div class="modal__head"><div><div class="modal__title">导出文件已生成</div>' +
        '<div class="modal__sub">' + esc(file.filename) + '</div></div>' +
        '<button class="modal__close" type="button" data-action="close-modal" aria-label="关闭">×</button></div>' +
        '<div class="modal__body"><p class="hint">当前环境不支持直接下载（常见于部分 App 内置浏览器 / WebView）。可全选复制以下 CSV 内容，保存为 .csv 后用 Excel / WPS 打开。</p>' +
        '<textarea class="textarea" id="exportFallbackText" readonly>' + esc(file.content) + "</textarea></div>" +
        '<div class="modal__foot"><button class="btn" type="button" data-action="close-modal">关闭</button>' +
        '<button class="btn btn--primary" type="button" data-action="copy-export">复制内容</button></div>'
    );
  }

  function copyExport() {
    var textarea = document.getElementById("exportFallbackText");
    if (!textarea) return;
    textarea.focus();
    textarea.select();
    var done = function () {
      toast("已复制，可粘贴到文本编辑器保存为 .csv", "success");
    };
    if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
      global.navigator.clipboard.writeText(textarea.value).then(done).catch(function () {
        try {
          document.execCommand("copy");
          done();
        } catch (error) {
          toast("复制失败，请手动全选复制", "error");
        }
      });
    } else {
      try {
        document.execCommand("copy");
        done();
      } catch (error) {
        toast("复制失败，请手动全选复制", "error");
      }
    }
  }

  function exportCompare(format) {
    var cars = store.getState().cars;
    if (!cars.length) {
      toast("还没有车型可导出", "warn");
      return;
    }
    var file = CC.export.buildCompareFile(cars, format);
    if (CC.export.download(file.filename, file.content, file.mime)) {
      toast("已生成导出文件", "success");
    } else {
      showExportFallback(CC.export.buildCompareFile(cars, "csv"));
    }
  }

  function exportScore(format) {
    var state = store.getState();
    if (!state.cars.length) {
      toast("还没有车型可导出", "warn");
      return;
    }
    var file = CC.export.buildScoreFile(state.cars, state.focus, state.standards, format);
    if (CC.export.download(file.filename, file.content, file.mime)) {
      toast("已生成导出文件", "success");
    } else {
      showExportFallback(CC.export.buildScoreFile(state.cars, state.focus, state.standards, "csv"));
    }
  }

  /* ================= 事件 ================= */

  function handleClick(event) {
    var target = event.target.closest("[data-action]");
    if (!target) return;
    var action = target.getAttribute("data-action");
    var carId;
    var ruleId;

    switch (action) {
      case "modal-backdrop":
        if (event.target === target) closeModal();
        break;
      case "close-modal":
      case "confirm-no":
        closeModal();
        break;
      case "confirm-yes":
        resolveConfirm(true);
        break;
      case "parse-link":
        handleParseLink();
        break;
      case "save-proxy":
        saveProxy();
        break;
      case "proxy-fetch":
        proxyFetch();
        break;
      case "set-mode": {
        var paste = document.getElementById("pasteInput");
        if (paste) ui.parseInput = paste.value;
        ui.mode = target.getAttribute("data-mode") || "auto";
        ui.parseError = "";
        render();
        break;
      }
      case "fill-sample":
        ui.parseInput = buildSampleText();
        ui.parseError = "";
        ui.parsed = null;
        ui.mode = "text";
        render();
        toast("已填入参数格式样例，点击「解析内容」试试", "success");
        break;
      case "clear-paste":
        ui.parseInput = "";
        ui.parseError = "";
        ui.parsed = null;
        render();
        break;
      case "parse-paste":
        parsePaste();
        break;
      case "discard-parse":
        ui.parsed = null;
        ui.parseError = "";
        render();
        break;
      case "import-parsed":
        importParsed();
        break;
      case "restore-initial":
        handleRestoreInitial();
        break;
      case "clear-cars":
        handleClearCars();
        break;
      case "delete-car":
        handleDeleteCar(target.getAttribute("data-id"));
        break;
      case "toggle-group": {
        var group = target.getAttribute("data-group");
        ui.collapsed[group] = !ui.collapsed[group];
        render();
        break;
      }
      case "collapse-all":
        allGroups(store.getState().cars).forEach(function (group) {
          ui.collapsed[group.title] = true;
        });
        render();
        break;
      case "expand-all":
        ui.collapsed = {};
        render();
        break;
      case "toggle-picker":
        ui.comparePicker = !ui.comparePicker;
        render();
        break;
      case "picker-all":
        setCompareAll(allGroups(store.getState().cars), true);
        render();
        break;
      case "picker-none":
        setCompareAll(allGroups(store.getState().cars), false);
        render();
        toast("已清空对比项选择", "warn");
        break;
      case "picker-focus":
        setCompareFocusOnly(allGroups(store.getState().cars));
        render();
        break;
      case "picker-close":
        ui.comparePicker = false;
        render();
        break;
      case "analyze-compare":
        ui.analysisOn = true;
        render();
        toast("已按当前标准完成分析", "success");
        break;
      case "close-analysis":
        ui.analysisOn = false;
        render();
        break;
      case "standards-reset":
        store.resetStandards();
        toast("已恢复默认数值标准", "success");
        break;
      case "export-compare":
        exportCompare(target.getAttribute("data-format"));
        break;
      case "export-score":
        exportScore(target.getAttribute("data-format"));
        break;
      case "focus-all":
        store.setAllFocus(true);
        break;
      case "focus-none":
        store.setAllFocus(false);
        break;
      case "focus-reset":
        store.resetFocus();
        toast("已恢复默认关注项", "success");
        break;
      case "cycle-rule":
        cycleRule(target.getAttribute("data-car"), target.getAttribute("data-rule"));
        break;
      case "open-correction":
        openCorrection(target.getAttribute("data-car"));
        break;
      case "save-correction":
        saveCorrection(target.getAttribute("data-car"));
        break;
      case "copy-export":
        copyExport();
        break;
      case "show-rule-desc": {
        ruleId = target.getAttribute("data-rule");
        var rule = CC.RULE_MAP[ruleId];
        if (rule) toast(rule.label + "：" + rule.desc, "", 8000);
        break;
      }
      default:
        break;
    }
  }

  function handleChange(event) {
    var target = event.target;
    if (target.matches("[data-focus-id]")) {
      store.setFocus(target.getAttribute("data-focus-id"), target.checked);
    } else if (target.matches("[data-role='compare-star']")) {
      ui.compareOnlyStar = target.checked;
      applyCompareFilter();
    } else if (target.matches("[data-picker-key]")) {
      if (!ui.compareSelected) ui.compareSelected = {};
      ui.compareSelected[target.getAttribute("data-picker-key")] = target.checked;
      render();
    } else if (target.matches("[data-picker-group]")) {
      setCompareGroup(allGroups(store.getState().cars), target.getAttribute("data-picker-group"), target.checked);
      render();
    } else if (target.matches("[data-standard-field]")) {
      var patch = {};
      patch[target.getAttribute("data-standard-field")] = target.value;
      if (!store.setStandard(target.getAttribute("data-standard-rule"), patch)) {
        toast("阈值与容差需为不小于 0 的数字", "warn");
        render();
      }
    }
  }

  function handleInput(event) {
    var target = event.target;
    if (target.matches("[data-role='compare-search']")) {
      ui.compareQuery = target.value;
      applyCompareFilter();
    }
  }

  function handleSubmit(event) {
    var form = event.target;
    if (form.matches("[data-form='link']")) {
      event.preventDefault();
      handleParseLink();
    }
  }

  function handleKeydown(event) {
    if (event.key === "Escape" && els.modalRoot && els.modalRoot.innerHTML) {
      closeModal();
    }
  }

  function init() {
    els.view = document.getElementById("view");
    els.headerMeta = document.getElementById("headerMeta");
    els.toastStack = document.getElementById("toastStack");
    els.modalRoot = document.getElementById("modalRoot");

    if (!global.location.hash || !/^#\/(import|compare|score)/.test(global.location.hash)) {
      try {
        global.history.replaceState(null, "", "#/score");
      } catch (error) {
        global.location.hash = "#/score";
      }
    }
    ui.route = currentRoute();

    document.addEventListener("click", handleClick);
    document.addEventListener("change", handleChange);
    document.addEventListener("input", handleInput);
    document.addEventListener("submit", handleSubmit);
    document.addEventListener("keydown", handleKeydown);
    global.addEventListener("hashchange", function () {
      ui.route = currentRoute();
      render();
      global.scrollTo({ top: 0, behavior: "auto" });
    });

    store.subscribe(function () {
      render();
    });
    render();

    var storageError = store.getLastError();
    if (storageError) toast(storageError, "warn", 6000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.CC.ui = {
    render: render,
    store: store,
    toast: toast,
    buildSampleText: buildSampleText,
  };
})(typeof window !== "undefined" ? window : globalThis);
