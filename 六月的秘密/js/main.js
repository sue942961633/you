/**
 * 视觉小说 · 主入口
 * 初始化和事件桥接
 */
(function() {
  'use strict';

  async function init() {
    VNRenderer.init();
    VNAudio.init();

    var configOk = await VN.loadConfig();
    if (!configOk) {
      alert('配置文件加载失败\n请检查 data/config.js 是否存在。');
      return;
    }

    var config = VN.getConfig();
    var gameInfo = config.game || {};

    VN.setTextSpeed(gameInfo.default_text_speed || 40);
    VN.onStateChange(handleEngineEvent);
    bindEvents(gameInfo);

    var scriptOk = await VN.loadScript();
    if (!scriptOk) {
      alert('剧本文件加载失败\n请检查 data/script.js 是否存在。');
      return;
    }

    // 显示启动画面
    document.getElementById('title-screen').classList.remove('visible');

    // 如果有标题背景图就加载
    if (config.backgrounds && config.backgrounds.title_bg) {
      document.querySelector('.splash-bg').style.background =
        'url(assets/backgrounds/' + config.backgrounds.title_bg.file + ') center/cover no-repeat';
    }

    var splash = document.getElementById('splash-screen');

    splash.addEventListener('click', function go() {
      splash.removeEventListener('click', go);
      // 同步调用 play() 以解锁浏览器自动播放
      var firstBgm = Object.keys(config.music || {})[0];
      if (firstBgm) VNAudio.switchTo(firstBgm);
      splash.classList.add('hidden');
      VNRenderer.showTitle(gameInfo.title, gameInfo.subtitle);
    });

    console.log('[主入口] 初始化完成');
  }

  // ==================== 引擎事件 → 渲染器 ====================

  async function handleEngineEvent(event, data) {
    var config = VN.getConfig();
    var state = VN.getState();

    switch (event) {

      case 'dialogue': {
        var cc = data.character ? VN.getCharacter(data.character) : null;
        var name = cc ? cc.name : data.character;
        await VNRenderer.showDialogue(name, data.text, cc, state.textSpeed, data.waitForClick);
        break;
      }
      case 'narration':
        await VNRenderer.showNarration(data.text, state.textSpeed, data.waitForClick);
        break;

      case 'choice':
        VNRenderer.showChoices(data.prompt, data.options);
        break;

      case 'bg_change':
        VNRenderer.setBackground(data.id, config, data.transition);
        break;

      case 'char_show':
        VNRenderer.showCharacter(data.id, data.position, data.expression, config, data.transition);
        break;
      case 'char_hide':
        VNRenderer.hideCharacter(data.id, data.transition);
        break;
      case 'char_expr':
        VNRenderer.updateCharacterExpression(data.id, data.expression, config);
        break;
      case 'char_move':
        VNRenderer.moveCharacter(data.id, data.position, data.duration);
        break;

      case 'bgm':
        VNAudio.switchTo(data.id);
        break;
      case 'bgm_stop':
      case 'sfx':
        break;

      case 'screen_shake':
        VNRenderer.screenShake(data.intensity, data.duration);
        break;
      case 'flash':
        VNRenderer.flash(data.color, data.duration);
        break;

      case 'end':
        VNRenderer.showEnding(data.message);
        break;
      case 'title':
        VNRenderer.hideEnding();
        VNRenderer.setBackground('title_bg', config, 'none');
        VNRenderer.showTitle(config.game.title, config.game.subtitle);
        VNAudio.playTitle();
        break;
      case 'scene_end':
        VNRenderer.showEnding('—— 本章结束 ——');
        break;

      case 'choice_made':
        VNRenderer.hideChoices();
        VNRenderer.hideClickIndicator();
        break;
    }
  }

  // ==================== UI 事件 ====================

  function bindEvents(gameInfo) {
    var gc = document.getElementById('game-container');

    // 点击推进对话
    gc.addEventListener('click', function(e) {
      if (e.target.closest('.choice-btn,.menu-btn,.menu-panel,.settings-panel,.save-load-panel,.title-screen,.ending-screen')) return;
      if (VNRenderer.isTyping()) { VNRenderer.skipTypewriter(); }
      else { VN.handleClick(); VNRenderer.hideClickIndicator(); }
    });

    // 键盘
    document.addEventListener('keydown', function(e) {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (VNRenderer.isTyping()) { VNRenderer.skipTypewriter(); }
        else { VN.handleClick(); VNRenderer.hideClickIndicator(); }
      }
      if (e.key === 'Escape') VNRenderer.hideAllPanels();
    });

    // 新游戏
    var btn = document.getElementById('btn-start');
    if (btn) btn.addEventListener('click', function() {
      VNRenderer.hideTitle(); VNRenderer.hideEnding();
      VN.startGame();
    });

    // 继续
    btn = document.getElementById('btn-continue');
    if (btn) {
      btn.addEventListener('click', function() {
        if (!VNSave.loadAuto()) alert('没有找到自动存档。请先开始新游戏。');
      });
      if (!VNSave.hasAnySave()) btn.style.display = 'none';
    }

    // 菜单
    btn = document.getElementById('btn-menu');
    if (btn) btn.addEventListener('click', function(e) { e.stopPropagation(); VNRenderer.showMenu(); });

    btn = document.getElementById('menu-resume');
    if (btn) btn.addEventListener('click', function() { VNRenderer.hideMenu(); });

    btn = document.getElementById('menu-save');
    if (btn) btn.addEventListener('click', function() { VNRenderer.showSaveLoad('save', VNSave.getAllSlots()); });

    btn = document.getElementById('menu-load');
    if (btn) btn.addEventListener('click', function() { VNRenderer.showSaveLoad('load', VNSave.getAllSlots()); });

    btn = document.getElementById('menu-settings');
    if (btn) btn.addEventListener('click', function() {
      var s = VN.getState(); VNRenderer.showSettings(s.textSpeed, s.autoMode);
    });

    btn = document.getElementById('menu-title');
    if (btn) btn.addEventListener('click', function() {
      VNRenderer.hideMenu(); VNRenderer.hideEnding();
      VNRenderer.clearAllCharacters();
      VNRenderer.setBackground('title_bg', VN.getConfig(), 'none');
      VNRenderer.showTitle(gameInfo.title, gameInfo.subtitle);
      VNAudio.playTitle();
    });

    // 设置
    var sld = document.getElementById('speed-slider');
    if (sld) sld.addEventListener('input', function() { VN.setTextSpeed(parseInt(this.value)); });

    var tog = document.getElementById('auto-toggle');
    if (tog) tog.addEventListener('change', function() { VN.setAutoMode(this.checked); });

    sld = document.getElementById('bgm-volume');
    if (sld) sld.addEventListener('input', function() { VNAudio.setVolume(parseFloat(this.value)); });

    // 关闭按钮
    document.querySelectorAll('.close-btn').forEach(function(b) {
      b.addEventListener('click', function() { VNRenderer.hideAllPanels(); });
    });

    btn = document.getElementById('save-back');
    if (btn) btn.addEventListener('click', function() { VNRenderer.hideSaveLoad(); });

    btn = document.getElementById('settings-back');
    if (btn) btn.addEventListener('click', function() { VNRenderer.hideSettings(); });

    // 结局→标题
    btn = document.getElementById('ending-back');
    if (btn) btn.addEventListener('click', function() {
      VNRenderer.hideEnding(); VNRenderer.clearAllCharacters();
      VNRenderer.setBackground('title_bg', VN.getConfig(), 'none');
      VNRenderer.showTitle(gameInfo.title, gameInfo.subtitle);
      VNAudio.playTitle();
    });
  }

  document.addEventListener('DOMContentLoaded', init);

})();
