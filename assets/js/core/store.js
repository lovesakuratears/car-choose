/* 单一状态源：车型集合、关注项、手工校正、代理设置；负责 localStorage 持久化与订阅。 */
(function (global) {
  "use strict";

  var CC = global.CC = global.CC || {};
  var STORAGE_KEY = "car-choose.state.v2";
  var LEGACY_KEY = "car-choose.state.v1";
  var VERSION = 2;

  function clean(value) {
    if (value === null || value === undefined) return "";
    return String(value).trim();
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function genId() {
    return "car-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }

  function defaultFocus() {
    var focus = {};
    var rows = CC.FOCUS_ROWS || CC.RULES || [];
    rows.forEach(function (row) {
      focus[row.id] = true;
    });
    return focus;
  }

  function defaultStandards() {
    var standards = {};
    (CC.NUMERIC_RULES || []).forEach(function (rule) {
      standards[rule.id] = { value: rule.numeric.value, tolerance: rule.numeric.tolerance };
    });
    return standards;
  }

  function readNonNegative(value) {
    if (typeof value !== "number" || Number.isNaN(value)) return null;
    return value >= 0 ? value : null;
  }

  function normalizeStandards(raw) {
    var standards = defaultStandards();
    if (!raw || typeof raw !== "object") return standards;
    Object.keys(standards).forEach(function (ruleId) {
      var item = raw[ruleId];
      if (!item || typeof item !== "object") return;
      var value = readNonNegative(item.value);
      var tolerance = readNonNegative(item.tolerance);
      if (value !== null) standards[ruleId].value = value;
      if (tolerance !== null) standards[ruleId].tolerance = tolerance;
    });
    return standards;
  }

  function initialCars() {
    return clone(CC.SEED_CARS || []).map(normalizeCar).filter(Boolean);
  }

  function defaultState() {
    return {
      v: VERSION,
      cars: initialCars(),
      focus: defaultFocus(),
      standards: defaultStandards(),
      settings: { proxyUrl: "" },
      updatedAt: Date.now(),
    };
  }

  function normalizeOverrides(raw) {
    var out = {};
    if (!raw || typeof raw !== "object") return out;
    Object.keys(raw).forEach(function (ruleId) {
      if (!CC.RULE_MAP || !CC.RULE_MAP[ruleId]) return;
      var item = raw[ruleId];
      if (!item || typeof item !== "object") return;
      var status = clean(item.status);
      if (["pass", "fail", "unknown", "skip", "auto"].indexOf(status) === -1) return;
      if (status === "auto") return;
      var override = { status: status };
      if (clean(item.note)) override.note = clean(item.note);
      if (item.optionalPrice !== undefined && item.optionalPrice !== null && item.optionalPrice !== "") {
        var price = Number(item.optionalPrice);
        if (!Number.isNaN(price) && price > 0) override.optionalPrice = price;
      }
      out[ruleId] = override;
    });
    return out;
  }

  function normalizeCar(raw) {
    if (!raw || typeof raw !== "object") return null;
    var name = clean(raw.name);
    if (!name) return null;
    var params = raw.params && typeof raw.params === "object" ? raw.params : {};
    var car = {
      id: clean(raw.id) || genId(),
      name: name,
      trim: clean(raw.trim),
      brand: clean(raw.brand),
      level: clean(raw.level),
      guidePrice: typeof raw.guidePrice === "number" ? raw.guidePrice : null,
      dealerPrice: typeof raw.dealerPrice === "number" ? raw.dealerPrice : null,
      source: clean(raw.source),
      remark: clean(raw.remark),
      params: params,
      overrides: normalizeOverrides(raw.overrides),
    };
    if (raw.chipAnalysis && typeof raw.chipAnalysis === "object") {
      car.chipAnalysis = raw.chipAnalysis;
    }
    if (raw.focusCells && typeof raw.focusCells === "object") {
      car.focusCells = {};
      Object.keys(raw.focusCells).forEach(function (id) {
        car.focusCells[id] = clean(raw.focusCells[id]);
      });
    }
    if (raw.reference && typeof raw.reference === "object") {
      car.reference = raw.reference;
    }

    /* 芯片库更新后回填：旧数据与内置车在加载时也能补出可推导的智驾算力。 */
    if (CC.chips && CC.chips.enrichCar) CC.chips.enrichCar(car);

    var scoring = CC.scoring;
    if (scoring) {
      if (!car.brand) car.brand = scoring.getValue(car, ["厂商"]);
      if (!car.level) car.level = scoring.getValue(car, ["级别"]);
      if (car.guidePrice === null) {
        var guide = scoring.getNumber(car, ["厂商指导价(元)", "厂商指导价", "指导价"]);
        if (guide !== null) car.guidePrice = guide;
      }
      if (car.dealerPrice === null) {
        var dealer = scoring.getNumber(car, ["经销商参考价", "经销商报价", "参考价"]);
        if (dealer !== null) car.dealerPrice = dealer;
      }
    }
    return car;
  }

  function carKey(car) {
    return clean(car.name) + "|" + clean(car.trim);
  }

  function createStore(options) {
    var opts = options || {};
    var storage = opts.storage;
    if (!storage) {
      try {
        storage = global.localStorage;
      } catch (error) {
        storage = null;
      }
    }

    var state = defaultState();
    var listeners = [];
    var lastError = "";
    var saveTimer = null;

    function touch() {
      state.updatedAt = Date.now();
      scheduleSave();
      notify();
    }

    function notify() {
      listeners.slice().forEach(function (listener) {
        try {
          listener(state);
        } catch (error) {
          if (global.console) global.console.error(error);
        }
      });
    }

    function scheduleSave() {
      if (!storage) return;
      if (saveTimer) global.clearTimeout(saveTimer);
      saveTimer = global.setTimeout(function () {
        saveTimer = null;
        saveNow();
      }, 120);
    }

    function saveNow() {
      if (!storage) return;
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(state));
        lastError = "";
      } catch (error) {
        lastError = "本地存储写入失败：" + (error && error.message ? error.message : "容量可能已满");
      }
    }

    function normalizeFocus(raw) {
      var focus = defaultFocus();
      if (raw && typeof raw === "object") {
        Object.keys(focus).forEach(function (id) {
          if (typeof raw[id] === "boolean") focus[id] = raw[id];
        });
      }
      return focus;
    }

    function buildState(parsed, fallbackCars) {
      var cars = Array.isArray(parsed.cars)
        ? parsed.cars.map(normalizeCar).filter(Boolean)
        : [];
      if (!cars.length && fallbackCars) cars = initialCars();
      return {
        v: VERSION,
        cars: cars,
        focus: normalizeFocus(parsed.focus),
        standards: normalizeStandards(parsed.standards),
        settings: {
          proxyUrl: parsed.settings && typeof parsed.settings.proxyUrl === "string" ? parsed.settings.proxyUrl : "",
        },
        updatedAt: parsed.updatedAt || Date.now(),
      };
    }

    function load() {
      if (!storage) return;
      var raw;
      try {
        raw = storage.getItem(STORAGE_KEY);
        if (!raw) raw = storage.getItem(LEGACY_KEY);
      } catch (error) {
        lastError = "本地存储读取失败";
        return;
      }
      if (!raw) return;
      try {
        var parsed = JSON.parse(raw);
        if (!parsed || (parsed.v !== VERSION && parsed.v !== 1)) {
          lastError = "本地数据版本不兼容，已使用初始数据";
          return;
        }
        var migrating = parsed.v === 1;
        state = buildState(parsed, migrating);
        if (migrating) {
          saveNow();
          if (storage.removeItem) storage.removeItem(LEGACY_KEY);
        }
      } catch (error) {
        lastError = "本地数据解析失败，已使用初始数据";
      }
    }

    function subscribe(listener) {
      if (typeof listener !== "function") return function () {};
      listeners.push(listener);
      return function unsubscribe() {
        listeners = listeners.filter(function (item) {
          return item !== listener;
        });
      };
    }

    function addCars(rawCars) {
      var list = Array.isArray(rawCars) ? rawCars : [rawCars];
      var added = 0;
      var updated = 0;
      list.forEach(function (raw) {
        var car = normalizeCar(raw);
        if (!car) return;
        var key = carKey(car);
        var index = state.cars.findIndex(function (item) {
          return carKey(item) === key;
        });
        if (index >= 0) {
          car.id = state.cars[index].id;
          car.overrides = Object.keys(car.overrides).length
            ? car.overrides
            : state.cars[index].overrides || {};
          state.cars[index] = car;
          updated += 1;
        } else {
          state.cars.push(car);
          added += 1;
        }
      });
      if (added || updated) touch();
      return { added: added, updated: updated };
    }

    function removeCar(id) {
      var before = state.cars.length;
      state.cars = state.cars.filter(function (car) {
        return car.id !== id;
      });
      if (state.cars.length !== before) {
        touch();
        return true;
      }
      return false;
    }

    function renameCar(id, patch) {
      var car = state.cars.find(function (item) {
        return item.id === id;
      });
      if (!car) return false;
      if (patch.name !== undefined) car.name = clean(patch.name) || car.name;
      if (patch.trim !== undefined) car.trim = clean(patch.trim);
      touch();
      return true;
    }

    function clearCars() {
      if (!state.cars.length) return false;
      state.cars = [];
      touch();
      return true;
    }

    function setFocus(id, enabled) {
      var known = (CC.RULE_MAP && CC.RULE_MAP[id]) || (CC.FOCUS_ROW_MAP && CC.FOCUS_ROW_MAP[id]);
      if (!known) return false;
      state.focus[id] = Boolean(enabled);
      touch();
      return true;
    }

    function setAllFocus(enabled) {
      Object.keys(state.focus).forEach(function (id) {
        state.focus[id] = Boolean(enabled);
      });
      touch();
    }

    function resetFocus() {
      state.focus = defaultFocus();
      touch();
    }

    function setStandard(ruleId, patch) {
      var rule = CC.RULE_MAP && CC.RULE_MAP[ruleId];
      if (!rule || !rule.numeric) return false;
      var current = state.standards[ruleId] || { value: rule.numeric.value, tolerance: rule.numeric.tolerance };
      var next = { value: current.value, tolerance: current.tolerance };
      var changed = false;
      ["value", "tolerance"].forEach(function (field) {
        if (!patch || patch[field] === undefined) return;
        var num = Number(patch[field]);
        if (Number.isNaN(num) || num < 0) return;
        next[field] = num;
        changed = true;
      });
      if (!changed) return false;
      state.standards[ruleId] = next;
      touch();
      return true;
    }

    function resetStandards() {
      state.standards = defaultStandards();
      touch();
    }

    function setOverride(carId, ruleId, patch) {
      var car = state.cars.find(function (item) {
        return item.id === carId;
      });
      if (!car || !CC.RULE_MAP[ruleId]) return false;
      if (!car.overrides) car.overrides = {};
      if (!patch || patch.status === "auto" || patch.status === undefined) {
        delete car.overrides[ruleId];
        touch();
        return true;
      }
      if (["pass", "fail", "unknown", "skip"].indexOf(patch.status) === -1) return false;
      var override = { status: patch.status };
      if (clean(patch.note)) override.note = clean(patch.note);
      if (patch.optionalPrice !== undefined && patch.optionalPrice !== null && patch.optionalPrice !== "") {
        var price = Number(patch.optionalPrice);
        if (!Number.isNaN(price) && price > 0) override.optionalPrice = price;
      }
      car.overrides[ruleId] = override;
      touch();
      return true;
    }

    function setProxy(url) {
      state.settings.proxyUrl = clean(url);
      touch();
    }

    function applyOverrides(carId, map) {
      var car = state.cars.find(function (item) {
        return item.id === carId;
      });
      if (!car) return false;
      if (!car.overrides) car.overrides = {};
      Object.keys(map || {}).forEach(function (ruleId) {
        if (!CC.RULE_MAP || !CC.RULE_MAP[ruleId]) return;
        var patch = map[ruleId];
        if (!patch || !patch.status || patch.status === "auto") {
          delete car.overrides[ruleId];
          return;
        }
        if (["pass", "fail", "unknown", "skip"].indexOf(patch.status) === -1) return;
        var override = { status: patch.status };
        if (clean(patch.note)) override.note = clean(patch.note);
        if (patch.optionalPrice !== undefined && patch.optionalPrice !== null && patch.optionalPrice !== "") {
          var price = Number(patch.optionalPrice);
          if (!Number.isNaN(price) && price > 0) override.optionalPrice = price;
        }
        car.overrides[ruleId] = override;
      });
      touch();
      return true;
    }

    function resetAll() {
      state = defaultState();
      saveNow();
      notify();
    }

    function restoreInitial() {
      var proxy = state.settings.proxyUrl;
      state = defaultState();
      state.settings.proxyUrl = proxy;
      saveNow();
      notify();
    }

    function focusSummary() {
      var enabled = 0;
      var scored = 0;
      var rows = CC.FOCUS_ROWS || CC.RULES || [];
      rows.forEach(function (row) {
        if (state.focus[row.id] !== false) {
          enabled += 1;
          if (row.scored) scored += 1;
        }
      });
      return { enabled: enabled, scored: scored, total: rows.length };
    }

    function replaceStateFromStorage() {
      var before = JSON.stringify(state);
      state = defaultState();
      load();
      if (JSON.stringify(state) !== before) notify();
    }

    load();

    if (global.addEventListener) {
      global.addEventListener("storage", function (event) {
        if (event && event.key === STORAGE_KEY) {
          replaceStateFromStorage();
        }
      });
      global.addEventListener("beforeunload", function () {
        if (saveTimer) {
          global.clearTimeout(saveTimer);
          saveTimer = null;
          saveNow();
        }
      });
    }

    return {
      STORAGE_KEY: STORAGE_KEY,
      getState: function () {
        return state;
      },
      subscribe: subscribe,
      addCars: addCars,
      removeCar: removeCar,
      renameCar: renameCar,
      clearCars: clearCars,
      setFocus: setFocus,
      setAllFocus: setAllFocus,
      resetFocus: resetFocus,
      setStandard: setStandard,
      resetStandards: resetStandards,
      setOverride: setOverride,
      applyOverrides: applyOverrides,
      setProxy: setProxy,
      resetAll: resetAll,
      restoreInitial: restoreInitial,
      focusSummary: focusSummary,
      flush: function () {
        if (saveTimer) {
          global.clearTimeout(saveTimer);
          saveTimer = null;
        }
        saveNow();
      },
      getLastError: function () {
        return lastError;
      },
    };
  }

  CC.store = { create: createStore, STORAGE_KEY: STORAGE_KEY, version: VERSION };
})(typeof window !== "undefined" ? window : globalThis);

if (typeof module !== "undefined" && module.exports) {
  module.exports = globalThis.CC.store;
}
