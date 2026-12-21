/* 解析器：汽车之家链接元信息、粘贴的对比页 HTML、粘贴的参数文本。纯浏览器/Node 均可运行。 */
(function (global) {
  "use strict";

  var CC = global.CC = global.CC || {};
  var OTHER_GROUP = "其他参数";

  function clean(value) {
    if (value === null || value === undefined) return "";
    return String(value).replace(/\u00a0/g, " ").replace(/\r\n/g, "\n").trim();
  }

  function norm(value) {
    return clean(value)
      .replace(/\s+/g, "")
      .replace(/[（]/g, "(")
      .replace(/[）]/g, ")")
      .replace(/[—–－]/g, "-")
      .toLowerCase();
  }

  function normLoose(value) {
    return norm(value)
      .replace(/\([^)]*\)/g, "")
      .replace(/[（(][^）)]*[）)]/g, "");
  }

  function stripDecorations(value) {
    return clean(value).replace(/^[○●◆★☆*\s·]+/, "");
  }

  var catalogCache = null;

  function catalogIndex() {
    if (catalogCache) return catalogCache;
    var exact = {};
    var loose = {};
    var groups = {};
    var groupTitles = (CC.PARAM_GROUPS || []).map(function (group) {
      groups[norm(group.title)] = group.title;
      group.items.forEach(function (item) {
        exact[norm(item.name)] = { group: group.title, name: item.name, star: item.star };
        if (!loose[normLoose(item.name)]) {
          loose[normLoose(item.name)] = { group: group.title, name: item.name, star: item.star };
        }
      });
      return group.title;
    });
    catalogCache = { exact: exact, loose: loose, groups: groups, groupTitles: groupTitles };
    return catalogCache;
  }

  function mapParam(rawName, currentGroup) {
    var name = stripDecorations(rawName);
    if (!name) return null;
    var index = catalogIndex();
    var hit = index.exact[norm(name)] || index.loose[normLoose(name)];
    if (hit) {
      return { group: hit.group, name: hit.name, known: true };
    }
    return { group: currentGroup || OTHER_GROUP, name: name, known: false };
  }

  function splitCarLabel(raw) {
    var text = clean(raw);
    if (!text) return { name: "", trim: "" };
    var lines = text.split("\n").map(function (line) {
      return clean(line);
    }).filter(Boolean);
    if (lines.length > 1) {
      return { name: lines[0], trim: lines.slice(1).join(" ") };
    }
    var match = text.match(/^(.+?)\s+((?:19|20)\d{2}\s*款.*)$/);
    if (match) {
      return { name: clean(match[1]), trim: clean(match[2]) };
    }
    return { name: text, trim: "" };
  }

  /* ---------- 链接解析 ---------- */

  function parseCompareUrl(raw) {
    var input = clean(raw);
    if (!input) {
      return { ok: false, message: "请先粘贴汽车之家链接" };
    }
    var withProtocol = /^https?:\/\//i.test(input) ? input : "https://" + input;
    var url;
    try {
      url = new URL(withProtocol);
    } catch (error) {
      return { ok: false, message: "链接格式不正确，请粘贴完整网址" };
    }
    if (!/(^|\.)autohome\.com\.cn$/i.test(url.hostname)) {
      return { ok: false, message: "目前只识别汽车之家（autohome.com.cn）的链接" };
    }

    var hash = url.hash.replace(/^#/, "");
    var query = url.search.replace(/^\?/, "");
    if (hash) {
      query = hash.indexOf("?") !== -1 ? hash.split("?")[1] : hash;
    }
    var params = new URLSearchParams(query);
    var carIdsRaw = params.get("carids") || params.get("carIds") || "";
    var column = params.get("column") || "";
    var adids = params.get("adids") || "";
    var carIds = [];
    if (carIdsRaw) {
      var decoded = carIdsRaw;
      try {
        decoded = decodeURIComponent(carIdsRaw);
      } catch (error) {
        decoded = carIdsRaw;
      }
      carIds = decoded.split(",").map(clean).filter(Boolean);
    }

    var kind = "other";
    var specId = "";
    var seriesId = "";
    var specMatch = url.pathname.match(/\/spec\/(\d+)/i);
    var seriesMatch = url.pathname.match(/\/series\/(\d+)/i);
    if (/\/duibi\/chexing/i.test(url.pathname)) {
      kind = "compare";
    } else if (specMatch) {
      kind = "spec";
      specId = specMatch[1];
    } else if (seriesMatch) {
      kind = "series";
      seriesId = seriesMatch[1];
    }

    return {
      ok: true,
      kind: kind,
      carIds: carIds,
      carCount: carIds.length,
      column: column,
      adids: adids,
      specId: specId,
      seriesId: seriesId,
      host: url.hostname,
      url: url.href,
      canFetch: true,
      message: "已解析链接元信息。对比页与车型页会继续通过汽车之家车型接口自动拉取参数；若接口不可用，请改用下方粘贴方式。",
    };
  }

  /* ---------- 汽车之家接口（JSONP，无后端、无需代理） ---------- */

  var API_BASE = "https://carif.api.autohome.com.cn";

  function jsonp(url, timeoutMs) {
    return new Promise(function (resolve, reject) {
      if (typeof document === "undefined" || !document.head) {
        reject(new Error("当前环境不支持 JSONP 请求"));
        return;
      }
      var name = "__ccJsonp" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      var script = document.createElement("script");
      var timer = global.setTimeout(function () {
        fail(new Error("接口请求超时"));
      }, timeoutMs || 15000);

      function cleanup() {
        global.clearTimeout(timer);
        try {
          delete global[name];
        } catch (error) {
          global[name] = undefined;
        }
        if (script.parentNode) script.parentNode.removeChild(script);
      }

      function fail(error) {
        cleanup();
        reject(error);
      }

      global[name] = function (data) {
        cleanup();
        resolve(data);
      };
      script.async = true;
      script.onerror = function () {
        fail(new Error("接口请求失败"));
      };
      script.src = url + (url.indexOf("?") === -1 ? "?" : "&") + "_callback=" + name;
      document.head.appendChild(script);
    });
  }

  /* 新版对比页的 carids 是不透明令牌（如 9LiW2T67xplN3T1IctnwHA==），需经 PD.ashx 换成数字 specid */
  function resolveSpecIds(carIds) {
    var ids = carIds.filter(Boolean);
    if (!ids.length) return Promise.resolve([]);
    var allNumeric = ids.every(function (id) {
      return /^\d+$/.test(id);
    });
    if (allNumeric) return Promise.resolve(ids);
    return jsonp(API_BASE + "/Verify/PD.ashx?s=" + encodeURIComponent(ids.join(","))).then(function (data) {
      if (!data || data.returncode !== 0 || !data.result || !data.result.content) {
        throw new Error("汽车之家未能识别该车型代码，链接可能已过期");
      }
      return clean(data.result.content).split(",").map(clean).filter(Boolean);
    });
  }

  /* 对比页的参数区由三个接口拼成：参数（param）、配置（config）、选装包（bag），缺一不可 */
  /* 接口的 value 是 HTML 片段：含 &nbsp; 等实体与 <span>/<br> 标签，需还原成纯文本 */
  function apiText(value) {
    var text = String(value === null || value === undefined ? "" : value)
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, " ");
    return decodeEntities(text).replace(/[ \t]+/g, " ").trim();
  }

  var API_MARKS = { "●": "标配", "○": "选配", "◎": "选装" };

  /* 一个单元格的真相在 value + sublist：value 常只是 ●/○ 图标，配置名在 sublist[].subname，文本值在 sublist[].subvalue */
  function apiCell(value, sublist) {
    var text = apiText(value);
    var parts = [];
    (sublist || []).forEach(function (sub) {
      var subValue = apiText(sub.subvalue);
      if (!subValue || subValue === "0") return;
      var label = /^\d+$/.test(subValue) ? apiText(sub.subname) : subValue;
      if (!label) return;
      if (Number(sub.price) > 0) label += " (" + sub.price + "元)";
      parts.push(label);
    });
    if (!text && parts.length) text = parts.join(" / ");
    text = text.replace(/[●○◎]/g, function (mark) {
      return API_MARKS[mark];
    });
    return text || "-";
  }

  function collectApiRows(paramData, configData, bagData, scoreData, dealerData) {
    var rows = [];

    function pushGroups(groups, itemsKey) {
      (groups || []).forEach(function (group) {
        var groupName = clean(group.name);
        (group[itemsKey] || []).forEach(function (item) {
          var values = {};
          (item.valueitems || []).forEach(function (value) {
            values[String(value.specid)] = apiCell(value.value, value.sublist);
          });
          rows.push({ group: groupName, name: item.name, values: values });
        });
      });
    }

    pushGroups(paramData && paramData.result && paramData.result.paramtypeitems, "paramitems");
    pushGroups(configData && configData.result && configData.result.configtypeitems, "configitems");

    ((bagData && bagData.result && bagData.result.bagtypeitems) || []).forEach(function (group) {
      var groupName = clean(group.name) || "选装包";
      (group.bagitems || []).forEach(function (bag) {
        var values = {};
        (bag.valueitems || []).forEach(function (item) {
          values[String(bag.specid)] = apiText(item.pricedesc) + "：" + apiText(item.description);
        });
        rows.push({ group: groupName, name: clean(bag.name), values: values });
      });
    });

    var scoreValues = {};
    ((scoreData && scoreData.result) || []).forEach(function (item) {
      if (!item.UserScore) return;
      scoreValues[String(item.SpecId)] = Number(item.UserScore).toFixed(2) + " (" + (item.ScoreUserNum || 0) + "人)";
    });
    if (Object.keys(scoreValues).length) {
      rows.push({ group: "车型信息", name: "口碑综合评分", values: scoreValues });
    }

    var dealerValues = {};
    ((dealerData && dealerData.body && dealerData.body.item) || []).forEach(function (item) {
      if (!item.MinPrice) return;
      dealerValues[String(item.SpecId)] = (item.MinPrice / 10000).toFixed(2) + "万起";
    });
    if (Object.keys(dealerValues).length) {
      rows.push({ group: "车型信息", name: "经销商参考价", values: dealerValues });
    }

    return rows;
  }

  function carsFromApi(specData, apiResponses) {
    var specItems = (specData && specData.result && specData.result.specitems) || [];
    var cars = [];
    var bySpecId = {};
    specItems.forEach(function (item) {
      var car = {
        name: clean(item.seriesname) || clean(item.specname),
        trim: clean(item.specname),
        brand: clean(item.brandname),
        level: clean(item.levelname),
        params: {},
        source: "链接导入",
      };
      cars.push(car);
      bySpecId[String(item.specid)] = car;
    });

    var rows = collectApiRows(apiResponses[0], apiResponses[1], apiResponses[2], apiResponses[3], apiResponses[4]);
    var matched = 0;
    var unknown = 0;
    var paramCount = 0;
    rows.forEach(function (row) {
      var mapped = mapParam(row.name, row.group);
      if (!mapped) return;
      Object.keys(row.values).forEach(function (specId) {
        var car = bySpecId[specId];
        if (!car) return;
        if (!car.params[mapped.group]) car.params[mapped.group] = {};
        car.params[mapped.group][mapped.name] = row.values[specId];
        paramCount += 1;
      });
      if (mapped.known) matched += 1;
      else unknown += 1;
    });

    var withData = cars.filter(function (car) {
      return Object.keys(car.params).length > 0;
    });
    if (!withData.length) {
      return { ok: false, message: "汽车之家接口没有返回可识别的参数，请改用下方粘贴导入" };
    }
    enrichCars(withData);
    return {
      ok: true,
      cars: withData,
      meta: {
        mode: "api",
        carCount: withData.length,
        paramCount: Math.round(paramCount / Math.max(withData.length, 1)),
        matched: matched,
        unknown: unknown,
        skippedRows: 0,
        headerFound: true,
      },
    };
  }

  /* 链接 → 车型参数：PD.ashx 解出 specid，再取车系信息、参数、配置、选装包、口碑分 */
  function fetchCompare(linkResult) {
    var ids = (linkResult && linkResult.carIds) || [];
    if (!ids.length && linkResult && linkResult.specId) ids = [linkResult.specId];
    if (!ids.length) {
      return Promise.resolve({ ok: false, message: "这个链接里没有车型 ID，请改用车型对比页链接或粘贴导入" });
    }
    return resolveSpecIds(ids).then(function (specIds) {
      if (!specIds.length) {
        return { ok: false, message: "车型 ID 解析为空，请改用下方粘贴导入" };
      }
      var query = "speclist=" + encodeURIComponent(specIds.join(","));
      var optional = function (promise) {
        return promise.catch(function () {
          return null;
        });
      };
      return Promise.all([
        jsonp(API_BASE + "/car/getspecbyspeclist.ashx?" + query + "&_appid=car"),
        jsonp(API_BASE + "/Car/v3/Param_ListBySpecIdList.ashx?" + query + "&_appid=test"),
        jsonp(API_BASE + "/Car/v2/Config_ListBySpecIdList.ashx?" + query),
        optional(jsonp(API_BASE + "/Car/Config_BagBySpecIdListV2.ashx?" + query)),
        optional(jsonp(API_BASE + "/Koubei/GetSpecScore.ashx?specIds=" + encodeURIComponent(specIds.join(",")))),
        optional(
          jsonp(API_BASE + "/dealer/LoadDealerPrice.ashx?type=2&specid=" + encodeURIComponent(specIds.join(",")))
        ),
      ]).then(function (responses) {
        var built = carsFromApi(responses[0], [responses[1], responses[2], responses[3], responses[4], responses[5]]);
        if (built.ok) built.meta.specIds = specIds;
        return built;
      });
    });
  }

  /* ---------- HTML 解析 ---------- */

  function decodeEntities(text) {
    return clean(text)
      .replace(/&nbsp;/gi, " ")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&#(\d+);/g, function (_, code) {
        return String.fromCharCode(parseInt(code, 10));
      })
      .replace(/&amp;/gi, "&");
  }

  function cellHtmlToText(html) {
    var text = String(html || "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h\d|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, " ");
    return decodeEntities(text)
      .split("\n")
      .map(function (line) {
        return clean(line.replace(/[ \t]+/g, " "));
      })
      .filter(Boolean)
      .join(" ");
  }

  function extractRowsRegex(html) {
    var rows = [];
    var rowRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    var rowMatch;
    while ((rowMatch = rowRe.exec(html)) !== null) {
      var cells = [];
      var cellRe = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi;
      var cellMatch;
      while ((cellMatch = cellRe.exec(rowMatch[1])) !== null) {
        cells.push(cellHtmlToText(cellMatch[1]));
      }
      if (cells.some(function (cell) { return cell !== ""; })) rows.push(cells);
    }
    return rows;
  }

  function extractTables(html) {
    var tables = [];
    if (typeof DOMParser !== "undefined") {
      try {
        var doc = new DOMParser().parseFromString(html, "text/html");
        var nodes = doc.querySelectorAll("table");
        for (var i = 0; i < nodes.length; i += 1) {
          var rows = [];
          var trs = nodes[i].querySelectorAll("tr");
          for (var r = 0; r < trs.length; r += 1) {
            var cells = [];
            var tds = trs[r].querySelectorAll("th,td");
            for (var c = 0; c < tds.length; c += 1) {
              cells.push(cellHtmlToText(tds[c].innerHTML));
            }
            if (cells.some(function (cell) { return cell !== ""; })) rows.push(cells);
          }
          if (rows.length) tables.push(rows);
        }
      } catch (error) {
        tables = [];
      }
    }
    if (!tables.length) {
      tables.push(extractRowsRegex(html));
    }
    return tables;
  }

  function modeColumnCount(rows) {
    var counts = {};
    var best = 0;
    var bestCount = 0;
    rows.forEach(function (row) {
      var trimmed = row.slice();
      while (trimmed.length && trimmed[trimmed.length - 1] === "") trimmed.pop();
      if (trimmed.length < 2) return;
      var n = trimmed.length;
      counts[n] = (counts[n] || 0) + 1;
      if (counts[n] > bestCount || (counts[n] === bestCount && n > best)) {
        best = n;
        bestCount = counts[n];
      }
    });
    return best;
  }

  function headerFromRows(rows, columnCount) {
    for (var i = 0; i < Math.min(rows.length, 8); i += 1) {
      var row = rows[i].slice();
      while (row.length && row[row.length - 1] === "") row.pop();
      if (row.length !== columnCount) continue;
      var first = norm(row[0]);
      if (!first || /^(参数|配置|项目|车型|对比项|参数项)$/.test(first)) {
        return { index: i, labels: row.slice(1).map(splitCarLabel) };
      }
      if (row.slice(1).every(function (cell) { return /款|版|pro|max|lite/i.test(cell) && !/\(/.test(cell); })) {
        return { index: i, labels: row.slice(1).map(splitCarLabel) };
      }
    }
    return null;
  }

  function looksLikeGroupRow(row, columnCount) {
    var trimmed = row.slice();
    while (trimmed.length && trimmed[trimmed.length - 1] === "") trimmed.pop();
    if (trimmed.length === 1) return true;
    if (trimmed.length === columnCount) {
      return trimmed.slice(1).every(function (cell) { return cell === ""; });
    }
    return false;
  }

  function carsFromRows(rows, defaultPrefix) {
    var columnCount = modeColumnCount(rows);
    if (columnCount < 2) {
      return { ok: false, message: "没有识别到表格列，请确认粘贴内容包含「参数 + 车型」列" };
    }
    var header = headerFromRows(rows, columnCount);
    var carCount = columnCount - 1;
    var labels = [];
    for (var i = 0; i < carCount; i += 1) {
      if (header && header.labels[i] && header.labels[i].name) {
        labels.push(header.labels[i]);
      } else {
        labels.push({ name: (defaultPrefix || "车型") + " " + (i + 1), trim: "" });
      }
    }

    var cars = labels.map(function (label) {
      return {
        name: label.name,
        trim: label.trim,
        brand: "",
        level: "",
        params: {},
        source: "粘贴导入",
      };
    });
    var currentGroup = "";
    var matched = 0;
    var unknown = 0;
    var skippedRows = 0;
    var paramCount = 0;

    rows.forEach(function (row, rowIndex) {
      if (header && rowIndex === header.index) return;
      var cells = row.slice();
      while (cells.length && cells[cells.length - 1] === "") cells.pop();
      if (!cells.length) return;

      if (looksLikeGroupRow(cells, columnCount)) {
        var groupName = stripDecorations(cells[0]);
        if (groupName && !/^\d+$/.test(groupName)) currentGroup = groupName;
        return;
      }
      if (cells.length !== columnCount) {
        skippedRows += 1;
        return;
      }
      var rawName = stripDecorations(cells[0]);
      if (!rawName) {
        skippedRows += 1;
        return;
      }
      var mapped = mapParam(rawName, currentGroup);
      if (!mapped) return;
      if (mapped.known) matched += 1;
      else unknown += 1;
      paramCount += 1;
      cars.forEach(function (car, carIndex) {
        var value = clean(cells[carIndex + 1]);
        if (!car.params[mapped.group]) car.params[mapped.group] = {};
        car.params[mapped.group][mapped.name] = value;
      });
    });

    var withData = cars.filter(function (car) {
      return Object.keys(car.params).length > 0;
    });
    if (!withData.length) {
      return { ok: false, message: "解析到了表格，但没有识别出有效参数，请换用参数文本粘贴" };
    }
    enrichCars(withData);
    return {
      ok: true,
      cars: withData,
      meta: {
        mode: "table",
        carCount: withData.length,
        paramCount: paramCount / Math.max(withData.length, 1),
        matched: matched,
        unknown: unknown,
        skippedRows: skippedRows,
        headerFound: Boolean(header),
      },
    };
  }

  function parseHtml(html) {
    var input = clean(html);
    if (!input) return { ok: false, message: "请先粘贴网页内容" };
    if (!/<table|<tr/i.test(input)) {
      return { ok: false, message: "没有找到表格结构，请确认复制的是对比页参数区域，或改用参数文本" };
    }
    var tables = extractTables(input);
    var best = null;
    tables.forEach(function (rows) {
      var score = rows.filter(function (row) {
        return row.length >= 3;
      }).length;
      if (!best || score > best.score) best = { rows: rows, score: score };
    });
    if (!best || !best.rows.length) {
      return { ok: false, message: "无法从 HTML 中提取表格行" };
    }
    var result = carsFromRows(best.rows, "车型");
    if (result.ok) {
      result.meta.mode = "html";
      result.meta.rawRows = best.rows.length;
    }
    return result;
  }

  /* ---------- 文本解析 ---------- */

  function splitCells(line) {
    if (line.indexOf("\t") !== -1) {
      return line.split("\t").map(clean);
    }
    if (line.indexOf("|") !== -1) {
      return line.split("|").map(clean);
    }
    if (/\s{2,}/.test(line)) {
      return line.split(/\s{2,}/).map(clean);
    }
    return [clean(line)];
  }

  function parseSingleCar(lines) {
    var car = {
      name: "粘贴车型 1",
      trim: "",
      brand: "",
      level: "",
      params: {},
      source: "粘贴导入",
    };
    var currentGroup = "";
    var matched = 0;
    var unknown = 0;
    var paramCount = 0;
    var started = false;

    lines.forEach(function (line) {
      var text = clean(line);
      if (!text) return;
      var separator = text.match(/^(.*?)[：:]\s*(.+)$/);
      if (!separator) {
        separator = text.match(/^(.*?)\t+(.+)$/);
      }
      if (!separator && /\s{2,}/.test(text)) {
        var parts = text.split(/\s{2,}/);
        separator = [text, parts[0], parts.slice(1).join(" ")];
      }

      if (!separator) {
        if (!started && /款|版/.test(text)) {
          var label = splitCarLabel(text);
          car.name = label.name;
          car.trim = label.trim;
          started = true;
          return;
        }
        if (text.length <= 16) currentGroup = stripDecorations(text);
        return;
      }

      var name = stripDecorations(separator[1]);
      var value = clean(separator[2]);
      if (!name || !value) return;
      started = true;
      var mapped = mapParam(name, currentGroup);
      if (!mapped) return;
      if (mapped.known) matched += 1;
      else unknown += 1;
      paramCount += 1;
      if (!car.params[mapped.group]) car.params[mapped.group] = {};
      car.params[mapped.group][mapped.name] = value;
    });

    if (!paramCount) {
      return { ok: false, message: "没有识别到「参数名：值」格式的内容" };
    }
    enrichCar(car);
    return {
      ok: true,
      cars: [car],
      meta: {
        mode: "text",
        carCount: 1,
        paramCount: paramCount,
        matched: matched,
        unknown: unknown,
        skippedRows: 0,
        headerFound: false,
      },
    };
  }

  function parseText(text) {
    var input = clean(text);
    if (!input) return { ok: false, message: "请先粘贴参数文本" };
    var lines = input.split("\n").map(clean).filter(Boolean);
    var rows = lines.map(splitCells);
    var multi = rows.filter(function (row) { return row.length >= 2; }).length;
    if (multi >= 3) {
      var result = carsFromRows(rows, "车型");
      if (result.ok) {
        result.meta.mode = "text";
        result.meta.rawRows = rows.length;
        return result;
      }
      if (result.message && multi >= 8) {
        return result;
      }
    }
    return parseSingleCar(lines);
  }

  function parsePasted(text, mode) {
    var input = clean(text);
    if (!input) return { ok: false, message: "请先粘贴内容" };
    if (mode === "html") return parseHtml(input);
    if (mode === "text") return parseText(input);
    if (/<table|<tr/i.test(input)) {
      var htmlResult = parseHtml(input);
      if (htmlResult.ok) return htmlResult;
    }
    return parseText(input);
  }

  /* ---------- 导入后整理 ---------- */

  /* 拉到参数后立即补齐芯片算力：型号可识别且官方有 TOPS 时才写入，未知保持原样。 */
  function enrichCar(car) {
    if (CC.chips && CC.chips.enrichCar) CC.chips.enrichCar(car);
    return car;
  }

  function enrichCars(cars) {
    (cars || []).forEach(enrichCar);
    return cars;
  }

  function buildCarKey(car) {
    return (norm(car.name) + "|" + norm(car.trim || "")).trim();
  }

  function describeParams(cars) {
    var rows = 0;
    var groups = {};
    cars.forEach(function (car) {
      Object.keys(car.params || {}).forEach(function (group) {
        if (!groups[group]) {
          groups[group] = {};
        }
        var items = car.params[group];
        Object.keys(items).forEach(function (name) {
          groups[group][name] = true;
        });
      });
    });
    Object.keys(groups).forEach(function (group) {
      rows += Object.keys(groups[group]).length;
    });
    return { rows: rows, groups: Object.keys(groups).length };
  }

  CC.parser = {
    parseCompareUrl: parseCompareUrl,
    fetchCompare: fetchCompare,
    parseHtml: parseHtml,
    parseText: parseText,
    parsePasted: parsePasted,
    splitCarLabel: splitCarLabel,
    buildCarKey: buildCarKey,
    describeParams: describeParams,
    mapParam: mapParam,
    catalogIndex: catalogIndex,
    OTHER_GROUP: OTHER_GROUP,
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined" && module.exports) {
  module.exports = globalThis.CC.parser;
}
