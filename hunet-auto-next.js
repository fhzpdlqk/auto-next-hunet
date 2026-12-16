// 휴넷 학습창 동영상 끝나면 다음 절(차시)로 자동 이동
// 사용법: 학습창(study.hunet.co.kr/Study/Main.aspx... 또는 WMain.aspx...)에서 F12 → Console → 붙여넣고 Enter
//        (콘솔 위쪽 컨텍스트가 "top" 인 상태에서 실행)
// 끄기:   도우미 창의 "끄기" 버튼(또는 창 닫기). 도우미 창이 없는 과정은 window.__hunetAutoNextStop()
//
// 동작 원리 (진도 판정은 모두 사이트·서버가 그대로 함)
//  - WMain.aspx 과정: 끝나면 confirm('다음 차시를 학습하시겠습니까?') 이 뜨고 main 프레임만 바뀐다.
//    → 그 confirm 을 자동 "확인".
//  - Main.aspx 과정: 끝나면 alert('본 차시의 학습이 종료되었습니다.') 만 뜨고 멈춘다.
//    → 그 alert 대신 사이트의 fnMoveNextChapter() 를 호출(서버가 이동 가능 여부를 확인).
//    이때 학습창 전체가 새로 열려 콘솔 스크립트가 사라지므로, 작은 도우미 창에서 학습창을 지켜보며 다시 적용한다.
(() => {
  // study: 학습창, host: 이 코드가 돌아가는 창(학습창 자신 또는 도우미 창), print: 로그 출력
  function controller(study, host, print) {
    let stopped = false;
    const log = (...a) => print([new Date().toLocaleTimeString(), ...a].join(' '));
    const active = () => !stopped && !host.closed;

    const patch = () => {
      if (study.closed) { log('학습창이 닫혀 중지'); stop(); return; }
      let f, doc;
      try {
        // 프레임 window.name 이 "null" 로 바뀌는 과정이 있어 요소로 찾는다 (iframe 또는 frame)
        const el = study.document.getElementById('main') || study.document.querySelector('iframe[name="main"],frame[name="main"]');
        f = el && el.contentWindow;
        doc = f && f.document;
      } catch (e) { return; } // 이동 중
      if (!doc || doc.readyState === 'loading' || f.location.href === 'about:blank' || f.__autoNextPatched) return;

      const origConfirm = f.confirm.bind(f);
      const origAlert = f.alert.bind(f);

      // 1) "다음 차시를 학습하시겠습니까?" 자동 확인
      f.confirm = (msg) => {
        if (active() && /다음\s*차시/.test(String(msg))) { log('확인 자동 선택:', msg); return true; }
        return origConfirm(msg);
      };

      // 2) "본 차시의 학습이 종료되었습니다." → 다음 절로 이동
      f.alert = (msg) => {
        if (!active() || !/본\s*차시의\s*학습이\s*종료/.test(String(msg)) || typeof f.fnMoveNextChapter !== 'function') return origAlert(msg);
        const src = String(f.fnMoveNextChapter);
        const cur = (/\bChapterNo:\s*'(\w*)'/.exec(src) || [])[1];
        const next = (/\bNextChapterNo:\s*'(\w*)'/.exec(src) || [])[1];
        if (next === '' || (next && next === cur)) { log('마지막 절까지 끝났습니다.'); return origAlert(msg); }
        log('절 종료:', cur, '→ 3초 뒤 다음 절로 이동:', next);
        // 진도 저장이 끝날 시간을 준다. 서버가 거절하면 사이트 안내창이 그대로 뜬다.
        f.setTimeout(() => {
          if (!active()) return;
          Promise.resolve(f.fnMoveNextChapter(true)).catch((e) => log('이동 실패:', e && e.message));
        }, 3000);
      };

      // 3) WMain 과정 예비: 끝나고 5초 뒤에도 같은 절이면 fnPlayEnd() 를 한 번 호출
      const hook = () => {
        let p;
        try { p = f.jwplayer && f.jwplayer('video'); } catch (e) {}
        if (!p || typeof p.on !== 'function' || !p.getState) return false;
        const startUrl = f.location.href;
        p.on('complete', () => {
          log('동영상 종료');
          f.setTimeout(() => {
            try {
              if (active() && f.location.href === startUrl && typeof f.fnPlayEnd === 'function') {
                log('5초 뒤에도 같은 절 → fnPlayEnd() 호출');
                f.fnPlayEnd();
              }
            } catch (e) { /* 이미 다음 절로 이동 */ }
          }, 5000);
        });
        return true;
      };
      if (typeof f.fnMoveNextChapter !== 'function' && !hook()) {
        let tries = 0;
        const t = f.setInterval(() => { if (hook() || ++tries > 30) f.clearInterval(t); }, 1000);
      }

      f.__autoNextPatched = true;
      const q = new URL(f.location.href).searchParams;
      log('적용 완료 - chapterNo', q.get('chapterNo'), 'indexNo', q.get('indexNo'));
    };

    const timer = host.setInterval(patch, 1000);
    const stop = () => { if (stopped) return; stopped = true; host.clearInterval(timer); log('중지'); };
    host.__hunetAutoNextStop = stop;
    log('시작. 동영상이 끝나면 다음 절로 넘어갑니다.');
    patch();
  }

  const TAG = '[자동다음]';
  if (window.__hunetAutoNextStop) window.__hunetAutoNextStop();

  // WMain 과정은 main 프레임만 바뀌므로 학습창 안에서 실행
  if (!/\/Study\/Main\.aspx$/i.test(location.pathname)) {
    controller(window, window, (m) => console.log(TAG, m));
    return;
  }

  // Main.aspx 과정은 학습창 전체가 새로 열리므로 도우미 창에서 실행
  const helper = window.open('', 'hunetAutoNext', 'width=420,height=260');
  if (!helper) {
    console.warn(TAG, '도우미 창이 차단되었습니다. 주소창의 팝업 차단을 허용한 뒤 다시 붙여넣으세요.');
    return;
  }
  if (helper.__hunetAutoNextStop) helper.__hunetAutoNextStop();
  helper.document.open();
  helper.document.write(`<!doctype html><meta charset="utf-8"><title>자동다음</title>
<body style="font:13px sans-serif;margin:12px">
<b>휴넷 자동다음</b> <button id="off">끄기</button>
<p style="margin:8px 0">이 창을 닫으면 멈춥니다. 학습이 끝날 때까지 열어 두세요.</p>
<div id="log" style="white-space:pre-wrap"></div>
<script>(() => {
  const study = window.opener, box = document.getElementById('log');
  const print = (m) => {
    const d = document.createElement('div'); d.textContent = m; box.prepend(d);
    try { study.console.log('${TAG}', m); } catch (e) {}
  };
  document.getElementById('off').onclick = () => window.__hunetAutoNextStop();
  (${controller})(study, window, print);
})();<\/script>`);
  helper.document.close();
})();
