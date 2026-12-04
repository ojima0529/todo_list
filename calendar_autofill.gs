// 平日カレンダー空き枠 自動埋め
// 1回目: setupTrigger を実行（毎朝8時台に自動実行される）
// お試し: fillToday を実行

var DAY_START = 9;
var DAY_END = 18;
var SKIP_WORDS = ['祝日', '休暇', '有給', '休み', '年末年始'];
var AM_TITLES = ['事務作業＆顧客対応', '事務作業', '顧客対応', '打合せ'];
var PM_TITLES = ['テレアポ', '顧客対応', '事務作業＆顧客対応', '事務作業', '打合せ'];
var HOUR = 60 * 60 * 1000;

function setupTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() == 'fillToday') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('fillToday').timeBased().everyDays(1).atHour(8).inTimezone('Asia/Tokyo').create();
}

function fillToday() {
  var now = new Date();
  var dow = now.getDay();
  if (dow == 0 || dow == 6) return;

  var holCal = CalendarApp.getCalendarById('ja.japanese#holiday@group.v.calendar.google.com');
  if (holCal && holCal.getEventsForDay(now).length > 0) return;

  var start = new Date(now.getTime()); start.setHours(DAY_START, 0, 0, 0);
  var end = new Date(now.getTime()); end.setHours(DAY_END, 0, 0, 0);
  var cal = CalendarApp.getDefaultCalendar();
  var all = cal.getEvents(start, end);

  var busy = [];
  for (var i = 0; i < all.length; i++) {
    var ev = all[i];
    var title = ev.getTitle();
    for (var w = 0; w < SKIP_WORDS.length; w++) {
      if (title.indexOf(SKIP_WORDS[w]) >= 0) return;
    }
    if (ev.getMyStatus() == CalendarApp.GuestStatus.NO) continue;
    var s = Math.max(ev.getStartTime().getTime(), start.getTime());
    var e = Math.min(ev.getEndTime().getTime(), end.getTime());
    if (e > s) busy.push([s, e]);
  }
  busy.sort(function (a, b) { return a[0] - b[0]; });

  var gaps = [];
  var cur = start.getTime();
  for (var j = 0; j < busy.length; j++) {
    if (busy[j][0] > cur) gaps.push([cur, busy[j][0]]);
    if (busy[j][1] > cur) cur = busy[j][1];
  }
  if (end.getTime() > cur) gaps.push([cur, end.getTime()]);

  var lastTitle = '';
  var meetingUsed = false;
  var noon = new Date(now.getTime()); noon.setHours(13, 0, 0, 0);

  for (var g = 0; g < gaps.length; g++) {
    var t = gaps[g][0];
    var gEnd = gaps[g][1];
    while (t < gEnd) {
      var rest = gEnd - t;
      var len;
      if (rest <= 2 * HOUR) len = rest;
      else if (rest < 3 * HOUR) len = rest - HOUR;
      else len = 2 * HOUR;

      var name;
      if (rest < HOUR) {
        name = (lastTitle == '事務作業') ? '事務作業＆顧客対応' : '事務作業';
      } else {
        var base = (t < noon.getTime()) ? AM_TITLES : PM_TITLES;
        var list = [];
        for (var k = 0; k < base.length; k++) {
          if (base[k] == lastTitle) continue;
          if (meetingUsed && base[k] == '打合せ') continue;
          list.push(base[k]);
        }
        name = list[Math.floor(Math.random() * list.length)];
        if (name == '打合せ') meetingUsed = true;
      }
      lastTitle = name;
      cal.createEvent(name, new Date(t), new Date(t + len));
      t += len;
    }
  }
}
