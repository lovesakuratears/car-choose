/* 导出：CSV（UTF-8 BOM）与 Excel 可打开的 .xls（HTML 表格）。生成与下载分离，便于 APK 替换出口。 */
(function (global) {
  "use strict";

  var CC = global.CC = global.CC || {};

  function carLabel(car) {
    return car.trim ? car.name + " " + car.trim : car.name;
  }

  function escapeCsv(value) {
    var text = value === null || value === undefined ? "" : String(value);
    if (/[",\n\r]/.test(text)) {
      return '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
  }

  function toCsv(rows) {
    return "\uFEFF" + rows.map(function (row) {
      return row.map(escapeCsv).join(",");
    }).join("\r\n");
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function uniqueTailGroups(cars) {
    var catalogGroups = {};
    (CC.PARAM_GROUPS || []).forEach(function (group) {
      catalogGroups[group.title] = true;
    });
    var extras = {};
    cars.forEach(function (car) {
      Object.keys(car.params || {}).forEach(function (group) {
        if (catalogGroups[group]) return;
        if (!extras[group]) extras[group] = [];
        Object.keys(car.params[group]).forEach(function (name) {
          if (extras[group].indexOf(name) === -1) extras[group].push(name);
        });
      });
    });
    return Object.keys(extras).map(function (group) {
      return { title: group, items: extras[group].map(function (name) { return { name: name }; }) };
    });
  }

  function buildCompareRows(cars) {
    var labels = cars.map(carLabel);
    var rows = [["分组", "参数项"].concat(labels)];
    var groups = (CC.PARAM_GROUPS || []).concat(uniqueTailGroups(cars));
    groups.forEach(function (group) {
      group.items.forEach(function (item) {
        var line = [group.title, item.name];
        cars.forEach(function (car) {
          var groupParams = car.params && car.params[group.title];
          var value = groupParams ? groupParams[item.name] : "";
          line.push(value === undefined || value === null || value === "" ? "—" : value);
        });
        rows.push(line);
      });
    });
    return { header: rows[0], rows: rows.slice(1), labels: labels };
  }

  function statusMark(item) {
    if (item.status === "pass") return "✓";
    if (item.status === "fail") return "✗";
    return "—";
  }

  function cellText(item) {
    var text = statusMark(item);
    if (item.note) text += " " + item.note;
    if (item.optionalPrice) text += "（选装 +" + item.optionalPrice + " 元）";
    return text;
  }

  function buildScoreExport(cars, focus) {
    var result = ccScoring().computeRanking(cars, focus);
    var labels = result.rows.map(function (row) {
      return carLabel(row.car);
    });
    var rankingRows = result.rows.map(function (row) {
      return [
        row.rank,
        row.car.name,
        row.car.trim || "—",
        row.score,
        row.total,
        row.unmet.map(function (item) { return item.label; }).join("；") || "无",
        row.landing === null ? "—" : row.landing.toFixed(2),
      ];
    });
    var ranking = {
      title: "关注评分排名",
      header: ["排名", "车型", "版本", "得分", "满分", "未满足项", "落地参考价（万元）"],
      rows: rankingRows,
    };

    var active = result.activeRules;
    var detailRows = result.rows.map(function (row) {
      var byId = {};
      row.rows.forEach(function (item) {
        byId[item.id] = item;
      });
      return { row: row, byId: byId };
    });
    var detail = {
      title: "评分明细（只含关注项）",
      header: ["分组", "判定项", "口径"].concat(detailRows.map(function (entry) {
        return carLabel(entry.row.car) + "（" + entry.row.score + "/" + entry.row.total + "）";
      })),
      rows: [],
    };
    (CC.RULES || []).forEach(function (rule) {
      if (focus && focus[rule.id] === false) return;
      var line = [rule.group, rule.label + (rule.scored ? "" : "（不计分）"), rule.desc];
      detailRows.forEach(function (entry) {
        var item = entry.byId[rule.id];
        line.push(item ? cellText(item) : "—");
      });
      detail.rows.push(line);
    });

    return {
      ranking: ranking,
      detail: detail,
      total: result.total,
      cars: cars,
      labels: labels,
      active: active,
    };
  }

  function ccScoring() {
    return CC.scoring;
  }

  function toXlsHtml(title, sections) {
    var html = [];
    html.push("<html><head><meta charset=\"utf-8\"><title>" + escapeHtml(title) + "</title>");
    html.push("<style>body{font-family:'Microsoft YaHei',Arial,sans-serif;font-size:12px}table{border-collapse:collapse;margin-bottom:24px}h2{font-size:14px}</style>");
    html.push("</head><body>");
    sections.forEach(function (section) {
      if (section.title) html.push("<h2>" + escapeHtml(section.title) + "</h2>");
      html.push("<table border=\"1\" cellspacing=\"0\" cellpadding=\"4\">");
      if (section.header) {
        html.push("<tr>");
        section.header.forEach(function (cell) {
          html.push("<th bgcolor=\"#eef3f8\">" + escapeHtml(cell) + "</th>");
        });
        html.push("</tr>");
      }
      (section.rows || []).forEach(function (row) {
        html.push("<tr>");
        row.forEach(function (cell) {
          html.push("<td>" + escapeHtml(cell) + "</td>");
        });
        html.push("</tr>");
      });
      html.push("</table>");
    });
    html.push("</body></html>");
    return html.join("");
  }

  function dateStamp() {
    var now = new Date();
    var month = String(now.getMonth() + 1).padStart(2, "0");
    var day = String(now.getDate()).padStart(2, "0");
    return now.getFullYear() + "-" + month + "-" + day;
  }

  function download(filename, content, mime) {
    if (typeof document === "undefined" || typeof Blob === "undefined") return false;
    try {
      var blob = new Blob([content], { type: mime });
      var url = URL.createObjectURL(blob);
      var link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1500);
      return true;
    } catch (error) {
      return false;
    }
  }

  function buildCompareFile(cars, format) {
    var table = buildCompareRows(cars);
    if (format === "csv") {
      return {
        filename: "选车对比_全部参数_" + dateStamp() + ".csv",
        content: toCsv([table.header].concat(table.rows)),
        mime: "text/csv;charset=utf-8",
      };
    }
    return {
      filename: "选车对比_全部参数_" + dateStamp() + ".xls",
      content: toXlsHtml("全部参数对比", [{ header: table.header, rows: table.rows }]),
      mime: "application/vnd.ms-excel",
    };
  }

  function exportCompare(cars, format) {
    var file = buildCompareFile(cars, format);
    return download(file.filename, file.content, file.mime);
  }

  function buildScoreFile(cars, focus, format) {
    var data = buildScoreExport(cars, focus);
    if (format === "csv") {
      var rows = [["选车评分（" + dateStamp() + "）"], [data.ranking.title], data.ranking.header].concat(data.ranking.rows);
      rows.push([]);
      rows.push([data.detail.title]);
      rows.push(data.detail.header);
      rows = rows.concat(data.detail.rows);
      return {
        filename: "选车评分_" + dateStamp() + ".csv",
        content: toCsv(rows),
        mime: "text/csv;charset=utf-8",
      };
    }
    return {
      filename: "选车评分_" + dateStamp() + ".xls",
      content: toXlsHtml("选车评分", [data.ranking, data.detail]),
      mime: "application/vnd.ms-excel",
    };
  }

  function exportScore(cars, focus, format) {
    var file = buildScoreFile(cars, focus, format);
    return download(file.filename, file.content, file.mime);
  }

  CC.export = {
    toCsv: toCsv,
    toXlsHtml: toXlsHtml,
    buildCompareRows: buildCompareRows,
    buildScoreExport: buildScoreExport,
    buildCompareFile: buildCompareFile,
    buildScoreFile: buildScoreFile,
    download: download,
    exportCompare: exportCompare,
    exportScore: exportScore,
    dateStamp: dateStamp,
  };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined" && module.exports) {
  module.exports = globalThis.CC.export;
}
