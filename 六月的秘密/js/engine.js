/**
 * 视觉小说引擎
 * 从 window 全局加载数据，无需服务器，双击即玩。
 */
const VN = (function() {
  'use strict';

  var _state = {
    currentSceneId: null, currentLineIndex: 0, isPlaying: false,
    isWaiting: false, autoMode: false, textSpeed: 40,
    flags: {}, variables: {}, history: [], charactersOnScreen: {},
    currentBg: null, currentBgm: null
  };

  var _scriptData = null;
  var _configData = null;
  var _onStateChange = null;

  // ==================== 加载（从 window 全局读，不走 fetch） ====================

  function loadScript() {
    try {
      if (!window.GAME_SCRIPT) throw new Error('window.GAME_SCRIPT 未定义');
      _scriptData = window.GAME_SCRIPT;
      console.log('[引擎] 剧本已加载:', _scriptData.title);
      return true;
    } catch (e) { console.error('[引擎] 剧本加载失败:', e.message); return false; }
  }

  function loadConfig() {
    try {
      if (!window.GAME_CONFIG) throw new Error('window.GAME_CONFIG 未定义');
      _configData = window.GAME_CONFIG;
      console.log('[引擎] 配置已加载');
      return true;
    } catch (e) { console.error('[引擎] 配置加载失败:', e.message); return false; }
  }

  // ==================== 状态访问 ====================
  function getState() { return _state; }
  function getScript() { return _scriptData; }
  function getConfig() { return _configData; }

  function getCurrentScene() {
    return _scriptData && _state.currentSceneId ? (_scriptData.scenes[_state.currentSceneId] || null) : null;
  }
  function getCurrentLine() {
    var sc = getCurrentScene();
    return sc && _state.currentLineIndex < sc.script.length ? sc.script[_state.currentLineIndex] : null;
  }

  function getCharacter(id) { return _configData ? (_configData.characters[id] || null) : null; }
  function getBackground(id) { return _configData ? (_configData.backgrounds[id] || null) : null; }
  function getMusic(id) { return _configData ? ((_configData.music || {})[id] || null) : null; }
  function getSfx(id) { return _configData ? ((_configData.sfx || {})[id] || null) : null; }

  // ==================== 脚本执行 ====================

  function startGame(sceneId) {
    var id = sceneId || (_scriptData && _scriptData.start_scene)
                  || (_configData && _configData.game && _configData.game.start_scene);
    if (!id) { console.error('[引擎] 无起始场景'); return; }
    _state.currentSceneId = id; _state.currentLineIndex = 0;
    _state.isPlaying = true; _state.isWaiting = false;
    _state.history = []; _state.charactersOnScreen = {};
    saveSnapshot(); executeCurrentLine();
  }

  function executeCurrentLine() {
    var line = getCurrentLine();
    if (!line) { _notifyState('scene_end'); return; }
    executeCommand(line);
  }

  function executeCommand(cmd) {
    if (!cmd || !cmd.type) return;
    switch (cmd.type) {
      case 'dialogue': _notifyState('dialogue', { character: cmd.character||'', text: cmd.text||'', expression: cmd.expression||null, waitForClick: true }); break;
      case 'narration': _notifyState('narration', { text: cmd.text||'', waitForClick: true }); break;
      case 'choice': _state.isWaiting = true; _notifyState('choice', { prompt: cmd.prompt||'选择', options: cmd.options||[] }); break;
      case 'bg': _state.currentBg = cmd.id; _notifyState('bg_change', { id: cmd.id, transition: cmd.transition||'fade' }); advanceLine(); break;
      case 'char_show': _state.charactersOnScreen[cmd.id] = { position: cmd.position||'center', expression: cmd.expression||'default' }; _notifyState('char_show', { id: cmd.id, position: cmd.position||'center', expression: cmd.expression||'default', transition: cmd.transition||'fade' }); advanceLine(); break;
      case 'char_hide': delete _state.charactersOnScreen[cmd.id]; _notifyState('char_hide', { id: cmd.id, transition: cmd.transition||'fade' }); advanceLine(); break;
      case 'char_expr': if (_state.charactersOnScreen[cmd.id]) _state.charactersOnScreen[cmd.id].expression = cmd.expression||'default'; _notifyState('char_expr', { id: cmd.id, expression: cmd.expression||'default' }); advanceLine(); break;
      case 'char_move': if (_state.charactersOnScreen[cmd.id]) _state.charactersOnScreen[cmd.id].position = cmd.position||'center'; _notifyState('char_move', { id: cmd.id, position: cmd.position||'center', duration: cmd.duration||500 }); advanceLine(); break;
      case 'bgm': _state.currentBgm = cmd.id; _notifyState('bgm', { id: cmd.id, volume: cmd.volume!=null?cmd.volume:0.7, fadeIn: cmd.fadeIn||1000 }); advanceLine(); break;
      case 'bgm_stop': _state.currentBgm = null; _notifyState('bgm_stop', { fadeOut: cmd.fadeOut||1000 }); advanceLine(); break;
      case 'sfx': _notifyState('sfx', { id: cmd.id, volume: cmd.volume!=null?cmd.volume:0.8 }); advanceLine(); break;
      case 'jump': _state.currentSceneId = cmd.target; _state.currentLineIndex = 0; saveSnapshot(); executeCurrentLine(); break;
      case 'flag_set': _state.flags[cmd.name] = cmd.value; advanceLine(); break;
      case 'flag_check':
        var fv = _state.flags[cmd.name], m = false;
        if (cmd.is===true&&fv===true) m=true;
        if (cmd.is===false&&fv!==true) m=true;
        if (cmd.equals!==undefined&&fv===cmd.equals) m=true;
        if (m && cmd.jump) { _state.currentSceneId=cmd.jump; _state.currentLineIndex=0; saveSnapshot(); executeCurrentLine(); return; }
        advanceLine(); break;
      case 'wait': _state.isWaiting=true; setTimeout(function(){ _state.isWaiting=false; advanceLine(); }, cmd.duration||1000); break;
      case 'screen_shake': _notifyState('screen_shake', { intensity: cmd.intensity||5, duration: cmd.duration||500 }); advanceLine(); break;
      case 'flash': _notifyState('flash', { color: cmd.color||'#FFFFFF', duration: cmd.duration||300 }); advanceLine(); break;
      case 'end': _state.isPlaying=false; _notifyState('end', { message: cmd.message||'—— 未完待续 ——' }); break;
      case 'title': _state.isPlaying=false; _notifyState('title'); break;
      case 'comment': advanceLine(); break;
      default: advanceLine();
    }
  }

  function advanceLine() {
    if (_state.isWaiting) return;
    _state.currentLineIndex++;
    if (_state.autoMode && _state.isPlaying)
      setTimeout(function(){ executeCurrentLine(); }, (_configData&&_configData.game?(_configData.game.auto_mode_delay||3000):3000));
    else executeCurrentLine();
  }

  function handleChoice(idx) {
    var line = getCurrentLine();
    if (!line||line.type!=='choice') return;
    var opt = line.options[idx]; if (!opt) return;
    _state.isWaiting = false;
    _state.history.push({ scene:_state.currentSceneId, line:_state.currentLineIndex, choice:opt.text });
    if (opt.flag_set) _state.flags[opt.flag_set] = opt.value!==undefined?opt.value:true;
    if (opt.var_set) _state.variables[opt.var_set] = opt.value||0;
    if (opt.jump) { _state.currentSceneId=opt.jump; _state.currentLineIndex=0; saveSnapshot(); _notifyState('choice_made',{choice:opt.text}); executeCurrentLine(); }
    else if (opt.next) { _state.currentLineIndex++; saveSnapshot(); _notifyState('choice_made',{choice:opt.text}); executeCurrentLine(); }
    else { _state.currentLineIndex++; executeCurrentLine(); }
  }

  function handleClick() { if (_state.isPlaying&&!_state.isWaiting) advanceLine(); }

  // 变量 & 设置
  function setFlag(k,v) { _state.flags[k]=v; }
  function getFlag(k) { return _state.flags[k]; }
  function setVar(k,v) { _state.variables[k]=v; }
  function getVar(k) { return _state.variables[k]; }
  function setTextSpeed(s) { _state.textSpeed = Math.max(1,Math.min(100,s)); }
  function setAutoMode(e) { _state.autoMode = e; }

  // 存档
  function saveSnapshot() { if (typeof VNSave!=='undefined') VNSave.saveAuto(getSaveSnapshot()); }
  function getSaveSnapshot() { return { sceneId:_state.currentSceneId, lineIndex:_state.currentLineIndex, flags:JSON.parse(JSON.stringify(_state.flags)), variables:JSON.parse(JSON.stringify(_state.variables)), charactersOnScreen:JSON.parse(JSON.stringify(_state.charactersOnScreen)), currentBg:_state.currentBg, currentBgm:_state.currentBgm, history:_state.history.slice(-50), timestamp:new Date().toISOString() }; }
  function restoreSnapshot(s) { _state.currentSceneId=s.sceneId; _state.currentLineIndex=s.lineIndex; _state.flags=JSON.parse(JSON.stringify(s.flags||{})); _state.variables=JSON.parse(JSON.stringify(s.variables||{})); _state.charactersOnScreen=JSON.parse(JSON.stringify(s.charactersOnScreen||{})); _state.currentBg=s.currentBg; _state.currentBgm=s.currentBgm; _state.history=s.history||[]; _state.isPlaying=true; _state.isWaiting=false; }

  function onStateChange(cb) { _onStateChange = cb; }
  function _notifyState(ev, d) { if (_onStateChange) _onStateChange(ev, d); }

  return {
    loadScript, loadConfig,
    getState, getScript, getConfig, getCurrentScene, getCurrentLine,
    getCharacter, getBackground, getMusic, getSfx,
    startGame, handleClick, handleChoice, executeCurrentLine, advanceLine,
    setFlag, getFlag, setVar, getVar,
    setTextSpeed, setAutoMode,
    getSaveSnapshot, restoreSnapshot,
    onStateChange
  };
})();
