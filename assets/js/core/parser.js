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
      canFetch: false,
      message: "已解析链接元信息。受浏览器同源策略与汽车之家风控限制，纯静态页面无法直接抓取参数，请使用下方粘贴方式，或配置自建代理。",
    };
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
