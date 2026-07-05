/**
 * 视觉小说 · 渲染器
 * 负责: 文本显示(打字机)、角色立绘/占位符、背景/占位符、选择UI、特效
 * 当素材图片不存在时，自动降级为带颜色的CSS占位符
 */
const VNRenderer = (function() {
  'use strict';

  // ==================== 背景占位配色 ====================
  // 为每个场景ID定义占位符颜色。新增场景时在此添加。
  var _bgPalette = {
    'kitchen':      { color: '#2a201c', labelColor: '#d4bba3', glow: 'rgba(210,180,150,0.15)' },
    'bedroom':      { color: '#1a1b26', labelColor: '#9ab1e1', glow: 'rgba(120,150,220,0.12)' },
    'office':       { color: '#242424', labelColor: '#e0e0e0', glow: 'rgba(255,255,255,0.08)' },
    'slope':        { color: '#2d1e22', labelColor: '#f4cada', glow: 'rgba(240,180,200,0.18)' },
    'car':          { color: '#121417', labelColor: '#8c98a8', glow: 'rgba(140,150,170,0.1)' },
    'dojo':         { color: '#2a241a', labelColor: '#d4c5a3', glow: 'rgba(210,190,140,0.15)' },
    'black':        { color: '#050508', labelColor: '#333', glow: 'rgba(0,0,0,0)' }
  };

  function _getBgPalette(bgId) {
    return _bgPalette[bgId] || { color: '#0a0a0f', labelColor: '#555', glow: 'rgba(80,80,90,0.1)' };
  }

  // ==================== DOM 引用 ====================
  var _els = {};

  function init() {
    _els = {
      gameContainer:   document.getElementById('game-container'),
      bgLayer:         document.getElementById('bg-layer'),
      charLayer:       document.getElementById('char-layer'),
      textBox:         document.getElementById('text-box'),
      nameTag:         document.getElementById('name-tag'),
      dialogueText:    document.getElementById('dialogue-text'),
      choiceContainer: document.getElementById('choice-container'),
      clickIndicator:  document.getElementById('click-indicator'),
      overlay:         document.getElementById('overlay'),
      titleScreen:     document.getElementById('title-screen'),
      menuPanel:       document.getElementById('menu-panel'),
      settingsPanel:   document.getElementById('settings-panel'),
      saveLoadPanel:   document.getElementById('save-load-panel'),
      endingScreen:    document.getElementById('ending-screen'),
      endingText:      document.getElementById('ending-text')
    };
  }

  // ==================== 文本显示 ====================

  var _typewriterTimer = null;
  var _typewriterResolve = null;

  function showDialogue(character, text, charConfig, speed, waitForClick) {
    clearTypewriter();

    if (character) {
      _els.nameTag.textContent = character;
      _els.nameTag.style.display = 'block';
      if (charConfig && charConfig.color) {
        _els.nameTag.style.color = charConfig.color;
        _els.nameTag.style.borderColor = charConfig.color;
      } else {
        _els.nameTag.style.color = '#8B9DC3';
        _els.nameTag.style.borderColor = 'rgba(192,192,220,0.15)';
      }
    } else {
      _els.nameTag.style.display = 'none';
    }

    _els.textBox.classList.add('visible');
    _els.dialogueText.textContent = '';
    hideChoices();
    hideClickIndicator();

    return typewrite(text, speed, waitForClick);
  }

  function showNarration(text, speed, waitForClick) {
    clearTypewriter();
    _els.nameTag.style.display = 'none';
    _els.textBox.classList.add('visible');
    _els.dialogueText.textContent = '';
    hideChoices();
    hideClickIndicator();
    return typewrite(text, speed, waitForClick);
  }

  function typewrite(text, speed, waitForClick) {
    return new Promise(function(resolve) {
      var chars = Array.from(text);
      var index = 0;
      var baseDelay = Math.max(10, 110 - speed);

      _typewriterTimer = setInterval(function() {
        if (index < chars.length) {
          _els.dialogueText.textContent += chars[index];
          index++;
        } else {
          clearTypewriter();
          if (waitForClick) {
            showClickIndicator();
          }
          _typewriterResolve = null;
          resolve();
        }
      }, baseDelay);

      _typewriterResolve = resolve;
    });
  }

  function skipTypewriter() {
    if (_typewriterTimer) {
      clearInterval(_typewriterTimer);
      _typewriterTimer = null;
      var line = VN.getCurrentLine();
      if (line && (line.type === 'dialogue' || line.type === 'narration')) {
        _els.dialogueText.textContent = line.text || '';
      }
      if (_typewriterResolve) {
        var r = _typewriterResolve;
        _typewriterResolve = null;
        r();
      }
    }
  }

  function isTyping() {
    return _typewriterTimer !== null;
  }

  function clearTypewriter() {
    if (_typewriterTimer) {
      clearInterval(_typewriterTimer);
      _typewriterTimer = null;
    }
    _typewriterResolve = null;
  }

  function showClickIndicator() {
    _els.clickIndicator.classList.add('visible');
  }

  function hideClickIndicator() {
    _els.clickIndicator.classList.remove('visible');
  }

  // ==================== 背景 ====================

  function setBackground(bgId, config, transition) {
    var bgData = config ? config.backgrounds[bgId] : null;
    var currentBg = _els.bgLayer.querySelector('.bg-image.active');

    var loaded = false;
    if (bgData && bgData.file) {
      var imgPath = 'assets/backgrounds/' + bgData.file;
      var newBg = document.createElement('div');
      newBg.className = 'bg-image';
      newBg.style.backgroundImage = 'url(' + imgPath + ')';

      var testImg = new Image();
      testImg.onload = function() {
        if (transition === 'fade') {
          newBg.classList.add('fade-in');
        }
        _els.bgLayer.appendChild(newBg);
        void newBg.offsetWidth;
        newBg.classList.add('active');
        if (currentBg) {
          setTimeout(function() {
            if (currentBg.parentNode) currentBg.parentNode.removeChild(currentBg);
          }, 600);
        }
        var placeholder = _els.bgLayer.querySelector('.bg-placeholder');
        if (placeholder) placeholder.remove();
      };
      testImg.onerror = function() {
        _renderBgPlaceholder(bgId, transition, currentBg);
      };
      testImg.src = imgPath;
      loaded = true;
    }

    if (!loaded) {
      _renderBgPlaceholder(bgId, transition, currentBg);
    }
  }

  function _renderBgPlaceholder(bgId, transition, currentBg) {
    var palette = _getBgPalette(bgId);
    var bgData = VN.getConfig() ? VN.getConfig().backgrounds[bgId] : null;
    var label = bgData && bgData.desc ? bgData.desc : bgId;

    var old = _els.bgLayer.querySelector('.bg-placeholder');
    if (old) old.remove();

    var placeholder = document.createElement('div');
    placeholder.className = 'bg-placeholder';
    placeholder.setAttribute('data-bg', bgId);
    placeholder.style.background = 'radial-gradient(ellipse at center, ' +
      _lighten(palette.color, 0.2) + ' 0%, ' + palette.color + ' 70%)';

    var labelEl = document.createElement('span');
    labelEl.className = 'bg-placeholder-label';
    labelEl.textContent = '\u300C' + label + '\u300D';
    labelEl.style.color = palette.labelColor;
    placeholder.appendChild(labelEl);

    var glow = document.createElement('div');
    glow.className = 'bg-placeholder-glow';
    glow.style.boxShadow = '0 0 120px ' + palette.glow;
    placeholder.appendChild(glow);

    if (transition === 'fade') {
      placeholder.style.animation = 'bgPlaceholderFadeIn 0.6s ease forwards';
    }

    _els.bgLayer.appendChild(placeholder);

    if (currentBg) {
      setTimeout(function() {
        if (currentBg.parentNode) currentBg.parentNode.removeChild(currentBg);
      }, 600);
    }
  }

  function _lighten(hex, factor) {
    var r = parseInt(hex.slice(1,3), 16);
    var g = parseInt(hex.slice(3,5), 16);
    var b = parseInt(hex.slice(5,7), 16);
    r = Math.min(255, Math.round(r + (255 - r) * factor));
    g = Math.min(255, Math.round(g + (255 - g) * factor));
    b = Math.min(255, Math.round(b + (255 - b) * factor));
    return '#' + [r,g,b].map(function(c) {
      return c.toString(16).padStart(2, '0');
    }).join('');
  }

  // ==================== 角色立绘 / 占位符 ====================

  function showCharacter(charId, position, expression, charConfig, transition) {
    var charData = charConfig ? charConfig.characters[charId] : null;
    if (!charData) return;

    var sprites = charData.sprites || charData.expressions;
    var spriteFile = sprites && sprites[expression] ? sprites[expression] : null;

    var oldEl = _els.charLayer.querySelector('[data-char="' + charId + '"]');
    if (oldEl) oldEl.remove();

    if (spriteFile && typeof spriteFile === 'object') {
      spriteFile = spriteFile.file || null;
    }

    if (spriteFile) {
      var imgPath = 'assets/characters/' + spriteFile;
      _createSpriteElement(charId, position, expression, imgPath, charData, transition);
    } else {
      _createPlaceholderElement(charId, position, expression, charData, transition);
    }
  }

  function _createSpriteElement(charId, position, expression, imgPath, charData, transition) {
    var charEl = document.createElement('div');
    charEl.className = 'char-sprite';
    charEl.setAttribute('data-char', charId);
    charEl.style.backgroundImage = 'url(' + imgPath + ')';

    var testImg = new Image();
    testImg.onload = function() {
      charEl.className = 'char-sprite position-' + position;
      if (transition === 'fade') charEl.classList.add('fade-in');
      _els.charLayer.appendChild(charEl);
      void charEl.offsetWidth;
      charEl.classList.add('active');
    };
    testImg.onerror = function() {
      _createPlaceholderElement(charId, position, expression, charData, transition);
    };
    testImg.src = imgPath;
  }

  function _createPlaceholderElement(charId, position, expression, charData, transition) {
    var wrapper = document.createElement('div');
    wrapper.className = 'char-placeholder';
    wrapper.setAttribute('data-char', charId);
    wrapper.setAttribute('data-position', position);

    var color = charData.color || '#666';
    var name = charData.name || charId;

    var box = document.createElement('div');
    box.className = 'char-placeholder-box';
    box.style.borderColor = color;
    box.style.background = 'linear-gradient(180deg, ' +
      _alpha(color, 0.15) + ' 0%, ' +
      _alpha(color, 0.05) + ' 50%, ' +
      _alpha(color, 0.12) + ' 100%)';
    box.style.boxShadow = '0 0 40px ' + _alpha(color, 0.2) + ', inset 0 0 60px ' + _alpha(color, 0.06);

    var nameEl = document.createElement('div');
    nameEl.className = 'char-placeholder-name';
    nameEl.textContent = name;
    nameEl.style.color = color;
    nameEl.style.textShadow = '0 0 16px ' + _alpha(color, 0.4);

    var exprLabel = _getExpressionLabel(expression);
    var exprEl = document.createElement('div');
    exprEl.className = 'char-placeholder-expression';
    exprEl.textContent = exprLabel;
    exprEl.style.color = _lighten(color, 0.3);

    var line = document.createElement('div');
    line.className = 'char-placeholder-line';
    line.style.background = 'linear-gradient(90deg, transparent, ' + color + ', transparent)';

    box.appendChild(nameEl);
    box.appendChild(line);
    box.appendChild(exprEl);
    wrapper.appendChild(box);

    if (transition === 'fade') {
      wrapper.classList.add('placeholder-fade-in');
    }

    _els.charLayer.appendChild(wrapper);
    void wrapper.offsetWidth;
    wrapper.classList.add('active');
  }

  function _alpha(hex, a) {
    var r = parseInt(hex.slice(1,3), 16);
    var g = parseInt(hex.slice(3,5), 16);
    var b = parseInt(hex.slice(5,7), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  function _getExpressionLabel(expr) {
    var map = {
      'default': '\u901A\u5E38',
      'smile': '\u5FAE\u7B11',
      'sad': '\u5FE7\u4F24',
      'surprised': '\u60CA\u8BB6',
      'excited': '\u5174\u594B',
      'confused': '\u56F0\u60D1',
      'shocked': '\u9707\u60CA',
      'happy': '\u5F00\u5FC3',
      'proud': '\u5F97\u610F',
      'amazed': '\u8D5E\u53F9',
      'determined': '\u575A\u5B9A',
      'gentle': '\u6E29\u67D4',
      'thoughtful': '\u6C89\u601D',
      'worried': '\u62C5\u5FE7',
      'sympathetic': '\u540C\u60C5',
      'peaceful': '\u5B89\u8BE6',
      'serious': '\u4E25\u8083'
    };
    return map[expr] || expr;
  }

  function hideCharacter(charId, transition) {
    var charEl = _els.charLayer.querySelector('[data-char="' + charId + '"]');
    if (!charEl) return;
    charEl.classList.remove('active');
    charEl.classList.add('fade-out');
    setTimeout(function() {
      if (charEl.parentNode) {
        charEl.parentNode.removeChild(charEl);
      }
    }, 500);
  }

  function updateCharacterExpression(charId, expression, charConfig) {
    var charData = charConfig ? charConfig.characters[charId] : null;
    if (!charData) return;

    var charEl = _els.charLayer.querySelector('[data-char="' + charId + '"]');
    if (!charEl) return;

    var sprites = charData.sprites || charData.expressions;
    var spriteFile = sprites && sprites[expression] ? sprites[expression] : null;

    if (charEl.classList.contains('char-sprite') && spriteFile) {
      if (typeof spriteFile === 'object') spriteFile = spriteFile.file;
      charEl.style.backgroundImage = 'url(assets/characters/' + spriteFile + ')';
    } else if (charEl.classList.contains('char-placeholder')) {
      var exprEl = charEl.querySelector('.char-placeholder-expression');
      if (exprEl) {
        exprEl.textContent = _getExpressionLabel(expression);
      }
    }
  }

  function moveCharacter(charId, position, duration) {
    var charEl = _els.charLayer.querySelector('[data-char="' + charId + '"]');
    if (!charEl) return;
    charEl.style.transition = 'left ' + duration + 'ms ease, transform ' + duration + 'ms ease';
    charEl.setAttribute('data-position', position);
  }

  // ==================== 选择分支 ====================

  function showChoices(prompt, options) {
    _els.choiceContainer.innerHTML = '';

    if (prompt) {
      var promptEl = document.createElement('div');
      promptEl.className = 'choice-prompt';
      promptEl.textContent = prompt;
      _els.choiceContainer.appendChild(promptEl);
    }

    options.forEach(function(opt, index) {
      var btn = document.createElement('button');
      btn.className = 'choice-btn';
      btn.textContent = opt.text;
      btn.addEventListener('click', function() {
        VN.handleChoice(index);
      });
      btn.style.animationDelay = (index * 100) + 'ms';
      _els.choiceContainer.appendChild(btn);
    });

    _els.choiceContainer.classList.add('visible');
    hideClickIndicator();
  }

  function hideChoices() {
    _els.choiceContainer.classList.remove('visible');
    _els.choiceContainer.innerHTML = '';
  }

  // ==================== 屏幕效果 ====================

  function screenShake(intensity, duration) {
    var container = _els.gameContainer;
    var origTransform = container.style.transform || '';
    var shakeInterval = setInterval(function() {
      var x = (Math.random() - 0.5) * intensity * 2;
      var y = (Math.random() - 0.5) * intensity * 2;
      container.style.transform = 'translate(' + x + 'px, ' + y + 'px)';
    }, 30);

    setTimeout(function() {
      clearInterval(shakeInterval);
      container.style.transform = origTransform;
    }, duration);
  }

  function flash(color, duration) {
    _els.overlay.style.backgroundColor = color;
    _els.overlay.style.opacity = '0.8';
    _els.overlay.classList.add('visible');
    setTimeout(function() {
      _els.overlay.style.opacity = '0';
      setTimeout(function() {
        _els.overlay.classList.remove('visible');
      }, 300);
    }, duration);
  }

  // ==================== 界面切换 ====================

  function showTitle(title, subtitle) {
    _els.titleScreen.querySelector('.title-text').textContent = title || '';
    _els.titleScreen.querySelector('.subtitle-text').textContent = subtitle || '';
    _els.titleScreen.classList.add('visible');
    _els.textBox.classList.remove('visible');
    hideChoices();
    hideClickIndicator();
  }

  function hideTitle() {
    _els.titleScreen.classList.remove('visible');
  }

  function showEnding(message) {
    _els.endingText.textContent = message || '—— 未完待续 ——';
    _els.endingScreen.classList.add('visible');
    hideClickIndicator();
  }

  function hideEnding() {
    _els.endingScreen.classList.remove('visible');
  }

  function showMenu() {
    _els.menuPanel.classList.add('visible');
  }

  function hideMenu() {
    _els.menuPanel.classList.remove('visible');
  }

  function showSettings(currentTextSpeed, autoMode) {
    var speedSlider = _els.settingsPanel.querySelector('#speed-slider');
    var autoToggle = _els.settingsPanel.querySelector('#auto-toggle');
    if (speedSlider) speedSlider.value = currentTextSpeed;
    if (autoToggle) autoToggle.checked = autoMode;
    _els.settingsPanel.classList.add('visible');
  }

  function hideSettings() {
    _els.settingsPanel.classList.remove('visible');
  }

  function showSaveLoad(mode, slots) {
    var panel = _els.saveLoadPanel;
    var title = panel.querySelector('.panel-title');
    title.textContent = mode === 'save' ? '保存进度' : '读取进度';
    panel.setAttribute('data-mode', mode);

    var slotContainer = panel.querySelector('.slot-list');
    slotContainer.innerHTML = '';

    for (var i = 0; i < 8; i++) {
      var slot = slots[i];
      var slotEl = document.createElement('div');
      slotEl.className = 'save-slot' + (slot ? ' has-data' : '');

      if (slot) {
        var date = new Date(slot.timestamp);
        var timeStr = date.getFullYear() + '/' +
          String(date.getMonth() + 1).padStart(2, '0') + '/' +
          String(date.getDate()).padStart(2, '0') + ' ' +
          String(date.getHours()).padStart(2, '0') + ':' +
          String(date.getMinutes()).padStart(2, '0');

        slotEl.innerHTML =
          '<span class="slot-number">存档 ' + (i + 1) + '</span>' +
          '<span class="slot-info">' + timeStr + '</span>' +
          '<span class="slot-scene">' + (slot.sceneId || '未知场景') + '</span>';
      } else {
        slotEl.innerHTML =
          '<span class="slot-number">存档 ' + (i + 1) + '</span>' +
          '<span class="slot-empty">—— 空 ——</span>';
      }

      slotEl.addEventListener('click', (function(idx) {
        return function() {
          if (mode === 'save') {
            VNSave.saveSlot(idx);
            showSaveLoad('save', VNSave.getAllSlots());
          } else {
            if (slots[idx]) {
              VNSave.loadSlot(idx);
              hideSaveLoad();
              hideMenu();
            }
          }
        };
      })(i));

      slotContainer.appendChild(slotEl);
    }

    panel.classList.add('visible');
  }

  function hideSaveLoad() {
    _els.saveLoadPanel.classList.remove('visible');
  }

  function hideAllPanels() {
    hideMenu();
    hideSettings();
    hideSaveLoad();
  }

  // ==================== 角色清理(读档时) ====================

  function clearAllCharacters() {
    _els.charLayer.innerHTML = '';
  }

  function restoreAllCharacters(charState, config) {
    clearAllCharacters();
    if (!charState || !config) return;
    Object.keys(charState).forEach(function(charId) {
      var info = charState[charId];
      showCharacter(charId, info.position, info.expression, config, 'none');
    });
  }

  // ==================== 公开 API ====================

  return {
    init: init,
    showDialogue: showDialogue,
    showNarration: showNarration,
    skipTypewriter: skipTypewriter,
    isTyping: isTyping,
    clearTypewriter: clearTypewriter,
    setBackground: setBackground,
    showCharacter: showCharacter,
    hideCharacter: hideCharacter,
    updateCharacterExpression: updateCharacterExpression,
    moveCharacter: moveCharacter,
    showChoices: showChoices,
    hideChoices: hideChoices,
    screenShake: screenShake,
    flash: flash,
    showTitle: showTitle,
    hideTitle: hideTitle,
    showEnding: showEnding,
    hideEnding: hideEnding,
    showMenu: showMenu,
    hideMenu: hideMenu,
    showSettings: showSettings,
    hideSettings: hideSettings,
    showSaveLoad: showSaveLoad,
    hideSaveLoad: hideSaveLoad,
    hideAllPanels: hideAllPanels,
    clearAllCharacters: clearAllCharacters,
    restoreAllCharacters: restoreAllCharacters
  };

})();
