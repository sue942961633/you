/**
 * 视觉小说 · 音频系统
 * 单个 <audio> DOM 元素循环播放 BGM
 * Splash screen 点击解锁浏览器自动播放限制
 */
const VNAudio = (function() {
  'use strict';

  var _el = null;
  var _vol = 0.5;
  var _cur = null;

  // BGM 文件名映射表 → 从 config.music 动态构建
  var _files = {};

  function init() {
    _el = document.getElementById('bgm-audio');
    if (!_el) {
      _el = document.createElement('audio');
      _el.id = 'bgm-audio';
      _el.style.display = 'none';
      document.body.appendChild(_el);
    }
    _el.loop = true;
    _el.volume = _vol;

    // 从 config 构建文件名映射
    var config = window.GAME_CONFIG;
    if (config && config.music) {
      Object.keys(config.music).forEach(function(id) {
        _files[id] = config.music[id].file;
      });
    }

    // 预加载第一首 BGM
    var firstId = Object.keys(_files)[0];
    if (firstId) {
      _el.src = 'assets/music/' + _files[firstId];
      _el.load();
      _cur = firstId;
    }
    console.log('[音频] 就绪');
  }

  function switchTo(id) {
    var file = _files[id];
    if (!file) { console.warn('[音频] 未知BGM:', id); return; }
    var src = 'assets/music/' + file;
    if (_cur === id && _el.src && !_el.paused) return;
    _cur = id;

    if (_el.src.indexOf(file) >= 0) {
      _el.volume = _vol;
      _el.play().then(function() { console.log('[音频] ' + id); })
               .catch(function(e) { console.warn('[音频] 受阻:', e.name); });
    } else {
      _el.src = src;
      _el.volume = _vol;
      _el.play().then(function() { console.log('[音频] ' + id); })
               .catch(function(e) { console.warn('[音频] 受阻:', e.name); });
    }
  }

  function playTitle() {
    var firstId = Object.keys(_files)[0];
    if (firstId) switchTo(firstId);
  }

  function stop()     { _el.pause(); _cur = null; }
  function setVolume(v) { _vol = v; _el.volume = v; }

  return { init:init, switchTo:switchTo, playTitle:playTitle, stop:stop, setVolume:setVolume };

})();
