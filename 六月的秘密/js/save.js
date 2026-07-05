/**
 * 视觉小说 · 存档系统
 * localStorage 存档/读档、自动存档、8 槽位管理
 */
const VNSave = (function() {
  'use strict';

  var STORAGE_KEY = 'kimetsu_fanwai_saves'; // ← 每个项目应改为唯一键名

  function _readAll() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      console.error('[存档] 读取失败:', e);
      return {};
    }
  }

  function _writeAll(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.error('[存档] 写入失败 (可能存储空间不足):', e);
    }
  }

  // ==================== 操作 ====================

  function saveSlot(slotIndex) {
    var snapshot = VN.getSaveSnapshot();
    if (!snapshot) return false;
    var all = _readAll();
    all[String(slotIndex)] = snapshot;
    _writeAll(all);
    console.log('[存档] 已保存到槽位 ' + (slotIndex + 1));
    return true;
  }

  function saveAuto(snapshot) {
    var all = _readAll();
    all['_auto'] = snapshot;
    _writeAll(all);
  }

  function loadSlot(slotIndex) {
    var all = _readAll();
    var snapshot = all[String(slotIndex)];
    if (!snapshot) {
      console.warn('[存档] 槽位 ' + (slotIndex + 1) + ' 无存档数据');
      return false;
    }
    VN.restoreSnapshot(snapshot);
    _restoreVisuals(snapshot);
    console.log('[存档] 从槽位 ' + (slotIndex + 1) + ' 读取成功');
    VN.executeCurrentLine();
    return true;
  }

  function loadAuto() {
    var all = _readAll();
    var snapshot = all['_auto'];
    if (!snapshot) return false;
    VN.restoreSnapshot(snapshot);
    _restoreVisuals(snapshot);
    VN.executeCurrentLine();
    return true;
  }

  function _restoreVisuals(snapshot) {
    var config = VN.getConfig();
    if (snapshot.currentBg) {
      VNRenderer.setBackground(snapshot.currentBg, config, 'none');
    }
    VNRenderer.clearAllCharacters();
    if (snapshot.charactersOnScreen) {
      VNRenderer.restoreAllCharacters(snapshot.charactersOnScreen, config);
    }
    if (snapshot.currentBgm) {
      VNAudio.switchTo(snapshot.currentBgm);
    }
    VNRenderer.hideAllPanels();
    VNRenderer.hideTitle();
    VNRenderer.hideEnding();
  }

  function getSlot(slotIndex) {
    var all = _readAll();
    return all[String(slotIndex)] || null;
  }

  function getAllSlots() {
    var all = _readAll();
    var slots = [];
    for (var i = 0; i < 8; i++) {
      slots.push(all[String(i)] || null);
    }
    return slots;
  }

  function deleteSlot(slotIndex) {
    var all = _readAll();
    delete all[String(slotIndex)];
    _writeAll(all);
    console.log('[存档] 已删除槽位 ' + (slotIndex + 1));
  }

  function hasAnySave() {
    var all = _readAll();
    return Object.keys(all).length > 0;
  }

  return {
    saveSlot: saveSlot,
    saveAuto: saveAuto,
    loadSlot: loadSlot,
    loadAuto: loadAuto,
    getSlot: getSlot,
    getAllSlots: getAllSlots,
    deleteSlot: deleteSlot,
    hasAnySave: hasAnySave
  };

})();
