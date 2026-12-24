# 模組介面（開發用，不發布）
每個檔案只有一位負責人；共用檔 core/world/props/track/stage/cars/post/sky 由主 agent 管，要改請在回報裡提出，或只做「純新增」的小改動並說明。

- stage-taipei.js / stage-jiufen.js / stage-taroko.js：default export = 關卡定義，格式見 js/stage.js 註解。
  圖層：0 主畫面，1 平面反射，2 環境捕捉。Batch.build / instances / plant 已處理。燈光要 `layers.enableAll()`。
- audio.js：`class Audio { unlock(); volumes({master,music,sfx}); music(id); engineStart(kind); engine({rpm,throttle,speed,gear,nitro,tunnel,slip,wet}); engineStop(); rivals([{dist,pan,rpm}]); garbage({dist,pan}|null); sfx(name,{gain,pan}); ambience(name); pause(on) }`
  music id: menu taipei jiufen taroko win；sfx: click hover beep go shift blowoff hit scrape pickup nitro near lap firework horn；ambience: rain sea forest null
- ui.js + css/style.css + index.html：見 `class UI`
  `new UI({cars, stages, settings, on})`；on = {start({mode,car,stage}), preview({car,stage}), resume(), restart(), quit(), next(), settings(s), sound(name)}
  方法：loading(p,text) hideLoading() title() menu() hudShow(mode) hudHide() hud(state) map(points) mapDots(list) countdown(n) toast(text,sub,kind) standings(rows) intro(stage|null) pause(on) results(data) touchState()
  hud state: {kmh,gear,rpm,nitro,nitroOn,pos,total,lap,laps,time,lapTime,best,delta,wrong,drift,driftMult,progress}
  results data: {mode, stage, rows:[{pos,name,car,time,best,me,points,total}], final, hasNext, driftScore, topSpeed, record}
