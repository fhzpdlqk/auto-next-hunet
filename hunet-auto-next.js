// 휴넷 학습창 동영상 끝나면 다음 절(차시)로 자동 이동
// 사용법: 학습창(study.hunet.co.kr/Study/WMain.aspx...)에서 F12 → Console → 붙여넣고 Enter
//        (콘솔 위쪽 컨텍스트가 "top" 인 상태에서 실행)
// 끄기:   window.__hunetAutoNextStop()
//
// 동작 원리
//  - 사이트는 동영상이 끝나면 서버(GetNextMove)에 다음 이동 가능 여부를 묻고,
//    가능하면 confirm('다음 차시를 학습하시겠습니까?') 을 띄운 뒤 fnStudyStart(다음 절) 로 이동한다.
//  - 이 스크립트는 그 confirm 만 자동으로 "확인" 처리한다. 진도 판정은 사이트 그대로.
//  - 다음 절로 넘어가면 main 프레임이 새로 로드되므로 1초마다 다시 적용한다.
//    (이때 프레임 이름이 "null" 로 바뀌어 frames['main'] 으로는 못 찾음 → iframe#main 으로 찾음)
//  - 사이트 complete 처리에서 confirm 이 안 뜨는 경우를 대비해, 끝나고 5초 뒤에도
//    같은 절이면 사이트의 fnPlayEnd() 를 한 번 직접 호출한다(서버가 허용할 때만 이동).
(() => {
  const TAG = '[자동다음]';
  if (window.__hunetAutoNextStop) window.__hunetAutoNextStop();

  const log = (...a) => console.log(TAG, new Date().toLocaleTimeString(), ...a);

  const patch = () => {
    // 다음 절로 넘어가면 프레임 window.name 이 "null" 로 바뀌므로 iframe 요소(#main)로 찾는다
    const el = document.getElementById('main') || document.querySelector('iframe[name="main"],frame[name="main"]');
    const f = el && el.contentWindow;
    if (!f) return;
    let doc;
    try { doc = f.document; } catch (e) { return; }
    if (!doc || doc.readyState === 'loading' || f.__autoNextPatched) return;

    // 1) "다음 차시를 학습하시겠습니까?" 자동 확인
    const origConfirm = f.confirm.bind(f);
    f.confirm = (msg) => {
      if (/다음\s*차시/.test(String(msg))) { log('확인 자동 선택:', msg); return true; }
      return origConfirm(msg);
    };

    // 2) 끝났는데 안 넘어가면 fnPlayEnd() 직접 호출 (예비)
    const hook = () => {
      let p;
      try { p = f.jwplayer && f.jwplayer('video'); } catch (e) {}
      if (!p || typeof p.on !== 'function' || !p.getState) return false;
      const startUrl = f.location.href;
      p.on('complete', () => {
        log('동영상 종료:', startUrl);
        setTimeout(() => {
          try {
            if (f.location.href === startUrl && typeof f.fnPlayEnd === 'function') {
              log('5초 뒤에도 같은 절 → fnPlayEnd() 호출');
              f.fnPlayEnd();
            }
          } catch (e) { /* 이미 다음 절로 이동해 프레임이 바뀐 경우 */ }
        }, 5000);
      });
      return true;
    };
    if (!hook()) {
      // 플레이어 준비 전이면 잠시 뒤 다시 시도
      let tries = 0;
      const t = setInterval(() => { if (hook() || ++tries > 30) clearInterval(t); }, 1000);
    }

    f.__autoNextPatched = true;
    const q = new URL(f.location.href).searchParams;
    log('적용 완료 - chapterNo', q.get('chapterNo'), 'indexNo', q.get('indexNo'));
  };

  patch();
  const timer = setInterval(patch, 1000);
  window.__hunetAutoNextStop = () => { clearInterval(timer); log('중지'); };
  log('시작. 동영상이 끝나면 다음 절로 넘어갑니다.');
})();
