/**
 * 平日カレンダー空き枠 自動埋めスクリプト（Google Apps Script）
 *
 * 使い方:
 * 1. https://script.google.com を会社アカウントで開き「新しいプロジェクト」
 * 2. このファイルの中身を全部貼り付けて保存
 * 3. 関数「setupTrigger」を選んで ▶実行（初回は権限の許可が出るので許可）
 *    → 以後、毎朝 8時台に自動で fillToday が動きます
 * 4. お試しは関数「fillToday」を選んで ▶実行
 */

const CALENDAR_ID = 'primary';
const HOLIDAY_CAL = 'ja.japanese#holiday@group.v.calendar.google.com';
const DAY_START = 9;   // 9:00
const DAY_END = 18;    // 18:00
const SKIP_WORDS = ['祝日', '休暇', '有給', '休み', '年末年始'];

const AM_TITLES = ['事務作業＆顧客対応', '事務作業', '顧客対応', '打合せ'];
const PM_TITLES = ['テレアポ', '顧客対応', '事務作業＆顧客対応', '事務作業', '打合せ'];

function setupTrigger() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'fillToday')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('fillToday').timeBased().everyDays(1).atHour(8).inTimezone('Asia/Tokyo').create();
}

function fillToday() {
  const now = new Date();
  const dow = now.getDay();
  if (dow === 0 || dow === 6) return; // 土日

  const start = new Date(now); start.setHours(DAY_START, 0, 0, 0);
  const end = new Date(now); end.setHours(DAY_END, 0, 0, 0);

  // 祝日
  const hol = CalendarApp.getCalendarById(HOLIDAY_CAL);
  if (hol && hol.getEventsForDay(now).length > 0) return;

  const cal = CALENDAR_ID === 'primary' ? CalendarApp.getDefaultCalendar() : CalendarApp.getCalendarById(CALENDAR_ID);
  const events = cal.getEvents(start, end).filter(e => {
    const st = e.getMyStatus();
    return st !== CalendarApp.GuestStatus.NO;
  });
  if (events.some(e => SKIP_WORDS.some(w => e.getTitle().includes(w)))) return;

  // 埋まっている時間の和集合
  const busy = events
    .map(e => [Math.max(e.getStartTime().getTime(), start.getTime()), Math.min(e.getEndTime().getTime(), end.getTime())])
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);
  const merged = [];
  busy.forEach(([s, e]) => {
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  });

  // 空き時間
  const gaps = [];
  let cur = start.getTime();
  merged.forEach(([s, e]) => { if (s > cur) gaps.push([cur, s]); cur = Math.max(cur, e); });
  if (end.getTime() > cur) gaps.push([cur, end.getTime()]);

  const HOUR = 60 * 60 * 1000;
  let lastTitle = '';
  let meetingUsed = false;
  const pick = (t) => {
    const noon = new Date(t); noon.setHours(13, 0, 0, 0);
    let list = (t < noon.getTime() ? AM_TITLES : PM_TITLES)
      .filter(x => x !== lastTitle && !(meetingUsed && x === '打合せ'));
    const title = list[Math.floor(Math.random() * list.length)];
    if (title === '打合せ') meetingUsed = true;
    lastTitle = title;
    return title;
  };

  gaps.forEach(([gs, ge]) => {
    let s = gs;
    while (s < ge) {
      const rest = ge - s;
      let len;
      if (rest <= 2 * HOUR) len = rest;            // 2時間以内（1時間未満の端数含む）はそのまま1件
      else if (rest < 3 * HOUR) len = rest - HOUR; // 2〜3時間 → 前を長め、最後を1時間
      else len = 2 * HOUR;
      const title = rest < HOUR ? (lastTitle.includes('事務') ? '事務作業＆顧客対応' : '事務作業') : pick(s);
      if (rest < HOUR) lastTitle = title;
      cal.createEvent(title, new Date(s), new Date(s + len));
      s += len;
    }
  });
}
