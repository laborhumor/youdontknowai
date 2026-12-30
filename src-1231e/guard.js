// 手機手勢保護：玩的時候往下滑、從邊緣往內滑，都不會把網頁滑掉。
// 1. 擋下拉重新整理／下拉關閉分頁  2. 擋返回手勢（改成暫停）  3. 重新整理前先問一次  4. Android 進全螢幕
import { S, touch } from './state.js';

const busy = () => S.mode === 'run' || S.mode === 'intro' || S.mode === 'fight';
const SCROLL = '#pickscroll,#sched,#rankboard,#tune,.dlg', LIVE = 'button,a,input,select,textarea,summary,label';
let x0 = 0, y0 = 0, armed = false, asked = false;

// 這一下該不該讓瀏覽器自己捲：只有真的捲得動的面板、而且還沒捲到底才放行
function canScroll(t, dy) {
  for (let e = t.closest?.(SCROLL); e; e = e.parentElement?.closest(SCROLL)) {
    if (e.scrollHeight > e.clientHeight + 1 && (dy > 0 ? e.scrollTop > 0 : e.scrollTop + e.clientHeight < e.scrollHeight - 1)) return true;
  }
  return false;
}

export function guard({ pause }) {
  const hard = { passive: false, capture: true };
  addEventListener('touchstart', e => {
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    if (e.cancelable && busy() && !e.target.closest?.(LIVE)) e.preventDefault();
  }, hard);
  addEventListener('touchmove', e => {
    if (!e.cancelable || e.target.matches?.('input[type=range]')) return;
    const t = e.touches[0];
    if (e.touches.length > 1 || busy() || !canScroll(e.target, t.clientY - y0)) e.preventDefault();
  }, hard);
  for (const n of ['gesturestart', 'contextmenu']) addEventListener(n, e => { if (touch && !e.target.matches?.('input')) e.preventDefault(); }, { passive: false });

  addEventListener('popstate', () => { armed = false; if (busy() || S.mode === 'pause') { if (busy()) pause(true); arm(); } });
  addEventListener('beforeunload', e => { if (touch && busy()) { pause(true); e.preventDefault(); e.returnValue = ''; } });
}
function arm() { if (armed || !touch) return; try { history.pushState({ game: 1 }, ''); armed = true; } catch { /* 嵌在別的頁面裡時可能不給用 */ } }

// 開始一關時呼叫（一定是使用者點了按鈕之後）
export function guardStart() {
  arm();
  if (!touch || asked || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
  asked = true; // 只主動進一次，使用者自己離開全螢幕就尊重他
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => { });
}
